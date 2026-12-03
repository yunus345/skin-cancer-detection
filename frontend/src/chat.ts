// Asistan v2 (W6): serbest soru, sunucudaki LLM'e (POST /chat). Bu dosya React'tan bağımsız saf mantık: test edilir.
//
// Gizlilik: sohbet YALNIZCA sayfa açıkken bellekte durur (YeniAnaliz state'i). Yeni analizde ve sayfa değişiminde
// silinir; hasta kaydına, JSON dışa aktarmaya ve PDF'e hiç girmez. Sunucuya görüntü ve Grad-CAM gitmez, yalnızca
// olasılıklar, mod, soru ve imzalı geçmiş.

import { ApiError, type ChatHistoryItem, type ChatRequest, type Mode, type PredictResponse } from './api';

/**
 * Panelde görünen mesaj. kind:
 * - 'llm': serbest soru ya da LLM cevabı (cevapta signature var) -> geçmiş olarak geri gönderilebilir
 * - 'chip': öneri butonu sorusu/şablon cevabı (imzasız) -> geçmişe GİRMEZ
 * - 'hata': asistana ulaşılamadı mesajı -> geçmişe GİRMEZ
 */
export type Message = {
  role: 'bot' | 'user';
  text: string;
  kind?: 'llm' | 'chip' | 'hata';
  signature?: string;
  /** LLM cevabı korumaya takıldı; yerine sonuç özeti gösterildi. */
  fallback?: boolean;
};

// Sunucu sınırları (server/chat.py). Fazlası 422 olurdu.
export const MAX_QUESTION = 500;
const MAX_HISTORY_PAIRS = 3; // sunucu modele en fazla son 6 mesajı (3 soru-cevap) verir; fazlasını göndermek boşuna
const MAX_HISTORY_TEXT = 1000; // geçmişte tek mesaj; uzun cevabı kesemeyiz (imza tam metne), o çift atlanır

/**
 * Geçmiş: yalnızca (serbest soru, ardından gelen imzalı LLM cevabı) çiftleri, en son 3 çift.
 * Çip ve hata mesajları atlanır (imzasız: sunucu zaten atardı, göndermek yalnızca isteği büyütür).
 */
export function buildHistory(messages: Message[]): ChatHistoryItem[] {
  const pairs: ChatHistoryItem[][] = [];
  for (let i = 0; i + 1 < messages.length; i++) {
    const q = messages[i];
    const a = messages[i + 1];
    if (q.role !== 'user' || q.kind !== 'llm' || a.role !== 'bot' || a.kind !== 'llm' || !a.signature) continue;
    if (q.text.length > MAX_HISTORY_TEXT || a.text.length > MAX_HISTORY_TEXT) continue;
    pairs.push([
      { role: 'user', content: q.text },
      { role: 'assistant', content: a.text, signature: a.signature },
    ]);
  }
  return pairs.slice(-MAX_HISTORY_PAIRS).flat();
}

/** /chat isteği. result'tan YALNIZCA olasılıklar ve analysis_id: Grad-CAM görüntüleri ve diğer alanlar gitmez. */
export function chatRequest(result: PredictResponse, mode: Mode, message: string, previous: Message[]): ChatRequest {
  return {
    result: { analysis_id: result.analysis_id, probabilities: result.probabilities },
    mode,
    message: message.trim(),
    history: buildHistory(previous),
  };
}

/**
 * Hata -> panelde gösterilecek asistan mesajı. Asistan yoğun/ulaşılamıyorsa sunucunun mesajı + sonuç özeti (şablon):
 * hekim yine de bir açıklama görür. 429'da yalnızca mesaj (kutu Retry-After kadar kilitlenir, otomatik tekrar yok).
 */
export function chatErrorText(e: unknown, summary: string): string {
  if (!(e instanceof ApiError)) return 'Asistan cevap veremedi. Öneri butonları çalışmaya devam eder.';
  if (e.code === 'asistan_mesgul' || e.code === 'asistan_hata' || e.code === 'baglanti') {
    return `${e.message} Sonuç özeti: ${summary}`;
  }
  return e.message;
}
