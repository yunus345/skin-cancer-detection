import type { ClassCode, ModelResponse, Risk } from './types';

/**
 * 0.523 → "%52". Yüzdeler AŞAĞI yuvarlanır (floor), en yakına değil: eşikler tam yüzde (%28, %85) olduğu için ekranda
 * "≥ %28" görünmesi ile "p ≥ 0.28" her zaman aynı şeydir. En yakına yuvarlasaydık 0.27996 "%28" görünür ama eşik aşılmazdı.
 * +1e-9: kayan nokta hatası (0.29 × 100 = 28.999999999999996) yüzünden %28 görünmesin. Backend aynı kuralı kullanır
 * (server/rules.py percent); iki taraf tests/server/rule_cases.json ile test edilir.
 */
export const percent = (p: number) => `%${Math.floor(p * 100 + 1e-9)}`;

export const className = (code: ClassCode, info: ModelResponse) =>
  info.classes.find((c) => c.code === code)?.name ?? code;

export const RISK_LABEL: Record<Risk, string> = { dusuk: 'Düşük', orta: 'Orta', yuksek: 'Yüksek' };

export const TYPE_LABEL = { iyi: 'iyi huylu', kotu: 'kötü huylu', oncul: 'öncül' } as const;
