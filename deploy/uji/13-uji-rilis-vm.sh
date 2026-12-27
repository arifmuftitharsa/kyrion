#!/usr/bin/env bash
# Uji ulang rilis v1.0 di VM staging. Dijalankan seluruhnya sebagai root oleh deploy/uji/13-uji-rilis.ps1 (satu sudo).
# Skrip uji yang dipakai ulang diambil dari checkout v1.0 di VM, bukan dikirim dari laptop.
# Baris ##LAPTOP ...## meminta laptop menjalankan bagiannya; operator lalu mengetik "lanjut".
# Hasil dikirim di akhir sebagai tar gzip base64 di antara ##HASIL-AWAL## dan ##HASIL-AKHIR##.
# Tidak ada nilai rahasia yang dicetak.
set +x
set -u
set -o pipefail
export TZ=UTC
umask 022

TAG=v1.0
COMMIT_WAJIB=4481b18
ALAMAT_VM=192.168.56.101
IP_LAPTOP=192.168.56.1
REPO="/home/${SUDO_USER:-arif}/kyrion-v1"
KUNCI=/dev/shm/kyrion-age-uji13.key
PORT_KUNCI=18222
BACKUP_DIR=/srv/kyrion/backup
SECRETS_DIR=/srv/kyrion/secrets
MIN_DISK_BYTE=$((6 * 1024 * 1024 * 1024))
JEDA_SIMULASI=360
SIMULASI_SELESAI=''
# Hasil di disk (bukan tmpfs) supaya tidak hilang bila koneksi putus. Tidak memuat rahasia; cadangan terenkripsi age.
KERJA=$(mktemp -d /var/tmp/kyrion-uji-13.XXXXXX) || exit 1
HASIL="$KERJA/hasil"
ALAT="$KERJA/alat"
mkdir -p "$HASIL/cadangan" "$ALAT"

ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }

akhiri() {
  rm -f "$KUNCI"
  case "$0" in /dev/shm/*) rm -f "$0" ;; esac
  echo "[$(ts)] Kunci sementara ada di /dev/shm: $([ -e "$KUNCI" ] && echo ya || echo tidak)"
  echo "Salinan hasil di VM: $HASIL"
  echo '##HASIL-AWAL##'
  tar -C "$HASIL" -czf - . | base64
  echo '##HASIL-AKHIR##'
}
trap akhiri EXIT
trap 'exit 129' HUP INT TERM

# --- Alat bantu ---
PEMILIK=''
gitr() { sudo -u "$PEMILIK" -H sh -c 'umask 022; exec git "$@"' git -C "$REPO" "$@"; }
kc() {
  (cd "$REPO" && docker compose -p kyrion-vm --env-file /srv/kyrion/env/kyrion.env \
    -f compose.vm.yaml -f security/monitoring/compose.logging-journald.yaml "$@")
}
kq() { docker exec kyrion-vm-db-1 sh -c 'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"' _ "$1"; }
commit_vm() { gitr rev-parse HEAD 2>/dev/null || echo '(tidak diketahui)'; }
catat() { printf '%s\t%s\t%s\n' "$1" "$2" "$3" >> "$HASIL/ringkasan-vm.tsv"; }

kepala() { # BERKAS JUDUL PERINTAH
  printf '# Bukti: %s\n# Waktu UTC: %s\n# Commit di VM: %s\n# Perintah: %s\n\n' \
    "$2" "$(ts)" "$(commit_vm)" "$3" >> "$HASIL/$1"
}

# Menjalankan FUNGSI, menyimpan keluarannya apa adanya, dan mencatat LULUS atau GAGAL dari kode keluarnya.
jalankan() { # UJI BERKAS PERINTAH FUNGSI [argumen...]
  local uji=$1 berkas=$2 perintah=$3 rc
  shift 3
  kepala "$berkas" "$uji" "$perintah"
  "$@" 2>&1 | tee -a "$HASIL/$berkas"
  rc=${PIPESTATUS[0]}
  if [ "$rc" -eq 0 ]; then
    echo "[$(ts)] LULUS: $uji (commit VM $(commit_vm))" | tee -a "$HASIL/$berkas"
    catat "$uji" LULUS "$berkas"
  else
    echo "[$(ts)] GAGAL: $uji (kode $rc)" | tee -a "$HASIL/$berkas"
    catat "$uji" GAGAL "$berkas"
  fi
  return "$rc"
}

tunggu_laptop() { # [PERTANYAAN]
  local jawab pertanyaan=${1:-Sesudah laptop menulis SELESAI, ketik: lanjut (atau batal), lalu Enter:}
  while :; do
    echo "$pertanyaan"
    IFS= read -r jawab || return 1
    case "${jawab%$'\r'}" in lanjut) return 0 ;; batal) return 1 ;; esac
  done
}

minta_laptop() {
  echo "##LAPTOP $1##"
  tunggu_laptop
}

# --- B. Pemasangan ---
periksa_awal() {
  local jalur sisa perintah
  [ "$(id -u)" -eq 0 ] || { echo "harus root"; return 1; }
  grep -qF " $ALAMAT_VM/" <<< "$(ip -4 -o addr)" || { echo "mesin ini bukan $ALAMAT_VM"; return 1; }
  for perintah in docker age python3 curl git base64 tar iptables ufw systemd-run; do
    command -v "$perintah" >/dev/null 2>&1 || { echo "perintah $perintah tidak ada"; return 1; }
  done
  [ -d "$REPO/.git" ] || { echo "$REPO bukan repository"; return 1; }
  for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
  docker info >/dev/null 2>&1 || { echo "docker tidak siap"; return 1; }
  for jalur in "$REPO" /var/lib/docker; do
    sisa=$(df -B1 --output=avail "$jalur" | tail -n 1 | tr -d ' ')
    echo "sisa disk $jalur: $sisa byte"
    [ "$sisa" -ge "$MIN_DISK_BYTE" ] || { echo "sisa disk di bawah 6 GB"; return 1; }
  done
  # docker build butuh keduanya. Kode HTTP apa pun (termasuk 401) berarti terjangkau.
  local url kode
  for url in https://registry-1.docker.io/v2/ https://registry.npmjs.org/; do
    kode=$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$url") || { echo "$url tidak terjangkau"; return 1; }
    echo "$url terjangkau (HTTP $kode)"
  done
}

# Sesudah nginx dimulai ulang, tunggu halaman masuk menjawab 200 (paling lama 60 detik).
tunggu_https() {
  local kode=000 batas=$((SECONDS + 60))
  while [ "$SECONDS" -lt "$batas" ]; do
    kode=$(curl -k -s --max-time 5 --noproxy '*' -o /dev/null -w '%{http_code}' \
      --resolve "kyrion.test:443:$ALAMAT_VM" https://kyrion.test/masuk)
    [ "$kode" = 200 ] && break
    sleep 3
  done
  echo "https://kyrion.test/masuk: HTTP $kode"
  [ "$kode" = 200 ]
}

pasang() {
  local lama sudah
  echo "HEAD sebelum: $(commit_vm)"
  [ -z "$(gitr status --porcelain)" ] || { gitr status --short; echo "ada perubahan lokal"; return 1; }
  gitr fetch origin tag "$TAG" || return 1
  gitr checkout --detach "$TAG" || return 1
  case "$(commit_vm)" in "$COMMIT_WAJIB"*) ;; *) echo "HEAD bukan $COMMIT_WAJIB"; return 1 ;; esac
  [ -z "$(gitr status --porcelain)" ] || { gitr status --short; echo "ada perubahan lokal"; return 1; }
  echo "HEAD sesudah: $(commit_vm)"

  lama=$(docker inspect -f '{{.Image}}' kyrion-vm-app-1) || return 1
  # Tag yang sudah ada dipertahankan: pada jalan ulang, image yang berjalan bisa sudah image baru.
  if ! sudah=$(docker image inspect -f '{{.Id}}' kyrion-web:45eec74 2>/dev/null); then
    docker tag "$lama" kyrion-web:45eec74 || return 1
    sudah=$lama
  fi
  echo "image tag kyrion-web:45eec74: $sudah"
  echo "image yang sedang berjalan: $lama"

  docker build --target runtime -t kyrion-web:hardened "$REPO/apps/web" || return 1
  kc up -d --no-deps --force-recreate --wait --wait-timeout 180 app nginx || return 1
  # Nginx hanya mencari alamat app saat mulai, dan container app yang baru bisa beralamat lain (PB-01 P-3).
  kc restart nginx || return 1
  tunggu_https || return 1

  echo "image baru (kyrion-web:hardened): $(docker image inspect -f '{{.Id}}' kyrion-web:hardened)"
  echo "image container app: $(docker inspect -f '{{.Image}}' kyrion-vm-app-1)"
  docker inspect -f '{{.Name}} status={{.State.Status}} logging={{.HostConfig.LogConfig.Type}}' \
    kyrion-vm-app-1 kyrion-vm-nginx-1 kyrion-vm-db-1 || return 1
  docker ps --format '{{.Names}}  {{.Image}}  {{.Status}}'
  [ "$(docker inspect -f '{{.State.Health.Status}}' kyrion-vm-app-1)" = healthy ] || { echo "app tidak sehat"; return 1; }
  [ "$(docker inspect -f '{{.State.Status}}' kyrion-vm-nginx-1)" = running ] || { echo "nginx tidak berjalan"; return 1; }
  echo "node: $(docker exec kyrion-vm-app-1 node -v)"
  echo "llhttp undici: $(docker exec kyrion-vm-app-1 node -p 'process.versions.llhttp + " " + process.versions.undici')"
}

# Salinan alat uji dari checkout v1.0 ke folder kerja, supaya checkout tetap bersih.
siapkan_alat() {
  cp "$REPO"/deploy/backup/{backup.sh,restore-test.sh,kyrion-backup.service,kyrion-backup.timer,age-recipient.txt} \
    "$REPO"/deploy/uji/{03-backup-vm.sh,10-deteksi-simulasi-vm.sh} \
    "$REPO"/deploy/db/{uji-negatif-peran.sh,roles.sql} "$ALAT/"
}

# --- C dan E. Simulasi deteksi ---
simulasi() { # D-1|D-2|D-3 BERKAS
  local skenario=$1 berkas=$2 sisa
  if [ -n "$SIMULASI_SELESAI" ]; then
    sisa=$((JEDA_SIMULASI - (SECONDS - SIMULASI_SELESAI)))
    [ "$sisa" -le 0 ] || { echo "Jeda $sisa detik sebelum $skenario..."; sleep "$sisa"; }
  fi
  kepala "$berkas" "simulasi $skenario serangan" "10-deteksi-simulasi-vm.sh awal; simulasi.ps1 di laptop; pantau $skenario serangan"
  if ! bash "$ALAT/10-deteksi-simulasi-vm.sh" awal 2>&1 | tee -a "$HASIL/$berkas"; then
    echo "GAGAL: keadaan awal tidak terbaca; lalu lintas $skenario TIDAK dikirim" | tee -a "$HASIL/$berkas"
    catat "simulasi $skenario" GAGAL "$berkas"
    return 1
  fi
  if ! minta_laptop "SIM $skenario"; then
    echo "GAGAL: dibatalkan operator" | tee -a "$HASIL/$berkas"
    catat "simulasi $skenario" GAGAL "$berkas"
    return 1
  fi
  bash "$ALAT/10-deteksi-simulasi-vm.sh" pantau "$skenario" serangan 2>&1 | tee -a "$HASIL/$berkas"
  SIMULASI_SELESAI=$SECONDS
  if grep -q "$skenario pertama teramati firing" "$HASIL/$berkas"; then
    catat "simulasi $skenario" LULUS "$berkas"
  else
    echo "GAGAL: $skenario tidak teramati firing" | tee -a "$HASIL/$berkas"
    catat "simulasi $skenario" GAGAL "$berkas"
  fi
}

# Triase PB-01 bagian 2. Query string dibuang dari log supaya token tidak ikut tersimpan.
triase() {
  local log="$KERJA/nginx-d1.log"
  docker logs --since 15m kyrion-vm-nginx-1 2>/dev/null | sed -E 's/\?[^ "]*//g' > "$log" || return 1
  echo "-- sumber $IP_LAPTOP, 15 menit terakhir: jumlah per status, metode, jalur"
  awk -v ip="$IP_LAPTOP" '$1 == ip { print $9, substr($6, 2), $7 }' "$log" | sort | uniq -c
  echo "-- sign-in OTP: permintaan pertama dan terakhir (waktu, status)"
  awk -v ip="$IP_LAPTOP" '$1 == ip && $7 == "/api/auth/sign-in/email-otp" { print substr($4, 2), $9 }' "$log" \
    | sed -n '1p;$p'
  echo "-- sign-in OTP yang dijawab 2xx (semua alamat)"
  awk '$7 == "/api/auth/sign-in/email-otp" && $9 ~ /^2/ { print $1, substr($4, 2), $9 }' "$log"
  echo "-- alamat lain yang memanggil sign-in OTP"
  awk -v ip="$IP_LAPTOP" '$1 != ip && $7 == "/api/auth/sign-in/email-otp" { print $1 }' "$log" | sort | uniq -c
  echo "-- 2xx pada /admin dan /api/v1/ (selain vitals)"
  awk '$9 ~ /^2/ && $7 ~ /^\/(admin|api\/v1\/)/ && $7 != "/api/v1/vitals" { print $1, $9, $7 }' "$log" | sort | uniq -c
  echo "-- sesi yang dibuat 1 jam terakhir"
  kq "SELECT s.created_at, s.ip_address, u.role, s.user_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.created_at > now() - interval '1 hour' ORDER BY s.created_at" || return 1
  echo "-- log audit 1 jam terakhir"
  kq "SELECT created_at, action, object_type, object_id, actor_id FROM audit_logs WHERE created_at > now() - interval '1 hour' ORDER BY created_at"
}

SETUJU_P2=tidak
keputusan() { # BERKAS
  local berkas=$1 nama jawab
  echo "Keputusan PB-01 (Incident Commander). Tidak ada jawaban bawaan."
  for nama in DP-1 DP-2 DP-3 Severity; do
    jawab=''
    while [ -z "$jawab" ]; do
      echo "Ketik keputusan $nama, lalu Enter:"
      IFS= read -r jawab || return 1
      jawab=${jawab%$'\r'}
    done
    echo "[$(ts)] $nama: $jawab" | tee -a "$berkas"
  done
  while :; do
    echo "Jalankan P-2 (blok $IP_LAPTOP ke port 443 selama 120 detik)? Ketik ya atau tidak:"
    IFS= read -r jawab || return 1
    case "${jawab%$'\r'}" in ya | tidak) break ;; esac
  done
  SETUJU_P2=${jawab%$'\r'}
  echo "[$(ts)] Persetujuan P-2: $SETUJU_P2" | tee -a "$berkas"
}

aturan_blok() { # -I|-D
  local posisi=()
  [ "$1" = -I ] && posisi=(1)
  iptables "$1" DOCKER-USER "${posisi[@]}" -i enp0s8 -s "$IP_LAPTOP" -p tcp -m conntrack --ctorigdstport 443 -j DROP
}

sisa_blok() { iptables -S DOCKER-USER | grep -c -- "-s $IP_LAPTOP/32 .*--ctorigdstport 443 -j DROP"; }

penahanan_p2() {
  local mulai
  echo "[$(ts)] P-2 dipasang, dihapus otomatis sesudah 120 detik"
  aturan_blok -I || return 1
  systemd-run --on-active=120s --timer-property=AccuracySec=1s /usr/sbin/iptables -D DOCKER-USER \
    -i enp0s8 -s "$IP_LAPTOP" -p tcp -m conntrack --ctorigdstport 443 -j DROP \
    || { aturan_blok -D; echo "systemd-run gagal; aturan dicabut kembali"; return 1; }
  iptables -S DOCKER-USER
  minta_laptop P2 || echo "laptop dibatalkan operator"

  echo "== Penutupan, $(ts)"
  mulai=$SECONDS
  while [ "$(sisa_blok)" -ne 0 ] && [ $((SECONDS - mulai)) -lt 150 ]; do sleep 5; done
  echo "sisa aturan blok sementara: $(sisa_blok)"
  bash "$ALAT/10-deteksi-simulasi-vm.sh" awal
  echo "sign-in OTP 5 menit terakhir, per status:"
  docker logs --since 5m kyrion-vm-nginx-1 2>/dev/null \
    | awk '$7 == "/api/auth/sign-in/email-otp" { print $9 }' | sort | uniq -c
  docker ps --format '{{.Names}}  {{.Status}}'
  [ "$(sisa_blok)" -eq 0 ]
}

# --- D. Konfigurasi, rahasia, peran, cadangan, pemulihan ---
periksa_firewall() {
  local ufw_status rantai port
  ufw_status=$(ufw status verbose) || return 1
  rantai=$(iptables -S DOCKER-USER) || return 1
  port=$(docker ps --format '{{.Names}} | {{.Ports}}') || return 1
  printf '%s\n\n%s\n\n%s\n' "$ufw_status" "$rantai" "$port"
  grep -q '^Status: active' <<< "$ufw_status" || { echo "ufw tidak aktif"; return 1; }
  grep -qx -- '-A DOCKER-USER -i enp0s8 -j DROP' <<< "$rantai" || { echo "aturan DROP enp0s8 tidak ada"; return 1; }
  if grep -q -- '->' <<< "$(grep -E '^kyrion-vm-(app|db)-' <<< "$port")"; then
    echo "app atau db memublikasikan port"
    return 1
  fi
}

periksa_rahasia_runtime() {
  local berkas nama keluaran inspeksi rc gagal=0
  echo "## image app"
  docker inspect -f '{{.Image}}' kyrion-vm-app-1 || gagal=1
  echo "## nama variabel lingkungan app (tanpa nilai)"
  docker inspect -f '{{range .Config.Env}}{{index (split . "=") 0}}{{println}}{{end}}' kyrion-vm-app-1 | sort || gagal=1
  echo "## /run/secrets di dalam container"
  docker exec kyrion-vm-app-1 ls -l /run/secrets || gagal=1
  echo "## berkas rahasia di host"
  ls -ln "$SECRETS_DIR" || gagal=1
  echo "## nilai rahasia tampak di docker inspect?"
  inspeksi=$(docker inspect $(docker ps -aq --filter label=com.docker.compose.project=kyrion-vm)) || return 1
  for berkas in "$SECRETS_DIR"/*; do
    nama=${berkas##*/}
    if ! grep -q . "$berkas"; then
      echo "$nama: GAGAL diperiksa (kosong atau tidak terbaca)"
      gagal=1
    elif grep -qF -f <(grep . "$berkas") <<< "$inspeksi"; then
      echo "$nama: TERLIHAT"
      gagal=1
    else
      echo "$nama: tidak terlihat"
    fi
  done
  echo "## uji negatif entrypoint tanpa rahasia"
  keluaran=$(docker run --rm --network none kyrion-web:hardened 2>&1)
  rc=$?
  printf '%s\nexit=%s\n' "$keluaran" "$rc"
  { [ "$rc" -ne 0 ] && grep -q 'FATAL: rahasia' <<< "$keluaran"; } || gagal=1
  return "$gagal"
}

cadangan() {
  local terbaru
  bash "$ALAT/03-backup-vm.sh" pasang || return 1
  terbaru=$(ls -1t "$BACKUP_DIR"/kyrion-backup-*.tar.age | head -n 1)
  cp "$terbaru" "$terbaru.sha256" "$HASIL/cadangan/"
}

# Satu koneksi, satu kali terima: kunci datang lewat terusan port ssh -L langsung ke tmpfs.
terima_kunci() {
  python3 - "$KUNCI" "$PORT_KUNCI" <<'PY'
import os, socket, sys

server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(("127.0.0.1", int(sys.argv[2])))
server.listen(1)
server.settimeout(120)
print("##LAPTOP KUNCI##", flush=True)
koneksi, _ = server.accept()
koneksi.settimeout(30)
fd = os.open(sys.argv[1], os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, "wb") as berkas:
    while True:
        data = koneksi.recv(4096)
        if not data:
            break
        berkas.write(data)
PY
}

pemulihan() {
  local rc
  rm -f "$KUNCI"
  if ! terima_kunci || [ ! -s "$KUNCI" ]; then
    rm -f "$KUNCI"
    echo "kunci tidak diterima"
    return 1
  fi
  bash "$ALAT/03-backup-vm.sh" restore "$KUNCI"
  rc=$?
  rm -f "$KUNCI"
  echo "kunci sementara ada di /dev/shm: $([ -e "$KUNCI" ] && echo ya || echo tidak)"
  return "$rc"
}

# --- Urutan ---
PEMILIK=$(stat -c %U "$REPO") || PEMILIK=${SUDO_USER:-arif}

# Tes ketikan sebelum mengubah apa pun: membuktikan ketikan operator sampai ke VM lewat ssh -tt.
if ! tunggu_laptop "Tes ketikan: ketik lanjut (atau batal), lalu Enter:"; then
  echo "Tes ketikan dibatalkan atau tidak terbaca; belum ada yang diubah."
  echo '##PASANG-GAGAL##'
  exit 1
fi
echo "Ketikan diterima. Belum ada yang diubah."

pasang_semua() { periksa_awal && pasang && siapkan_alat; }
if ! jalankan "pemasangan v1.0" 01-pemasangan-v1.0.txt \
  "git fetch origin tag v1.0; git checkout --detach v1.0; docker build --target runtime; compose up -d --no-deps --force-recreate --wait app nginx" \
  pasang_semua; then
  echo '##PASANG-GAGAL##'
  exit 1
fi
echo "##COMMIT $(commit_vm)##"

if simulasi D-1 02-simulasi-D-1.txt; then
  jalankan "triase PB-01" 03-pb01-triase.txt "docker logs kyrion-vm-nginx-1; kueri sessions dan audit_logs (PB-01 bagian 2)" triase
  # Tidak lewat jalankan: SETUJU_P2 harus tetap ada di shell ini, sedangkan jalankan memakai pipa (subshell).
  kepala 03-pb01-keputusan.txt "keputusan PB-01" "diketik operator"
  if keputusan "$HASIL/03-pb01-keputusan.txt"; then
    catat "keputusan PB-01" SELESAI 03-pb01-keputusan.txt
  else
    catat "keputusan PB-01" GAGAL 03-pb01-keputusan.txt
  fi
  if [ "$SETUJU_P2" = ya ]; then
    jalankan "P-2 dan penutupan" 04-pb01-p2-penutupan.txt "iptables -I DOCKER-USER; systemd-run --on-active=120s iptables -D" penahanan_p2
  else
    catat "P-2 dan penutupan" "TIDAK DIJALANKAN" -
  fi
else
  catat "triase, keputusan, dan P-2" "TIDAK DIJALANKAN" -
fi

jalankan "firewall" 05-firewall.txt "ufw status verbose; iptables -S DOCKER-USER; docker ps" periksa_firewall
jalankan "rahasia" 06-rahasia.txt "docker inspect; docker exec ls /run/secrets; docker run tanpa rahasia" periksa_rahasia_runtime
jalankan "uji negatif peran DB" 07-peran-db.txt "bash deploy/db/uji-negatif-peran.sh" \
  env KELUARAN="$KERJA/peran.txt" bash "$ALAT/uji-negatif-peran.sh"
if jalankan "cadangan" 08-cadangan.txt "bash deploy/uji/03-backup-vm.sh pasang" cadangan; then
  jalankan "uji pemulihan" 10-pemulihan.txt "bash deploy/uji/03-backup-vm.sh restore <kunci di /dev/shm>" pemulihan
else
  catat "uji pemulihan" "TIDAK DIJALANKAN" -
fi
minta_laptop TLS || catat "TLS dan HSTS" GAGAL -

simulasi D-2 12-simulasi-D-2.txt
simulasi D-3 13-simulasi-D-3.txt

minta_laptop NMAP || catat "nmap dan gitleaks" GAGAL -
