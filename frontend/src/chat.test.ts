// Serbest soru (W6b): geçmiş kurma, istek içeriği, hata metni, HTTP istemcisi. Çalıştırma: npm test

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type PredictResponse } from './api';
import { httpClient } from './api/http';
import { buildHistory, chatErrorText, chatRequest, type Message } from './chat';

const q = (text: string): Message => ({ role: 'user', text, kind: 'llm' });
const a = (text: string, signature = `imza-${text}`): Message => ({ role: 'bot', text, kind: 'llm', signature });

const RESULT = {
  analysis_id: '0b6f0a52-6a3e-4d43-9d3b-2b8a4f1c9e10',
  probabilities: { akiec: 0.01, bcc: 0.015, bkl: 0.04, df: 0.003, mel: 0.12, nv: 0.81, vasc: 0.002 },
  gradcam: [{ class: 'nv', modes: ['normal'], image: 'data:image/png;base64,GORUNTU' }],
  modes: { normal: { summary: 'Normal özet.' }, tarama: { summary: 'Tarama özeti.' } },
} as unknown as PredictResponse;

describe('buildHistory', () => {
  it('yalnızca serbest soru + imzalı LLM cevabı çiftleri; çip ve hata mesajları girmez', () => {
    const messages: Message[] = [
      { role: 'user', text: 'Benzer sınıflar', kind: 'chip' },
      { role: 'bot', text: 'Şablon cevap', kind: 'chip' },
      q('S1'),
      a('C1'),
      q('S2'),
      { role: 'bot', text: 'Asistan yoğun', kind: 'hata' },
      q('S3'),
      { role: 'bot', text: 'imzasız', kind: 'llm' },
    ];
    expect(buildHistory(messages)).toEqual([
      { role: 'user', content: 'S1' },
      { role: 'assistant', content: 'C1', signature: 'imza-C1' },
    ]);
  });

  it('en fazla son 3 çift (sunucu modele 6 mesaj verir)', () => {
    const messages = [1, 2, 3, 4, 5].flatMap((i) => [q(`S${i}`), a(`C${i}`)]);
    const h = buildHistory(messages);
    expect(h).toHaveLength(6);
    expect(h[0]).toEqual({ role: 'user', content: 'S3' });
    expect(h[5].content).toBe('C5');
  });

  it('1000 karakterden uzun cevabın çifti atlanır (kesilemez: imza tam metne; sunucu 422 verirdi)', () => {
    expect(buildHistory([q('S1'), a('x'.repeat(1001)), q('S2'), a('C2')])).toEqual([
      { role: 'user', content: 'S2' },
      { role: 'assistant', content: 'C2', signature: 'imza-C2' },
    ]);
  });

  it('cevabı henüz gelmemiş son soru girmez', () => {
    expect(buildHistory([q('S1'), a('C1'), q('S2')])).toHaveLength(2);
  });
});

describe('chatRequest', () => {
  it('sonuçtan yalnızca olasılıklar ve analysis_id gider: Grad-CAM görüntüsü ve özetler gitmez', () => {
    const req = chatRequest(RESULT, 'tarama', '  Neden?  ', [q('S1'), a('C1')]);
    expect(req.result).toEqual({ analysis_id: RESULT.analysis_id, probabilities: RESULT.probabilities });
    expect(JSON.stringify(req)).not.toContain('GORUNTU');
    expect(JSON.stringify(req)).not.toContain('özet');
    expect(req.mode).toBe('tarama');
    expect(req.message).toBe('Neden?');
    expect(req.history).toHaveLength(2);
  });
});

describe('chatErrorText', () => {
  it('asistan yoğun / ulaşılamıyor: sunucu mesajı + sonuç özeti (şablon)', () => {
    for (const code of ['asistan_mesgul', 'asistan_hata', 'baglanti'] as const) {
      const text = chatErrorText(new ApiError(code, 'Asistan şu an yoğun.', 503), 'Normal özet.');
      expect(text).toBe('Asistan şu an yoğun. Sonuç özeti: Normal özet.');
    }
  });

  it('429 ve doğrulama hataları: yalnızca mesaj', () => {
    expect(chatErrorText(new ApiError('istek_siniri', 'Çok fazla istek.', 429, 15), 'Özet')).toBe('Çok fazla istek.');
    expect(chatErrorText(new ApiError('istek_gecersiz', 'Geçersiz.', 422), 'Özet')).toBe('Geçersiz.');
  });
});

describe('httpClient.chat', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('POST /chat JSON gövdeyle; cevabı döner', async () => {
    const body = { answer: 'Cevap.', sources: [], action: null, signature: 'imza', fallback: false };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const req = chatRequest(RESULT, 'normal', 'Soru', []);
    await expect(httpClient('/api').chat(req)).resolves.toEqual(body);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/chat');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual(req);
  });

  it('429: kod, mesaj ve Retry-After; tek istek (otomatik tekrar yok)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'istek_siniri', message: 'Çok fazla istek.' }), { status: 429, headers: { 'Retry-After': '15' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const err = await httpClient('/api').chat(chatRequest(RESULT, 'normal', 'Soru', [])).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect([err.code, err.status, err.retryAfter, err.message]).toEqual(['istek_siniri', 429, 15, 'Çok fazla istek.']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('503 asistan_mesgul: sunucunun kodu ve mesajı', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'asistan_mesgul', message: 'Yoğun.' }), { status: 503 })));
    const err = await httpClient('/api').chat(chatRequest(RESULT, 'normal', 'Soru', [])).catch((e) => e);
    expect([err.code, err.status, err.message]).toEqual(['asistan_mesgul', 503, 'Yoğun.']);
  });
});
