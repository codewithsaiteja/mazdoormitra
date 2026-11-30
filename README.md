# MazdoorMitra

> **VOICE. PROOF. PAYMENT. PROTECTION.**

MazdoorMitra is a multilingual, voice-first wage tracking, two-sided verification, and payment protection platform for India's daily-wage construction workers, masons, painters, electricians, plumbers, helpers, and informal workers.

---

## 1. Problem Statement

Across India, millions of daily-wage and unorganised workers operate largely on verbal agreements for daily rates (*dihadi*), overtime hours, cash advances (*kharchi* / *peshgi*), and weekly settlements. Because contractors typically control attendance notebooks and records, workers frequently face undercounted overtime, unverified deductions, and disputed weekly settlements without timestamped, shared evidence.

---

## 2. Solution Overview

MazdoorMitra turns spoken shift updates into structured, timestamped, two-sided wage records:

1. **Speak or Type in Your Preferred Language (`Bolo`):** Workers log contractor, worksite, date, working hours, overtime hours, daily wage, overtime earnings, and advances conversationally via browser voice capture or text fallback.
2. **Guided Follow-Ups & Pre-Save Confirmation:** When wage rates or overtime pay are omitted, MazdoorMitra asks a focused follow-up in the worker's selected language, computes net payable deterministically (`daily wage + overtime - advances - allocated payments`), and displays a complete summary for explicit confirmation before saving.
3. **Preserved Original Submission & Verification (`PENDING` → `VERIFIED` / `DISPUTED` / `UNCONTESTED`):** Saved slips receive a unique `SLIP-...` ID, timestamp, calculation breakdown, and transcript stored cleanly in SQLite/PostgreSQL alongside append-only verification/audit entries.
4. **Authorized Two-Sided Contractor Review:** Contractors sign into their own role-restricted **Contractor Inbox** to **Confirm** (`VERIFIED`) or **Dispute** (`DISPUTED`, requiring a reason and optional proposed settlement) while preserving the worker's original submission and full audit trail. Silence is never treated as approval.
5. **Payment Transparency & PDF Statements (`Hisaab`):** Workers view verified, pending, disputed, and deducted balances (`₹0` never displays as `-₹0`), generate UPI payment links/QR bills (explicitly noting link clicks do not mark payment complete), and export timestamped PDF wage statements for supporting evidence.

---

## 3. Key Features

- **Docker Compose Ready Without Private API Keys:** Runs out-of-the-box with `docker compose up --build` and persistent SQLite volume (`/app/data/dev.db`), with no external AI/speech keys required to boot and use the core workflow.
- **Voice-First Capture with Honest Fallbacks:** Browser `MediaRecorder` + Web Audio VAD noise monitoring + Web Speech API (`SpeechRecognition`) + editable live transcripts, paired with accessible text input fallback whenever mic access or browser STT is unavailable.
- **Configurable Spoken Output (`Settings → Voice Preferences`):** Browser `SpeechSynthesis` adapter (`src/services/voice/`) supporting Female / Male / Auto selection (matching installed device voices honestly), speaking rate, pitch sliders, sentence chunking, and overlap cancellation.
- **Global Language System (`src/i18n/`):**
  - **Thoroughly Tested & 100% Key Parity (`reviewStatus: 'verified'`):** English (`en`), Hindi (`hi`), and Telugu (`te`) — driving UI labels, navigation, dashboards, forms, validation alerts, follow-up prompts, AI replies, speech output, and canvas-rendered Unicode PDF exports.
  - **Extended Language Dictionaries (`reviewStatus: 'draft-unreviewed'`):** Includes Tamil (`ta`), Urdu (`ur` with RTL layout), Bengali (`bn`), Marathi (`mr`), and partial/scheduled Indic definitions (`gu`, `kn`, `ml`, `pa`, `or`, `as`, etc.) with transparent key coverage inspection (`getTranslationCoverage` / `getMissingTranslationKeys`) and English fallback for unmapped keys.
- **Optional Server-Side xAI Grok Integration (`XAI_API_KEY` / `XAI_MODEL`):** Enhances multilingual entity extraction and conversational replies strictly in the user's selected language, while displaying a clear `"AI service not configured"` status and keeping deterministic calculations running locally when absent.
- **Role-Separated Authentication & Offline Sync Queue:** `scrypt` password hashing, HMAC-SHA256 signed `HttpOnly` session cookies (`mm_session`), strict worker vs. contractor API authorization checks, IndexedDB offline slip queuing (`src/services/offlineSync.js`) with idempotent `slipId` deduplication.

---

## 4. Application Architecture

```text
+-------------------------------------------------------------------+
| Next.js 14 App Router UI (JavaScript ES6+ / JSX + Tailwind CSS)   |
| Landing (/) | Auth (/login, /register) | Dashboard (/dashboard)   |
| Bolo Voice | Hisaab Ledger | Contractor Inbox | Slip Detail       |
| Global i18n Context | IndexedDB Offline Sync | Web Speech Services|
+---------------------------------+---------------------------------+
                                  |
                     Same-Origin REST API Routes
                                  |
+---------------------------------v---------------------------------+
| Backend Services (Node.js / Next.js Route Handlers)               |
| - /api/health, /api/auth/*, /api/profile/language                 |
| - /api/chat           -> aiAgent.js + deterministic calculations  |
| - /api/worklogs/*     -> Role-enforced ledger & dispute/audit log |
| - /api/payments       -> Settlement receipts & ledger balance     |
| - /api/speech/*       -> Optional xAI Grok / Sarvam / Bhashini    |
+----------------+--------------------------------+-----------------+
                 |                                |
    +------------v------------+     +-------------v-------------+
    | Prisma ORM              |     | Optional External APIs    |
    | SQLite (Docker Volume / |     | xAI Grok / Groq / Sarvam  |
    | Local Dev) or Postgres  |     | / Bhashini (Server-Only)  |
    +-------------------------+-----+---------------------------+
```

---

## 5. Technology Stack

- **Framework & UI:** Next.js `14.2.18` (App Router), React `18.3.1`, **Pure JavaScript (ES6+) & JSX** (zero TypeScript), Tailwind CSS, Lucide React icons, Indic Google Fonts (`Noto Sans`, Devanagari, Telugu, Tamil, Bengali, Arabic/Urdu)
- **Database & ORM:** Prisma `5.22.0` with SQLite (`prisma/schema.prisma`) for clean local & Docker execution, plus PostgreSQL schema (`prisma/schema.postgresql.prisma`, `supabase/schema.sql`)
- **Voice & AI:** Browser `MediaRecorder` / Web Audio VAD / Web Speech API (`SpeechRecognition` + `speechSynthesis`), optional xAI Grok API (`XAI_API_KEY`, `XAI_MODEL`), optional Sarvam AI / Bhashini / local Ollama fallback, deterministic financial logic (`src/services/wageCalculator.js`)
- **Documents & Payments:** `jspdf` + `jspdf-autotable` (with browser Unicode `<canvas>` PDF rendering for non-Latin scripts), `qrcode` for offline UPI QR rendering
- **Containers:** Docker multi-step Debian Bookworm Slim image (`Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`)

---

## 6. Project Structure

```text
├── Dockerfile                     # Container build with Prisma + Next.js production bundle
├── docker-compose.yml             # One-command stack with persistent volume & healthcheck
├── docker-entrypoint.sh           # Safe startup, persistent secret/DB schema push & empty-DB init
├── .env.example                   # Complete environment template with placeholder values
├── .dockerignore                  # Excludes node_modules, .env, local DBs from Docker context
├── .gitignore                     # Prevents committing .env, secrets, node_modules, local DBs
├── DEMO_SCRIPT.md                 # Demonstration walkthrough script
├── ROUND2_SUBMISSION.md           # Repository, Docker & verification checklist
├── docs/screenshots/              # Verified UI screenshots captured from running stack
├── prisma/
│   ├── schema.prisma              # SQLite schema (User, WorkLog, Verification, Advance, Payment, etc.)
│   └── schema.postgresql.prisma   # Production PostgreSQL schema
├── supabase/schema.sql            # Standalone SQL schema reference
├── public/                        # Approved MazdoorMitra logo and emblem assets
├── src/
│   ├── app/
│   │   ├── api/                   # REST endpoints (/health, /auth/*, /chat, /worklogs/*, /ledger, /speech/*)
│   │   ├── dashboard/             # Role-aware workspace with URL history sync & ErrorBoundary
│   │   ├── login/ & register/     # Mobile/password authentication pages
│   │   └── slips/[id]/            # Dedicated slip evidence & audit trail route
│   ├── components/                # UI panels (BoloVoiceAssistant, HisaabLedger, ContractorInbox, VoicePreferencesPanel, BackButton, etc.)
│   ├── i18n/                      # Centralized LanguageProvider, config, parity/missing-key checker, translations
│   ├── lib/                       # Prisma client, scrypt/session auth, non-destructive sample seeder, error sanitization
│   └── services/
│       ├── voice/                 # Modular voicePreferences, voiceLanguageConfig, speechSynthesisService, speechRecognitionService
│       ├── speech/                # SpeechProviderFacade, BrowserSpeechProvider, Sarvam/Bhashini adapters
│       ├── aiAgent.js             # Multilingual dialogue pipeline & deterministic balance handoff
│       ├── entityExtractor.js     # Spoken Indic number normalizer, date/entity extractor
│       ├── grokService.js         # Server-side xAI Grok / Groq adapter with strict selected-language prompt
│       ├── pdfGenerator.js        # Branded multilingual PDF statement builder
│       ├── offlineSync.js         # IndexedDB offline work-slip queue & idempotent sync
│       └── wageCalculator.js      # Pure deterministic wage formulas & -₹0-safe INR formatters
└── tests/
    ├── wageCalculator.test.js     # 17 unit test suites (wage math, NLU, PDF, i18n, voice prefs, strict lang)
    ├── offlineSync.test.js        # Offline queue & duplicate-free partial retry tests
    └── integrationTest.js         # End-to-end API, RBAC, CSRF, voice prefs & audit integration suite
```

---

## 7. Quick Start with Docker Compose (Recommended)

**Prerequisites:** Docker Desktop / Docker Engine (`docker compose`) — or `Node.js 20+` and `npm` if running without containers.

MazdoorMitra starts cleanly on a fresh clone **without needing a `.env` file or any external API keys**:

```bash
git clone https://github.com/codewithsaiteja/mazdoormitra.git
cd mazdoormitra
docker compose up --build
```

Then open:

**http://localhost:3000**

What Docker Compose automates on startup:
1. Builds the Next.js production image cleanly (`node:20-bookworm-slim` + OpenSSL + Prisma Client).
2. Mounts a persistent named volume (`mazdoormitra_data:/app/data`) so SQLite data (`/app/data/dev.db`) survives container restarts and rebuilds.
3. Auto-generates and persists a container-local `AUTH_SECRET` in `/app/data/.auth_secret` if none is supplied in environment variables.
4. Runs `npx prisma db push --skip-generate` idempotently.
5. Populates initial sample accounts **only when the database has zero users** (`SEED_SAMPLE_ON_EMPTY=true`), never deleting or overwriting existing records.
6. Exposes port `3000` (`0.0.0.0:3000`) with a live Docker healthcheck against `GET /api/health`.

To verify or explore **demo / sample development credentials** immediately in a fresh Docker database (all sample demo accounts share password `mazdoor123`):
- **Sample Demo Worker:** `+91 98765 43210` (Raju Kumar)
- **Sample Demo Contractor:** `+91 98123 45678` (Ramesh Contractor)
- Or click **Create Free Account** on `/register` to create your own worker or contractor account from scratch.

---

## 8. Local Development Setup (Without Docker)

```bash
# 1. Install dependencies from package-lock.json
npm ci

# 2. Optional: create .env from template
cp .env.example .env

# 3. Push Prisma SQLite schema and generate client
npx prisma generate
npx prisma db push

# 4. Optional (development only): seed sample accounts & slips
node src/lib/seed.js

# 5. Start Next.js development server on http://localhost:3000
npm run dev
```

Run tests and production build verification:

```bash
npm test                     # 17 unit suites + offline sync tests
npm run build                  # Next.js production build
node tests/integrationTest.js  # Full API, auth, RBAC, i18n & audit suite (dev/test DB reset)
```

---

## 9. Environment Variables

All environment variables are configured via `.env` (see [`.env.example`](.env.example)) or shell environment. **Never place secrets inside `NEXT_PUBLIC_*` variables or commit `.env` to Git.**

| Variable | Required? | Purpose | Default / Behavior if Missing |
|---|---|---|---|
| `DATABASE_URL` | Optional | SQLite or PostgreSQL connection string | Docker uses `file:/app/data/dev.db`; copy `.env.example` for local dev |
| `AUTH_SECRET` | Recommended in Prod | HMAC-SHA256 cookie signing secret (16+ chars) | Auto-generated in `/app/data/.auth_secret` (Docker) or runtime memory with warning |
| `XAI_API_KEY` | Optional | Official xAI API key for Grok AI NLU/chat | Shows *"AI service not configured"*; local voice capture & deterministic NLU work |
| `XAI_MODEL` | Optional | Supported xAI Grok model (e.g., `grok-3-mini`) | Defaults to `grok-3-mini` (for `xai-` keys) |
| `GROK_API_KEY` / `GROK_MODEL` | Optional | Backward-compatible Grok/Groq adapter keys | Automatically routes `xai-*` vs `gsk_*` server-side |
| `SARVAM_API_KEY` | Optional | Server-side Indic Speech-to-Text API | Falls back to Browser Web Speech API (`SpeechRecognition`) |
| `BHASHINI_USER_ID` / `BHASHINI_API_KEY` | Optional | Bhashini 22-language pipeline credentials | Falls back to Browser Web Speech API |
| `WHATSAPP_API_TOKEN` / `SMS_API_KEY` | Optional | External WhatsApp/SMS notification gateways | In-app notifications remain active without external delivery claims |
| `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_APP_URL` | Optional | Public brand title & origin allowlist | `MazdoorMitra` / `http://localhost:3000` |
| `SEED_SAMPLE_ON_EMPTY` | Optional | Auto-seed sample accounts only on empty Docker DB | `true` (never overwrites non-empty DBs) |
| `ALLOW_DEV_SEED` | Dev Only | Guards `/api/seed`; always blocked when `NODE_ENV=production` | `false` |

---

## 10. Optional Grok AI Configuration

MazdoorMitra connects to the official xAI API (`https://api.x.ai/v1`) exclusively from server-side routes (`/api/chat`, `/api/speech`, `/api/speech/health`, `/api/speech/tts`):

```env
XAI_API_KEY="your_xai_api_key_here"
XAI_MODEL="grok-3-mini"
```

- Using the official xAI API requires an xAI account and active billing/credits under your plan.
- When `XAI_API_KEY` is configured, Grok receives the worker's selected language in system instructions alongside recent session turns to extract shift fields and respond strictly in the selected language.
- **Financial safety:** All rupee totals, overtime arithmetic, advances, payment deductions, and ledger balances are calculated deterministically by `src/services/wageCalculator.js` on the backend—AI output never alters saved financial calculations directly.
- When `XAI_API_KEY` is omitted or unreachable, the UI clearly states **"AI service not configured"** and completes voice recording, wage breakdown, confirmation, and ledger storage locally without crashing.

---

## 11. Voice Support & Browser Limitations

- **Supported Browsers for Built-In Mic STT:** Chrome, Edge, and Chromium-based mobile browsers on HTTPS or `http://localhost:3000` support `window.SpeechRecognition` / `webkitSpeechRecognition` and `window.speechSynthesis`.
- **Unsupported Browsers & Denied Permissions:** Firefox and some embedded webviews lack Web Speech STT; denying microphone permissions displays a clear localized error and automatically expands the editable text input fallback so workflows remain usable.
- **No Universal Offline Speech Claim:** Browser Web Speech recognition in Chromium typically relies on browser vendor cloud services when offline, while MazdoorMitra's **IndexedDB offline slip queue** reliably stores confirmed shifts locally and syncs idempotently when connectivity returns.
- **Spoken Voices (`speechSynthesis`):** Available female/male Indic TTS voices depend on OS/browser voice packs installed on the user's device; `Settings → Voice Preferences` inspects installed device voices honestly and notes when an explicit gendered voice is unavailable for a given locale.

---

## 12. Database Setup

- **Local & Docker Default (`prisma/schema.prisma`):** SQLite persisted in `/app/data/dev.db` inside Docker named volume `mazdoormitra_data`. Models: `User`, `UserLanguagePreference` (including `voiceGender`, `speechRate`, `speechPitch`), `Worksite`, `WorkLog`, `Verification`, `Advance`, `Payment`, `Notification`, `Conversation`, and `AuditLog`.
- **PostgreSQL / Supabase Migration (`prisma/schema.postgresql.prisma`):** Update `DATABASE_URL` to a PostgreSQL URI and run:
  ```bash
  npx prisma generate --schema=prisma/schema.postgresql.prisma
  npx prisma db push --schema=prisma/schema.postgresql.prisma
  ```

---

## 13. Verified Screenshots

| Bolo Voice Flow (Honest Unconfigured AI + ₹650 Draft Card) | Contractor Verification Inbox (Verified SLIP-2026-3982) |
|---|---|
| ![MazdoorMitra Bolo Voice Flow](docs/screenshots/bolo-voice-workflow.png) | ![MazdoorMitra Contractor Verification Inbox](docs/screenshots/contractor-verification-inbox.png) |

---

## 14. Security Considerations

- Passwords hashed with salted Node.js `crypto.scrypt` (`src/lib/password.js`).
- Authentication uses signed `HttpOnly`, `SameSite=Lax` cookies (`mm_session`) with same-origin enforcement on state-changing routes.
- Strict role ownership: workers cannot access contractor verification endpoints (`403`), and contractors can only verify/dispute slips assigned to them.
- Development `/api/seed` is hard-blocked (`403`) whenever `NODE_ENV === 'production'` or `ALLOW_DEV_SEED !== 'true'`.
- All API keys (`XAI_API_KEY`, `GROK_API_KEY`, `SARVAM_API_KEY`, `BHASHINI_API_KEY`, `AUTH_SECRET`) remain strictly server-side.

---

## 15. Known Limitations & Honest Disclaimers

1. **Not Automatic Legal Enforceability:** Exported PDF wage statements and audit logs document timestamped worker claims and contractor acknowledgements as supporting records only; they are not presented as standalone binding legal decrees.
2. **External Messaging Channels Optional:** Opening a `upi://pay` link or QR code does not mark an invoice paid; payments are recorded only when explicitly submitted. External WhatsApp/SMS notifications require server webhook/gateway credentials and are never fabricated in-app.
3. **Language Coverage Tiers:** Only English (`en`), Hindi (`hi`), and Telugu (`te`) have 100% reviewed key parity (`381/381` keys). Remaining Indian language dictionaries carry `draft-unreviewed` status with partial key coverage and fallback to English for unmapped strings.
4. **Hardware & Cloud Speech Dependencies:** Actual voice recognition without external APIs depends on Chromium's Web Speech support, microphone hardware, and OS voice packs.

---

## 16. Future Roadmap

- Native WhatsApp Cloud voice-note ingestion & missed-call IVR callback bridge for feature-phone workers.
- Native server-side Sarvam AI / Bhashini STT & TTS streaming keys for low-connectivity regional dialects.
- Contractor bulk multi-slip approval and weekly payout reconciliation exports in PostgreSQL multi-site deployments.
- Human professional translation review and regional dialect expansion across all 22 Eighth Schedule Indian languages.

---

## 17. Team MazdoorMitra

- **Sai Teja — Product Lead:** Product direction, overall product workflow and requirements, worker and contractor experience, product planning and presentation coordination, Docker Compose setup.
- **Irfan — Frontend Developer:** Frontend implementation, Next.js / React user interface, responsive screens and `Bolo` interface, frontend integration.
- **Sai Kiran — Backend Developer:** Backend implementation, API routes and Prisma / database layer, wage calculation and ledger logic, contractor verification and audit history.
- *Shared team responsibilities: Integration, testing, deployment, and demo preparation.*

*(Pitch decks, speaker notes, video recordings, and financial worksheets are kept outside the application Git repository.)*
