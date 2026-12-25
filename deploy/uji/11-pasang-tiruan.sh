#!/usr/bin/env bash
# Menguji urutan dan kegagalan deploy/pasang.sh tanpa server: sudo, docker, git, curl, dan sleep diganti tiruan yang
# hanya mencatat pemanggilannya. Dijalankan di CI.
set -u
AKAR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
KERJA="$(mktemp -d)"
trap 'rm -rf "$KERJA"' EXIT
mkdir "$KERJA/bin"
cat > "$KERJA/bin/tiruan" <<'TIRUAN'
#!/usr/bin/env bash
nama=$(basename "$0")
[ "$nama" = sudo ] && exec "$@"
[ "$nama" = sleep ] && exit 0
echo "$nama $*" >> "$CATATAN"
gagal() { [ "${GAGAL:-}" = "$1" ] && echo "tiruan: $1 gagal" >&2; }
case "$nama $*" in
  "git rev-parse"*) echo 1111111111111111111111111111111111111111 ;;
  "systemctl start"*) ! gagal cadangan ;;
  *"docker build"*) ! gagal image ;;
  *"compose"*"run --rm -T tools"*) ! gagal migrasi ;;
  *"compose"*"ps -q indexer") echo indexer ;;
  *"compose"*"ps -q"*) printf 'app\nai\n' ;;
  "docker inspect"*" indexer") if gagal indexer; then echo 'restarting 3'; else echo 'running 0'; fi ;;
  "docker inspect"*" ai") if gagal sehat; then echo starting; else echo healthy; fi ;;
  "docker inspect"*) echo healthy ;;
  "curl"*check-runs*) ai='"success"'
    gagal ci && ai=null # masih berjalan
    echo "{\"check_runs\": [{\"name\": \"web\", \"conclusion\": \"success\"}, {\"name\": \"integrasi\", \"conclusion\": \"success\"},
      {\"name\": \"ai\", \"conclusion\": $ai}, {\"name\": \"Dependabot\", \"conclusion\": \"failure\"}]}" ;;
  "curl"*/masuk) if gagal asap; then printf 502; else printf 200; fi ;;
  "curl"*/api/v1/regulations) printf 401 ;;
  "curl"*) printf 307 ;;
esac
TIRUAN
chmod +x "$KERJA/bin/tiruan"
for p in sudo sleep git systemctl docker curl; do ln -s tiruan "$KERJA/bin/$p"; done

lulus=0 salah=0
# jalankan <langkah yang gagal, atau kosong> <kode keluar yang diharapkan>
jalankan() {
  export CATATAN="$KERJA/catatan" GAGAL="$1"
  : > "$CATATAN"
  (cd "$AKAR" && PATH="$KERJA/bin:$PATH" bash deploy/pasang.sh v1.0) > "$KERJA/keluaran" 2>&1
  local kode=$?
  if [ "$kode" -eq "$2" ]; then lulus=$((lulus + 1)); else salah=$((salah + 1)); echo "SALAH [${1:-berhasil}]: kode $kode, harus $2"; cat "$KERJA/keluaran"; fi
}
# ada|tidak <pola> <keterangan>: pola di catatan pemanggilan
ada() { if grep -qE -- "$1" "$CATATAN"; then lulus=$((lulus + 1)); else salah=$((salah + 1)); echo "SALAH: $2"; fi; }
tidak() { if grep -qE -- "$1" "$CATATAN"; then salah=$((salah + 1)); echo "SALAH: $2"; else lulus=$((lulus + 1)); fi; }
urut() { # setiap pola harus muncul sesudah pola sebelumnya
  local n=0 b p
  for p in "$@"; do
    b=$(tail -n +"$((n + 1))" "$CATATAN" | grep -nE -m1 -- "$p" | cut -d: -f1)
    [ -n "$b" ] || { salah=$((salah + 1)); echo "SALAH: urutan putus di '$p'"; return; }
    n=$((n + b))
  done
  lulus=$((lulus + 1))
}
LAYANAN='compose .*up -d --force-recreate app ai indexer'

jalankan '' 0
urut 'check-runs' 'systemctl start kyrion-backup' 'git checkout' 'docker tag kyrion-web:hardened kyrion-web:sebelumnya' \
  'docker build .*kyrion-web:baru' 'docker build .*kyrion-web:tools' 'docker build .*kyrion-ai:baru' 'run --rm -T tools' \
  'docker tag kyrion-web:baru kyrion-web:hardened' "$LAYANAN" 'restart nginx' '/masuk$' '/api/v1/regulations$'
tidak 'kyrion-web:sebelumnya kyrion-web:hardened' 'image lama dipasang padahal berhasil'

jalankan ci 1
tidak 'systemctl start|docker build|run --rm|up -d' 'tetap jalan padahal CI belum lulus'
jalankan cadangan 1
tidak "docker build|run --rm|$LAYANAN" 'tetap jalan padahal cadangan gagal'
jalankan image 1
tidak "run --rm|$LAYANAN" 'tetap jalan padahal image gagal dibangun'
jalankan migrasi 1
tidak "$LAYANAN" 'layanan diganti padahal migrasi gagal'
jalankan sehat 1
urut "$LAYANAN" 'docker tag kyrion-ai:sebelumnya kyrion-ai:hardened' "$LAYANAN"
jalankan indexer 1
urut "$LAYANAN" 'docker tag kyrion-ai:sebelumnya kyrion-ai:hardened' "$LAYANAN"
jalankan asap 1
urut 'docker tag kyrion-web:baru kyrion-web:hardened' "$LAYANAN" 'docker tag kyrion-web:sebelumnya kyrion-web:hardened' \
  'docker tag kyrion-ai:sebelumnya kyrion-ai:hardened' "$LAYANAN" 'restart nginx'

(cd "$AKAR" && PATH="$KERJA/bin:$PATH" bash deploy/pasang.sh) > /dev/null 2>&1 && { salah=$((salah + 1)); echo 'SALAH: tanpa versi seharusnya ditolak'; } || lulus=$((lulus + 1))

echo "pasang.sh: lulus $lulus, salah $salah"
[ "$salah" -eq 0 ]
