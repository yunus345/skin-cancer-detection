// docs/api.md'nin TypeScript karşılığı. Sözleşme değişirse önce api.md, sonra bu dosya güncellenir.

export type ClassCode = 'akiec' | 'bcc' | 'bkl' | 'df' | 'mel' | 'nv' | 'vasc';
export type Mode = 'normal' | 'tarama';
export type Risk = 'dusuk' | 'orta' | 'yuksek';
export type ClassType = 'iyi' | 'kotu' | 'oncul';

export type HealthResponse = { status: 'ok' | 'unavailable'; model?: string; version?: string };

export type ClassInfo = { code: ClassCode; name: string; type: ClassType };

/** /model assistant: LLM asistanı açık mı, hangi sağlayıcı, metin kutusunun altındaki gizlilik uyarısı. */
export type AssistantInfo = { llm: boolean; provider: string | null; model: string | null; notice: string | null };

export type ModelResponse = {
  name: string;
  version: string;
  description: string;
  huggingface: string;
  thresholds: { screening_mel: number; confidence: number };
  gradcam_note: string;
  classes: ClassInfo[];
  /** W6'dan önceki sunucuda yok: yoksa asistan kapalı sayılır. */
  assistant?: AssistantInfo;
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

/** POST /chat geçmişi: yalnızca sunucunun imzaladığı asistan cevapları ve soruları (api.md "Geçmiş"). */
export type ChatHistoryItem = { role: 'user' | 'assistant'; content: string; signature?: string | null };

export type ChatRequest = {
  /** Yalnızca olasılıklar (+ log için analysis_id). Görüntü ve Grad-CAM GÖNDERİLMEZ. */
  result: { analysis_id: string; probabilities: Record<ClassCode, number> };
  mode: Mode;
  message: string;
  history: ChatHistoryItem[];
};

export type ChatResponse = {
  answer: string;
  sources: unknown[];
  action: null;
  /** Sunucunun HMAC imzası: bu cevap sonraki istekte geçmiş olarak geri gönderilir. */
  signature: string;
  /** true: LLM cevabı korumaya takıldı (ya da kesildi); yerine sonuç özeti (şablon) geldi. */
  fallback: boolean;
};

export type ApiErrorCode =
  | 'dosya_yok'
  | 'dosya_turu'
  | 'dosya_boyutu'
  | 'goruntu_okunamadi'
  | 'istek_siniri'
  | 'model_hazir_degil'
  | 'istek_gecersiz'
  | 'sonuc_gecersiz'
  | 'istek_boyutu'
  | 'asistan_kapali'
  | 'asistan_mesgul'
  | 'asistan_hata'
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
  chat(req: ChatRequest): Promise<ChatResponse>;
}
