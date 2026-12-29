<div align="center">

# GRANTH/01

**Turn dense book chapters into ideas you can listen to, map, and teach back in 60 seconds — in 10 Indian languages, Hinglish, and English.**

*Built for the **Sarvam Year-End Hackathon** · Resolution 01: Read More Books*

![Offline-First PWA](https://img.shields.io/badge/PWA-Offline--First-EA580C?style=flat-square)
![Sarvam AI](https://img.shields.io/badge/Sarvam_AI-11%2F11_Products-111111?style=flat-square)
![Languages](https://img.shields.io/badge/Languages-10_Indic_%2B_Hinglish_%2B_EN-2563EB?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-React_19_%C2%B7_Express_%C2%B7_TypeScript-0F766E?style=flat-square)
![Storage](https://img.shields.io/badge/Storage-IndexedDB_%2B_SM--2-44403C?style=flat-square)

[**Live Demo**](https://ais-pre-2xozwl3duqiesgd6uj2qng-232895257624.asia-southeast1.run.app) · [**Features**](#-what-granth-does) · [**11/11 Sarvam Stack**](#-sarvam-ai-architecture-1111) · [**Local Setup**](#-local-setup) · [**Deploy**](#-deploying)

</div>

---

## Why Granth Exists

People start dozens of books every year and forget 80% of them within a week. Reading passively feels productive — **teaching back in your own language locks ideas into long-term memory.**

Granth closes the loop from raw book page to permanent retention:

```text
  PDF / Photo / Notes
          │
          ▼  Document AI (sarvam-vision)
  Clean Chapter Text
          │
          ▼  Sarvam 105B + Mayura Translate
  Summary · Anchor Concepts · Takeaways · Audio Brief (12 Languages)
          │
          ├──▶  Bulbul TTS + Content Studio SRT   (Listen offline in IndexedDB)
          │
          ├──▶  60s Feynman Dojo                  (Saaras STT 20s segments + Dictate Clean)
          │        ├── Live Concept Detector      (Tracks canonical & translated terms)
          │        ├── Token Factory Socratic Hint (Language-matched hints)
          │        ├── Voice Tutor (Samvaad)      (3-turn spoken Q&A drill)
          │        └── Sarvam Prism               (Calibrated recall probability score)
          │
          └──▶  Active Recall Deck (SM-2)         (Typed recall check + 12-lang cards)
                   └── Indus Cowork MCP           (Study-plan handoff)
```

---

## What Granth Does

### 1. Studio Workbench (Instant First Impression)
- **3-step interactive walkthrough** (*01 / Clean → 02 / Hear → 03 / Recall*) with zero sign-in required.
- **Interactive Concept Map & Quick Card** preview for switching between books and self-checking confidence live.
- **Offline Reading Shelf** with language filter, search, and one-click **JSON backup & restore**.

### 2. 60-Second Feynman Dojo
- **Full-chapter localization**: Summary, Audio Brief, Key Takeaways, Feynman Prompt, **Anchor Concepts**, **Live Concept Detector** chips, **Socratic Hints**, and **Voice Tutor** prompts all switch together across 12 languages.
- **20s segmented Saaras STT recording**: Automatically splits 35s–60s spoken recaps into standalone 20-second clips so recordings never hit Sarvam's 30-second REST audio limit, then stitches transcripts in order.
- **Dictate Clean**: Strips filler words (`um`, `uh`, `like`), restores chapter vocabulary casing, and polishes punctuation.
- **Interactive Samvaad Voice Tutor**: 3-turn Socratic drill in your chosen language with **Replay Q**, **Speak Answer** mic capture, **Check Reply** feedback, and progressive hints.
- **Sarvam Prism Scoring**: Evaluates recaps with calibrated probability distributions (*Ready to teach*, *Partial recall*, *Needs review*) and auto-generates flashcards for missed concepts.

### 3. Active Recall Deck (SM-2 Spaced Repetition)
- **Optional type-your-answer box** with instant keyword-overlap checking (handles Indic combining marks properly).
- **Clear SM-2 scheduling**: `Again` (10 min) · `Hard` (12 hrs) · `Good` (1 day) · `Easy` (4 days) with exact session progress tracking.
- **On-demand 12-language card translation** cached locally so cards work offline after first fetch.

### 4. Offline-First PWA
- Installable via `vite-plugin-pwa` (Android, desktop Chromium, guided iOS Safari flow).
- All books, translations, cached Bulbul audio blobs, SM-2 schedules, and attempt history stay private in **IndexedDB** (`localStorage` caches card translations).
- Graceful local fallbacks when offline: browser speech synthesis, deterministic concept rubric, and offline retry queue for Prism scoring.

---

## Sarvam AI Architecture (11/11)

Every Sarvam API call runs strictly **server-side** through Express proxy routes (`/api/*`) so keys never reach the browser.

| # | Sarvam Product | Model / Endpoint | Granth Proxy Route | Role in App |
| :- | :--- | :--- | :--- | :--- |
| 1 | **Document AI** | `sarvam-vision` | `POST /api/document/parse` | Extracts text from PDFs and book-page photos |
| 2 | **Sarvam 105B** | `sarvam-105b` | `POST /api/chapter/summarize` | Generates summaries, audio scripts, anchor concepts & flashcards |
| 3 | **Token Factory** | `/v2/chat/completions` | `POST /api/token-factory/hint` | Language-matched Socratic hints (`sarvam-105b`, `deepseek`, `gemma-3-27b-it`) |
| 4 | **Mayura Translate** | `mayura:v1` | `POST /api/translate`, `/api/concepts/translate`, `/api/flashcards/translate` | Translates chapters, concepts, detector chips & flashcards across 12 languages |
| 5 | **Bulbul TTS** | `bulbul:v3` | `POST /api/tts` | Natural Indian-language narration cached in IndexedDB |
| 6 | **Content Studio** | `/voices/clone` & `bulbul:v4-flash` | `POST /api/content-studio/export` | Voice-cloned narration previews & multi-language SRT bundles |
| 7 | **Saaras STT** | `saaras:v3` | `POST /api/stt` | Transcribes segmented 20s voice recaps & Voice Tutor replies |
| 8 | **Dictate** | `/v2/dictate` | `POST /api/dictate` | Removes fillers, restores chapter terms, cleans punctuation |
| 9 | **Voice Agents (Samvaad)** | Analytics + agent session | `POST /api/voice-agents/session` | Builds localized 3-turn spoken Socratic drills |
| 10 | **Sarvam Prism** | Decisions API | `POST /api/dojo/score` | Calibrated Feynman recall probability scoring |
| 11 | **Indus Cowork** | MCP / Webhook | `POST /api/cowork/handoff`, `GET /api/cowork/mcp.json` | Exports/dispatches study plans (Calendar, Notes, Gmail digest) |

---

## Supported Languages (12)

| Language | Code | Script | Language | Code | Script |
| :--- | :--- | :--- | :--- | :--- | :--- |
| English | `en-IN` | Latin | Marathi | `mr-IN` | Devanagari |
| Hinglish | `hinglish` | Roman | Gujarati | `gu-IN` | Gujarati |
| Hindi | `hi-IN` | Devanagari | Malayalam | `ml-IN` | Malayalam |
| Tamil | `ta-IN` | Tamil | Punjabi | `pa-IN` | Gurmukhi |
| Telugu | `te-IN` | Telugu | Odia | `or-IN` | Odia |
| Kannada | `kn-IN` | Kannada | Bengali | `bn-IN` | Bengali |

---

## Local Setup

### Prerequisites
- Node.js 20+
- A Sarvam AI API key from [indus.sarvam.ai/key-management](https://indus.sarvam.ai/key-management) *(optional — the app also runs offline with deterministic fallbacks)*

### Steps

```bash
# 1. Clone and install
git clone https://github.com/Dipro-cyber/granth.git
cd granth
npm install

# 2. Configure environment
cp .env.example .env
# Add your SARVAM_API_KEY inside .env (never commit .env!)

# 3. Run unit tests
npx tsx --test src/lib/sm2.test.ts src/lib/cardRecall.test.ts src/lib/documentCleanup.test.ts src/lib/offlineRubric.test.ts src/lib/sarvamWorkflows.test.ts

# 4. Start dev server (http://localhost:3000)
npm run dev

# 5. Typecheck & production build
npm run lint && npm run build
```

---

## Environment Variables

See `.env.example` for the full template. **Never commit real secret values.**

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `SARVAM_API_KEY` | Yes (for live AI) | Powers Document AI, Sarvam 105B, Token Factory, Mayura, Bulbul, Content Studio, Saaras, Dictate, Voice Agents & Prism |
| `SARVAM_API_BASE_URL` | No | Defaults to `https://api.sarvam.ai` |
| `SARVAM_VOICE_AGENT_ID` | No | Optional Samvaad agent ID for live analytics |
| `SARVAM_VOICE_AGENT_ORG_ID` | No | Optional Samvaad organization ID |
| `SARVAM_VOICE_AGENT_WORKSPACE_ID` | No | Optional Samvaad workspace ID |
| `SARVAM_VOICE_AGENT_API_KEY` | No | Optional dedicated Samvaad analytics key |
| `SARVAM_COWORK_WEBHOOK_URL` | No | Optional webhook target for Indus Cowork study plans |

---

## Deploying

- **Fastest (1-click, keeps existing secrets):** Click **Publish** in Google AI Studio to deploy directly to Cloud Run with your configured environment secrets intact.
- **Self-hosted (Render / Railway / Fly.io / Cloud Run):**
  - Build command: `npm run build`
  - Start command: `node server.ts` *(or `npx tsx server.ts` depending on runtime)*
  - Set `PORT=3000` (or platform-injected `PORT`) and add `SARVAM_API_KEY` in the host's Environment Variables dashboard.

---

## Project Structure

```text
├── server.ts                       # Express server + secure /api/* Sarvam proxy routes
├── src/
│   ├── components/
│   │   ├── InteractiveStudioHero.tsx   # Hero, 3-step teaser, Concept Map & Quick Card workbench
│   │   ├── ReaderDojoView.tsx          # Localized Audio Brief, Anchor Concepts & 60s Feynman Dojo
│   │   ├── DojoExtensions.tsx          # Samvaad Voice Tutor (with mic), SRT export & Cowork handoff
│   │   ├── FlashcardsView.tsx          # SM-2 Active Recall Deck with typed check & 12-lang translation
│   │   └── IngestView.tsx              # PDF / image / text import via Document AI & Sarvam 105B
│   ├── lib/
│   │   ├── sm2.ts / cardRecall.ts      # Spaced repetition & Indic-safe typed-answer matching
│   │   ├── offlineRubric.ts            # Offline deterministic Feynman scoring fallback
│   │   └── sarvamWorkflows.ts          # Voice tutor turns, SRT builder, Cowork manifest helpers
│   └── server/
│       └── sarvamClient.ts             # Server-side Sarvam API wrappers (11/11 products)
└── public/                         # PWA icons, cover illustrations & manifest assets
```

---

## Live Demo

- **Web App:** https://ais-pre-2xozwl3duqiesgd6uj2qng-232895257624.asia-southeast1.run.app

<div align="center">
  <sub>Built with React 19, Vite, Tailwind CSS, Express, TypeScript, IndexedDB, and 11/11 Sarvam AI products.</sub>
</div>
