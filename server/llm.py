"""LLM sağlayıcıları (W6 asistan). Değiştirilebilir: DERMA_LLM_PROVIDER = gemini (varsayılan) | claude.

İki sağlayıcı da aynı küçük arayüzü uygular: complete(system, messages) -> Completion. Sohbet mantığı (doğrulama,
prompt, korumalar, imza) server/chat.py'de ve sağlayıcıdan bağımsız; Claude'a geçmek tek ortam değişkeni.

Anahtar yalnızca backend'de, ortam değişkeninde: GEMINI_API_KEY ya da ANTHROPIC_API_KEY. Hiçbir yerde loglanmaz,
frontend'e gitmez. Anahtar yoksa make_provider() None döner ve asistan şablon cevaplarla çalışır (llm: false).

LLM'e görüntü GİTMEZ: messages yalnızca metindir (sayısal sonuç + soru).
"""
from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from typing import Literal, Protocol

log = logging.getLogger('derma')

# Cevap ~120 kelime (~250 token). Gemini'de düşünme tokenları da bu sınıra sayılır; pay bırakıldı. Kesilirse
# (max_tokens) cevap gösterilmez, şablon yedeğe düşülür.
MAX_OUTPUT_TOKENS = 1024
TIMEOUT_S = 20

NOTICES = {
    # Gemini ücretsiz katmanı: içerik Google ürünlerini geliştirmek için kullanılabilir ve insanlar okuyabilir; şartlar
    # kişisel/hassas bilgi gönderilmemesini ister (ai.google.dev / aistudio.google.com terms, 2026-12-02).
    'gemini': ('Sorunuz Google Gemini\'ye gönderilir; ücretsiz sürümde Google tarafından incelenebilir. '
               'Hasta adı ya da kişisel bilgi yazmayın.'),
    'claude': 'Sorunuz Anthropic\'e (Claude) gönderilir. Hasta adı ya da kişisel bilgi yazmayın.',
}
DEFAULT_MODELS = {
    # 2026-12-03 canlı deneme: 3.8-flash ücretsiz katmanda üst üste 503 (yoğun); 3.6-flash cevap verdi, thinking_level
    # LOW kabul edildi. Model listesi ve deneme: python -m server.llm_check. Değiştirmek için DERMA_LLM_MODEL.
    'gemini': 'gemini-3.6-flash',
    'claude': 'claude-haiku-5-5',
}
KEY_ENV = {'gemini': 'GEMINI_API_KEY', 'claude': 'ANTHROPIC_API_KEY'}


@dataclass
class Completion:
    text: str
    finish: Literal['ok', 'max_tokens', 'blocked']  # blocked: sağlayıcının güvenlik filtresi ya da modelin reddi
    input_tokens: int | None = None
    output_tokens: int | None = None


class LLMError(Exception):
    """Sağlayıcıya ulaşılamadı ya da hata döndü. status: sağlayıcının HTTP kodu (429 = kota) ya da None (ağ).

    reason: sağlayıcının hata cevabından kısa, loglanabilir özet (ör. 'INVALID_ARGUMENT API_KEY_INVALID: API key not
    valid...'). Kullanıcı metni içermez: yalnızca hata cevabının status/reason/message alanları, anahtar silinmiş,
    REASON_MAX karakterle sınırlı (mesaj alanı istek alan adlarını anabilir, soru metnini değil).
    """

    def __init__(self, status: int | None, reason: str = ''):
        super().__init__(f'llm hatasi: {status} {reason}'.rstrip())
        self.status, self.reason = status, reason


REASON_MAX = 200


def _safe_reason(parts, api_key: str) -> str:
    text = ' '.join(str(p) for p in parts if p)
    if api_key:
        text = text.replace(api_key, '***')
    return ' '.join(text.split())[:REASON_MAX]


def _gemini_reason(e, api_key: str) -> str:
    """APIError -> 'STATUS ErrorInfo.reason: message'. ErrorInfo.reason ör. API_KEY_INVALID, en net ipucu."""
    reasons = []
    try:
        for d in (e.details or {}).get('error', {}).get('details', []) or []:
            if isinstance(d, dict) and d.get('reason'):
                reasons.append(d['reason'])
    except AttributeError:
        pass
    head = ' '.join([e.status or '', *reasons]).strip()
    return _safe_reason([head + ':' if head else '', e.message], api_key)


class Provider(Protocol):
    name: str
    model: str
    notice: str

    async def complete(self, system: str, messages: list[dict]) -> Completion: ...


class GeminiProvider:
    name = 'gemini'

    def __init__(self, api_key: str, model: str, http_client=None):
        from google import genai
        from google.genai import types

        self.model, self.notice, self._types, self._key = model, NOTICES['gemini'], types, api_key
        options = types.HttpOptions(timeout=TIMEOUT_S * 1000,  # milisaniye
                                    retry_options=types.HttpRetryOptions(attempts=2),
                                    httpx_async_client=http_client)  # testlerde sahte aktarım
        self.client = genai.Client(api_key=api_key, http_options=options)

    async def complete(self, system: str, messages: list[dict]) -> Completion:
        from google.genai import errors

        types = self._types
        contents = [types.Content(role='user' if m['role'] == 'user' else 'model',
                                  parts=[types.Part.from_text(text=m['content'])]) for m in messages]
        config = types.GenerateContentConfig(
            system_instruction=system,
            max_output_tokens=MAX_OUTPUT_TOKENS,
            # Açıklama işi derin akıl yürütme istemez; düşük düşünme = hızlı cevap, kotadan az harcama.
            thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
        )
        try:
            r = await self.client.aio.models.generate_content(model=self.model, contents=contents, config=config)
        except errors.APIError as e:
            raise LLMError(e.code, _gemini_reason(e, self._key)) from None
        except Exception as e:  # ağ, zaman aşımı
            raise LLMError(None, type(e).__name__) from None
        usage = r.usage_metadata
        tokens = (usage.prompt_token_count, usage.candidates_token_count) if usage else (None, None)
        if (r.prompt_feedback and r.prompt_feedback.block_reason) or not r.candidates:
            return Completion('', 'blocked', *tokens)
        reason = r.candidates[0].finish_reason
        finish = {types.FinishReason.STOP: 'ok', types.FinishReason.MAX_TOKENS: 'max_tokens'}.get(reason, 'blocked')
        return Completion(r.text or '', finish, *tokens)


class ClaudeProvider:
    name = 'claude'

    def __init__(self, api_key: str, model: str, http_client=None):
        import anthropic  # isteğe bağlı bağımlılık: pip install anthropic

        self.model, self.notice, self._key = model, NOTICES['claude'], api_key
        extra = {'http_client': http_client} if http_client else {}
        self.client = anthropic.AsyncAnthropic(api_key=api_key, timeout=TIMEOUT_S, max_retries=1, **extra)

    async def complete(self, system: str, messages: list[dict]) -> Completion:
        import anthropic

        try:
            r = await self.client.messages.create(
                model=self.model, max_tokens=MAX_OUTPUT_TOKENS, system=system, messages=messages,
                output_config={'effort': 'low'},  # kısa açıklama; Haiku 5.5 varsayılanı medium
            )
        except anthropic.APIStatusError as e:
            err = e.body.get('error', {}) if isinstance(e.body, dict) else {}
            reason = _safe_reason([err.get('type', '') + ':', err.get('message')], self._key)
            raise LLMError(e.status_code, reason) from None
        except anthropic.APIConnectionError as e:
            raise LLMError(None, type(e).__name__) from None
        text = ''.join(b.text for b in r.content if b.type == 'text')
        finish = {'end_turn': 'ok', 'max_tokens': 'max_tokens'}.get(r.stop_reason, 'blocked')  # refusal -> blocked
        return Completion(text, finish, r.usage.input_tokens, r.usage.output_tokens)


PROVIDERS = {'gemini': GeminiProvider, 'claude': ClaudeProvider}


def make_provider(environ=os.environ) -> Provider | None:
    """Ortam değişkenlerinden sağlayıcı. Anahtar yoksa None (asistan şablon cevaplarla çalışır)."""
    name = environ.get('DERMA_LLM_PROVIDER', 'gemini')
    if name not in PROVIDERS:
        raise ValueError(f'DERMA_LLM_PROVIDER bilinmiyor: {name!r} (gemini | claude)')
    # strip: kopyala-yapıştırda gelen boşluk/satır sonu anahtarı geçersiz kılar (HTTP 400 API_KEY_INVALID).
    key = environ.get(KEY_ENV[name], '').strip()
    if not key:
        log.info('LLM asistani: kapali (%s yok); sablon cevaplar', KEY_ENV[name])
        return None
    model = environ.get('DERMA_LLM_MODEL', DEFAULT_MODELS[name])
    log.info('LLM asistani: %s (%s)', name, model)  # anahtar loglanmaz
    return PROVIDERS[name](key, model)
