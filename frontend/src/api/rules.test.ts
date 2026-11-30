// Mock kurallarını (rules.ts) backend ile ORTAK vaka dosyasıyla test eder: tests/server/rule_cases.json.
// Aynı dosya pytest'te server/rules.py için de kullanılır; iki taraf sınırı farklı yorumlarsa biri kırılır.
// Çalıştırma: npm test

import { describe, expect, it } from 'vitest';
import fixture from '../../../tests/server/rule_cases.json';
import { percent } from './format';
import { MODEL_INFO } from './modelInfo';
import { analyzeProbs } from './rules';
import type { ClassCode, ModelResponse } from './types';

const info: ModelResponse = { ...MODEL_INFO, thresholds: fixture.thresholds };

describe('percent (aşağı yuvarlama)', () => {
  it.each(fixture.percent_cases as [number, string][])('%s → %s', (p, expected) => {
    expect(percent(p)).toBe(expected);
  });
});

describe('karar / risk / özet', () => {
  it('mock eşikleri vaka dosyasıyla aynı', () => {
    expect(MODEL_INFO.thresholds).toEqual(fixture.thresholds);
  });
  it.each(fixture.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const got = analyzeProbs(c.probabilities as Record<ClassCode, number>, info);
    expect(got.most_likely.code).toBe(c.most_likely);
    expect(got.top3.map((x) => x.code)).toEqual(c.top3);
    expect(got.uncertain).toBe(c.uncertain);
    expect(got.modes).toEqual(c.modes);
  });
});
