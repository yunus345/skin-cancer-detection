import type { ModelResponse } from './types';

// GET /model cevabının mock kopyası (docs/api.md). Sayılar baselines/final_v1/ tek ölçümünden.
// Gerçek API'de bu bilgi backend'den gelir; frontend sınıf adlarını kendi tutmaz.
export const MODEL_INFO: ModelResponse = {
  name: 'final_v1',
  version: 'v1',
  description: '2 × ConvNeXt-Tiny · ImageNet-22k ön eğitim · 384 px · HAM10000, 7 sınıf',
  huggingface: 'https://huggingface.co/emreozkn/skin-lesion-convnext-v1',
  thresholds: { screening_mel: 0.28, confidence: 0.85 },
  gradcam_note: 'Grad-CAM yalnızca seed 42 modelinden üretilir; olasılıklar iki modelin ortalamasıdır.',
  classes: [
    { code: 'akiec', name: 'Aktinik keratoz / Bowen', type: 'oncul' },
    { code: 'bcc', name: 'Bazal hücreli karsinom', type: 'kotu' },
    { code: 'bkl', name: 'Benign keratoz', type: 'iyi' },
    { code: 'df', name: 'Dermatofibrom', type: 'iyi' },
    { code: 'mel', name: 'Melanom', type: 'kotu' },
    { code: 'nv', name: 'Melanositik nevüs', type: 'iyi' },
    { code: 'vasc', name: 'Vasküler lezyon', type: 'iyi' },
  ],
  // Mock'ta soru hiçbir yere gönderilmez (?asistan=kapali: llm false).
  assistant: { llm: true, provider: 'mock', model: 'mock', notice: 'Mock asistan: soru hiçbir yere gönderilmez, cevaplar sabit metindir.' },
  metrics: {
    external_test: {
      set: 'ISIC 2018, 1512 görüntü, eğitimde kullanılmadı',
      macro_f1: 0.795,
      balanced_accuracy: 0.796,
      macro_auc: 0.972,
      mel_recall_normal: 0.737,
      mel_recall_screening: 0.813,
      mel_precision_screening: 0.531,
    },
  },
};
