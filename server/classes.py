"""Sınıf tablosu: backend'de tek yer (docs/api.md "Sınıflar"). GET /model ile frontend'e verilir.

Sıra modelin çıktı sırasıdır (config.json 'labels'); eşitlikte argmax bu sıradaki ilk sınıfı seçer.
"""

CLASSES = [
    {'code': 'akiec', 'name': 'Aktinik keratoz / Bowen', 'type': 'oncul'},
    {'code': 'bcc', 'name': 'Bazal hücreli karsinom', 'type': 'kotu'},
    {'code': 'bkl', 'name': 'Benign keratoz', 'type': 'iyi'},
    {'code': 'df', 'name': 'Dermatofibrom', 'type': 'iyi'},
    {'code': 'mel', 'name': 'Melanom', 'type': 'kotu'},
    {'code': 'nv', 'name': 'Melanositik nevüs', 'type': 'iyi'},
    {'code': 'vasc', 'name': 'Vasküler lezyon', 'type': 'iyi'},
]

LABELS = [c['code'] for c in CLASSES]
NAMES = {c['code']: c['name'] for c in CLASSES}
