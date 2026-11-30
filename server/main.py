"""FastAPI uygulaması (docs/api.md). Çalıştırma: python -m server

Açılış: modeller arka planda BİR kez yüklenir ve ısınma tahmini yapılır. Bu sırada sunucu zaten cevap verir:
/api/health -> 503 unavailable, /api/predict -> 503 model_hazir_degil. Frontend "Model hazır" rozetini buna göre gösterir.
"""
from __future__ import annotations

import logging
import os
import threading
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import JSONResponse

from server.model_info import build_model_info
from server.schemas import Health, ModelResponse, PredictResponse

log = logging.getLogger('derma')


class State:
    """Sunucunun tek durumu: model yüklendi mi. Hasta verisi yok (durumsuz sunucu)."""

    def __init__(self):
        self.service = None
        self.model_info = None
        self.status = 'loading'  # loading | ready | failed


def error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={'error': code, 'message': message})


def create_app(model_dir: str | None = None, baselines_dir: str | None = None, device: str | None = None) -> FastAPI:
    model_dir = model_dir or os.environ.get('DERMA_MODEL_DIR', 'models/final_v1')
    baselines_dir = baselines_dir or os.environ.get('DERMA_BASELINES_DIR', 'baselines/final_v1')
    device = device or os.environ.get('DERMA_DEVICE', 'auto')
    state = State()

    def load():
        try:
            from server.service import ModelService

            service = ModelService(model_dir, device=device)
            state.model_info = build_model_info(service.config, baselines_dir)
            service.warm_up()
            state.service, state.status = service, 'ready'
            log.info('model hazir: %s (%s)', service.config['name'], service.predictor.device)
        except Exception:
            state.status = 'failed'
            log.exception('model yuklenemedi')

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # Arka plan iş parçacığı: yükleme ~10 s sürer; bu arada sunucu açık ve /health "unavailable" der.
        threading.Thread(target=load, name='model-load', daemon=True).start()
        yield

    app = FastAPI(title='Derma Analiz API', lifespan=lifespan, docs_url='/api/docs', openapi_url='/api/openapi.json')
    app.state.derma = state

    # Uç noktalar `def` (async değil): FastAPI bunları iş parçacığı havuzunda çalıştırır. `async def` içinde 1 sn'lik
    # model çağrısı olay döngüsünü (event loop) kilitler ve o sırada /health bile cevap veremezdi.

    @app.get('/api/health', response_model=Health, responses={503: {'model': Health}})
    def health():
        if state.status != 'ready':
            return JSONResponse(status_code=503, content={'status': 'unavailable'})
        return {'status': 'ok', 'model': state.service.config['name'], 'version': state.service.config['version']}

    @app.get('/api/model', response_model=ModelResponse)
    def model():
        if state.status != 'ready':
            return error(503, 'model_hazir_degil', 'Model henüz hazır değil. Birkaç saniye sonra tekrar deneyin.')
        return state.model_info

    @app.post('/api/predict', response_model=PredictResponse)
    def predict(image: UploadFile = File(...), gradcam: str = Form('true')):
        if state.status != 'ready':
            return error(503, 'model_hazir_degil', 'Model henüz hazır değil. Birkaç saniye sonra tekrar deneyin.')
        # Dosya türü / boyut / bozuk dosya / istek sınırı hataları W3d'de.
        result = state.service.predict(image.file.read(), want_gradcam=gradcam != 'false')
        analysis_id = str(uuid.uuid4())
        elapsed = result.pop('elapsed_ms')
        # Log: yalnızca kimlik, karar ve süre. Görüntü, dosya adı, hasta bilgisi yok.
        log.info('analiz %s normal=%s tarama=%s %d ms', analysis_id, result['modes']['normal']['decision'],
                 result['modes']['tarama']['decision'], elapsed)
        return {
            'analysis_id': analysis_id,
            'created_at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            **result,
        }

    return app


app = create_app()
