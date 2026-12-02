"""server/limits.py birim testleri: sahte saatle kayan pencere, IP ayrımı, dosya türü tanıma. Model gerekmez."""
from server.limits import RateLimiter, sniff


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_window_allows_limit_then_blocks():
    clock = FakeClock()
    limiter = RateLimiter(10, window=60, clock=clock)
    assert all(limiter.check('1.1.1.1') is None for _ in range(10))
    assert limiter.check('1.1.1.1') == 60  # ilk istek 60 s sonra pencereden çıkar


def test_window_slides():
    clock = FakeClock()
    limiter = RateLimiter(2, window=60, clock=clock)
    assert limiter.check('a') is None          # t=0
    clock.now += 30
    assert limiter.check('a') is None          # t=30
    assert limiter.check('a') == 30            # dolu; t=0'daki 30 s sonra çıkar
    clock.now += 30
    assert limiter.check('a') is None          # t=60: ilk istek düştü
    assert limiter.check('a') is not None      # t=30 ve t=60 pencerede


def test_rejected_requests_do_not_count():
    clock = FakeClock()
    limiter = RateLimiter(1, window=60, clock=clock)
    assert limiter.check('a') is None
    for _ in range(5):
        assert limiter.check('a') is not None
    clock.now += 60
    assert limiter.check('a') is None  # reddedilenler sayılsaydı hâlâ kapalı olurdu


def test_ips_are_independent():
    limiter = RateLimiter(1, clock=FakeClock())
    assert limiter.check('a') is None
    assert limiter.check('a') is not None
    assert limiter.check('b') is None


def test_sniff():
    assert sniff(b'\xff\xd8\xff\xe0rest') == 'jpeg'
    assert sniff(b'\x89PNG\r\n\x1a\nrest') == 'png'
    assert sniff(b'GIF89a') is None
    assert sniff(b'%PDF-1.7') is None
    assert sniff(b'') is None


def test_body_counter_stops_reading_early():
    """Gövde sayacı sınırı geçince okumayı keser: geri kalan parçalar hiç istenmez (belleğe dolmaz).
    HTTP testinde (test_errors) sayaç olmasa da 413 gelir (dosya boyutu kontrolü); farkı bu test görür."""
    import asyncio

    import pytest

    from server.limits import BodyLimitMiddleware, BodyTooLarge

    asked = []

    async def receive():  # 100 parça × 1 KB, Content-Length yok
        asked.append(1)
        return {'type': 'http.request', 'body': b'\0' * 1024, 'more_body': len(asked) < 100}

    async def app(scope, receive, send):  # gövdeyi sonuna kadar okumaya çalışan uygulama
        while (await receive())['more_body']:
            pass

    middleware = BodyLimitMiddleware(app, max_bytes=10 * 1024)
    with pytest.raises(BodyTooLarge):
        asyncio.run(middleware({'type': 'http', 'path': '/api/predict'}, receive, None))
    assert len(asked) == 11  # 11. parçada 10 KB aşıldı, kalan 89 parça okunmadı


# --- gerçek istemci IP'si (tünel / ters vekil) --------------------------------------------------------------------------

def _request(peer: str, headers: dict[str, str] | None = None):
    from starlette.requests import Request

    raw = [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()]
    return Request({'type': 'http', 'client': (peer, 50000), 'headers': raw})


def test_client_ip_from_trusted_proxy():
    from server.limits import client_ip

    assert client_ip(_request('127.0.0.1', {'CF-Connecting-IP': '198.51.100.7'})) == '198.51.100.7'
    assert client_ip(_request('::1', {'CF-Connecting-IP': '2001:db8::1'})) == '2001:db8::1'
    # X-Forwarded-For: en sağdaki (vekilin eklediği); soldaki istemcinin uydurması olabilir
    assert client_ip(_request('127.0.0.1', {'X-Forwarded-For': '1.2.3.4, 198.51.100.7'})) == '198.51.100.7'
    # İkisi birden: Cloudflare'in kendi yazdığı başlık önce
    assert client_ip(_request('127.0.0.1', {'CF-Connecting-IP': '198.51.100.7', 'X-Forwarded-For': '9.9.9.9'})) == '198.51.100.7'
    # Başlık yok (yerelde tarayıcı): bağlantının adresi
    assert client_ip(_request('127.0.0.1')) == '127.0.0.1'
    # IP olmayan değer yok sayılır
    assert client_ip(_request('127.0.0.1', {'CF-Connecting-IP': 'x' * 500})) == '127.0.0.1'


def test_client_ip_ignores_headers_from_untrusted_peer():
    """Doğrudan bağlanan istemci başlığı kendisi yazar: güvenilmez, bağlantının adresi kullanılır."""
    from server.limits import client_ip

    for headers in ({'CF-Connecting-IP': '198.51.100.7'}, {'X-Forwarded-For': '198.51.100.7'}):
        assert client_ip(_request('203.0.113.9', headers)) == '203.0.113.9'


def _limited_app(tmp_path):
    """Model yüklenemeyen uygulama: sınırlayıcı modelden önce çalışır, model gerekmez (sınır içi 503, aşınca 429)."""
    from server.main import create_app

    return create_app(model_dir=str(tmp_path / 'yok'))


def test_spoofed_header_cannot_bypass_limit(tmp_path):
    """Her istekte başka CF-Connecting-IP yazan doğrudan istemci: yine de 11. istekte 429."""
    from fastapi.testclient import TestClient

    with TestClient(_limited_app(tmp_path), client=('203.0.113.9', 50000)) as client:
        codes = [client.post('/api/predict', headers={'CF-Connecting-IP': f'198.51.100.{i}'}).status_code
                 for i in range(11)]
    assert codes == [503] * 10 + [429]


def test_tunnel_users_have_separate_limits(tmp_path):
    """Tünel arkası: hepsi 127.0.0.1'den gelir. A kotasını bitirince B etkilenmez; A, X-Forwarded-For'un solunu
    değiştirerek de kaçamaz."""
    from fastapi.testclient import TestClient

    with TestClient(_limited_app(tmp_path), client=('127.0.0.1', 50000)) as client:
        post = lambda h: client.post('/api/predict', headers=h).status_code  # noqa: E731
        a = [post({'X-Forwarded-For': f'10.0.0.{i}, 198.51.100.7'}) for i in range(11)]
        b = post({'CF-Connecting-IP': '198.51.100.8'})
    assert a == [503] * 10 + [429]
    assert b == 503  # 429 değil: kendi kotası
