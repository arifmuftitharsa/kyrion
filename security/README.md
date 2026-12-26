# Dokumen keamanan

Mulai dari [asesmen v1.0](asesmen-v1.0.md) untuk hasil terbaru, dan [register risiko](risk-register.md) untuk risiko yang masih ada. Dokumen lain ditulis bertahap sejak v0.1, jadi perhatikan rilis atau tanggal di awal setiap dokumen.

## Analisis risiko

| Dokumen | Isi |
|---|---|
| [asset-inventory.md](asset-inventory.md) | Aset beserta kebutuhan kerahasiaan, integritas, dan ketersediaannya |
| [data-classification.md](data-classification.md) | Kelas data dan lama penyimpanannya |
| [dfd.md](dfd.md) | Diagram aliran data dan batas kepercayaan |
| [threat-model.md](threat-model.md) | Ancaman per elemen menurut STRIDE |
| [attack-scenarios.md](attack-scenarios.md) | Skenario serangan dan pemetaannya ke MITRE ATT&CK |
| [risk-register.md](risk-register.md) | Skor risiko dan kontrolnya |
| [analisis-sebelum-sesudah.md](analisis-sebelum-sesudah.md) | Perubahan skor sesudah kontrol dipasang |

## Kontrol

| Dokumen | Isi |
|---|---|
| [policies/kebijakan-keamanan.md](policies/kebijakan-keamanan.md) | Kebijakan dan cara memeriksanya |
| [hardening-notes.md](hardening-notes.md) | Pengerasan VM dan container |
| [firewall-rules.md](firewall-rules.md) | Firewall, segmentasi jaringan, dan TLS |
| [secrets.md](secrets.md) | Pengelolaan rahasia |
| [backup-restore.md](backup-restore.md) | Cadangan dan pemulihan |
| [monitoring/](monitoring/README.md), [detection/](detection/README.md) | Log terpusat dan aturan deteksi |

## Respons insiden

| Dokumen | Isi |
|---|---|
| [ir-plan.md](ir-plan.md) | Peran, tingkat keparahan, dan komunikasi |
| Playbook [PB-01](playbooks/PB-01-tebakan-otp-dan-rute-sensitif.md), [PB-02](playbooks/PB-02-pemindaian-port.md), [PB-03](playbooks/PB-03-rahasia-atau-kunci-bocor.md) | Tebakan kode masuk, pemindaian port, dan rahasia bocor |
| [bcp.md](bcp.md) | Kelangsungan layanan |
| [tabletop-report.md](tabletop-report.md) | Hasil latihan |

## Pengujian

| Dokumen | Isi |
|---|---|
| [asesmen-v1.0.md](asesmen-v1.0.md) | Izin, lingkup, dan temuan asesmen v1.0 |
| [access-tests.md](access-tests.md), [access-tests-v0.3.md](access-tests-v0.3.md) | Uji akses v0.2, dan uji akses mulai v0.3 |
| [alerts-analysis.md](alerts-analysis.md) | Hasil simulasi deteksi |
| [ai-red-team/](ai-red-team/README.md) | Serangan terhadap asisten |
| [bukti/](bukti/README.md) | Indeks bukti |

Keamanan aplikasi web, termasuk matriks akses dan pemetaan OWASP, ada di [docs/keamanan.md](../docs/keamanan.md).
