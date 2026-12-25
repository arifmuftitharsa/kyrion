#!/usr/bin/env bash
# Memeriksa gabungan compose.vm.yaml dan compose.prod.yaml tanpa menjalankan apa pun: berkasnya sah, indexer berjalan
# terus supaya versi yang baru disahkan terindeks tanpa perintah manual (F-44), dan log yang bisa ditulis dari
# internet tanpa login punya batas ukuran. Dijalankan di CI.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# Isi tiruan untuk setiap variabel wajib; yang diperiksa susunannya, bukan nilainya.
isian="$(mktemp)"
trap 'rm -f "$isian"' EXIT
grep -ohE '\$\{[A-Z_]+:\?' compose.vm.yaml compose.prod.yaml | sort -u | sed -E 's/^\$\{(.*):\?$/\1=\/tiruan/' > "$isian"

docker compose --env-file "$isian" -f compose.vm.yaml -f compose.prod.yaml config --format json | python3 -c '
import json, sys
layanan = json.load(sys.stdin)["services"]  # layanan ber-profile tidak muncul di sini
log = {"logging": {"driver": "json-file", "options": {"max-size": "20m", "max-file": "5"}}}
harap = {"indexer": {"command": ["kyrion_indexer", "polling"], "restart": "unless-stopped"}, "app": log, "nginx": log}
salah = 0
for nama, isi in harap.items():
    beda = {k: layanan.get(nama, {}).get(k) for k in isi if layanan.get(nama, {}).get(k) != isi[k]}
    salah += bool(beda)
    print(f"{nama} produksi:", f"beda {beda}, harus {isi}" if beda else "sesuai")
sys.exit(bool(salah))'
