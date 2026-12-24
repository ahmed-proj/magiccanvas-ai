# MagicCanvas AI — AI Creative Studio

A modern, responsive AI image and video generation studio built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **Shadcn-style Radix UI**, **Framer Motion**, **React Hook Form + Zod**, **IndexedDB**, and the **official Magic Hour Node.js SDK (`magic-hour`)**.

No separate backend server, Express/NestJS service, ORM, or external database required — deploy directly to Vercel.

---

## Features (All Powered by Official Magic Hour SDK v1)

| Tool                     | Route                   | SDK Method                                                                  |
| ------------------------ | ----------------------- | --------------------------------------------------------------------------- |
| **Text to Image**        | `/image`                | `client.v1.aiImageGenerator.create`                                         |
| **Text to Video**        | `/video`                | `client.v1.textToVideo.create`                                              |
| **Image to Video**       | `/image-to-video`       | `client.v1.imageToVideo.create`                                             |
| **AI Image Editor**      | `/editor`               | `client.v1.aiImageEditor.create` (all verified models including 1K editing) |
| **AI Text Assistant**    | `/text`                 | Google Gemini REST API (`GEMINI_API_KEY`, free tier available)              |
| **Uncensored Workspace** | `/uncensored`           | Isolated text-only chat via AI/ML API (`aimlapi/muse-glimmer-1.5-30b-uncensored`) |
| **Photo Face Swap**      | `/face-swap`            | `client.v1.faceSwapPhoto.create`                                            |
| **Video Face Swap**      | `/face-swap?tab=video`  | `client.v1.faceSwap.create`                                                 |
| **AI Outfit Swap**       | `/outfit-swap`          | `client.v1.aiClothesChanger.create`                                         |
| **Background Remover**   | `/background-remover`   | `client.v1.imageBackgroundRemover.create`                                   |
| **Image Upscaler**       | `/upscaler`             | `client.v1.aiImageUpscaler.create`                                          |
| **Lip Sync**             | `/lip-sync`             | `client.v1.lipSync.create`                                                  |
| **Account & Credits**    | `/settings`             | `client.v1.account.list`                                                    |
| **Credit Estimation**    | Live pill on every tool | `client.v1.estimate.image.list` / `client.v1.estimate.video.list`           |
| **Direct Asset Uploads** | Drag-and-drop uploader  | `client.v1.files.uploadUrls.create`                                         |
| **Generation History**   | `/history`              | Local **IndexedDB** + API refresh for expired signed URLs                   |

All model names, resolutions, durations, aspect ratios, prompt limits, and parameters are verified directly against `magic-hour@0.108.0` TypeScript declarations.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript (strict)
- **Styling:** Tailwind CSS v4 + custom dark/light theme tokens
- **UI Primitives:** Radix UI (Dialog, Select, Tabs, Tooltip, Switch, Slider, Label, Separator)
- **Motion & Icons:** Framer Motion + Lucide React
- **Forms & Validation:** React Hook Form + Zod (client & server)
- **Notifications:** Sonner toasts
- **Local Persistence:** IndexedDB (`idb`) for generation history + `localStorage` for UI preferences
- **AI Provider:** Official `magic-hour` Node.js SDK
- **Package Manager:** `pnpm`

---

## Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and add your Magic Hour API key from [magichour.ai/developer](https://magichour.ai/developer):

```bash
cp .env.example .env.local
```

```env
# Required (server-only, never prefix with NEXT_PUBLIC_)
MAGIC_HOUR_API_KEY=your_magic_hour_api_key_here

# Optional: Free-tier Google Gemini API key for AI Text Assistant (/text)
# Get yours at https://aistudio.google.com/apikey
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional: AI/ML API key for the isolated Uncensored workspace (/uncensored)
# Model: aimlapi/muse-glimmer-1.5-30b-uncensored (262,144 context, 32,768 max output)
# Endpoint: POST https://api.aimlapi.com/v1/chat/completions
AIMLAPI_KEY=your_aimlapi_key_here

# Optional: protect credit-consuming endpoints when deployed publicly
STUDIO_ACCESS_TOKEN=

# Optional: rate limiting & upload size guards
RATE_LIMIT_MAX_REQUESTS=20
RATE_LIMIT_WINDOW_MS=60000
MAX_UPLOAD_IMAGE_MB=20
MAX_UPLOAD_VIDEO_MB=100
MAX_UPLOAD_AUDIO_MB=30
```

> **Security:** `.env.local` is gitignored. Never expose `MAGIC_HOUR_API_KEY` to client bundles or paste API keys into chat.

### 3. Run Locally

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and visit **Settings & API** (`/settings`) to verify your live connection and credit balance.

---

## Architecture & Security

- **Centralized Server Service (`src/lib/server/magic-hour.ts`):** Initializes a singleton `Client({ token, timeout: 30_000 })`, dispatches all 10 generation tools, polls image/video project status, estimates credit costs, creates signed upload URLs, and normalizes API errors (`INVALID_API_KEY`, `INSUFFICIENT_CREDITS`, `FORBIDDEN`, `RATE_LIMITED`, `VALIDATION_ERROR`, `TIMEOUT`, `GENERATION_FAILED`) without leaking credentials.
- **Route Handlers (`src/app/api/*`):**
  - `GET /api/account` — Verifies API key and returns balance, tier, and subscription summary.
  - `POST /api/estimate` — Returns live credit estimates from Magic Hour's estimate APIs (and documented official per-second rates for Lip Sync).
  - `POST /api/upload-url` — Validates asset type, extension, and size before issuing a pre-signed upload URL so large video/audio files upload directly to Magic Hour storage (avoiding Vercel's 4.5 MB body limit).
  - `POST /api/generate` — Validates payloads with Zod discriminated unions, enforces rate limits and optional access passcode, and starts the generation job.
  - `GET /api/projects/[kind]/[id]` — Polls project status and returns fresh signed media download URLs.
  - `DELETE /api/projects/[kind]/[id]` — Deletes a remote project from Magic Hour.
  - `POST /api/text` — Regular AI Text Assistant endpoint (Google Gemini REST API).
  - `GET / POST /api/uncensored/chat` — Isolated Uncensored text-only chat endpoint calling `POST https://api.aimlapi.com/v1/chat/completions` with `aimlapi/muse-glimmer-1.5-30b-uncensored`, server-side `AIMLAPI_KEY`, context-window trimming (`262,144` tokens), and max output clamping (`32,768` tokens).
  - `GET /api/download` — Safe attachment download proxy strictly allowlisting official `https://*.magichour.ai` hosts to prevent SSRF.
- **Rate Limiting (`src/lib/server/rate-limit.ts`):** Sliding-window per-IP limiter across route buckets returning standard `429` + `Retry-After` headers. _(For high-traffic multi-region production on Vercel, consider backing this with Upstash Redis / Vercel KV.)_
- **Deployment Access Guard (`src/lib/server/access-guard.ts`):** When `STUDIO_ACCESS_TOKEN` is configured, all credit-consuming routes require a matching `x-studio-access-token` header checked using `crypto.timingSafeEqual`.
- **IndexedDB Persistence (`v3`):** Regular media history (`generations`), regular text assistant history (`textGenerations`, shown in `/history` under **Chat History**), uploaded media blobs (`uploads`), and Uncensored multi-turn conversations (`uncensoredConversations`) are stored in completely separate IndexedDB object stores. Switching between workspaces preserves each history independently.
- **Uncensored Workspace Toggle:** Enable or disable the **Uncensored** navigation item in **Settings → Uncensored Workspace** (`localStorage` persisted). The workspace uses its own isolated shell, sidebar, settings (system prompt, temperature, max output tokens), and chat history.
- **Delete Confirmations:** Every destructive action (uploaded file removal, history item deletion, remote Magic Hour project deletion, text history deletion, and clear-all actions) requires explicit confirmation via `ConfirmDeleteDialog`.

---

## Optional: Magic Hour MCP & CLI

### Magic Hour MCP

Add the official Magic Hour MCP endpoint to your AI assistant configuration:

```json
{
  "mcpServers": {
    "magic-hour": {
      "url": "https://mcp.magichour.ai/"
    }
  }
}
```

### Magic Hour CLI

```bash
# Install on macOS / Linux
curl -fsSL https://magichour.ai/install.sh | sh

# Windows (Scoop)
scoop bucket add magic-hour https://github.com/magichourhq/scoop-bucket
scoop install magic-hour/mh

# Authenticate & verify
mh login
mh whoami
```

---

## Scripts

```bash
pnpm dev       # Start development server
pnpm build     # Create production build
pnpm start     # Start production server
pnpm lint      # Run ESLint
```

---

## Deploy to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in Vercel (framework preset: **Next.js**).
3. Add environment variables in **Project Settings → Environment Variables**:
   - `MAGIC_HOUR_API_KEY` (required)
   - `STUDIO_ACCESS_TOKEN` (strongly recommended for public URLs to prevent unauthorized credit consumption)
4. Deploy — no external backend or database needed.

---

## References

- [Magic Hour Quick Start Docs](https://docs.magichour.ai/get-started/quick-start)
- [Magic Hour Node.js SDK (`magic-hour`)](https://www.npmjs.com/package/magic-hour)
- [Magic Hour Developer Portal](https://magichour.ai/developer)
