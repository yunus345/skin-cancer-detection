"""LLM bağlantı teşhisi (yalnızca Gemini). Çalıştırma: python -m server.llm_check

Sırayla bakar:
1. Anahtar biçimi: uzunluk, boşluk/tırnak var mı. Anahtarın DEĞERİ yazdırılmaz.
2. Anahtar geçerli mi, hangi modeller açık: model listesi (generateContent destekleyen 'flash' modelleri).
3. Seçili model (DERMA_LLM_MODEL ya da varsayılan) düşünme ayarıyla ve ayarsız cevap veriyor mu.

Her hata sağlayıcının status/reason/message alanlarıyla yazılır. 3. adım 2 küçük istek gönderir ("ping"; kullanıcı
verisi yok), ücretsiz kotadan düşer.
"""
from __future__ import annotations

import asyncio
import os
import sys

from server.llm import DEFAULT_MODELS, _gemini_reason


def main() -> int:
    from google import genai
    from google.genai import errors, types

    raw = os.environ.get('GEMINI_API_KEY', '')
    if not raw:
        print('GEMINI_API_KEY yok. Önce: export GEMINI_API_KEY=...')
        return 1
    key = raw.strip()
    # 2026-05-28'den beri AI Studio yeni anahtarları "auth key" olarak verir: 'AQ.' ile başlar (~53 karakter).
    # Eski "standard" anahtarlar 'AIza' ile başlar (39 karakter). İkisi de x-goog-api-key başlığıyla gönderilir.
    print(f'1) Anahtar: {len(raw)} karakter (boşluklar atılınca {len(key)}). '
          'Beklenen: AQ. ile ~53 (yeni) ya da AIza ile 39 (eski).')
    if key != raw:
        print('   UYARI: başta/sonda boşluk ya da satır sonu var (sunucu artık bunları atıyor).')
    if key[:1] in '"\'' or key[-1:] in '"\'':
        print('   UYARI: anahtar tırnakla başlıyor/bitiyor; tırnaklar anahtarın parçası oldu. Tırnaksız export edin.')
    if not key.startswith(('AQ.', 'AIza')):
        print('   UYARI: anahtar "AQ." ya da "AIza" ile başlamıyor; Gemini API anahtarı olmayabilir.')
    # Anahtar yalnızca harf, rakam, '-', '_' ve '.' içerir. Başka karakter HTTP başlığını bozar: Google API'ye ulaşmadan
    # HTML "400 Bad Request" döner. Yalnızca bu yabancı karakterler ve sıraları yazdırılır (anahtarın kendisi değil).
    odd = [(i + 1, repr(ch)) for i, ch in enumerate(key) if not (ch.isascii() and (ch.isalnum() or ch in '-_.'))]
    if odd:
        print(f'   UYARI: anahtarda olmaması gereken {len(odd)} karakter var (sıra, karakter): {odd[:10]}')
    if '=' in key:
        print('   İpucu: "=" var; değişkene "GEMINI_API_KEY=..." satırının tamamı ya da başka bir değer girmiş olabilir.')

    client = genai.Client(api_key=key)
    print('2) Model listesi:')
    try:
        names = [m.name.removeprefix('models/') for m in client.models.list()
                 if 'generateContent' in (m.supported_actions or [])]
    except errors.APIError as e:
        print(f'   HATA {e.code} {_gemini_reason(e, key)}')
        if '<html' in str(e.message or e.details):
            print('   HTML hata sayfası: istek API\'ye ulaşmadı (başlık bozuk). Anahtar yanlış değer ya da yabancı '
                  'karakter içeriyor.')
        print('   aistudio.google.com/apikey: anahtarın ayrıntısını açıp "Copy key" ile tam değeri kopyalayın '
              '(listedeki görünen değer kısaltılmış olabilir).')
        return 1
    except Exception as e:  # ör. ASCII dışı karakter: istek hiç gönderilemez (UnicodeEncodeError)
        print(f'   HATA {type(e).__name__}: istek gönderilemedi. Anahtardaki yabancı karakterlere bakın (1. adım).')
        return 1
    flash = [n for n in names if 'flash' in n]
    print('   ' + ('\n   '.join(flash) if flash else f'(flash yok) {names[:20]}'))

    model = os.environ.get('DERMA_LLM_MODEL', DEFAULT_MODELS['gemini'])
    print(f'3) Model {model!r} listede: {"evet" if model in names else "HAYIR"}')
    for label, thinking in (('düşünme LOW', types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)),
                            ('düşünme ayarı yok', None)):
        config = types.GenerateContentConfig(max_output_tokens=256, thinking_config=thinking)
        try:
            r = asyncio.run(client.aio.models.generate_content(model=model, contents='ping', config=config))
            reason = r.candidates[0].finish_reason if r.candidates else 'aday yok'
            print(f'   [{label}] tamam ({reason})')
        except errors.APIError as e:
            print(f'   [{label}] HATA {e.code} {_gemini_reason(e, key)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
