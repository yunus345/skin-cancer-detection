// docs/api.md'nin TypeScript karşılığı. Sözleşme değişirse önce api.md, sonra bu dosya güncellenir.

export type ClassCode = 'akiec' | 'bcc' | 'bkl' | 'df' | 'mel' | 'nv' | 'vasc';
export type Mode = 'normal' | 'tarama';
export type Risk = 'dusuk' | 'orta' | 'yuksek';
export type ClassType = 'iyi' | 'kotu' | 'oncul';

export type HealthResponse = { status: 'ok' | 'unavailable'; model?: string; version?: string };

export type ClassInfo = { code: ClassCode; name: string; type: ClassType };

export type ModelResponse = {
  name: string;
  version: string;
  description: string;
  huggingface: string;
  thresholds: { screening_mel: number; confidence: number };
  gradcam_note: string;
  classes: ClassInfo[];
  metrics: {
    external_test: {
      set: string;
      macro_f1: number;
      balanced_accuracy: number;
      macro_auc: number;
      mel_recall_normal: number;
      mel_recall_screening: number;
      mel_precision_screening: number;
    };
  };
};

export type ModeResult = {
  decision: ClassCode;
  decision_reason: 'argmax' | 'tarama_esigi_asildi';
  risk: Risk;
  risk_reason: 'kotu_huylu_karar' | 'oncul_karar' | 'iyi_huylu_emin_degil' | 'iyi_huylu_emin';
  summary: string;
};

export type GradcamItem = { class: ClassCode; modes: Mode[]; image: string };

export type PredictResponse = {
  analysis_id: string;
  created_at: string;
  model: { name: string; version: string };
  probabilities: Record<ClassCode, number>;
  top3: { code: ClassCode; probability: number }[];
  most_likely: { code: ClassCode; probability: number };
  uncertain: boolean;
  modes: Record<Mode, ModeResult>;
  gradcam: GradcamItem[];
  gradcam_model: string;
  image_size: { width: number; height: number };
};

export type ApiErrorCode =
  | 'dosya_yok'
  | 'dosya_turu'
  | 'dosya_boyutu'
  | 'goruntu_okunamadi'
  | 'istek_siniri'
  | 'model_hazir_degil'
  | 'baglanti';

/** Sunucu hatası ya da bağlantı hatası; ekranda `message` gösterilir. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  /** 429'da sunucunun Retry-After başlığı (saniye): bu süre dolmadan tekrar denemek yine 429 alır. */
  readonly retryAfter?: number;
  constructor(code: ApiErrorCode, message: string, status: number, retryAfter?: number) {
    super(message);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** Frontend'in kullandığı tek arayüz: mock ve gerçek istemci ikisi de bunu uygular. */
export interface ApiClient {
  health(): Promise<HealthResponse>;
  model(): Promise<ModelResponse>;
  predict(image: File): Promise<PredictResponse>;
}
