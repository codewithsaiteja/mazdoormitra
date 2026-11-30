# MazdoorMitra — Round 2 Demo Screen Recording Notes

**Generated for:** Scaler x Wispr Flow Hackathon (Round 2 Submission)  
**Target Video File:** `recordings/mazdoormitra-round2-demo.mp4` *(local file only, not uploaded; excluded from Git via `.gitignore`)*  

---

## 1. Verified Output Specifications

Inspected directly with FFmpeg against `recordings/mazdoormitra-round2-demo.mp4`:

| Property | Verified Value |
| --- | --- |
| **Container / Format** | MP4 (`avc1`, `+faststart` web-ready muxing) |
| **Video Codec** | H.264 High (`yuv420p`, progressive) |
| **Resolution / Aspect Ratio** | `1920 x 1080` (Full HD, `16:9`) |
| **Frame Rate** | `30 fps` |
| **Audio Track** | **None (`0` audio streams, completely silent)** |
| **Total Duration** | **`02:32.37` (`152.37` seconds)** *(within 2m30s–2m50s target, under 3m00s max)* |
| **File Size** | `6,043,837` bytes (~`5.76 MiB`) |
| **Environment** | Live Docker container (`http://localhost:3000`, Next.js + Prisma SQLite + live Grok AI response) |

### Visual Verification Notes
Eight keyframes extracted across the beginning, middle, and end (`0:03`, `0:27`, `1:16`, `1:34`, `1:44`, `2:04`, `2:14`, `2:29`) were inspected to confirm:
- Clean desktop `1920x1080` layout with zero browser developer tools, extra tabs, terminal windows, or Antigravity IDE clutter.
- Masked password fields during sign-in; zero API keys, plaintext passwords, or personal user data shown.
- Live AI extraction (`SLIP-2026-7573`) and real database persistence verified end-to-end across Worker Dashboard, Bolo, Hisaab Ledger, and Contractor Inbox.

---

## 2. Exact Scene Timeline & Voice-Over Narration Cues

Use these exact timestamps when recording your narration track:

| Timestamp | Scene | What Appears On Screen | Suggested Voice-Over Cue |
| --- | --- | --- | --- |
| **0:00 – 0:08** | **Scene 1a: Landing & Branding** | Landing page showing the MazdoorMitra logo, tagline (`VOICE. PROOF. PAYMENT. PROTECTION.`), and core features (`Bolo`, `Hisaab`, two-sided wage protection, offline sync). | *"Meet MazdoorMitra — voice-first wage proof and payment protection for India's daily-wage workers."* |
| **0:08 – 0:17** | **Scene 1b: Worker Dashboard** | Sign in to sample worker account (`Raju Kumar`), showing total outstanding balance, verified/pending/disputed breakdown, quick actions, and recent slips. | *"When Raju signs into his dashboard, he sees every rupee verified, pending, or disputed across contractors at a glance."* |
| **0:17 – 0:35** | **Scene 2: Multilingual Switcher** | Header language switcher transitions the entire live app from `English` to `Hindi` (`0:17`), then to `Telugu` (`0:24`), and back to `English` (`0:32`). | *"With a single tap, the entire interface — navigation, balances, alerts, and AI responses — switches seamlessly between English, Hindi, and Telugu."* |
| **0:35 – 1:05** | **Scene 3: Bolo Assistant & Turn 1** | Opens `Bolo`, highlights the prominent microphone button (`0:39–0:47`), opens the built-in editable `Type` fallback (`0:47`), enters Turn 1 (`Today I worked 9 hours for Ramesh contractor, including 2 hours overtime. I took a ₹200 advance.`), and displays Grok AI follow-up asking for the missing daily rate alongside the live `Rate Missing` card. | *"Inside Bolo, workers can speak naturally by microphone — or use the built-in editable text fallback when mic hardware isn't available or in noisy environments. Here, Bolo extracts 9 hours, 2 hours overtime, Ramesh Contractor, and ₹200 advance, then asks for the missing daily wage rate."* |
| **1:05 – 1:30** | **Scene 4: Calculation & Slip Save** | Enters Turn 2 (`Daily wage is ₹700 and overtime is ₹150.`), shows exact transparent calculation on the `Draft Wage Slip` (`₹700 + ₹150 - ₹200 = ₹650` net due), pauses for inspection (`1:12–1:22`), then clicks `Confirm & Send to Contractor` to save `SLIP-2026-7573` as `Pending`. | *"Once Raju supplies his ₹700 wage and ₹150 overtime, MazdoorMitra calculates ₹650 net payable clearly before saving. After confirmation, the timestamped slip SLIP-2026-7573 is saved to the database and sent to the contractor."* |
| **1:30 – 1:48** | **Scene 5: Hisaab Wage Ledger** | Opens `Hisaab`, displays total gross earnings (`₹6,765`), advance deductions (`-₹1,100`), UPI payments received (`-₹1,000`), contractor balances, and scrolls smoothly to `SLIP-2026-7573` (`Pending`, `₹650`). | *"In Hisaab, Raju tracks cumulative earnings, advances deducted, contractor-wise balances, UPI receipts, and his newly recorded ₹650 Pending work slip."* |
| **1:48 – 2:19** | **Scene 6: Contractor Verification** | Signs in as sample contractor (`Ramesh Contractor`), opens `Contractor Inbox`, locates incoming `SLIP-2026-7573` from `Raju Kumar` (`Pending`), clicks `1 — Confirm Slip` (`2:09`), and opens `Verification History` showing the updated `Verified` status. | *"On the contractor side, Ramesh reviews Raju's exact transcript and breakdown in Contractor Inbox, confirms it in one click, and records the verified proof in shared history while keeping prior disputed original claims preserved."* |
| **2:19 – 2:32** | **Scene 7: Closing Branding** | Clean return to the MazdoorMitra home view, holding the logo and `VOICE. PROOF. PAYMENT. PROTECTION.` tagline steadily for final sign-off. | *"MazdoorMitra: Voice. Proof. Payment. Protection."* |
| *(Note on Scene 6)* | | *In Scene 6, confirming `SLIP-2026-7573` marks it `Verified` while keeping prior disputed original worker claims preserved in append-only verification history.* | |

---

## 3. Recording Method & Honest Microphone Note

- **How Scene 3 was captured:** Because the automated browser capture environment did not have physical audio capture hardware, Scene 3 spotlights the primary Bolo microphone control and then demonstrates the application's actual built-in editable **Type** input fallback cleanly—without fabricating voice audio or triggering artificial failures.
- **Voice-over cue:** Explain in your narration that workers on smartphones/laptops tap or hold the microphone button using live Web Speech API recognition (`hi-IN`, `te-IN`, `en-IN`, etc.) with manual edit/retry fallback (`Type`) built in for noisy construction sites or unsupported browsers.
- *(Optional)* If you want to splice a 5–8 second live microphone capture recorded on your own laptop mic before publishing, drop that short clip between `0:40` and `0:47` in any video editor—keeping total runtime under `3:00` (`180` seconds).

---

## 4. How to Add Your Voice-Over & Upload to YouTube

1. **Record your voice-over** while watching `recordings/mazdoormitra-round2-demo.mp4` using OBS Studio, Audacity, Clipchamp, iMovie, or DaVinci Resolve. Keep pauses aligned with the timestamps in Section 2.
2. **Merge video + voice-over cleanly with FFmpeg (optional CLI method):**
   ```powershell
   ffmpeg -i "recordings\mazdoormitra-round2-demo.mp4" -i "your-voiceover.m4a" -c:v copy -c:a aac -b:a 192k -shortest "recordings\mazdoormitra-round2-demo-with-voiceover.mp4"
   ```
   *(Because `-c:v copy` avoids re-encoding video, Full HD 1920x1080 30fps sharpness stays 100% lossless.)*
3. **Upload to YouTube:**
   - Export/verify final narrated MP4 is under `3:00` (`180s`).
   - Upload to YouTube as **Unlisted** or **Public** (`1080p HD`).
   - Suggested title: `MazdoorMitra — Voice-First Wage Proof & Payment Protection | Scaler x Wispr Flow Round 2 Demo`
   - Paste the timestamp chapters from Section 2 into your YouTube video description so reviewers can jump cleanly between scenes.
