"""Cevap şemaları (docs/api.md). FastAPI cevabı bu şemaya göre doğrular ve süzer: sözleşmede olmayan bir alan dışarı
gitmez, eksik ya da yanlış türde alan sunucu hatası olur (frontend'e bozuk veri gitmesinden iyidir).
frontend/src/api/types.ts ile aynı yapı.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ClassCode = Literal['akiec', 'bcc', 'bkl', 'df', 'mel', 'nv', 'vasc']
Mode = Literal['normal', 'tarama']


class Health(BaseModel):
    status: Literal['ok', 'unavailable']
    model: str | None = None
    version: str | None = None


class ClassInfo(BaseModel):
    code: ClassCode
    name: str
    type: Literal['oncul', 'kotu', 'iyi']


class ExternalTest(BaseModel):
    set: str
    macro_f1: float
    balanced_accuracy: float
    macro_auc: float
    mel_recall_normal: float
    mel_recall_screening: float
    mel_precision_screening: float


class Thresholds(BaseModel):
    screening_mel: float
    confidence: float


class Metrics(BaseModel):
    external_test: ExternalTest


class AssistantInfo(BaseModel):
    llm: bool                       # false: anahtar yok, asistan şablon cevaplarla çalışır
    provider: Literal['gemini', 'claude'] | None = None
    model: str | None = None
    notice: str | None = None       # metin kutusunun altındaki gizlilik uyarısı (sağlayıcıya göre)


class ModelResponse(BaseModel):
    name: str
    version: str
    description: str
    huggingface: str
    thresholds: Thresholds
    gradcam_note: str
    classes: list[ClassInfo]
    metrics: Metrics
    assistant: AssistantInfo


class ModelRef(BaseModel):
    name: str
    version: str


class ClassProb(BaseModel):
    code: ClassCode
    probability: float


class ModeResult(BaseModel):
    decision: ClassCode
    decision_reason: Literal['argmax', 'tarama_esigi_asildi']
    risk: Literal['dusuk', 'orta', 'yuksek']
    risk_reason: Literal['kotu_huylu_karar', 'oncul_karar', 'iyi_huylu_emin_degil', 'iyi_huylu_emin']
    summary: str


class GradcamItem(BaseModel):
    # "class" Python'da ayrılmış kelime: alanın adı class_, JSON'daki adı (alias) "class". FastAPI alias ile yazar.
    class_: ClassCode = Field(alias='class')
    modes: list[Mode]
    image: str


class ImageSize(BaseModel):
    width: int
    height: int


class PredictResponse(BaseModel):
    analysis_id: str
    created_at: str
    model: ModelRef
    probabilities: dict[ClassCode, float]
    top3: list[ClassProb]
    most_likely: ClassProb
    uncertain: bool
    modes: dict[Mode, ModeResult]
    gradcam: list[GradcamItem]
    gradcam_model: str
    image_size: ImageSize


class ChatResponse(BaseModel):
    answer: str
    sources: list[dict]             # W6: her zaman boş (RAG yok)
    action: None                    # W6: her zaman null (ekranı çipler değiştirir)
    signature: str                  # HMAC; frontend geçmişte bu cevapla birlikte geri gönderir
    fallback: bool                  # true: LLM cevabı korumaya takıldı / kesildi / engellendi, şablon özet döndü
