"""Girdi sınırları ve hatalar (docs/api.md "Hatalar"): dosya boyutu, gövde sayacı, dosya türü, piksel sınırı, istek sınırı.

Hepsi modele gitmeden, ucuzdan pahalıya sırayla: istek sınırı (gövde okunmadan) -> Content-Length -> okunan bayt sayacı
-> dosyanın ilk baytları (tür) -> görüntü başlığı (piksel) -> çözme.
"""
from __future__ import annotations

import ipaddress
import math
import time
from collections import deque

from fastapi import Request

MAX_FILE_BYTES = 10 * 1024 * 1024  # frontend/src/api/upload.ts ile aynı
# Gövde = dosya + multipart başlıkları/sınırları (birkaç yüz bayt). 64 KB pay: tam 10 MB'lık dosya gövde sınırına
# takılmasın, dosyanın kendi boyutu ayrıca tam ölçülür.
MAX_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024
# Piksel sınırı: 10 MB'lık küçük bir PNG (tek renk) çözülünce 100 000 × 100 000 piksel olabilir (decompression bomb) ve
# belleği doldurur. Başlıkta yazan boyut çözmeden ÖNCE kontrol edilir. 50 MP: 48 MP telefon kamerasını geçirir; RGB
# hali ~150 MB. Model zaten 384 × 384 görür.
MAX_PIXELS = 50_000_000


class ApiError(Exception):
    """Sözleşmedeki hata gövdesi: { "error": kod, "message": Türkçe açıklama }."""

    def __init__(self, status: int, code: str, message: str, headers: dict | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.headers = status, code, message, headers


def too_large() -> ApiError:
    return ApiError(413, 'dosya_boyutu', 'Bu dosya yüklenemedi: en fazla 10 MB.')


def sniff(data: bytes) -> str | None:
    """Dosya türü içerikten (ilk baytlar, "magic bytes"), uzantı ya da istemcinin yazdığı Content-Type'tan değil:
    ikisi de istemcinin elinde, "lezyon.jpg" adlı bir PDF gönderilebilir."""
    if data.startswith(b'\xff\xd8\xff'):
        return 'jpeg'
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'png'
    return None


class BodyTooLarge(Exception):
    pass


class BodyLimitMiddleware:
    """/api/predict gövdesini okunurken sayar; sınırı geçince okumayı keser (BodyTooLarge).

    Content-Length kontrolü tek başına yetmez: istemci başlığı göndermeyebilir (chunked) ya da yanlış yazabilir. Sayaç
    gerçekten gelen baytları sayar, 1 GB'lık bir gövde belleğe dolmadan durdurulur.
    """

    def __init__(self, app, path: str = '/api/predict', max_bytes: int = MAX_BODY_BYTES):
        self.app, self.path, self.max_bytes = app, path, max_bytes

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or scope['path'] != self.path:
            return await self.app(scope, receive, send)
        received = 0

        async def counted_receive():
            nonlocal received
            message = await receive()
            if message['type'] == 'http.request':
                received += len(message.get('body', b''))
                if received > self.max_bytes:
                    raise BodyTooLarge()
            return message

        await self.app(scope, counted_receive, send)


# Yalnızca bu adreslerden gelen istekte vekil başlıklarına güvenilir. Cloudflare tüneli (cloudflared) aynı makinede
# (ya da Docker'da aynı ağ alanında) çalışır ve sunucuya 127.0.0.1'den bağlanır.
TRUSTED_PROXIES = frozenset({'127.0.0.1', '::1'})


def client_ip(request: Request) -> str:
    """İstek sınırının anahtarı: isteği gerçekte gönderen IP.

    Tünel arkasında her isteğin TCP bağlantısı cloudflared'den (127.0.0.1) gelir; yalnızca ona bakılsa herkes tek IP
    sayılır ve bir kişi herkesin kotasını bitirir. Gerçek IP'yi vekil başlıkla iletir. Ama başlığı istemci de yazabilir:
    doğrudan bağlanan biri her istekte farklı CF-Connecting-IP yazıp sınırı atlatırdı. Bu yüzden başlık yalnızca
    bağlantı güvenilen vekilden geldiyse okunur.

    - CF-Connecting-IP: Cloudflare kendisi yazar, istemcinin gönderdiğini ezer.
    - X-Forwarded-For: listenin EN SAĞI (güvenilen vekilin eklediği); soldakileri istemci uydurmuş olabilir.
    - IP olarak çözülemeyen değer yok sayılır (sözlüğe rastgele uzun anahtar girmesin).
    """
    peer = request.client.host if request.client else 'bilinmiyor'
    if peer not in TRUSTED_PROXIES:
        return peer
    candidates = [request.headers.get('cf-connecting-ip', ''),
                  request.headers.get('x-forwarded-for', '').rsplit(',', 1)[-1]]
    for value in candidates:
        try:
            return str(ipaddress.ip_address(value.strip()))
        except ValueError:
            continue
    return peer


class RateLimiter:
    """IP başına kayan pencere: son `window` saniyede en fazla `limit` istek. Yalnızca kabul edilen istek sayılır.

    FastAPI dependency olarak kullanılır (`Depends(limiter)`); testler `app.dependency_overrides` ile kapatır, canlı
    kodda bayrak yok. async: olay döngüsünde tek iş parçacığında çalışır, ayrıca kilit gerekmez. Bellekte tutulur:
    tek işçi olduğu için doğru; sunucu yeniden başlayınca sayaçlar sıfırlanır.

    Anahtar client_ip(): tünel/ters vekil arkasında gerçek istemci IP'si (bkz. orada).
    """

    def __init__(self, limit: int, window: float = 60.0, clock=time.monotonic, unit: str = 'analiz'):
        self.limit, self.window, self.clock, self.unit = limit, window, clock, unit
        self.hits: dict[str, deque[float]] = {}

    def check(self, key: str) -> float | None:
        """İzin varsa sayar ve None döner; yoksa kaç saniye sonra tekrar denenebileceğini döner."""
        now = self.clock()
        if len(self.hits) > 10_000:  # unutulan IP'ler belleği büyütmesin
            self.hits = {k: q for k, q in self.hits.items() if q and q[-1] > now - self.window}
        q = self.hits.setdefault(key, deque())
        while q and q[0] <= now - self.window:
            q.popleft()
        if len(q) >= self.limit:
            return q[0] + self.window - now
        q.append(now)
        return None

    async def __call__(self, request: Request):
        retry = self.check(client_ip(request))
        if retry is not None:
            seconds = max(1, math.ceil(retry))
            raise ApiError(429, 'istek_siniri',
                           f'Çok fazla istek: dakikada en fazla {self.limit} {self.unit}. {seconds} saniye sonra tekrar deneyin.',
                           headers={'Retry-After': str(seconds)})
