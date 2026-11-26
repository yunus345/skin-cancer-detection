// Backend hazır olana kadar kullanılan sahte istemci. Cevapların biçimi docs/api.md ile birebir aynı.
// Kararlar ve risk, backend'in uygulayacağı kurallarla (rules.ts) burada da hesaplanır; böylece ekranda
// görünen her sayı tutarlı olur. Mock'taki olasılıklar uydurmadır ve yalnızca arayüz geliştirmek içindir.

import { decideMode } from './rules';
import { MODEL_INFO } from './modelInfo';
import {
  ApiError,
  type ApiClient,
  type ClassCode,
  type GradcamItem,
  type Mode,
  type PredictResponse,
} from './types';
import { checkUpload } from './upload';

type Scenario = Record<ClassCode, number>;

// api.md "Mock" bölümündeki dört senaryo.
const SCENARIOS: Scenario[] = [
  { akiec: 0.01, bcc: 0.02, bkl: 0.06, df: 0.005, mel: 0.38, nv: 0.52, vasc: 0.005 }, // normal Orta, tarama Yüksek
  { akiec: 0.005, bcc: 0.01, bkl: 0.07, df: 0.005, mel: 0.03, nv: 0.875, vasc: 0.005 }, // emin nevüs: Düşük
  { akiec: 0.04, bcc: 0.81, bkl: 0.08, df: 0.01, mel: 0.03, nv: 0.025, vasc: 0.005 }, // bcc: Yüksek
  { akiec: 0.62, bcc: 0.09, bkl: 0.21, df: 0.01, mel: 0.04, nv: 0.025, vasc: 0.005 }, // akiec: Orta
];

let next = 0;

/** Adres çubuğunda ?senaryo=1..4 belirli bir senaryoyu, ?senaryo=503 / 413 / 415 bir hatayı zorlar. */
function forcedScenario(): string | null {
  return new URLSearchParams(window.location.search).get('senaryo');
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Mock Grad-CAM: lezyon gibi davranan düz, yarı saydam bir leke (gerçek harita backend'den gelecek). */
function placeholderHeatmap(cx: number, cy: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><defs><radialGradient id="g" cx="${cx}" cy="${cy}" r="0.45"><stop offset="0" stop-color="#d0584f" stop-opacity="0.95"/><stop offset="0.45" stop-color="#d4ae5c" stop-opacity="0.7"/><stop offset="1" stop-color="#8fa876" stop-opacity="0"/></radialGradient></defs><rect width="600" height="450" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildResponse(probs: Scenario): PredictResponse {
  const codes = Object.keys(probs) as ClassCode[];
  const sorted = [...codes].sort((a, b) => probs[b] - probs[a]);
  const modes = {
    normal: decideMode(probs, 'normal', MODEL_INFO),
    tarama: decideMode(probs, 'tarama', MODEL_INFO),
  };
  // api.md: her iki modun karar sınıfı için ayrı Grad-CAM; kararlar aynıysa tek öğe.
  const gradcam: GradcamItem[] = [];
  (['normal', 'tarama'] as Mode[]).forEach((mode, i) => {
    const cls = modes[mode].decision;
    const existing = gradcam.find((g) => g.class === cls);
    if (existing) existing.modes.push(mode);
    else gradcam.push({ class: cls, modes: [mode], image: placeholderHeatmap(i ? 0.38 : 0.55, i ? 0.4 : 0.55) });
  });
  return {
    analysis_id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    model: { name: MODEL_INFO.name, version: MODEL_INFO.version },
    probabilities: probs,
    top3: sorted.slice(0, 3).map((code) => ({ code, probability: probs[code] })),
    most_likely: { code: sorted[0], probability: probs[sorted[0]] },
    uncertain: probs[sorted[0]] < MODEL_INFO.thresholds.confidence,
    modes,
    gradcam,
    gradcam_model: 'seed42',
    image_size: { width: 600, height: 450 },
  };
}

export const mockClient: ApiClient = {
  async health() {
    await wait(150);
    if (forcedScenario() === '503') return { status: 'unavailable' };
    return { status: 'ok', model: MODEL_INFO.name, version: MODEL_INFO.version };
  },

  async model() {
    await wait(150);
    return MODEL_INFO;
  },

  async predict(image: File) {
    checkUpload(image);
    await wait(1000);
    const forced = forcedScenario();
    if (forced === '503') throw new ApiError('model_hazir_degil', 'Model şu anda hazır değil.', 503);
    if (forced === '413') throw new ApiError('dosya_boyutu', 'Bu dosya yüklenemedi: en fazla 10 MB.', 413);
    if (forced === '415') throw new ApiError('dosya_turu', 'Bu dosya yüklenemedi: yalnızca JPG veya PNG.', 415);
    const index = forced && /^[1-4]$/.test(forced) ? Number(forced) - 1 : next++ % SCENARIOS.length;
    return buildResponse(SCENARIOS[index]);
  },
};
