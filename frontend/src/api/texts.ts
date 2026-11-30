// Ekranda VE PDF raporda aynı olması gereken açıklama metinleri. Tek kaynak: biri değişip öbürü eski kalmasın.
// Sayılar /model cevabından gelir (elle yazılmış yüzde yok).

import type { Abcde } from '../records/db';
import { percent } from './format';
import type { ModelResponse, ModeResult } from './types';

/** Analiz ekranında her durumda görünen sabit uyarı (ROADMAP W4). */
export const DISCLAIMER = 'Araştırma amaçlıdır, tanı aracı değildir. Gerçek hasta görüntüsü yüklemeyin.';

/** Risk kartının altındaki genel kural (api.md "Risk"). */
export const RISK_RULE =
  'Risk, modelin kararından ve iki sabit eşikten türetilir: kötü huylu karar → Yüksek; öncül ya da emin olunmayan iyi huylu karar → Orta; emin olunan iyi huylu karar → Düşük. Model risk skoru üretmez.';

/** Bu kayıtta riskin NEDEN o seviye çıktığı (risk_reason → cümle). */
export function riskReasonText(reason: ModeResult['risk_reason'], info: ModelResponse): string {
  const tau = percent(info.thresholds.confidence);
  return {
    kotu_huylu_karar: 'Karar kötü huylu bir sınıf (melanom ya da bazal hücreli karsinom).',
    oncul_karar: 'Karar öncül bir sınıf (aktinik keratoz / Bowen).',
    iyi_huylu_emin_degil: `Karar iyi huylu, ancak en yüksek olasılık ${tau}’in altında (model emin değil).`,
    iyi_huylu_emin: `Karar iyi huylu ve en yüksek olasılık ${tau} veya üzerinde.`,
  }[reason];
}

/** Tarama eşiği aşıldığında gösterilen uyarı. Yanlış alarm oranı dış testteki tarama modu mel precision'ından. */
export function screenNote(info: ModelResponse): string {
  const falseAlarm = Math.round((1 - info.metrics.external_test.mel_precision_screening) * 100);
  return `Tarama modu: melanom olasılığı eşiğin üstünde olduğu için inceleme önerilir. Bu kesin tanı değildir; dış testte bu uyarıların yaklaşık yarısı (%${falseAlarm}) yanlış alarm çıktı.`;
}

/** Hekim kontrol listesi (ABCDE): hekimin işaretlemesi, skor değil. */
export const ABCDE_ITEMS: [keyof Abcde, string][] = [
  ['a', 'Asimetri'],
  ['b', 'Düzensiz sınır'],
  ['c', 'Renk çeşitliliği'],
  ['d', 'Çap > 6 mm'],
  ['e', 'Değişim öyküsü'],
];
