"""Hata kodları (docs/api.md "Hatalar"), gerçek HTTP üzerinden. Gövde her zaman { "error", "message" }."""
from __future__ import annotations

import io
import tempfile
import time
from pathlib import Path

import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from server.limits import MAX_BODY_BYTES, MAX_FILE_BYTES

VAL_JPEG = Path('data/raw/HAM10000_images_part_1/ISIC_0024317.jpg')


def _post(url, **kwargs) -> httpx.Response:
    return httpx.post(f'{url}/api/predict', timeout=60, **kwargs)


def _image(data: bytes, name='x.jpg', ctype='image/jpeg'):
    return {'image': (name, data, ctype)}


def _assert_error(r: httpx.Response, status: int, code: str):
    assert r.status_code == status, r.text
    body = r.json()
    assert body['error'] == code and body['message'], body


def _png(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format='PNG')
    return buf.getvalue()


# --- 400 / 415 -------------------------------------------------------------------------------------------------------

def test_missing_image_field(server_url):
    _assert_error(_post(server_url, data={'gradcam': 'false'}), 400, 'dosya_yok')


def test_not_multipart(server_url):
    _assert_error(_post(server_url, json={'image': 'x'}), 400, 'dosya_yok')


def test_two_files(server_url):
    files = [('image', ('a.jpg', b'\xff\xd8\xff', 'image/jpeg')), ('image', ('b.jpg', b'\xff\xd8\xff', 'image/jpeg'))]
    _assert_error(_post(server_url, files=files), 400, 'dosya_yok')


def test_text_named_jpg(server_url):
    """Tür içerikten anlaşılır: adı ve Content-Type'ı JPEG olan metin dosyası reddedilir."""
    _assert_error(_post(server_url, files=_image(b'merhaba, bu bir goruntu degil')), 415, 'dosya_turu')


def test_gif(server_url):
    buf = io.BytesIO()
    Image.new('RGB', (10, 10)).save(buf, format='GIF')
    _assert_error(_post(server_url, files=_image(buf.getvalue(), 'x.gif', 'image/gif')), 415, 'dosya_turu')


# --- 413 -------------------------------------------------------------------------------------------------------------

def test_file_over_10mb(server_url):
    data = b'\xff\xd8\xff' + b'\0' * (MAX_FILE_BYTES - 2)  # 10 MB + 1 bayt
    _assert_error(_post(server_url, files=_image(data)), 413, 'dosya_boyutu')


def test_file_exactly_10mb_is_not_413(server_url):
    """Sınırın içi: tam 10 MB boyut kontrolünü geçer (içerik çöp olduğu için 422 döner, 413 değil)."""
    data = b'\xff\xd8\xff' + b'\0' * (MAX_FILE_BYTES - 3)
    _assert_error(_post(server_url, files=_image(data)), 422, 'goruntu_okunamadi')


def test_chunked_body_without_content_length(server_url):
    """Content-Length göndermeyen (chunked) istemci: gövde sayacı okurken keser."""
    boundary = 'sinir123'
    head = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="x.jpg"\r\n'
            'Content-Type: image/jpeg\r\n\r\n').encode() + b'\xff\xd8\xff'
    total = MAX_BODY_BYTES + 1024

    def chunks():  # generator -> httpx Transfer-Encoding: chunked, Content-Length yok
        yield head
        sent = len(head)
        while sent < total:
            piece = b'\0' * min(64 * 1024, total - sent)
            sent += len(piece)
            yield piece
        yield f'\r\n--{boundary}--\r\n'.encode()

    r = httpx.post(f'{server_url}/api/predict', content=chunks(), timeout=60,
                   headers={'Content-Type': f'multipart/form-data; boundary={boundary}'})
    assert 'content-length' not in {k.lower() for k in r.request.headers}
    _assert_error(r, 413, 'dosya_boyutu')


def test_decompression_bomb(server_url):
    """Küçük dosya, dev çözünürlük: 8000 × 8000 tek renk PNG (~60 KB) 64 MP. Çözülmeden, başlıktan reddedilir."""
    data = _png(Image.new('L', (8000, 8000)))
    assert len(data) < 1024 * 1024
    started = time.perf_counter()
    r = _post(server_url, files=_image(data, 'x.png', 'image/png'))
    _assert_error(r, 413, 'dosya_boyutu')
    assert 'megapiksel' in r.json()['message']
    assert time.perf_counter() - started < 2  # çözseydi saniyeler + yüzlerce MB


# --- 422 -------------------------------------------------------------------------------------------------------------

@pytest.mark.skipif(not VAL_JPEG.exists(), reason='veri yok')
def test_truncated_jpeg(server_url):
    data = VAL_JPEG.read_bytes()
    _assert_error(_post(server_url, files=_image(data[: len(data) // 2])), 422, 'goruntu_okunamadi')


def test_png_header_then_garbage(server_url):
    data = b'\x89PNG\r\n\x1a\n' + b'cop' * 1000
    _assert_error(_post(server_url, files=_image(data, 'x.png', 'image/png')), 422, 'goruntu_okunamadi')


# --- gizlilik: yükleme diske düşmez --------------------------------------------------------------------------------

def test_upload_stays_in_memory(server_url, monkeypatch):
    """Starlette 1 MB'tan büyük yüklemeyi diske geçici dosyaya yazardı (SpooledTemporaryFile.rollover). ~5 MB'lık
    gerçek bir yükleme sırasında rollover hiç çağrılmamalı. Sunucu aynı süreçte (iş parçacığında) çalışıyor."""
    rolled = []
    original = tempfile.SpooledTemporaryFile.rollover
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, 'rollover',
                        lambda self: (rolled.append(1), original(self))[1])
    noise = np.random.default_rng(0).integers(0, 256, (1300, 1300, 3), dtype=np.uint8)
    data = _png(Image.fromarray(noise))
    assert 4 * 1024 * 1024 < len(data) < MAX_FILE_BYTES
    r = _post(server_url, files=_image(data, 'x.png', 'image/png'), data={'gradcam': 'false'})
    assert r.status_code == 200, r.text
    assert r.json()['gradcam'] == []
    assert not rolled, 'yüklenen dosya diske taştı'


# --- 429: gerçek sınırlayıcı ------------------------------------------------------------------------------------------

def test_rate_limit_11th_request(server):
    """Test sunucusunda sınırlayıcı kapalı (conftest); burada override geçici kaldırılır. Sınırlayıcı gövde okunmadan
    çalıştığı için dosyasız istekler yeterli: ilk 10'u 400 (geçti, sonra dosya yok), 11.'si 429."""
    url, app = server
    limiter = app.state.derma.limiter
    override = app.dependency_overrides.pop(limiter)
    try:
        assert limiter.limit == 10  # ortam değişkeni verilmediyse varsayılan
        codes = [_post(url, data={'x': '1'}).status_code for _ in range(10)]
        assert codes == [400] * 10
        r = _post(url, data={'x': '1'})
        _assert_error(r, 429, 'istek_siniri')
        assert 1 <= int(r.headers['Retry-After']) <= 60
    finally:
        app.dependency_overrides[limiter] = override
        limiter.hits.clear()


def test_rate_limit_per_tunnel_client(server):
    """Gerçek uvicorn, cloudflared gibi 127.0.0.1'den bağlanan istemci: CF-Connecting-IP başına ayrı kota.
    (uvicorn proxy_headers=False: bağlantı adresini değiştirmez, karar client_ip()'de.)"""
    url, app = server
    limiter = app.state.derma.limiter
    override = app.dependency_overrides.pop(limiter)
    try:
        a = {'CF-Connecting-IP': '198.51.100.7'}
        codes = [httpx.post(f'{url}/api/predict', data={'x': '1'}, headers=a, timeout=60).status_code for _ in range(11)]
        assert codes == [400] * 10 + [429]
        b = httpx.post(f'{url}/api/predict', data={'x': '1'}, headers={'CF-Connecting-IP': '198.51.100.8'}, timeout=60)
        assert b.status_code == 400  # 429 değil: başka kullanıcı, kendi kotası
        assert set(limiter.hits) == {'198.51.100.7', '198.51.100.8'}
    finally:
        app.dependency_overrides[limiter] = override
        limiter.hits.clear()


# --- 503: model yüklenemedi -------------------------------------------------------------------------------------------

def test_model_not_ready(tmp_path):
    from server.main import create_app

    app = create_app(model_dir=str(tmp_path / 'yok'))
    with TestClient(app) as client:
        deadline = time.time() + 10
        while app.state.derma.status == 'loading' and time.time() < deadline:
            time.sleep(0.05)
        assert app.state.derma.status == 'failed'
        r = client.get('/api/health')
        assert r.status_code == 503 and r.json() == {'status': 'unavailable'}
        for r in (client.get('/api/model'), client.post('/api/predict', files=_image(b'\xff\xd8\xff'))):
            assert r.status_code == 503 and r.json()['error'] == 'model_hazir_degil'
            assert 'yüklenemedi' in r.json()['message']  # "birkaç saniye sonra" değil: bekleme işe yaramaz
