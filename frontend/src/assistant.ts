// Asistan v1: LLM yok. Cevaplar sabit metin; içindeki sayılar ya /predict cevabından ya da /model'deki ölçülmüş
// metriklerden gelir. Görüntüye özel yorum (ör. "sol üstteki pigment") YAPILMAZ: bunu yapacak bir model yok.

import { className, percent } from './api/format';
import type { ModelResponse, PredictResponse } from './api';

export type ChipId = 'nasil' | 'uygun' | 'tarama' | 'benzer' | 'gradcam' | 'rapor';

export const CHIP_LABEL: Record<ChipId, string> = {
  nasil: 'Model nasıl çalışır?',
  uygun: 'Hangi görüntüler uygun?',
  tarama: 'Tarama modu ne değiştirir?',
  benzer: 'Benzer sınıflar',
  gradcam: 'Grad-CAM’i yorumla',
  rapor: 'Rapor taslağı',
};

export const CHIPS_EMPTY: ChipId[] = ['nasil', 'uygun'];
export const CHIPS_RESULT: ChipId[] = ['tarama', 'benzer', 'gradcam', 'rapor'];

export function chipAnswer(id: ChipId, info: ModelResponse, result: PredictResponse | null): string {
  const t = Math.round(info.thresholds.screening_mel * 100);
  const tau = Math.round(info.thresholds.confidence * 100);
  switch (id) {
    case 'nasil':
      return `İki ConvNeXt-Tiny modeli görüntüyü 7 sınıfa ayırır; gösterilen olasılıklar iki modelin kalibre edilmiş ortalamasıdır. Normal modda en olası sınıf karar olur; tarama modunda melanom olasılığı %${t} veya üzerindeyse karar melanomdur. En yüksek olasılık %${tau}'in altındaysa "emin değil" uyarısı çıkar. Model teşhis koymaz; son karar hekimindir.`;
    case 'uygun':
      return 'Tek lezyon içeren, net ve ortalanmış dermoskopi görüntüleri (JPG veya PNG, en fazla 10 MB). Model HAM10000 dermoskopi görüntüleriyle eğitildi; telefonla çekilmiş klinik fotoğraflarda ve eğitim verisinde az bulunan gruplarda (ör. koyu ten tipleri) başarısı ölçülmedi. Uygulama görüntünün dermoskopi olup olmadığını kontrol edemez.';
    case 'tarama':
      return `Tarama modunda melanom olasılığı %${t} veya üzerindeyse, en olası sınıf başka olsa bile karar melanom olur. Dış testte (ISIC 2018) bu mod melanom yakalama oranını %${Math.round(info.metrics.external_test.mel_recall_normal * 100)}'ten %${Math.round(info.metrics.external_test.mel_recall_screening * 100)}'e çıkardı; karşılığında daha çok yanlış melanom alarmı verdi.`;
    case 'benzer':
      if (!result) return 'Önce bir fotoğraf analiz edin.';
      return `Modelin en olası üç sınıfı: ${result.top3.map((c) => `${className(c.code, info)} ${percent(c.probability)}`).join(', ')}.`;
    case 'gradcam':
      return `Grad-CAM, modelin seçili sınıf için görüntünün hangi bölgelerine ağırlık verdiğini gösterir; sıcak renkler daha fazla katkı demektir. Modelin neden o sınıfı seçtiğini kanıtlamaz ve teşhis için kullanılmaz. ${info.gradcam_note}`;
    case 'rapor':
      return 'Rapor (PDF) için önce analizi hasta adıyla kaydedin. Rapor tarayıcıda üretilir, sunucuya gönderilmez.';
  }
}

/** "Rapor taslağı" çipiyle PDF üretildikten sonra asistanın cevabı. */
export function reportMessage(ok: boolean, anonymize: boolean): string {
  if (!ok) return 'PDF hazırlanamadı. Sayfayı yenileyip tekrar deneyin.';
  return anonymize
    ? 'İsimsiz PDF rapor indirildi: hasta adı yerine kayıt numarası yazar. Bu takma addır, anonim değildir; fotoğraf ve tarih raporda durur.'
    : 'PDF rapor indirildi (hasta adıyla). Dosya adında hasta adı yoktur; isimsiz rapor için Hasta Kayıtları’ndaki "İsimsiz" seçeneğini kullanın.';
}
