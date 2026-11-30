"""Web uygulamasının backend'i (FastAPI). Sözleşme: docs/api.md."""
import os

# albumentations import edilince internetten sürüm sorgular. Sunucu dışarıya istek atmamalı (gizlilik, çevrimdışı
# çalışma); bu değişken sorguyu kapatır. Ön işleme koduna (src/training) dokunmadan, import'tan önce ayarlanır.
os.environ.setdefault('NO_ALBUMENTATIONS_UPDATE', '1')
