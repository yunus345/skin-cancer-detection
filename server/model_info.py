"""GET /api/model cevabı. Sayılar elle yazılmaz: config.json ve baselines/final_v1/ altındaki tek dış test ölçümünden
okunur (docs/api.md "GET /model"). Böylece model değişince Ayarlar > Model hakkında kartı kendiliğinden güncellenir.
"""
from __future__ import annotations

import json
from pathlib import Path

from server.classes import CLASSES

HUGGINGFACE = 'https://huggingface.co/emreozkn/skin-lesion-convnext-v1'
# Dış test: ISIC 2018 Task 3 test seti ("ikinci bakış"; eğitim ve model seçiminde hiç kullanılmadı).
EXTERNAL_DIR = 'external_isic2018_test_ikinci_bakis'


def _r(x: float) -> float:
    return round(float(x), 3)  # ekranda 3 basamak yeter; ham değer dosyada duruyor


def build_model_info(config: dict, baselines_dir: str | Path) -> dict:
    base = Path(baselines_dir) / EXTERNAL_DIR
    t = config['operating_points']['tarama']
    normal = json.loads((base / 'test_metrics_normal.json').read_text())
    # Tarama ölçümünün dosya adı eşiği taşıyor; eşik değişip ölçüm yenilenmediyse dosya bulunamaz (sessiz eski sayı yok).
    tarama = json.loads((base / f'test_metrics_tarama_{t["class"]}_esik_{t["threshold"]}.json').read_text())
    mel = t['class']
    n_external = config['metrics']['external_test']['n']
    gradcam_member = config['gradcam']['member']
    seed = gradcam_member.removeprefix('seed')

    return {
        'name': config['name'],
        'version': config['version'],
        'description': (f'{len(config["members"])} × ConvNeXt-Tiny · ImageNet-22k ön eğitim · '
                        f'{config["image_size"]} px · HAM10000, {len(config["labels"])} sınıf'),
        'huggingface': HUGGINGFACE,
        'thresholds': {'screening_mel': t['threshold'], 'confidence': config['uncertainty']['threshold']},
        'gradcam_note': (f'Grad-CAM yalnızca seed {seed} modelinden üretilir; '
                         'olasılıklar iki modelin ortalamasıdır.'),
        'classes': CLASSES,
        'metrics': {
            'external_test': {
                'set': f'ISIC 2018, {n_external} görüntü, eğitimde kullanılmadı',
                'macro_f1': _r(normal['overall']['macro_f1']),
                'balanced_accuracy': _r(normal['overall']['balanced_accuracy']),
                'macro_auc': _r(normal['auc']['macro_auc']),
                'mel_recall_normal': _r(normal['per_class'][mel]['recall']),
                'mel_recall_screening': _r(tarama['per_class'][mel]['recall']),
                'mel_precision_screening': _r(tarama['per_class'][mel]['precision']),
            }
        },
    }
