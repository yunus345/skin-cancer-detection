import type { ClassCode, ModelResponse, Risk } from './types';

/** 0.523 → "%52". Yuvarlama yalnızca gösterim içindir; karar backend'de ham olasılıkla verilir. */
export const percent = (p: number) => `%${Math.round(p * 100)}`;

export const className = (code: ClassCode, info: ModelResponse) =>
  info.classes.find((c) => c.code === code)?.name ?? code;

export const RISK_LABEL: Record<Risk, string> = { dusuk: 'Düşük', orta: 'Orta', yuksek: 'Yüksek' };

export const TYPE_LABEL = { iyi: 'iyi huylu', kotu: 'kötü huylu', oncul: 'öncül' } as const;
