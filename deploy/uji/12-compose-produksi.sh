#!/usr/bin/env bash
# Memeriksa gabungan compose.vm.yaml dan compose.prod.yaml tanpa menjalankan apa pun: berkasnya sah, dan indexer
# berjalan terus supaya versi yang baru disahkan terindeks tanpa perintah manual (F-44). Dijalankan di CI.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# Isi tiruan untuk setiap variabel wajib; yang diperiksa susunannya, bukan nilainya.
isian="$(mktemp)"
trap 'rm -f "$isian"' EXIT
grep -ohE '\$\{[A-Z_]+:\?' compose.vm.yaml compose.prod.yaml | sort -u | sed -E 's/^\$\{(.*):\?$/\1=\/tiruan/' > "$isian"

docker compose --env-file "$isian" -f compose.vm.yaml -f compose.prod.yaml config --format json | python3 -c '
import json, sys
layanan = json.load(sys.stdin)["services"]
indexer = layanan.get("indexer", {})  # layanan ber-profile tidak muncul di sini
harap = {"command": ["kyrion_indexer", "polling"], "restart": "unless-stopped"}
beda = {k: indexer.get(k) for k in harap if indexer.get(k) != harap[k]}
print("indexer produksi:", "sesuai" if not beda else f"beda {beda}, harus {harap}")
sys.exit(bool(beda))'
