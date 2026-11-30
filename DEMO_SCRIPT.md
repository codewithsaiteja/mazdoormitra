# MazdoorMitra — 3–5 Minute YouTube Demonstration Script (Round 2)

**Project:** MazdoorMitra — *VOICE. PROOF. PAYMENT. PROTECTION.*  
**Target Duration:** ~4 minutes  
**Setup Before Recording:**  
- Start the application cleanly with `docker compose up --build` (no private `.env` required).  
- Have two browser sessions ready (or one normal window + one incognito window):  
  - **Window A (Mobile / 390px or standard view):** Worker account (`+91 98765 43210` — Raju Kumar, seeded sample worker).  
  - **Window B:** Contractor account (`+91 98123 45678` — Ramesh Contractor, seeded sample contractor).  
- Enable microphone permission in Chrome/Edge on `http://localhost:3000`.

---

## Scene 1: The Problem & Landing Screen (0:00 – 0:35)
- **Visual:** Show `http://localhost:3000/` (landing page) and switch language briefly between **English**, **Hindi (`हिंदी`)**, and **Telugu (`తెలుగు`)**.
- **Narration:**  
  *"Across India, daily-wage construction workers — masons, helpers, painters, electricians — track shifts, overtime, and cash advances verbally. When weekly settlement arrives, workers lack timestamped records if rates or advances are disputed. Meet MazdoorMitra: Voice. Proof. Payment. Protection. Let's launch the platform via Docker Compose, zero API keys required."*

## Scene 2: Worker Dashboard & Multilingual System (0:35 – 1:10)
- **Visual:** Sign in as the sample Worker (`+91 98765 43210` / `mazdoor123`). Show `/dashboard`, switch language from **English** to **Telugu (`తెలుగు`)** (or **Hindi (`हिंदी`)**) in the header. Point out every label, card, balance summary (`Total Outstanding Balance`, `Verified Payable Now`), and navigation item updating immediately. Open **Settings → Voice Preferences** (`?tab=settings&view=voice`), select voice gender preference, click **Test Voice** to hear browser speech synthesis, then click **Back to Settings** and return to English or chosen demo language.
- **Narration:**  
  *"MazdoorMitra renders verified, pending, disputed, and received payments clearly—with zero confusing negative signs like `-₹0`. The selected language becomes the single source of truth across navigation, wage ledger cards, voice output, AI replies, and PDF statements, and persists across reloads."*

## Scene 3: Voice-First Work Shift Recording in `Bolo` (1:10 – 2:20)
- **Visual:** Open **Bolo** (`?tab=bolo`). Point out the honest provider banner (`AI service not configured` when running without `XAI_API_KEY`, showing local speech & deterministic wage calculation are active — or `xAI Grok` when configured). Hold/tap the large microphone button and speak cleanly:  
  *"Today I worked 9 hours for Ramesh contractor, including 2 hours overtime. I took a ₹200 advance."*
- **Visual:** Show live transcript appearing immediately, editable if needed, and MazdoorMitra asking the short spoken + written follow-up:  
  *"Noted 9h at Ramesh's site. Today's daily wage?"*
- **Action:** Speak cleanly:  
  *"Daily wage is ₹700 and overtime is ₹150."*
- **Visual:** Show the **Draft Wage Slip** (`SlipConfirmationCard`) breakdown:  
  - Hours: `9h` | Overtime: `2h` | Daily Wage: `₹700` | Overtime: `+₹150` | Advance: `-₹200`  
  - Formula: `₹700 + ₹150 - ₹200 = ₹650 Net Due`
- **Action:** Click **Confirm & Send to Contractor** (or speak *"Yes, confirm"*). Show the newly generated unique `SLIP-...` created with status **`PENDING`**.
- **Narration:**  
  *"Notice all arithmetic happens in MazdoorMitra's deterministic backend—never guessed by an LLM. Every detail is read back aloud for confirmation before saving."*

## Scene 4: Wage Ledger (`Hisaab`), Audit Trail & PDF Export (2:20 – 3:05)
- **Visual:** Click **Hisaab** (`?tab=hisaab`). Show the newly saved `PENDING` slip in the ledger alongside contractor breakdowns. Click **Download Statement PDF** to export an itemized wage evidence record, and note the clear disclaimer that the PDF is a digital timestamped record, not automatic legal enforceability.
- **Action:** Click the `SLIP-...` link to view the dedicated `/slips/[id]` page, expand **Audit Trail**, and click **Back to Wage Ledger** (`BackButton` preserves filters cleanly).

## Scene 5: Real Two-Sided Contractor Verification (3:05 – 3:55)
- **Visual:** Switch to **Window B** signed in as Contractor (`Ramesh Contractor`, `+91 98123 45678`). Open **Contractor Inbox** (`?tab=contractor`). Show the incoming `PENDING` slip submitted by the worker.
- **Action:**  
  - Demonstrate **Confirm Slip** (`VERIFIED`) on one slip, OR demonstrate **Dispute / Propose Edit** (`DISPUTED`) with a required reason and proposed amount—showing that the worker's **original claim (`netDueInr`) is preserved** alongside the contractor's audit entry.
- **Visual:** Return to Worker window (`Hisaab`), refresh/auto-sync, and show the updated `VERIFIED` / `DISPUTED` badge, plus **Bill / UPI Link** QR modal (`UpiPaymentModal` notes honestly that opening a UPI link does not mark payment complete until explicitly recorded).
- **Narration:**  
  *"Two-sided verification means silence isn't counted as approval, and neither side can erase the original shift claim or voice transcript."*

## Scene 6: Closing Vision & Clean Docker Takeaway (3:55 – 4:15)
- **Visual:** Return briefly to terminal showing `docker compose up --build` running cleanly on `localhost:3000`.
- **Narration:**  
  *"MazdoorMitra launches in one command with Docker Compose—no private API keys required to inspect the voice workflow, deterministic calculations, two-sided contractor verification, and multilingual experience. Thank you."*
