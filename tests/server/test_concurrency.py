"""Eşzamanlılık: iki farklı görüntü paralel olarak birçok kez gönderilir; her cevabın olasılıkları ve Grad-CAM haritası,
aynı görüntünün tek başına gönderildiğindeki sonuçla aynı olmalı.

Neden: Grad-CAM ortak modele geçici hook takar. Kilit olmasa A'nın ileri geçişi B'nin hook'unu da tetikleyebilir ve B'ye
A'nın görüntüsünden (ya da karışımından) hesaplanmış harita gider. Hata vermez, harita makul görünür; sıralı testlerde
çıkmaz, zamanlamaya bağlıdır. Bu yüzden çok sayıda paralel istek ve harita karşılaştırması.
"""
from __future__ import annotations

import base64
import csv
import io
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
import numpy as np
import pytest
from PIL import Image

MANIFEST = Path('data/processed/manifest.csv')
ROUNDS = 48   # toplam paralel istek (yarısı A, yarısı B)
THREADS = 8
# Haritalar 0-255 alfa kanalı üzerinden karşılaştırılır. Aynı görüntü tek başına iki kez: fark 0 (ölçüldü). A'nın
# haritası ile B'ninki arasında ortalama fark onlarca birim; 1 birim eşik ikisini rahat ayırır.
MAP_TOL = 1.0


def _two_images() -> list[bytes]:
    """Farklı sınıftan iki val görüntüsü (nv ve mel): haritaları belirgin şekilde farklı olsun."""
    with MANIFEST.open() as f:
        rows = [r for r in csv.DictReader(f) if r['split'] == 'val']
    paths = [next(r['image_path'] for r in rows if r['label'] == label) for label in ('nv', 'mel')]
    return [Path(p).read_bytes() for p in paths]


def _predict(url: str, data: bytes) -> dict:
    r = httpx.post(f'{url}/api/predict', files={'image': ('x.jpg', data, 'image/jpeg')}, timeout=120)
    assert r.status_code == 200, r.text
    return r.json()


def _maps(result: dict) -> dict[str, np.ndarray]:
    """Sınıf -> haritanın alfa kanalı (H, W), 0-255."""
    out = {}
    for item in result['gradcam']:
        png = base64.b64decode(item['image'].split(',', 1)[1])
        out[item['class']] = np.asarray(Image.open(io.BytesIO(png)))[..., 3].astype(np.float32)
    return out


def _distance(a: dict, b: dict) -> float:
    if a.keys() != b.keys():
        return float('inf')
    return max(float(np.abs(a[k] - b[k]).mean()) for k in a)


@pytest.mark.skipif(not MANIFEST.exists(), reason='veri yok')
def test_parallel_requests_get_their_own_gradcam(server_url):
    images = _two_images()
    # Referans: her görüntü tek başına (sıralı).
    ref = [_predict(server_url, data) for data in images]
    ref_maps = [_maps(r) for r in ref]
    # Test anlamlı olsun: iki görüntünün haritası gerçekten farklı.
    assert ref_maps[0].keys() != ref_maps[1].keys() or _distance(ref_maps[0], ref_maps[1]) > 10 * MAP_TOL

    jobs = [i % 2 for i in range(ROUNDS)]
    with ThreadPoolExecutor(THREADS) as pool:
        results = list(pool.map(lambda i: (i, _predict(server_url, images[i])), jobs))

    wrong = []
    for n, (i, got) in enumerate(results):
        prob_diff = max(abs(got['probabilities'][c] - ref[i]['probabilities'][c]) for c in got['probabilities'])
        map_diff = _distance(_maps(got), ref_maps[i])
        if prob_diff > 1e-6 or map_diff > MAP_TOL:
            wrong.append(f'istek {n} (görüntü {"AB"[i]}): olasılık farkı {prob_diff:.1e}, harita farkı {map_diff:.1f}')
    assert not wrong, f'{len(wrong)}/{ROUNDS} cevap tek başına gönderilenden farklı:\n' + '\n'.join(wrong[:10])
