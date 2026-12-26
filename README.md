<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/merek/kyrion-logo-gelap.svg">
    <img src="docs/merek/kyrion-logo.svg" alt="Kyrion" width="240" height="48">
  </picture>
</h1>

[![CI](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml?query=branch%3Amain)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Campus regulations with version history, tamper-evident PDFs, and an assistant that cites its sources.

[Bahasa Indonesia](README.id.md) · Live at [kyrion.app](https://kyrion.app) (Universitas Pertamina accounts only)

![The Kyrion assistant answering a question and citing the regulation, version, and article](docs/ciptaan/panduan/tanya.png)

*The data and the answer are synthetic, not actual campus rules. More screens are in the [user guide](docs/ciptaan/panduan-penggunaan.md) (Indonesian).*

> **Status:** [`v1.0`](https://github.com/arifmuftitharsa/kyrion/releases/tag/v1.0). See the [changelog](CHANGELOG.md). The interface, code comments, and most documents are in Indonesian.

[Background](#background) · [Features](#features) · [Architecture](#architecture) · [Repository layout](#repository-layout) · [Security](#security) · [Evaluation](#evaluation) · [Install](#install) · [Usage](#usage) · [Testing](#testing) · [Deployment](#deployment) · [Tech stack](#tech-stack) · [Documentation](#documentation) · [Limitations](#limitations) · [Contributing](#contributing) · [Use of AI](#use-of-ai) · [Maintainer](#maintainer) · [License](#license)

## Background

Campus regulations are published as separate PDF files and revised every academic year. The files carry no version history, no effective dates, and no proof of authenticity, so students can end up following rules that no longer apply.

Kyrion keeps every version of a regulation and works out which one is in force on a given date. Students and staff browse the list or ask the assistant. Admins can also compare versions and check whether a PDF is the one that was approved. The name comes from the Greek *kyrion*, "that which is valid and in force".

## Features

- **Regulations and versions.** Search, filter, and see the version in force today along with its full history.
- **Assistant with citations.** Answers everyday questions from the versions in force, and names the document, version, and article. It asks back when the date is unclear and declines when the documents do not cover the question.
- **Approval and verification.** Admins approve a version with a digital signature, and can check any PDF against the record.
- **Administration.** Regulations, categories, versions, and change notes, with an append-only audit log.
- **Private conversations.** Users see only their own. An admin must state a reason to open one, and that access is logged.
- **Passwordless sign-in.** One-time codes sent to campus email, with rate limits.

| Version history | PDF check, for admins |
|---|---|
| ![A regulation page showing the version in force today, a timeline, and the older version](docs/ciptaan/panduan/linimasa-versi.png) | ![The result of checking a PDF: genuine, but replaced by a newer version](docs/ciptaan/panduan/periksa-berkas.png) |

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| N[Nginx]
  N --> W[Web app<br/>Next.js]
  W --> D[(PostgreSQL<br/>pgvector)]
  W -->|internal network| A[Assistant<br/>FastAPI, Google ADK]
  I[Indexer<br/>Python] --> D
  A --> D
  A --> G[Gemini API]
  I --> G
```

### How an answer is produced

```mermaid
flowchart LR
  Q[Question] --> R{Router<br/>plain code}
  R -->|date unclear| B[Ask back]
  R -->|nothing relevant| T[Decline]
  R -->|versions in force| M[Agent<br/>Gemini, one search tool]
  M -->|no answer in the text| T
  M --> V{Validator<br/>plain code}
  V -->|quotations match| J[Answer with sources]
  V -->|mismatch| T
```

Three decisions shape the design:

1. **Code picks the version, not the model.** The router resolves the date and the versions in force before the agent runs. The agent can only search those versions.
2. **Every quotation is checked.** An answer whose quotations do not match the source text is not shown. The server fills in the document, version, and article, not the model.
3. **Nothing unverified gets indexed.** The indexer checks the hash, HMAC, and signature of a PDF before the assistant can use it.

Details are in [docs/arsitektur.md](docs/arsitektur.md), and the reasoning is in the [decision records](docs/adr/README.md).

## Repository layout

| Path | Contents |
|---|---|
| `apps/web` | Web app, REST API, database schema, and migrations |
| `services/ai` | Assistant and document indexer |
| `deploy` | Production install, database roles, backups, and Nginx |
| `security` | Risk analysis, hardening, detection rules, playbooks, and evidence |
| `docs` | Requirements, architecture, API, evaluation, and user guide |

## Security

| Data | Goal | Mechanism |
|---|---|---|
| Regulation PDFs | Detect any change | SHA-256, checked before every download |
| Version records | Detect changes made directly in the database | HMAC-SHA256 with a key derived by HKDF, stored outside the database |
| Approvals | Detect a forged approval | Ed25519 signature over the version, file hash, approver, and time, with key rotation and revocation |
| Sign-in codes | Stay secret if the database leaks | HMAC-SHA256, 8 digits, valid for 5 minutes, 3 attempts |
| Audit log | Prevent silent edits | The application's database role can only insert and read |
| Backups | Confidentiality | Encrypted with age before they leave the server |
| Data in transit | Confidentiality and integrity | TLS 1.2 and 1.3 |

Authorization is enforced on the server for every page, action, and endpoint. The agent has one read-only tool, and its service is not reachable from the internet. Remaining risks are listed openly in [docs/keamanan.md](docs/keamanan.md). See also the [cryptography guide](docs/kriptografi/README.md) and the threat model, tests, and playbooks in [security/](security/).

## Evaluation

| Area | Result |
|---|---|
| Requirements | 23 of 24 mandatory requirements met, 1 partly met |
| Assistant | Expected behavior on 57 of 60 questions in the final round |
| AI red team | 1 of 40 attacks succeeded |
| Production security checks | 19 of 19 passed |
| Performance (lab) | Worst case LCP 1.65 s and INP 46 ms; median CLS 0, with one outlier of 0.527 in 40 runs |
| Accessibility (Lighthouse) | 100 on all four measured pages |

Performance figures are lab measurements. The assistant and red team were tested before the final code cleanup and were not run again. Usability was not tested with participants. The assistant's questions and grading were prepared by AI, with samples reviewed by the author. Methods and caveats are in [docs/evaluasi/](docs/evaluasi/README.md).

## Install

You need Node.js 24 and Docker.

```bash
git clone https://github.com/arifmuftitharsa/kyrion.git
cd kyrion
cp .env.example .env              # set the POSTGRES_* values
docker compose up -d --wait db

cd apps/web
npm ci
cp .env.example .env.local        # fill in the variables listed below
npx prisma migrate dev
npx prisma generate
npx prisma db seed
```

Set these in `apps/web/.env.local`:

| Variable | Value for local development |
|---|---|
| `DATABASE_URL` | Host `127.0.0.1`, port `5433`, with the credentials from `.env` |
| `ADMIN_SEED_EMAIL` | A made-up address at `universitaspertamina.ac.id` |
| `EMAIL_ADAPTER` | `konsol`, which prints sign-in codes in the terminal |
| `BETTER_AUTH_URL` | `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | At least 32 random characters, for example from `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

## Usage

```bash
npm run dev
```

Open <http://localhost:3000>, sign in with the seeded admin address, and copy the code from the terminal. The seed data is synthetic.

Uploading and approving PDFs also needs [key files](docs/kriptografi/README.md#menyiapkan-kunci). The assistant is optional and has [its own setup](services/ai/README.md). The full walkthrough is in the [development guide](docs/pengembangan.md).

## Testing

From `apps/web`:

```bash
npm run lint
npx tsc --noEmit
npm test                # unit tests
npm run uji:kripto      # cryptography only; needs no database or keys
```

CI runs these on every pull request, together with integration tests on PostgreSQL, browser tests in Chromium, layout checks in Firefox and WebKit, database role checks, and the Python suite.

## Deployment

Production runs on a single ARM server with Docker Compose. Apart from SSH, only Nginx is reachable from the internet. One command backs up, builds, migrates, runs smoke tests, and returns to the previous images on failure:

```bash
bash deploy/pasang.sh <commit or tag>
```

Server setup, secrets, and recovery are covered in [deploy/README-produksi.md](deploy/README-produksi.md).

## Tech stack

| Part | Technology |
|---|---|
| Web | Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3 |
| Data | PostgreSQL 18 with pgvector, Prisma ORM 7.10.1, Zod 4.6.7 |
| Sign-in | Better Auth 1.7.22 |
| AI service | Python 3.14, FastAPI 0.168.1, Google ADK 2.16.0, google-genai 3.9.0 |
| Tests | Vitest 5.0.4, Playwright 1.66.1, pytest |
| Operations | Docker Compose, Nginx, Let's Encrypt, GitHub Actions |

Exact versions are locked in `apps/web/package-lock.json` and `services/ai/requirements.lock`.

## Documentation

| Topic | Document |
|---|---|
| Requirements and traceability | [docs/kebutuhan.md](docs/kebutuhan.md), [docs/keterlacakan.md](docs/keterlacakan.md) |
| User guide with screenshots | [docs/ciptaan/panduan-penggunaan.md](docs/ciptaan/panduan-penggunaan.md) |
| API | [docs/api/openapi.yaml](docs/api/openapi.yaml) |
| Development guide and code map | [docs/pengembangan.md](docs/pengembangan.md) |
| Cryptography: decisions and evaluation | [KEPUTUSAN.md](KEPUTUSAN.md), [EVALUASI.md](EVALUASI.md) |
| Security: risk analysis, controls, and assessment | [security/README.md](security/README.md) |
| All documents | [docs/README.md](docs/README.md) |
| Coursework milestones | [v0.1](docs/tugas-1/README.md), [v0.2](docs/tugas-2/README.md), [v0.3](docs/tugas-3/README.md), [lab modules](docs/praktikum/) |

## Limitations

- Admin roles are assigned by the database seed, not in the interface.
- Change notes between versions are written by hand, and only admins can compare versions.
- Approvals are signed with one application key, not with a personal key for each admin.
- Versions signed with a revoked key cannot be re-signed yet.
- The Content Security Policy still allows inline scripts.
- Questions go to the Gemini API without the user's identity, but users should not type personal data.

Campus documents are used with permission in production and are not included in this repository.

## Contributing

Kyrion has one maintainer. Bug reports are welcome, and [CONTRIBUTING.md](CONTRIBUTING.md) explains how to propose a change. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md), and do not run tests against kyrion.app.

## Use of AI

Most of the code was written with Claude (Anthropic) from plans I reviewed. I made the product decisions, ran the deployments and manual tests, and merged each change after CI passed. Claude was never given `.env` contents, passwords, or keys. Who did what is described in [docs/penggunaan-ai.md](docs/penggunaan-ai.md), and the work is logged task by task in [AI_LOG.md](AI_LOG.md).

## Maintainer

Arif Mufti Tharsa ([@arifmuftitharsa](https://github.com/arifmuftitharsa)), Computer Science, Universitas Pertamina. Kyrion is one product built for three courses: Web Application Development, Cryptography, and Computer and Cyber Security.

## License

[Apache-2.0](LICENSE) © Arif Mufti Tharsa. Third-party licenses are listed in [ATTRIBUTION.md](ATTRIBUTION.md).
