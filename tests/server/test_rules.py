"""server/rules.py'yi ortak vaka dosyasıyla test eder (aynı dosya frontend/src/api/rules.test.ts'de de kullanılır)."""
import json
from pathlib import Path

import pytest

from server.rules import analyze, percent

FIXTURE = json.loads((Path(__file__).parent / 'rule_cases.json').read_text(encoding='utf-8'))
T = FIXTURE['thresholds']
CONFIG = Path('models/final_v1/config.json')


@pytest.mark.parametrize('p, expected', FIXTURE['percent_cases'])
def test_percent(p, expected):
    assert percent(p) == expected


@pytest.mark.parametrize('case', FIXTURE['cases'], ids=[c['name'] for c in FIXTURE['cases']])
def test_case(case):
    got = analyze(case['probabilities'], T['screening_mel'], T['confidence'])
    assert got['most_likely']['code'] == case['most_likely']
    assert [x['code'] for x in got['top3']] == case['top3']
    assert got['uncertain'] == case['uncertain']
    assert got['modes'] == case['modes']


def test_thresholds_are_whole_percents():
    """Aşağı yuvarlama kuralı ancak eşikler tam yüzdeyse karar ile ekranı tutarlı tutar."""
    for t in T.values():
        assert percent(t) == f'%{round(t * 100)}'


@pytest.mark.skipif(not CONFIG.exists(), reason='model paketi yok (git dışı)')
def test_fixture_thresholds_match_model_config():
    config = json.loads(CONFIG.read_text())
    assert config['operating_points']['tarama']['threshold'] == T['screening_mel']
    assert config['uncertainty']['threshold'] == T['confidence']
