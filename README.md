# Granth — Vernacular Book Companion & Retention Dojo

> **Sarvam Year-End Hackathon · Resolution 01: Read More Books**

Granth turns dense book chapters, highlights, or scanned pages into crisp **vernacular audio summaries**, **60-second Feynman recaps scored with calibrated probabilities**, and **SM-2 spaced-repetition flashcards** — built as an **offline-first Progressive Web App (PWA)**.

## Sarvam AI Products Integrated

All Sarvam API calls run securely through server-side Express proxy routes (`/api/*`):

- **Document AI (`sarvam-vision`)** — `/api/document/parse` extracts text from uploaded PDFs and book-page photos.
- **Sarvam 105B (`sarvam-105b`)** — `/api/chapter/summarize` creates structured chapter summaries, audio scripts, anchor concepts, and draft flashcards.
- **Mayura / Sarvam Translate (`mayura:v1`)** — `/api/translate` translates summaries, takeaways, and prompts across **10 official Indian languages** (`hi-IN`, `ta-IN`, `te-IN`, `kn-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `or-IN`) plus English and code-mixed Hinglish.
- **Bulbul (`bulbul:v3`)** — `/api/tts` synthesizes natural Indian-language audio cached in IndexedDB for offline playback.
- **Saaras (`saaras:v3`)** — `/api/stt` transcribes spoken Feynman recaps.
- **Sarvam Prism (`sarvam-prism` Decisions API)** — `/api/dojo/score` evaluates learner recaps with calibrated probability distributions (*Ready to teach*, *Partial recall*, *Needs review*).

## Supported Indian Languages (10 + English & Hinglish)

Hindi (`hi-IN`) · Tamil (`ta-IN`) · Telugu (`te-IN`) · Kannada (`kn-IN`) · Bengali (`bn-IN`) · Marathi (`mr-IN`) · Gujarati (`gu-IN`) · Malayalam (`ml-IN`) · Punjabi (`pa-IN`) · Odia (`or-IN`) · Hinglish · English (`en-IN`)

## Offline-First PWA Support

- **Installable** via `vite-plugin-pwa` (Android, desktop Chromium, and guided iOS Safari instructions).
- **IndexedDB storage** keeps books, translations, cached Bulbul audio blobs, SM-2 flashcard schedules, and attempt history on device.
- **Offline queue & fallback**: When offline (or before setting `SARVAM_API_KEY`), Granth falls back to device speech synthesis/dictation and a deterministic local Feynman rubric, then queues offline recaps to re-score with Sarvam Prism once back online.
- **Backup & Restore**: Export/import your entire reading library as JSON anytime.

## Live Demo

- **Web App:** https://ais-pre-2xozwl3duqiesgd6uj2qng-232895257624.asia-southeast1.run.app

## Local Setup

1. Clone and install dependencies:
   ```bash
   git clone https://github.com/Dipro-cyber/granth.git
   cd granth
   npm install
   ```
2. Copy `.env.example` to `.env` and add your API key from [Indus](https://indus.sarvam.ai/key-management):
   ```env
   SARVAM_API_KEY=your_sarvam_api_key_here
   SARVAM_API_BASE_URL=https://api.sarvam.ai
   ```
   *(The app also runs fully offline with deterministic local fallbacks if `SARVAM_API_KEY` is omitted.)*
3. Run unit tests:
   ```bash
   npx tsx --test src/lib/sm2.test.ts src/lib/offlineRubric.test.ts
   ```
4. Start the development server (runs on `http://localhost:3000`):
   ```bash
   npm run dev
   ```
5. Typecheck & build for production:
   ```bash
   npm run lint && npm run build
   ```

