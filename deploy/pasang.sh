#!/usr/bin/env bash
# Memasang satu rilis di server produksi: cadangan, image, migrasi, layanan, lalu uji asap. Kalau uji asapnya gagal,
# image sebelumnya dipasang lagi. Dijalankan di server, dari root repository:
#   bash deploy/pasang.sh v1.0
set -Eeuo pipefail

SITUS=kyrion.app
REPO=arifmuftitharsa/kyrion
KEADAAN='Layanan yang berjalan belum diubah.'
trap 'echo "== BERHENTI. $KEADAAN" >&2' ERR

kc() { sudo docker compose --env-file /srv/kyrion/env/kyrion.env -f compose.vm.yaml -f compose.prod.yaml "$@"; }

periksa_ci() { # menolak commit yang ketiga job CI-nya (.github/workflows/ci.yml) belum lulus
  curl -fsS "https://api.github.com/repos/$REPO/commits/$1/check-runs?per_page=100" | python3 -c '
import json, sys
hasil = {u["name"]: u["conclusion"] for u in json.load(sys.stdin)["check_runs"]}
wajib = {job: hasil.get(job) or "belum selesai" for job in ("web", "integrasi", "ai")}
print(*(f"{job}: {h}" for job, h in wajib.items()), sep=", ")
sys.exit(set(wajib.values()) != {"success"})'
}

pakai() { # image bertag $1 menjadi image yang dijalankan compose; selalu dibuat ulang agar hitungan mulainya dari nol
  sudo docker tag "kyrion-web:$1" kyrion-web:hardened && sudo docker tag "kyrion-ai:$1" kyrion-ai:hardened &&
    kc up -d --force-recreate app ai indexer && kc restart nginx
}

cek() { # cek <jalur> <kode HTTP yang benar>, lewat Nginx di server ini
  local hasil
  hasil=$(curl -s -o /dev/null -m 10 -w '%{http_code}' --resolve "$SITUS:443:127.0.0.1" "https://$SITUS$1") || true
  echo "$1 $hasil, seharusnya $2"
  [ "$hasil" = "$2" ]
}

cek_indexer() { # tanpa pemeriksaan kesehatan, jadi yang dilihat: masih berjalan dan belum pernah mati
  local keadaan
  keadaan=$(sudo docker inspect -f '{{.State.Status}} {{.RestartCount}}' "$(kc ps -q indexer)") || true
  echo "indexer $keadaan, seharusnya running 0"
  [ "$keadaan" = 'running 0' ]
}

uji_asap() { # menunggu paling lama tiga menit sampai app dan ai sehat, lalu memeriksa indexer dan tiga alamat
  local id sehat
  for _ in $(seq 36); do
    sehat=0
    for id in $(kc ps -q app ai); do
      [ "$(sudo docker inspect -f '{{.State.Health.Status}}' "$id")" != healthy ] || sehat=$((sehat + 1))
    done
    [ "$sehat" -lt 2 ] || break
    sleep 5
  done
  echo "$sehat dari 2 layanan sehat"
  [ "$sehat" -eq 2 ] && cek_indexer && cek /masuk 200 && cek / 307 && cek /api/v1/regulations 401
}

utama() {
  local versi=${1:?pakai: bash deploy/pasang.sh <tag atau commit>} commit
  git fetch -q --tags origin
  commit=$(git rev-parse "$versi^{commit}")

  echo "== 1/6 CI untuk $versi ($commit)"
  periksa_ci "$commit"
  echo '== 2/6 Cadangan'
  sudo systemctl start kyrion-backup.service
  echo '== 3/6 Image, beberapa menit'
  git checkout -q --detach "$commit"
  sudo docker tag kyrion-web:hardened kyrion-web:sebelumnya
  sudo docker tag kyrion-ai:hardened kyrion-ai:sebelumnya
  sudo docker build -q --target runtime -t kyrion-web:baru apps/web
  sudo docker build -q --target tools -t kyrion-web:tools apps/web
  sudo docker build -q --target runtime -t kyrion-ai:baru services/ai
  echo '== 4/6 Migrasi basis data'
  kc run --rm -T tools < /dev/null
  echo '== 5/6 Layanan'
  KEADAAN='Layanan sudah diganti sebagian. Jalankan lagi perintah ini.'
  if pakai baru && echo '== 6/6 Uji asap' && uji_asap; then
    echo "== SELESAI: $versi berjalan di https://$SITUS"
  else
    echo '== GAGAL. Memasang lagi image sebelumnya; migrasi basis data tidak ikut mundur'
    pakai sebelumnya && uji_asap || true
    exit 1
  fi
}

utama "$@"; exit
