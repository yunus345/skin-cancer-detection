// Karar ve risk kuralları (docs/api.md "Karar, emin değil ve risk kuralları").
// Gerçek uygulamada bu hesap BACKEND'de yapılır ve cevapta gelir; frontend kendi başına karar vermez.
// Bu dosyayı yalnızca mock kullanır, backend ile aynı sonucu üretsin diye kural birebir buraya yazıldı.
// İkisinin aynı olduğu ortak vaka dosyasıyla test edilir: tests/server/rule_cases.json (rules.test.ts ve pytest).

import type { ClassCode, ModeResult, ModelResponse, Mode, PredictResponse } from './types';
import { className, percent } from './format';

const KOTU: ClassCode[] = ['mel', 'bcc'];
const IYI: ClassCode[] = ['nv', 'bkl', 'df', 'vasc'];

/** Eşitlikte sınıf sırasında ilk gelen (akiec, bcc, …): numpy argmax ile aynı davranış. */
function argmaxOf(probs: Record<ClassCode, number>): ClassCode {
  const codes = Object.keys(probs) as ClassCode[];
  return codes.reduce((a, b) => (probs[b] > probs[a] ? b : a));
}

export function decideMode(probs: Record<ClassCode, number>, mode: Mode, info: ModelResponse): ModeResult {
  const { screening_mel, confidence } = info.thresholds;
  const argmax = argmaxOf(probs);
  const uncertain = probs[argmax] < confidence;

  // 1. Karar: tarama modunda melanom eşiği argmax'ı ezer. "Eşik aşıldı" yalnızca eşik kararı DEĞİŞTİRDİYSE
  //    (argmax zaten melanomsa karar argmax'tır): böylece "karar ≠ en olası sınıf" ile "eşik aşıldı" aynı şey olur.
  const screened = mode === 'tarama' && probs.mel >= screening_mel && argmax !== 'mel';
  const decision: ClassCode = screened ? 'mel' : argmax;

  // 4. Risk: yukarıdan aşağı ilk tutan kural.
  let risk: ModeResult['risk'];
  let risk_reason: ModeResult['risk_reason'];
  if (KOTU.includes(decision)) [risk, risk_reason] = ['yuksek', 'kotu_huylu_karar'];
  else if (decision === 'akiec') [risk, risk_reason] = ['orta', 'oncul_karar'];
  else if (IYI.includes(decision) && uncertain) [risk, risk_reason] = ['orta', 'iyi_huylu_emin_degil'];
  else [risk, risk_reason] = ['dusuk', 'iyi_huylu_emin'];

  const riskText = { dusuk: 'Düşük', orta: 'Orta', yuksek: 'Yüksek' }[risk];
  const top = `${className(argmax, info).toLocaleLowerCase('tr')} (${percent(probs[argmax])})`;
  const first = screened
    ? `Karar: melanom (tarama eşiği ${percent(screening_mel)} aşıldı; melanom olasılığı ${percent(probs.mel)}). En olası sınıf ${top}.`
    : `En olası sınıf ${top}. Melanom olasılığı ${percent(probs.mel)}.`;
  const summary = `${first} Risk: ${riskText}.${uncertain ? ' Model emin değil; hekim incelemesi önerilir.' : ''}`;

  return { decision, decision_reason: screened ? 'tarama_esigi_asildi' : 'argmax', risk, risk_reason, summary };
}

/** /predict cevabının olasılıklardan türeyen kısmı (backend'de server/rules.py analyze). */
export function analyzeProbs(
  probs: Record<ClassCode, number>,
  info: ModelResponse,
): Pick<PredictResponse, 'top3' | 'most_likely' | 'uncertain' | 'modes'> {
  // sort kararlıdır (stable): eşit olasılıklar sınıf sırasını korur, Python sorted ile aynı.
  const sorted = (Object.keys(probs) as ClassCode[]).sort((a, b) => probs[b] - probs[a]);
  const top = argmaxOf(probs);
  return {
    top3: sorted.slice(0, 3).map((code) => ({ code, probability: probs[code] })),
    most_likely: { code: top, probability: probs[top] },
    uncertain: probs[top] < info.thresholds.confidence,
    modes: { normal: decideMode(probs, 'normal', info), tarama: decideMode(probs, 'tarama', info) },
  };
}
