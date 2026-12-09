# Derma Analiz web uygulaması, CPU imajı (arm64 + amd64). Arayüz + /api tek adreste, port 8000.
#
#   docker build -t derma-analiz .
#   docker run --rm -p 8000:8000 derma-analiz          # http://localhost:8000
#
# Mac'te Docker MPS (Apple GPU) kullanamaz: Docker bir Linux sanal makinesinde çalışır. Analiz CPU hızındadır
# (~1,7 s); Mac'te hızlı yol Docker'sız çalıştırmaktır (README).
#
# Model ağırlıkları imaja derleme sırasında Hugging Face'ten, sabit v1 etiketiyle girer (repoda yok, git dışı). Böylece
# imaj kendi başına çalışır ve çalışırken internete çıkmaz. Dosyalar Predictor'da config.json'daki md5 ile doğrulanır.

# --- 1) Arayüz: derlenmiş frontend/dist (platformdan bağımsız; çok mimarili derlemede bir kez, yerel mimaride) ------
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- 2) Model ağırlıkları -------------------------------------------------------------------------------------------
FROM python:3.13-slim AS weights
RUN pip install --no-cache-dir huggingface_hub==2.2.0
RUN python -c "from huggingface_hub import snapshot_download; \
snapshot_download('emreozkn/skin-lesion-convnext-v1', revision='v1', local_dir='/weights', \
allow_patterns=['config.json', '*.pt'])"

# --- 3) Çalışan imaj ------------------------------------------------------------------------------------------------
FROM python:3.13-slim
# PYTHONDONTWRITEBYTECODE: .pyc yazma; PYTHONUNBUFFERED: log anında görünsün.
# HF_HUB_OFFLINE: kütüphane kurulu olsa da çalışırken Hugging Face'e gitmesin. Sunucu dışarıya yalnızca LLM anahtarı
# verilirse (-e GEMINI_API_KEY) ve yalnızca /chat soruları için istek atar.
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 \
    DERMA_DEVICE=cpu DERMA_MODEL_DIR=/app/models/final_v1
WORKDIR /app

# Bağımlılıklar kod kopyalanmadan önce: kod değişince bu (yavaş, ~1 GB) katman önbellekten gelir.
# hf/space_requirements.txt: CPU torch (CUDA'lı paket gereksiz ~2 GB), opencv-headless; sürümler requirements.txt ile aynı.
COPY hf/space_requirements.txt requirements-server.txt ./
# cache mount: indirilen paketler derlemeler arasında saklanır, imaja girmez. Ağ yarıda kesilirse yeniden denemede
# torch'u baştan indirmez.
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --resume-retries 5 -r space_requirements.txt -r requirements-server.txt

COPY --from=weights /weights/ models/final_v1/
COPY baselines/final_v1/external_isic2018_test_ikinci_bakis/ baselines/final_v1/external_isic2018_test_ikinci_bakis/
COPY src/ src/
COPY server/ server/
COPY --from=frontend /frontend/dist/ frontend/dist/

# root olmayan kullanıcı: sunucudaki bir açık konteynerde root yetkisi vermesin.
RUN useradd --create-home --uid 10001 derma && chown -R derma /app
USER derma

EXPOSE 8000
# Model yüklenip ısınana kadar /api/health 503 döner (~10-20 s); start-period o süreyi hata saymaz.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"
# 0.0.0.0: konteynerin dışından (-p 8000:8000) erişilebilsin. Port yalnızca bu makinede açılsın istenirse:
# docker run -p 127.0.0.1:8000:8000 ...
CMD ["python", "-m", "server", "--host", "0.0.0.0", "--port", "8000"]
