// Karar ve risk kuralları (docs/api.md "Karar, emin değil ve risk kuralları").
// Gerçek uygulamada bu hesap BACKEND'de yapılır ve cevapta gelir; frontend kendi başına karar vermez.
// Bu dosyayı yalnızca mock kullanır, backend ile aynı sonucu üretsin diye kural birebir buraya yazıldı.

import type { ClassCode, ModeResult, ModelResponse, Mode } from './types';
import { className, percent } from './format';

const KOTU: ClassCode[] = ['mel', 'bcc'];
const IYI: ClassCode[] = ['nv', 'bkl', 'df', 'vasc'];

export function decideMode(probs: Record<ClassCode, number>, mode: Mode, info: ModelResponse): ModeResult {
  const { screening_mel, confidence } = info.thresholds;
  const codes = Object.keys(probs) as ClassCode[];
  const argmax = codes.reduce((a, b) => (probs[b] > probs[a] ? b : a));
  const uncertain = probs[argmax] < confidence;

  // 1. Karar: tarama modunda melanom eşiği argmax'ı ezer.
  const screened = mode === 'tarama' && probs.mel >= screening_mel;
  const decision: ClassCode = screened ? 'mel' : argmax;

  // 4. Risk: yukarıdan aşağı ilk tutan kural.
  let risk: ModeResult['risk'];
  let risk_reason: ModeResult['risk_reason'];
  if (KOTU.includes(decision)) [risk, risk_reason] = ['yuksek', 'kotu_huylu_karar'];
  else if (decision === 'akiec') [risk, risk_reason] = ['orta', 'oncul_karar'];
  else if (IYI.includes(decision) && uncertain) [risk, risk_reason] = ['orta', 'iyi_huylu_emin_degil'];
  else [risk, risk_reason] = ['dusuk', 'iyi_huylu_emin'];

  const riskText = { dusuk: 'Düşük', orta: 'Orta', yuksek: 'Yüksek' }[risk];
  const first = screened
    ? `Karar: melanom (tarama eşiği %${Math.round(screening_mel * 100)} aşıldı; melanom olasılığı ${percent(probs.mel)}). En olası sınıf ${className(argmax, info).toLocaleLowerCase('tr')} (${percent(probs[argmax])}).`
    : `En olası sınıf ${className(argmax, info).toLocaleLowerCase('tr')} (${percent(probs[argmax])}). Melanom olasılığı ${percent(probs.mel)}.`;
  const summary = `${first} Risk: ${riskText}.${uncertain ? ' Model emin değil; hekim incelemesi önerilir.' : ''}`;

  return { decision, decision_reason: screened ? 'tarama_esigi_asildi' : 'argmax', risk, risk_reason, summary };
}
