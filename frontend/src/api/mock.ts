// Backend hazır olana kadar kullanılan sahte istemci. Cevapların biçimi docs/api.md ile birebir aynı.
// Kararlar ve risk, backend'in uygulayacağı kurallarla (rules.ts) burada da hesaplanır; böylece ekranda
// görünen her sayı tutarlı olur. Mock'taki olasılıklar uydurmadır ve yalnızca arayüz geliştirmek içindir.

import { percent } from './format';
import { analyzeProbs } from './rules';
import { MODEL_INFO } from './modelInfo';
import {
  ApiError,
  type ApiClient,
  type ChatResponse,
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

// Örnek görüntüler (src/samples.ts): mock da final_v1'in bu görüntülerde ÖLÇÜLEN olasılıklarını döndürür (2026-12-10,
// /api/predict). Uydurma senaryo dönseydi "Gerçek tanı: Melanom" satırı uydurma bir "nevüs" sonucunun yanında dururdu.
const SAMPLE_PROBS: Record<string, Scenario> = {
  'ornek-1.jpg': { akiec: 0.0048, bcc: 0.0044, bkl: 0.0054, df: 0.0036, mel: 0.006, nv: 0.9732, vasc: 0.0026 },
  'ornek-2.jpg': { akiec: 0.963, bcc: 0.0039, bkl: 0.0051, df: 0.0042, mel: 0.0095, nv: 0.0088, vasc: 0.0056 },
  'ornek-3.jpg': { akiec: 0.0079, bcc: 0.0038, bkl: 0.0049, df: 0.0059, mel: 0.9645, nv: 0.0077, vasc: 0.0053 },
  'ornek-4.jpg': { akiec: 0.0202, bcc: 0.0197, bkl: 0.0058, df: 0.0113, mel: 0.3736, nv: 0.5492, vasc: 0.0202 },
};

let next = 0;

/** Adres çubuğunda ?senaryo=1..4 belirli bir senaryoyu, ?senaryo=503 / 413 / 415 bir hatayı zorlar. */
function forcedScenario(): string | null {
  return new URLSearchParams(window.location.search).get('senaryo');
}

/** ?asistan=kapali | mesgul | hata | yedek | 429: asistanın durumlarını backend'siz denemek için. */
function forcedAssistant(): string | null {
  return new URLSearchParams(window.location.search).get('asistan');
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Sunucunun haritasıyla aynı kodlama (server/service.py heatmap_png): renk = jet(değer), alfa = değer. Merkezde değer 1
// (koyu kırmızı, opak), kenarda 0 (lacivert, saydam). [offset, renk, alfa]: offset = 1 - değer.
// Eskiden tasarım renkleriyle (soluk kırmızı/sarı/yeşil) çiziliyordu: fotoğrafa renk filtresi gibi biniyor, ısı haritası
// gibi görünmüyordu ("Grad-CAM seçili ama harita yok" şikâyeti, 2026-12-10).
const JET_STOPS: [number, string, number][] = [
  [0, '#800000', 1],
  [0.125, '#ff2200', 0.875],
  [0.375, '#ebff14', 0.625],
  [0.5, '#7bff7b', 0.5],
  [0.625, '#14ffe3', 0.375],
  [0.875, '#0000ff', 0.125],
  [1, '#000080', 0],
];

/** Mock Grad-CAM: tek bir sıcak bölge (gerçek harita backend'den gelir). */
function placeholderHeatmap(cx: number, cy: number): string {
  const stops = JET_STOPS.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450"><defs><radialGradient id="g" cx="${cx}" cy="${cy}" r="0.3">${stops}</radialGradient></defs><rect width="600" height="450" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildResponse(probs: Scenario): PredictResponse {
  const derived = analyzeProbs(probs, MODEL_INFO);
  const { modes } = derived;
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
    ...derived,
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
    if (forcedAssistant() === 'kapali') return { ...MODEL_INFO, assistant: { llm: false, provider: null, model: null, notice: null } };
    return MODEL_INFO;
  },

  async predict(image: File) {
    checkUpload(image);
    await wait(1000);
    const forced = forcedScenario();
    if (forced === '503') throw new ApiError('model_hazir_degil', 'Model şu anda hazır değil.', 503);
    if (forced === '413') throw new ApiError('dosya_boyutu', 'Bu dosya yüklenemedi: en fazla 10 MB.', 413);
    if (forced === '415') throw new ApiError('dosya_turu', 'Bu dosya yüklenemedi: yalnızca JPG veya PNG.', 415);
    if (SAMPLE_PROBS[image.name]) return buildResponse(SAMPLE_PROBS[image.name]);
    const index = forced && /^[1-4]$/.test(forced) ? Number(forced) - 1 : next++ % SCENARIOS.length;
    return buildResponse(SCENARIOS[index]);
  },

  // Mock asistan: LLM yok, soru hiçbir yere gitmez. Cevap olasılıklardan kurulan sabit metin.
  async chat(req): Promise<ChatResponse> {
    await wait(800);
    const forced = forcedAssistant();
    if (forced === 'kapali') throw new ApiError('asistan_kapali', 'Serbest soru kapalı (sunucuda LLM anahtarı yok). Öneri butonları çalışmaya devam eder.', 503);
    if (forced === 'mesgul') throw new ApiError('asistan_mesgul', 'Asistan şu an yoğun. Birkaç dakika sonra tekrar deneyin; öneri butonları çalışmaya devam eder.', 503);
    if (forced === 'hata') throw new ApiError('asistan_hata', 'Asistana şu an ulaşılamıyor. Öneri butonları çalışmaya devam eder.', 503);
    if (forced === '429') throw new ApiError('istek_siniri', 'Çok fazla istek: dakikada en fazla 20 soru. 15 saniye sonra tekrar deneyin.', 429, 15);
    const derived = analyzeProbs(req.result.probabilities, MODEL_INFO);
    const top = derived.most_likely;
    const name = MODEL_INFO.classes.find((c) => c.code === top.code)?.name ?? top.code;
    const answer =
      forced === 'yedek'
        ? `Bu soruya güvenilir bir otomatik cevap üretemedim. Sonuç özeti: ${derived.modes[req.mode].summary} Tanı ve tedavi kararı hekime aittir.`
        : `(Mock asistan) Model en olası sınıf olarak ${name} (${percent(top.probability)}) verdi; melanom olasılığı ${percent(req.result.probabilities.mel)}. Bu bir olasılıktır, teşhis değildir. Tanı ve tedavi kararı hekime aittir.`;
    return { answer, sources: [], action: null, signature: `mock-imza-${req.history.length}`, fallback: forced === 'yedek' };
  },
};
