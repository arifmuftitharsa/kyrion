# Uji ulang rilis v1.0 di VM staging milik sendiri. PowerShell 5.1:
#   .\deploy\uji\13-uji-rilis.ps1 -KunciPrivat C:\jalur\age-kunci-privat.txt -TujuanOffsite D:\kyrion-backup-offsite
# Satu scp (skrip VM) dan satu "ssh -tt" untuk semua pekerjaan VM. Kata sandi sudo diketik sekali.
# Tiap kali laptop menulis SELESAI, ketik "lanjut" lalu Enter di jendela yang sama.
# Kunci privat age dikirim lewat terusan port ssh (-L) langsung ke /dev/shm VM, hanya saat uji pemulihan.
# Hasil: security\bukti\v1.0-rilis\. ETIKA: sasaran terkunci ke 192.168.56.101 dan kyrion.test.
param(
  [Parameter(Mandatory = $true)][string]$KunciPrivat,
  [Parameter(Mandatory = $true)][string]$TujuanOffsite
)
$ErrorActionPreference = 'Stop'

$akar      = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$bukti     = Join-Path $akar 'security\bukti\v1.0-rilis'
$namaVm    = 'kyrion-staging'
$snapshot  = 'pra-v1.0-rilis'
$commitRil = '4481b18'
$portKunci = 18222
$skripVm   = '13-uji-rilis-vm.sh'
$perintah  = '.\deploy\uji\13-uji-rilis.ps1'
$utf8      = New-Object System.Text.UTF8Encoding($false)
$hasilLaptop = New-Object System.Collections.ArrayList
$commitVm  = '(belum diketahui)'

. (Join-Path $akar 'security\detection\simulasi.ps1')
$alamat = '192.168.56.101'
$namaHost = 'kyrion.test'
Assert-TargetSimulasi $alamat $namaHost

# Sama dengan Test-DalamRepo di deploy\backup\offsite.ps1 (skrip itu tidak dapat di-dot-source tanpa berjalan).
function Test-DalamRepo([string]$Jalur, [string]$Akar) {
  $j = [System.IO.Path]::GetFullPath($Jalur).TrimEnd('\') + '\'
  $a = [System.IO.Path]::GetFullPath($Akar).TrimEnd('\') + '\'
  return $j.StartsWith($a, [System.StringComparison]::OrdinalIgnoreCase)
}

function Add-Hasil([string]$Uji, [string]$Hasil, [string]$Berkas) {
  [void]$hasilLaptop.Add([pscustomobject]@{ Uji = $Uji; Hasil = $Hasil; Berkas = $Berkas })
}

function Save-Bukti([string]$Nama, [string]$Judul, [string]$Cmd, [string[]]$Isi) {
  $kepala = @("# Bukti: $Judul", "# Waktu UTC: $(Get-WaktuUtc)", "# Commit di VM: $script:commitVm", "# Perintah: $Cmd", '')
  [System.IO.File]::WriteAllText((Join-Path $bukti $Nama), ((@($kepala) + @($Isi)) -join "`n") + "`n", $utf8)
}

function Get-StatusVm {
  $info = & $vbox showvminfo $namaVm --machinereadable
  if ($LASTEXITCODE -ne 0) { throw 'VBoxManage showvminfo gagal' }
  (($info | Where-Object { $_ -like 'VMState=*' }) -split '"')[1]
}

function Test-Port([int]$Port) {
  $klien = New-Object System.Net.Sockets.TcpClient
  try { return $klien.ConnectAsync($alamat, $Port).Wait(1000) -and $klien.Connected }
  catch [System.AggregateException] { return $false }
  finally { $klien.Close() }
}

# --- Bagian laptop yang diminta VM lewat baris ##LAPTOP ...## ---
function Invoke-BagianSimulasi([string]$Skenario) {
  $nama = @{ 'D-1' = '02'; 'D-2' = '12'; 'D-3' = '13' }[$Skenario] + "-laptop-$Skenario.txt"
  $baris = @(Invoke-SimulasiLaluLintas -Skenario $Skenario -Mode serangan | ForEach-Object { Write-Host $_; $_ })
  Save-Bukti $nama "lalu lintas $Skenario serangan dari laptop" "Invoke-SimulasiLaluLintas -Skenario $Skenario -Mode serangan" $baris
  # Status di luar daftar (termasuk 5xx) berarti jawaban tak terduga. D-3 tidak mengirim HTTP.
  $sah = @{ 'D-1' = '400', '429'; 'D-2' = '401', '429' }[$Skenario]
  $takSah = @($baris | Where-Object { $sah -and $_ -match '-> HTTP (\d{3})' -and $Matches[1] -notin $sah })
  $hasil = if ($baris -match 'BELUM TERBUKTI' -or $takSah.Count) { 'GAGAL' } else { 'SELESAI' }
  Add-Hasil "lalu lintas $Skenario" $hasil $nama
}

function Invoke-BagianP2 {
  $baris = @()
  $terblokir = $false
  $pulih = $false
  $batas = (Get-Date).AddSeconds(200)
  while (-not $pulih -and (Get-Date) -lt $batas) {
    $kode = & curl.exe -s --max-time 5 --noproxy '*' -o NUL -w '%{http_code}' --resolve "${namaHost}:443:$alamat" `
      --cacert $SimulasiCa --ssl-no-revoke "https://$namaHost/masuk"
    $baris += "$(Get-WaktuUtc) HTTPS 443: $kode"
    Write-Host $baris[-1]
    if ($kode -eq '000') { $terblokir = $true } elseif ($terblokir -and $kode -eq '200') { $pulih = $true }
    if (-not $pulih) { Start-Sleep -Seconds 2 }
  }
  Save-Bukti '04-laptop-p2.txt' 'status HTTPS selama P-2 (000 = terblokir)' "curl.exe https://$namaHost/masuk tiap ~7 detik" $baris
  $hasil = if ($terblokir -and $pulih) { 'LULUS' } else { 'GAGAL' }
  Add-Hasil 'P-2 terblokir lalu pulih (laptop)' $hasil '04-laptop-p2.txt'
}

# Isi kunci tidak dicetak dan tidak disimpan: dibaca sebagai byte lalu langsung ditulis ke soket lokal.
function Send-Kunci {
  $klien = New-Object System.Net.Sockets.TcpClient
  try {
    $klien.Connect('127.0.0.1', $portKunci)
    $byte = [System.IO.File]::ReadAllBytes($kunciPenuh)
    $klien.GetStream().Write($byte, 0, $byte.Length)
    $klien.GetStream().Flush()
  } finally {
    $klien.Close()
  }
}

function Invoke-Program([string]$Program, [string[]]$Argumen, [string]$Masukan) {
  $ErrorActionPreference = 'Continue'
  if ($Masukan) { @($Masukan | & $Program @Argumen 2>&1 | ForEach-Object { "$_" }) }
  else { @(& $Program @Argumen 2>&1 | ForEach-Object { "$_" }) }
}

function Invoke-BagianTls {
  $baris = @()
  $lulus = @{}
  foreach ($versi in 'tls1_3', 'tls1_2', 'tls1_1', 'tls1') {
    $arg = @('s_client', '-connect', "${alamat}:443", '-servername', $namaHost, '-CAfile', $SimulasiCa,
      '-verify_return_error', '-verify_hostname', $namaHost, "-$versi", '-brief')
    $lama = $versi -in 'tls1_1', 'tls1'
    if ($lama) { $arg += @('-cipher', 'DEFAULT:@SECLEVEL=0') }
    $keluaran = Invoke-Program 'openssl' $arg 'Q'
    $baris += @("## openssl $($arg -join ' ')") + $keluaran + ''
    $teks = $keluaran -join "`n"
    # TLS lama harus ditolak OLEH SERVER (alert), bukan gagal di sisi klien.
    $lulus[$versi] = if ($lama) { $teks -match 'alert protocol version' }
      else { $teks -match 'CONNECTION ESTABLISHED' -and $teks -match 'Verification: OK' }
  }
  $https = Invoke-Program 'curl.exe' @('-sS', '-I', '--max-time', '20', '--noproxy', '*', '--resolve',
    "${namaHost}:443:$alamat", '--cacert', $SimulasiCa, '--ssl-no-revoke', "https://$namaHost/masuk")
  $http = Invoke-Program 'curl.exe' @('-sS', '-I', '--max-time', '20', '--noproxy', '*', '--resolve',
    "${namaHost}:80:$alamat", "http://$namaHost/masuk")
  $baris += @("## curl.exe -I https://$namaHost/masuk") + $https + @("## curl.exe -I http://$namaHost/masuk") + $http
  $lulus['HSTS'] = [bool]($https -match '^Strict-Transport-Security:')
  $lulus['pengalihan HTTP'] = ($http -join "`n") -match ' 301 ' -and ($http -join "`n") -match "Location: https://$namaHost/"
  $ringkas = foreach ($k in $lulus.Keys | Sort-Object) { "$k = $(if ($lulus[$k]) { 'LULUS' } else { 'GAGAL' })" }
  $baris += @('', '## ringkasan') + $ringkas
  $baris | ForEach-Object { Write-Host $_ }
  Save-Bukti '11-tls.txt' 'TLS 1.3, 1.2, 1.1, 1.0, HSTS, pengalihan HTTP' 'openssl s_client; curl.exe -I' $baris
  $hasil = if ($lulus.Values -contains $false) { 'GAGAL' } else { 'LULUS' }
  Add-Hasil 'TLS dan HSTS' $hasil '11-tls.txt'
}

function Invoke-BagianNmap {
  # Opsi sama dengan security\bukti\v1.0\22-nmap-v1.0.txt.
  $arg = @('-sS', '-p-', '-T4', '--max-retries', '1', '--min-rate', '1000', $alamat)
  Write-Host 'nmap semua port...'
  $keluaran = Invoke-Program 'nmap' $arg
  $kode = $LASTEXITCODE
  $keluaran | ForEach-Object { Write-Host $_ }
  Save-Bukti '14-nmap.txt' 'pindaian semua port TCP' "nmap $($arg -join ' ')" $keluaran
  $terbuka = @($keluaran | Where-Object { $_ -match '^(\d+)/tcp\s+open\s' } | ForEach-Object { ($_ -split '/')[0] })
  $hasil = if ($kode -eq 0 -and ($terbuka -join ',') -eq '22,80,443') { 'LULUS' } else { 'GAGAL' }
  Add-Hasil 'nmap (hanya 22,80,443)' $hasil '14-nmap.txt'
}

function Invoke-BagianGitleaks {
  $laporan = Join-Path $tmp 'gitleaks.json'
  $arg = @('git', '--redact', '--no-banner', '--no-color', '--log-opts=v1.0', '--report-format', 'json',
    '--report-path', $laporan, $akar)
  $keluaran = Invoke-Program 'gitleaks' $arg
  $kode = $LASTEXITCODE
  $isi = @("gitleaks $(& gitleaks version)") + $keluaran + @("exit=$kode", '', '## laporan JSON (--redact)')
  if (Test-Path $laporan) { $isi += [System.IO.File]::ReadAllText($laporan) } else { $isi += 'GAGAL: laporan tidak dibuat' }
  $isi | ForEach-Object { Write-Host $_ }
  Save-Bukti '15-gitleaks.txt' 'gitleaks pada riwayat sampai v1.0' 'gitleaks git --redact --log-opts=v1.0' $isi
  $hasil = if ($kode -eq 0) { 'LULUS' } else { 'GAGAL' }
  Add-Hasil 'gitleaks' $hasil '15-gitleaks.txt'
}

# Galat di bagian laptop tidak boleh mematikan pipa ssh: dicatat GAGAL, sesi VM tetap berjalan.
function Invoke-Bagian([string]$Nama) {
  try {
    switch -Regex ($Nama) {
      '^SIM (D-[123])$' { Invoke-BagianSimulasi $Matches[1] }
      '^P2$'            { Invoke-BagianP2 }
      '^KUNCI$'         { Send-Kunci; return }
      '^TLS$'           { Invoke-BagianTls }
      '^NMAP$'          { Invoke-BagianNmap; Invoke-BagianGitleaks }
      default           { throw "bagian tidak dikenal: $Nama" }
    }
  } catch {
    Write-Host "GAGAL bagian laptop '$Nama': $($_.Exception.Message)"
    Add-Hasil "laptop $Nama" 'GAGAL' '-'
  }
  Write-Host "SELESAI bagian laptop '$Nama'. Ketik: lanjut"
}

# --- Pemeriksaan awal di laptop ---
if (Test-Path $bukti) { throw "Folder bukti sudah ada, tidak ditimpa. Ganti nama folder lama dulu (jangan dihapus): $bukti" }
if (-not (Test-Path $KunciPrivat -PathType Leaf)) { throw "Kunci privat tidak ditemukan: $KunciPrivat" }
$kunciPenuh = (Resolve-Path $KunciPrivat).ProviderPath
$offsite = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($TujuanOffsite)
if (Test-DalamRepo $offsite $akar) { throw "TujuanOffsite berada di dalam repository: $offsite" }
if (-not (Test-Path $SimulasiCa)) { throw "Sertifikat CA tidak ada: $SimulasiCa" }
foreach ($alat in 'ssh', 'scp', 'curl.exe', 'openssl', 'nmap', 'gitleaks', 'git') {
  if (-not (Get-Command $alat -ErrorAction SilentlyContinue)) { throw "perintah tidak ada: $alat" }
}
$vbox = Join-Path $env:ProgramFiles 'Oracle\VirtualBox\VBoxManage.exe'
if (-not (Test-Path $vbox)) { throw "VBoxManage tidak ada: $vbox" }
$tujuanSsh = (& ssh -G kyrion-staging | Where-Object { $_ -like 'hostname *' }) -replace '^hostname ', ''
if ($tujuanSsh -cne $alamat) { throw "host ssh kyrion-staging bukan ${alamat}: $tujuanSsh" }
$tag = (& git -C $akar rev-parse 'v1.0^{commit}')
if ($LASTEXITCODE -ne 0 -or -not $tag.StartsWith($commitRil)) { throw "tag v1.0 lokal bukan $commitRil" }

# --- A. VM ---
if (-not ((& $vbox list vms) -like "`"$namaVm`" *")) { throw "VM $namaVm tidak ditemukan" }
$status = Get-StatusVm
if ($status -notin 'poweroff', 'aborted') { throw "VM $namaVm berstatus '$status'. Matikan dulu, lalu jalankan ulang." }
if ((& $vbox snapshot $namaVm list --machinereadable) -match "=`"$snapshot`"$") {
  Write-Host "Snapshot $snapshot sudah ada; dipakai yang ada, tidak membuat yang baru."
} else {
  & $vbox snapshot $namaVm take $snapshot
  if ($LASTEXITCODE -ne 0) { throw 'snapshot gagal' }
}
& $vbox startvm $namaVm --type headless
if ($LASTEXITCODE -ne 0) { throw 'startvm gagal' }
Write-Host 'Menunggu port 22...'
$batas = (Get-Date).AddMinutes(5)
while (-not (Test-Port 22)) {
  if ((Get-Date) -gt $batas) { throw 'port 22 tidak terbuka dalam 5 menit' }
  Start-Sleep -Seconds 3
}

New-Item -ItemType Directory -Path $bukti | Out-Null
$tmp = Join-Path $env:TEMP "kyrion-13-$(Get-Date -Format 'yyyyMMddHHmmss')"
New-Item -ItemType Directory -Path $tmp | Out-Null

# --- Satu scp, satu ssh ---
# Git di Windows bisa menulis CRLF; bash membutuhkan LF.
$salinan = Join-Path $tmp $skripVm
$isiSkrip = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot $skripVm)) -replace "`r", ''
[System.IO.File]::WriteAllText($salinan, $isiSkrip, $utf8)
& scp $salinan 'kyrion-staging:/dev/shm/'
if ($LASTEXITCODE -ne 0) { throw 'scp gagal' }

$perintahVm = 'sudo -p $''Ketik kata sandi sudo lalu Enter:\n'' bash /dev/shm/' + $skripVm
$arsip = New-Object System.Text.StringBuilder
$ambil = $false
$pasangGagal = $false
$ErrorActionPreference = 'Continue'
& ssh -tt -o ExitOnForwardFailure=yes -L "127.0.0.1:${portKunci}:127.0.0.1:$portKunci" kyrion-staging $perintahVm |
  ForEach-Object {
    $b = "$_".TrimEnd("`r")
    if ($ambil) {
      if ($b -match '##HASIL-AKHIR##') { $ambil = $false } else { [void]$arsip.Append($b.Trim()) }
      return
    }
    if ($b -match '##HASIL-AWAL##') { $ambil = $true; return }
    Write-Host $b
    if ($b -match '##PASANG-GAGAL##') { $pasangGagal = $true }
    elseif ($b -match '##COMMIT ([0-9a-f]{40})##') { $commitVm = $Matches[1] }
    elseif ($b -match '##LAPTOP ([A-Z0-9 \-]+)##') { Invoke-Bagian $Matches[1] }
  }
$kodeSsh = $LASTEXITCODE
$ErrorActionPreference = 'Stop'

# --- G. Ambil hasil ---
if ($arsip.Length -eq 0 -or $ambil) {
  throw "Hasil VM tidak diterima utuh (ssh kode $kodeSsh). VM dibiarkan menyala; salinan ada di /var/tmp/kyrion-uji-13.*/hasil."
}
$tgz = Join-Path $tmp 'hasil.tgz'
[System.IO.File]::WriteAllBytes($tgz, [System.Convert]::FromBase64String($arsip.ToString()))
$dariVm = Join-Path $tmp 'vm'
New-Item -ItemType Directory -Path $dariVm | Out-Null
& "$env:SystemRoot\System32\tar.exe" -xzf $tgz -C $dariVm
if ($LASTEXITCODE -ne 0) { throw "tar gagal; arsip ada di $tgz" }
Get-ChildItem $dariVm -File -Filter '*.txt' | Copy-Item -Destination $bukti

# Salinan luar VM: cadangan terenkripsi datang lewat tar yang sama.
$cadangan = Get-ChildItem (Join-Path $dariVm 'cadangan') -Filter '*.tar.age' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($cadangan) {
  try {
    if (-not (Test-Path $offsite)) { New-Item -ItemType Directory -Path $offsite | Out-Null }
    $lokal = Join-Path $offsite $cadangan.Name
    if ((Test-Path $lokal) -or (Test-Path "$lokal.sha256")) { throw "sudah ada di tujuan, tidak ditimpa: $lokal" }
    Copy-Item $cadangan.FullName, "$($cadangan.FullName).sha256" -Destination $offsite
    $harapan = ((Get-Content "$lokal.sha256" -TotalCount 1) -split '\s+')[0].ToLower()
    $nyata = (Get-FileHash -Algorithm SHA256 $lokal).Hash.ToLower()
    Save-Bukti '09-offsite.txt' 'salinan cadangan di luar VM' "$perintah (tar lewat koneksi ssh); Get-FileHash" @(
      "Berkas: $($cadangan.Name)", "Tujuan: $offsite", "SHA-256 (VM)    : $harapan", "SHA-256 (laptop): $nyata")
    $hasil = if ($harapan -eq $nyata) { 'LULUS' } else { 'GAGAL' }
    Add-Hasil 'salinan luar VM' $hasil '09-offsite.txt'
  } catch {
    Save-Bukti '09-offsite.txt' 'salinan cadangan di luar VM' $perintah @("GAGAL: $($_.Exception.Message)")
    Add-Hasil 'salinan luar VM' 'GAGAL' '09-offsite.txt'
  }
} else {
  $hasil = if ($pasangGagal) { 'TIDAK DIJALANKAN' } else { 'GAGAL' }
  Add-Hasil 'salinan luar VM' $hasil '-'
}

$ringkasanVm = Join-Path $dariVm 'ringkasan-vm.tsv'
$semua = @()
if (Test-Path $ringkasanVm) {
  $semua += @(Get-Content $ringkasanVm | ForEach-Object {
    $k = $_ -split "`t"
    [pscustomobject]@{ Uji = $k[0]; Hasil = $k[1]; Berkas = $k[2] }
  })
}
$semua += @($hasilLaptop)
$tabel = ($semua | Format-Table Uji, Hasil, Berkas -AutoSize | Out-String -Width 160).TrimEnd()
Save-Bukti '00-ringkasan.txt' 'ringkasan uji rilis v1.0' $perintah @($tabel, "ssh kode keluar: $kodeSsh")

# Matikan VM dengan tertib. Bila pemasangan gagal, VM dibiarkan menyala untuk diperiksa.
if ($pasangGagal) {
  Write-Host 'PEMASANGAN GAGAL. VM dibiarkan menyala untuk diperiksa.'
} else {
  & $vbox controlvm $namaVm acpipowerbutton
  $batas = (Get-Date).AddMinutes(3)
  while ((Get-StatusVm) -ne 'poweroff' -and (Get-Date) -lt $batas) { Start-Sleep -Seconds 3 }
  if ((Get-StatusVm) -ne 'poweroff') { Write-Host 'PERINGATAN: VM belum mati sesudah 3 menit; matikan manual.' }
}
Write-Host $tabel
Write-Host "Bukti: $bukti"
Write-Host "Berkas sementara laptop: $tmp"
