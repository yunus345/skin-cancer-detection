#!/usr/bin/env bash
# Uçtan uca tarayıcı testlerinin hepsi: her senaryo kendi sunucusunu kendi portunda açar, bitince PID ile kapatır.
# Önce: cd frontend && npm run build
# Çalıştırma (repo kökünde): bash tests/e2e/run.sh [ekran-görüntüsü-klasörü]
set -u
OUT="${1:-$(mktemp -d)}"
PY=.venv/bin/python
FAILED=0

# $1 port, $2 beklenen /api/health kodu (200 hazır, 503 yükleniyor/yüklenemedi)
wait_health() {
  for _ in $(seq 1 120); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' "localhost:$1/api/health")" = "$2" ] && return 0
    sleep 0.5
  done
  echo "sunucu :$1 beklenen $2 durumuna gelmedi"; return 1
}

# $1 senaryo, $2 port, $3 beklenen health, sonrası: sunucu ortam değişkenleri
run() {
  local scenario=$1 port=$2 expect=$3; shift 3
  # LLM anahtarları sunucuya geçmez: e2e kotadan yemesin, sonuç kabuktaki anahtara göre değişmesin (asistan kapalı).
  env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY "$@" $PY -m server --port "$port" > "$OUT/server_$scenario.log" 2>&1 &
  local pid=$!
  if wait_health "$port" "$expect"; then
    node tests/e2e/web.mjs "$scenario" "http://127.0.0.1:$port" "$OUT" || FAILED=1
  else
    FAILED=1
  fi
  kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null  # port boşalmadan sonraki senaryoya geçme
}

run analiz 8101 200
run spa    8102 200
run 429    8103 200 DERMA_RATE_LIMIT=2
run 503    8104 503 DERMA_MODEL_DIR=/yok
run acilis 8105 503   # 503 görünür görünmez (model daha yüklenirken) tarayıcı açılır
run ornek  8106 200 DERMA_RATE_LIMIT=20  # 4 örnek + 3 kayıt = 7 analiz (varsayılan sınır dakikada 10)

echo "ekran görüntüleri ve sunucu logları: $OUT"
[ "$FAILED" = 0 ] && echo "HEPSİ GEÇTİ" || { echo "BAŞARISIZ senaryo var"; exit 1; }
