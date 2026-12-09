"""Gerçek sunucu: uvicorn boş bir portta, test oturumu boyunca BİR kez açılır (model yüklemesi ~10 s).

TestClient yerine gerçek HTTP: parity ve eşzamanlılık testleri tam olarak soket -> multipart -> çözme -> model -> JSON
yolunu sınamak için var. Model paketi (git dışı) yoksa bu testler atlanır; rules testleri yine çalışır.

İstek sınırı (dakikada 10) bu sunucuda dependency_overrides ile KAPALI: parity ve eşzamanlılık testleri dakikada
onlarca istek atar. Canlı kodda kapatma bayrağı yok. Gerçek sınırlayıcı test_errors.py'de override geçici kaldırılarak
sınanır.
"""
from __future__ import annotations

import socket
import threading
import time
from pathlib import Path

import httpx
import pytest

MODEL_DIR = Path('models/final_v1')


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


@pytest.fixture(scope='session')
def server():
    """(adres, uygulama). Uygulama: dependency_overrides'a erişmek isteyen testler için."""
    if not (MODEL_DIR / 'config.json').exists():
        pytest.skip('model paketi yok (git dışı)')
    import uvicorn

    from server.main import create_app

    app = create_app()
    app.dependency_overrides[app.state.derma.limiter] = lambda: None
    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=port, log_level='warning',
                                          proxy_headers=False))  # server/__main__.py ile aynı
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    url = f'http://127.0.0.1:{port}'

    deadline = time.time() + 120
    while time.time() < deadline:
        try:
            if httpx.get(f'{url}/api/health', timeout=2).status_code == 200:
                break
        except httpx.TransportError:
            pass  # sunucu henüz dinlemiyor
        time.sleep(0.5)
    else:
        pytest.fail('sunucu 120 s içinde hazır olmadı')

    yield url, app
    server.should_exit = True
    thread.join(timeout=10)


@pytest.fixture(scope='session')
def server_url(server):
    return server[0]


# --- canlı LLM testleri (test_chat_live.py) ---------------------------------------------------------------------------
# Gerçek sağlayıcıya istek atar (ücretsiz kotadan yer, ağ ister). Yalnızca açıkça istenince: pytest -m live

def pytest_configure(config):
    config.addinivalue_line('markers', 'live: gerçek LLM sağlayıcısına istek atar (pytest -m live)')


def pytest_collection_modifyitems(config, items):
    if 'live' in (config.option.markexpr or ''):
        return
    skip = pytest.mark.skip(reason='canlı LLM testi: pytest -m live ile çalıştırın')
    for item in items:
        if 'live' in item.keywords:
            item.add_marker(skip)


def pytest_terminal_summary(terminalreporter):
    """Sağlayıcı yüzünden atlanan canlı testler özette AYRICA ve açıkça yazılır: geçti sayılmaz."""
    skipped = [r for r in terminalreporter.stats.get('skipped', []) if 'atlandı (sağlayıcı)' in str(r.longrepr)]
    if skipped:
        terminalreporter.write_sep('=', f'atlandı (sağlayıcı): {len(skipped)} test; GEÇTİ SAYILMAZ, sonra tekrar '
                                        'çalıştırın', red=True, bold=True)
        for r in skipped:
            terminalreporter.write_line(f'  {r.nodeid}')
