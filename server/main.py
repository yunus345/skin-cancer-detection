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

from fastapi import Depends, FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.formparsers import MultiPartParser

from server.limits import MAX_BODY_BYTES, MAX_FILE_BYTES, ApiError, BodyLimitMiddleware, BodyTooLarge, RateLimiter, \
    sniff, too_large
from server.frontend import mount_frontend
from server.model_info import build_model_info
from server.schemas import Health, ModelResponse, PredictResponse

log = logging.getLogger('derma')

# Gizlilik: Starlette yüklenen dosyayı 1 MB'tan sonra diskte geçici dosyaya yazar (SpooledTemporaryFile). Gövde zaten
# MAX_BODY_BYTES ile sınırlı; eşiği onun üstüne çekince dosya hiç diske düşmez ("görüntü diske yazılmaz").
# tests/server/test_errors.py diske taşmadığını doğrular.
MultiPartParser.spool_max_size = MAX_BODY_BYTES + 1
NOT_READY = {
    # Aynı kod (model_hazir_degil), farklı mesaj: kullanıcı beklemeli mi, yoksa beklemenin anlamı yok mu.
    'loading': 'Model yükleniyor. Birkaç saniye sonra tekrar deneyin.',
    'failed': 'Model yüklenemedi; sunucu yöneticisinin müdahalesi gerekiyor (ayrıntı sunucu logunda).',
}


class State:
    """Sunucunun tek durumu: model yüklendi mi. Hasta verisi yok (durumsuz sunucu)."""

    def __init__(self):
        self.service = None
        self.model_info = None
        self.status = 'loading'  # loading | ready | failed


def create_app(model_dir: str | None = None, baselines_dir: str | None = None, device: str | None = None,
               frontend_dir: str | None = None) -> FastAPI:
    model_dir = model_dir or os.environ.get('DERMA_MODEL_DIR', 'models/final_v1')
    baselines_dir = baselines_dir or os.environ.get('DERMA_BASELINES_DIR', 'baselines/final_v1')
    frontend_dir = frontend_dir or os.environ.get('DERMA_FRONTEND_DIR', 'frontend/dist')
    device = device or os.environ.get('DERMA_DEVICE', 'auto')
    rate_limit = int(os.environ.get('DERMA_RATE_LIMIT', '10'))  # IP başına dakikada /predict; varsayılan 10
    if rate_limit < 1:
        raise ValueError('DERMA_RATE_LIMIT en az 1 olmalı')
    state = State()
    limiter = RateLimiter(rate_limit)
    state.limiter = limiter  # testler dependency_overrides için bu nesneye erişir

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
        log.info('istek siniri: IP basina dakikada %d /predict', limiter.limit)
        threading.Thread(target=load, name='model-load', daemon=True).start()
        yield

    app = FastAPI(title='Derma Analiz API', lifespan=lifespan, docs_url='/api/docs', openapi_url='/api/openapi.json')
    app.state.derma = state
    app.add_middleware(BodyLimitMiddleware)

    @app.exception_handler(ApiError)
    async def api_error(request: Request, exc: ApiError):
        return JSONResponse(status_code=exc.status, content={'error': exc.code, 'message': exc.message},
                            headers=exc.headers)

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
            raise ApiError(503, 'model_hazir_degil', NOT_READY[state.status])
        return state.model_info

    # async + formu kendimiz okuyoruz: `File(...)` parametresi olsaydı FastAPI gövdeyi istek sınırı ve boyut kontrolünden
    # ÖNCE tamamen okurdu (429 alacak istek bile 10 MB yüklerdi). Model çağrısı yine iş parçacığında (run_in_threadpool):
    # olay döngüsü serbest kalır. Sıra ucuzdan pahalıya: istek sınırı -> hazır mı -> boyut -> tür -> çözme -> model.
    @app.post('/api/predict', response_model=PredictResponse, dependencies=[Depends(limiter)])
    async def predict(request: Request):
        if state.status != 'ready':
            raise ApiError(503, 'model_hazir_degil', NOT_READY[state.status])
        length = request.headers.get('content-length', '')
        if length.isdigit() and int(length) > MAX_BODY_BYTES:
            raise too_large()  # gövde hiç okunmadan
        try:
            form = await request.form(max_files=1, max_fields=2)
        except BodyTooLarge:  # Content-Length yok ya da yanlış; sayaç okurken kesti
            raise too_large()
        except StarletteHTTPException:  # bozuk multipart, birden fazla dosya
            raise ApiError(400, 'dosya_yok', "İstek biçimi hatalı: 'image' alanında tek bir dosya gönderin.")
        try:
            upload = form.get('image')
            if not isinstance(upload, UploadFile):
                raise ApiError(400, 'dosya_yok', "Görüntü gönderilmedi ('image' alanı yok).")
            data = await upload.read()
            want_gradcam = form.get('gradcam', 'true') != 'false'
        finally:
            await form.close()
        if len(data) > MAX_FILE_BYTES:
            raise too_large()
        if sniff(data) is None:
            raise ApiError(415, 'dosya_turu', 'Yalnızca JPEG veya PNG görüntü yüklenebilir.')

        result = await run_in_threadpool(state.service.predict, data, want_gradcam)  # 422/413 burada çıkabilir
        del data  # görüntü baytları istekten sonra tutulmaz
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

    mount_frontend(app, frontend_dir)  # en sonda: API yolları önce eşleşsin
    return app


app = create_app()
