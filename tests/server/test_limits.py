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
