# AIEmailAssistant

An automated email processing system built with **Next.js 16** that uses a local **Ollama + Qwen** AI model to generate intelligent email replies and a **Postmark** webhook for inbound email handling. Includes a dashboard for contact management, message logging, and broadcast messaging.

---

## Architecture

```
Inbound Email → Postmark Webhook → API Route → Ollama (Qwen2.5:3b) → Postmark Reply
                                                               ↓
                                                     SQLite (messages + contacts)
                                                               ↓
                                                     Dashboard (Next.js UI)
```

- **AI Inference**: Runs entirely locally via Ollama — no cloud API keys or external LLM services required.
- **Email Delivery**: Postmark handles inbound webhooks and outbound transactional email.
- **Storage**: Lightweight SQLite database via Drizzle ORM.
- **UI**: Server-side rendered dashboard with React 19 and Tailwind CSS 4.

---

## Features

- **Automated Email Replies** — Inbound emails are processed by a local Qwen model and responded to with plain-text AI-generated replies.
- **Email Threading** — Replies include `In-Reply-To` and `References` headers for proper conversation threading.
- **Welcome Emails** — New contacts automatically receive a templated welcome email on first inbound message.
- **Message Logging** — All inbound and outbound messages are stored and viewable in a dashboard log.
- **Contact Management** — Dashboard displays all contacts with welcome email dispatch status.
- **Broadcast Messaging** — Send the same email to all contacts from the dashboard.
- **Quote Detection** — AI assistant ignores quoted/forwarded text and responds only to the new message content.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, React 19) |
| Language | TypeScript 5 |
| Database | SQLite via `better-sqlite3` + Drizzle ORM |
| Email Ingestion | Postmark Inbound Webhook |
| Email Sending | Postmark Server API |
| AI Inference | Ollama REST API + `fetch` (no SDK) |
| AI Model | `qwen2.5:3b` (local, self-hosted) |
| Styling | Tailwind CSS 4 |
| Linting | ESLint 9 / `eslint-config-next` |

---

## Prerequisites

- **Node.js** 20.x or higher
- **Ollama** installed and running locally ([install guide](https://ollama.com/download))
- **Postmark** account with a server token and active template

---

## Quick Start

### 1. Clone and enter the project

```bash
git clone https://github.com/SHYAMFRANCIS/AIEmailAssistant.git
cd AIEmailAssistant
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up Ollama

```bash
# Start Ollama (in a separate terminal)
ollama serve

# Pull the Qwen model
ollama pull qwen2.5:3b
```

### 4. Configure environment variables

Create a `.env.local` file in the project root:

```env
POSTMARK_SERVER_TOKEN=your_postmark_server_token
SENDER_EMAIL=your_email@example.com
```

Optional:

```env
OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=qwen2.5:3b
POSTMARK_WELCOME_TEMPLATE_ASLIAS=welcome
```

### 5. Push the database schema and start the dev server

```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

---

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Starts the development server (pushes DB schema first) |
| `npm run build` | Creates an optimized production build |
| `npm run start` | Starts the production server |
| `npm run lint` | Runs ESLint |
| `npm run db:push` | Pushes Drizzle schema to SQLite |

---

## Project Structure

```
├── app/
│   ├── layout.tsx              # Root HTML layout
│   ├── page.tsx                # Dashboard home page
│   ├── actions/
│   │   └── broadcast.ts        # Server action for email broadcasts
│   └── api/
│       └── inbound/
│           └── route.ts        # Postmark webhook → Ollama → reply
├── components/
│   ├── ContactList.tsx         # Contact list with welcome status
│   ├── EmailLog.tsx            # Message log with inbound/sent badges
│   └── BroadcastForm.tsx       # Broadcast email form
├── lib/
│   ├── ollama.ts               # Ollama inference (native fetch)
│   ├── email.ts                # Postmark email operations
│   ├── db.ts                   # SQLite schema and Drizzle queries
│   ├── types.ts                # Shared TypeScript types
│   └── prompts/
│       └── inbound-assistant.ts # AI system prompt
├── styles/                     # Tailwind + custom CSS
├── drizzle.config.ts           # Drizzle ORM config
├── next.config.ts              # Next.js config
├── tsconfig.json               # TypeScript config
├── eslint.config.mjs           # ESLint config
└── package.json                # Dependencies and scripts
```

---

## How It Works

### 1. Inbound Email

A sender emails your Postmark inbound address. Postmark sends a webhook `POST` to `/api/inbound`.

### 2. Processing

The API route extracts the sender, subject, and body from the webhook payload. It checks whether the sender needs a welcome email, then sends the message body to the local Ollama server.

### 3. AI Reply

Ollama processes the message using the `qwen2.5:3b` model with the inbound assistant system prompt. The prompt instructs the model to reply in plain text, ignore quoted content, and keep responses concise.

### 4. Response Delivery

The AI-generated reply is sent back to the sender via Postmark, threaded with the original message ID using `In-Reply-To` and `References` headers.

### 5. Logging & Dashboard

Both the inbound message and the AI reply are saved to SQLite. The dashboard lets you browse the message log, view contacts, and send broadcast emails.

---

## Configuration Options

| Variable | Purpose | Default |
|----------|---------|---------|
| `POSTMARK_SERVER_TOKEN` | Postmark API token (required) | — |
| `SENDER_EMAIL` | Return address for outbound emails (required) | — |
| `OLLAMA_HOST` | Ollama server address | `http://localhost:11434` |
| `OLLAMA_MODEL` | Ollama model identifier | `qwen2.5:3b` |
| `POSTMARK_WELCOME_TEMPLATE_ASLIAS` | Postmark template alias for welcome emails | `welcome` |

---

## License

MIT