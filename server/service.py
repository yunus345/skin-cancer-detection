"""Model servisi: Predictor'ı bir kez yükler, her isteği kilitle sıraya sokar, /predict cevabını üretir.

Görüntü yalnızca bellekte işlenir; diske yazılmaz, loga girmez.
"""
from __future__ import annotations

import base64
import io
import threading
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from server.limits import MAX_PIXELS, ApiError
from server.rules import analyze

GRADCAM_MAX_SIDE = 512  # PNG'nin uzun kenarı (docs/api.md); daha büyüğü yalnızca cevabı şişirir


def _too_many_pixels(width: int, height: int) -> ApiError:
    return ApiError(413, 'dosya_boyutu', f'Görüntü çözünürlüğü çok büyük ({width} × {height}); en fazla '
                                         f'{MAX_PIXELS // 1_000_000} megapiksel.')


def decode_image(data: bytes) -> Image.Image:
    """Bayt -> RGB PIL görüntü. Eğitimdeki okuma `Image.open(path).convert('RGB')`; burada iki ek adım var:

    1. EXIF yönü: telefon fotoğrafı pikselleri yan saklayıp "90° çevir" etiketi koyar. Eğitim görüntülerinde bu etiket
       yok, o yüzden eğitim yolu bunu görmezdi; burada uygulanmazsa model lezyonu yan görür ve Grad-CAM ekranda
       gördüğümüz fotoğrafla örtüşmez. (Etiket yoksa görüntü aynen kalır, yani eğitim görüntülerinde sonuç değişmez.)
    2. Saydamlık (RGBA, LA, saydam paletli PNG): beyaz zemine bindirilir. Doğrudan convert('RGB') alfa kanalını atar ve
       saydam piksellerin altındaki (çoğu zaman siyah, görünmeyen) rengi ortaya çıkarır. Tam opak görüntüde fark yok.
    Gri (L) görüntü convert('RGB') ile üç kanala kopyalanır.

    Hatalar: başlıktaki boyut MAX_PIXELS'i geçerse 413 (çözmeden, decompression bomb), çözülemezse 422.
    """
    try:
        image = Image.open(io.BytesIO(data))  # tembel: yalnızca başlık okunur, pikseller henüz çözülmez
        width, height = image.size
        if width * height > MAX_PIXELS:
            raise _too_many_pixels(width, height)
        image.load()  # çözmeyi burada zorla: bozuk / yarım dosya hatası burada çıksın
        image = ImageOps.exif_transpose(image)
    except ApiError:
        raise
    except Image.DecompressionBombError as exc:
        # PIL'in kendi bomba kontrolü: Image.open içinde, 178 MP'yi geçen başlıkta bizimkinden önce devreye girer.
        raise ApiError(413, 'dosya_boyutu', f'Görüntü çözünürlüğü çok büyük; en fazla '
                                            f'{MAX_PIXELS // 1_000_000} megapiksel.') from exc
    except Exception as exc:  # PIL bozuk dosyada farklı türler fırlatır: OSError, SyntaxError, ValueError, EOFError
        raise ApiError(422, 'goruntu_okunamadi', 'Görüntü okunamadı: dosya bozuk ya da yarım.') from exc
    if image.mode in ('RGBA', 'LA', 'PA') or (image.mode == 'P' and 'transparency' in image.info):
        rgba = image.convert('RGBA')
        background = Image.new('RGBA', rgba.size, (255, 255, 255, 255))
        image = Image.alpha_composite(background, rgba)
    return image.convert('RGB')


def heatmap_png(cam: np.ndarray) -> str:
    """0-1 ısı haritası -> renk haritalı, saydam arka planlı PNG (data URL).

    Renk: jet (mavi -> kırmızı). Alfa = harita değeri: modelin bakmadığı yer saydam kalır, frontend fotoğrafın üstüne
    bindirir ve Ayarlar'daki yoğunluğu (opacity) kendisi uygular.
    """
    from matplotlib import colormaps

    rgba = (colormaps['jet'](cam) * 255).astype(np.uint8)  # (H, W, 4)
    rgba[..., 3] = (np.clip(cam, 0, 1) * 255).astype(np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(rgba, 'RGBA').save(buffer, format='PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buffer.getvalue()).decode('ascii')


def gradcam_size(width: int, height: int) -> tuple[int, int]:
    """Görüntünün en-boy oranını koruyarak uzun kenarı en fazla 512 px. Küçük görüntü büyütülmez."""
    scale = min(1.0, GRADCAM_MAX_SIDE / max(width, height))
    return max(1, round(width * scale)), max(1, round(height * scale))


class ModelService:
    def __init__(self, model_dir: str | Path, device: str = 'auto'):
        # Ağır import burada: torch / timm yalnızca servis gerçekten kurulunca yüklenir (rules testleri hızlı kalır).
        from src.inference.predictor import Predictor

        self.predictor = Predictor(model_dir, device=device)  # MD5 kontrolü içinde
        config = self.predictor.config
        self.config = config
        self.screening_mel = config['operating_points']['tarama']['threshold']
        self.confidence = config['uncertainty']['threshold']
        self.gradcam_member = config['gradcam']['member']
        # Tek kilit, bütün model çağrısını kapsar. Neden: FastAPI senkron uç noktaları bir iş parçacığı havuzunda
        # (threadpool) paralel çalıştırır. Grad-CAM ortak modele geçici hook takar; iki istek aynı anda girerse
        # A'nın ileri geçişi B'nin hook'unu da tetikler ve B'ye A'nın görüntüsünden harita gidebilir. Hata vermez.
        # Bedeli: istekler sırayla işlenir. Tek işçi + CPU'da zaten paralel hız kazancı yoktu.
        self._lock = threading.Lock()

    def warm_up(self) -> None:
        """İlk gerçek isteğin yavaş olmaması için sahte bir görüntüyle tam yolu (tahmin + Grad-CAM) bir kez çalıştırır."""
        rng = np.random.default_rng(0)
        dummy = Image.fromarray(rng.integers(0, 256, (450, 600, 3), dtype=np.uint8))
        self._run(dummy, want_gradcam=True)

    def predict(self, data: bytes, want_gradcam: bool = True) -> dict:
        image = decode_image(data)
        return self._run(image, want_gradcam)

    def _run(self, image: Image.Image, want_gradcam: bool) -> dict:
        started = time.perf_counter()
        with self._lock:
            raw = self.predictor.predict(image)
            probs = raw['probs']
            derived = analyze(probs, self.screening_mel, self.confidence)

            gradcam = []
            if want_gradcam:
                # Her modun karar sınıfı için bir harita; iki mod aynı sınıfa karar verdiyse tek harita, iki mod.
                by_class: dict[str, list[str]] = {}
                for mode, result in derived['modes'].items():
                    by_class.setdefault(result['decision'], []).append(mode)
                size = gradcam_size(*image.size)
                for cls, modes in by_class.items():
                    cam, _ = self.predictor.gradcam(image, cls, size=size)
                    gradcam.append({'class': cls, 'modes': modes, 'image': heatmap_png(cam)})

        return {
            'model': {'name': self.config['name'], 'version': self.config['version']},
            'probabilities': probs,
            **derived,
            'gradcam': gradcam,
            'gradcam_model': self.gradcam_member,
            'image_size': {'width': image.size[0], 'height': image.size[1]},
            'elapsed_ms': round((time.perf_counter() - started) * 1000),  # yalnızca log için; cevaptan çıkarılır
        }
