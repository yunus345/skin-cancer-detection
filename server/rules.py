"""Karar, "emin değil", risk ve şablon özet kuralları (docs/api.md). Saf Python: torch yok, test etmesi kolay.

Frontend mock'u aynı kuralı frontend/src/api/rules.ts'de taşır. İkisinin aynı sonucu verdiği ortak vaka dosyasıyla
test edilir: tests/server/rule_cases.json. Sınırlar: tarama `P(mel) >= t`, emin değil `max < tau`.
"""
from __future__ import annotations

import math

from server.classes import LABELS, NAMES

KOTU = ('mel', 'bcc')
IYI = ('nv', 'bkl', 'df', 'vasc')
RISK_LABEL = {'dusuk': 'Düşük', 'orta': 'Orta', 'yuksek': 'Yüksek'}


def percent(p: float) -> str:
    """0.523 -> "%52". AŞAĞI yuvarlanır: eşikler tam yüzde olduğu için "ekranda >= %28" ile "p >= 0.28" aynı şeydir.
    En yakına yuvarlansaydı 0.27996 "%28" görünür ama eşik aşılmazdı. +1e-9: 0.29 * 100 = 28.999999999999996."""
    return f'%{math.floor(p * 100 + 1e-9)}'


def tr_lower(text: str) -> str:
    """Türkçe küçük harf: I -> ı, İ -> i (str.lower() İngilizce kuralı uygular)."""
    return text.replace('I', 'ı').replace('İ', 'i').lower()


def argmax(probs: dict[str, float]) -> str:
    """Eşitlikte sınıf sırasında ilk gelen (numpy argmax ve frontend ile aynı)."""
    best = LABELS[0]
    for code in LABELS[1:]:
        if probs[code] > probs[best]:
            best = code
    return best


def decide_mode(probs: dict[str, float], mode: str, screening_mel: float, confidence: float) -> dict:
    top = argmax(probs)
    uncertain = probs[top] < confidence

    # Tarama: melanom eşiği argmax'ı ezer. "Eşik aşıldı" yalnızca eşik kararı DEĞİŞTİRDİYSE (argmax zaten mel değilse).
    screened = mode == 'tarama' and probs['mel'] >= screening_mel and top != 'mel'
    decision = 'mel' if screened else top

    # Risk: yukarıdan aşağı ilk tutan kural.
    if decision in KOTU:
        risk, reason = 'yuksek', 'kotu_huylu_karar'
    elif decision == 'akiec':
        risk, reason = 'orta', 'oncul_karar'
    elif decision in IYI and uncertain:
        risk, reason = 'orta', 'iyi_huylu_emin_degil'
    else:
        risk, reason = 'dusuk', 'iyi_huylu_emin'

    top_text = f'{tr_lower(NAMES[top])} ({percent(probs[top])})'
    if screened:
        first = (f'Karar: melanom (tarama eşiği {percent(screening_mel)} aşıldı; melanom olasılığı '
                 f'{percent(probs["mel"])}). En olası sınıf {top_text}.')
    else:
        first = f'En olası sınıf {top_text}. Melanom olasılığı {percent(probs["mel"])}.'
    summary = f'{first} Risk: {RISK_LABEL[risk]}.' + (' Model emin değil; hekim incelemesi önerilir.' if uncertain else '')

    return {'decision': decision, 'decision_reason': 'tarama_esigi_asildi' if screened else 'argmax',
            'risk': risk, 'risk_reason': reason, 'summary': summary}


def analyze(probs: dict[str, float], screening_mel: float, confidence: float) -> dict:
    """/predict cevabının olasılıklardan türeyen kısmı: top3, most_likely, uncertain, iki modun kararı."""
    ordered = sorted(LABELS, key=lambda c: -probs[c])  # sorted kararlı: eşitlikte sınıf sırası korunur
    top = argmax(probs)
    return {
        'top3': [{'code': c, 'probability': probs[c]} for c in ordered[:3]],
        'most_likely': {'code': top, 'probability': probs[top]},
        'uncertain': probs[top] < confidence,
        'modes': {m: decide_mode(probs, m, screening_mel, confidence) for m in ('normal', 'tarama')},
    }
