// Gerçek backend istemcisi (W3 hazır olunca). Adres VITE_API_URL ortam değişkeninden gelir; repoya girmez.

import { ApiError, type ApiClient, type ApiErrorCode } from './types';
import { checkUpload } from './upload';

async function request<T>(base: string, path: string, init?: RequestInit, failMessage = 'Analiz yapılamadı.'): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, init);
  } catch {
    throw new ApiError('baglanti', 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.', 0);
  }
  if (!res.ok) {
    // api.md: hata gövdesi her zaman { error, message }.
    const body = (await res.json().catch(() => null)) as { error?: ApiErrorCode; message?: string } | null;
    const retry = Number(res.headers.get('Retry-After'));
    throw new ApiError(body?.error ?? 'baglanti', body?.message ?? failMessage, res.status, retry > 0 ? retry : undefined);
  }
  return res.json() as Promise<T>;
}

export function httpClient(base: string): ApiClient {
  return {
    health: () => request(base, '/health'),
    model: () => request(base, '/model'),
    predict: (image) => {
      checkUpload(image);
      const form = new FormData();
      form.append('image', image);
      form.append('gradcam', 'true');
      return request(base, '/predict', { method: 'POST', body: form });
    },
    // Otomatik tekrar deneme YOK (429 dahil): yedek model denemesi sunucuda, bir kez.
    chat: (req) =>
      request(base, '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) }, 'Asistan cevap veremedi.'),
  };
}
