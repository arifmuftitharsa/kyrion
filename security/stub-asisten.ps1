<#
.SYNOPSIS
  Stub services/ai untuk uji akses: menjawab TOLAK tetap dan menghitung permintaan.

.DESCRIPTION
  .\stub-asisten.ps1            # http://127.0.0.1:8765, hentikan dengan Ctrl+C
  POST /v1/tanya -> jawaban tetap (tidak ada model, tidak ada panggilan keluar); GET /hitung -> {"jumlah":n}.
  Header Authorization dan badan permintaan tidak dibaca dan tidak dicetak.
#>
param([int]$Port = 8765)

Set-StrictMode -Version 1
$ErrorActionPreference = 'Stop'

# Harus lolos skemaResponsTanya (apps/web/lib/asisten/kontrak.ts).
$JawabanTolak = '{"status":"TOLAK","jawaban":"Jawaban stub uji akses.","pilihan":[],"tanggal_pilihan":[],"tanggal_acuan":null,"sitasi":[],"alasan":"di_luar_cakupan","regulasi_belum_tersedia":[],"meta":{"model":"stub","panggilan_model":0,"durasi_ms":0}}'

$jumlah = 0
$pendengar = New-Object System.Net.HttpListener
$pendengar.Prefixes.Add("http://127.0.0.1:$Port/")
$pendengar.Start()
Write-Host "Stub asisten aktif di 127.0.0.1:$Port"
try {
  while ($true) {
    $tugas = $pendengar.GetContextAsync()
    while (-not $tugas.Wait(500)) { }   # menunggu berkala agar Ctrl+C tetap bekerja
    $konteks = $tugas.Result
    $metode = $konteks.Request.HttpMethod
    $jalur = $konteks.Request.Url.AbsolutePath
    $status = 200
    $badan = '{}'
    if ($metode -eq 'POST' -and $jalur -eq '/v1/tanya') { $jumlah++; $badan = $JawabanTolak }
    elseif ($metode -eq 'GET' -and $jalur -eq '/hitung') { $badan = '{"jumlah":' + $jumlah + '}' }
    else { $status = 404 }

    $byte = [Text.Encoding]::UTF8.GetBytes($badan)
    $konteks.Response.StatusCode = $status
    $konteks.Response.ContentType = 'application/json'
    $konteks.Response.ContentLength64 = $byte.Length
    $konteks.Response.OutputStream.Write($byte, 0, $byte.Length)
    $konteks.Response.Close()
    Write-Host "$metode $jalur -> $status (jumlah tanya: $jumlah)"
  }
}
finally {
  $pendengar.Stop()
}
