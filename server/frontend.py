"""Derlenmiş frontend'i (frontend/dist) API ile aynı adresten sunar: tek komut, tek adres, CORS gerekmez.

SPA (tek sayfalı uygulama): /analiz, /kayitlar gibi adresler sunucuda dosya değildir; React Router tarayıcıda çözer.
Sayfa yenilenince sunucu bu adreslere index.html döner. /api/... ise asla index.html'e düşmez (JSON 404).
"""
from __future__ import annotations

import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

log = logging.getLogger('derma')


def mount_frontend(app: FastAPI, dist: str | Path) -> bool:
    """API yollarından SONRA çağrılmalı: buradaki "her yol" kuralı en son denenir."""
    dist = Path(dist).resolve()
    if not (dist / 'index.html').exists():
        log.warning('frontend derlemesi yok (%s): yalnızca API sunuluyor. Derlemek: cd frontend && npm run build', dist)
        return False

    # Vite dosya adlarına içerik özeti (hash) ekler (index-a1b2c3.js): içerik değişince ad değişir, tarayıcı uzun süre
    # önbellekleyebilir. index.html ise her zaman yeniden sorulur, yoksa yeni sürüm yayınlanınca eski JS'e bağlı kalır.
    app.mount('/assets', StaticFiles(directory=dist / 'assets'), name='assets')

    @app.get('/{path:path}', include_in_schema=False)
    def spa(path: str):
        if path == 'api' or path.startswith('api/'):
            return JSONResponse(status_code=404, content={'error': 'bulunamadi', 'message': 'Böyle bir API adresi yok.'})
        file = (dist / path).resolve()
        # is_relative_to: "/../../etc/passwd" gibi yollar dist dışına çıkamaz.
        if path and file.is_file() and file.is_relative_to(dist):
            return FileResponse(file)
        return FileResponse(dist / 'index.html', headers={'Cache-Control': 'no-cache'})

    log.info('frontend sunuluyor: %s', dist)
    return True
