"""Ön işleme parity: val görüntüleri HTTP ile /api/predict'e gider; olasılıklar eğitimden kayıtlı olasılıklarla
(recorded_val_probs: kaydedilmiş val logit'leri + aynı T'ler) aynı çıkmalı, iki modun kararı da birebir aynı olmalı.

Bu test şunları birlikte sınar: multipart yükleme, baytların PIL ile çözülmesi, EXIF yönü, RGBA/PNG yolu, Gray-World +
384 px ön işleme, iki model ortalaması ve T değerleri, açılışta yüklenen ağırlıklar, JSON şeması, /api yönlendirmesi.

JPEG dışı vakalar (aynı piksellerin farklı paketlenmesi; hepsi orijinal JPEG'in olasılıklarını vermeli):
- PNG: JPEG çözülüp kayıpsız PNG yapılır.
- RGBA: aynı pikseller + tamamen opak alfa kanalı.
- EXIF: pikseller 90° döndürülüp "Orientation=6" etiketi eklenir; sunucu düzeltmezse olasılıklar değişir.
"""
from __future__ import annotations

import csv
import io
import json
from pathlib import Path

import httpx
import numpy as np
import pytest
from PIL import Image

from server.rules import analyze

CONFIG_PATH = Path('models/final_v1/config.json')
MANIFEST = Path('data/processed/manifest.csv')
PER_CLASS = 3  # her sınıftan ilk 3 val görüntüsü: 21 görüntü, ~10 s
# Tolerans ölçülerek kondu (2026-11-30, 30 görüntü): MPS'te fark tam 0 (kayıtlı logit'ler aynı cihazda üretilmiş),
# CPU'da (DERMA_DEVICE=cpu, Docker'daki durum) en büyük 1.1e-6. Kayan nokta sırası cihaza göre değişir; 1e-4 bunu
# tolere eder. Gerçek bir hata çok daha büyük fark yaratır: tek model kalınca 30 vakanın 30'u kırıldı (mutasyon testi).
TOL = 1e-4


def _cases():
    if not CONFIG_PATH.exists() or not MANIFEST.exists():
        return []
    from src.inference.verify_package import recorded_val_probs

    config = json.loads(CONFIG_PATH.read_text())
    ids, probs = recorded_val_probs(config)
    expected = {i: dict(zip(config['labels'], map(float, p))) for i, p in zip(ids, probs)}
    with MANIFEST.open() as f:
        rows = [r for r in csv.DictReader(f) if r['split'] == 'val']
    picked, count = [], {}
    for r in rows:
        if count.get(r['label'], 0) < PER_CLASS:
            count[r['label']] = count.get(r['label'], 0) + 1
            picked.append((r['image_id'], r['label'], r['image_path'], expected[r['image_id']]))
    return picked


CASES = _cases()
T = json.loads(CONFIG_PATH.read_text()) if CONFIG_PATH.exists() else None


def _post(url: str, data: bytes, filename: str, content_type: str) -> dict:
    r = httpx.post(f'{url}/api/predict', files={'image': (filename, data, content_type)},
                   data={'gradcam': 'false'}, timeout=60)
    assert r.status_code == 200, r.text
    return r.json()


def _check(got: dict, expected: dict):
    diff = max(abs(got['probabilities'][c] - expected[c]) for c in expected)
    assert diff < TOL, f'olasılık farkı {diff:.2e}'
    want = analyze(expected, T['operating_points']['tarama']['threshold'], T['uncertainty']['threshold'])
    for mode in ('normal', 'tarama'):
        assert got['modes'][mode]['decision'] == want['modes'][mode]['decision'], mode
    return diff


@pytest.mark.parametrize('image_id, label, path, expected', CASES, ids=[f'{c[1]}-{c[0]}' for c in CASES])
def test_jpeg_parity(server_url, image_id, label, path, expected):
    _check(_post(server_url, Path(path).read_bytes(), 'x.jpg', 'image/jpeg'), expected)


def _variants(path: str) -> dict[str, bytes]:
    rgb = Image.open(path).convert('RGB')  # eğitimdeki okuma
    out = {}

    buf = io.BytesIO()
    rgb.save(buf, format='PNG')
    out['png'] = buf.getvalue()

    rgba = rgb.copy()
    rgba.putalpha(255)
    buf = io.BytesIO()
    rgba.save(buf, format='PNG')
    out['rgba'] = buf.getvalue()

    # Orientation 6 = "görüntülerken 90° saat yönünde çevir". Pikselleri ters yöne (90° saat tersi) çevirip etiketi
    # koyuyoruz; doğru okuyan sunucu orijinali görür.
    rotated = rgb.transpose(Image.Transpose.ROTATE_90)
    exif = Image.Exif()
    exif[0x0112] = 6
    buf = io.BytesIO()
    rotated.save(buf, format='PNG', exif=exif)
    out['exif'] = buf.getvalue()
    return out


VARIANT_CASES = [(c, v) for c in CASES[::7] for v in ('png', 'rgba', 'exif')]  # 3 görüntü × 3 biçim


@pytest.mark.parametrize('case, variant', VARIANT_CASES, ids=[f'{v}-{c[0]}' for c, v in VARIANT_CASES])
def test_non_jpeg_parity(server_url, case, variant):
    image_id, label, path, expected = case
    got = _post(server_url, _variants(path)[variant], 'x.png', 'image/png')
    _check(got, expected)
    w, h = Image.open(path).size
    assert got['image_size'] == {'width': w, 'height': h}  # EXIF düzeltmesi sonrası orijinal yön


def test_model_info_matches_frontend_mock(server_url):
    """/api/model sayıları dosyalardan okunuyor; frontend mock'undaki elle yazılmış kopya ile aynı olmalı."""
    got = httpx.get(f'{server_url}/api/model').json()
    mock = Path('frontend/src/api/modelInfo.ts').read_text(encoding='utf-8')
    for key, value in got['metrics']['external_test'].items():
        if key != 'set':
            assert f'{key}: {value},' in mock, key
    assert got['thresholds'] == {'screening_mel': 0.28, 'confidence': 0.85}
    assert [c['code'] for c in got['classes']] == T['labels']
