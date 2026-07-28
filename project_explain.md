# AIEmailAssistant — Project Documentation

## Overview

AIEmailAssistant is a Next.js 16 web application that provides an automated email processing system. It receives inbound emails through a Postmark webhook, enriches them using a local Ollama-powered AI inference engine (Qwen model), and sends intelligent replies back to the sender via Postmark. The application also includes a dashboard for viewing email logs, managing contacts, and broadcasting messages to all contacts.

---

## Architecture

```
Inbound Email → Postmark Webhook → API Route → Ollama (Qwen) → Postmark Reply
                                                        ↓
                                              SQLite (messages + contacts)
                                                        ↓
                                              Dashboard (Next.js UI)
```

### Data Flow

1. **Inbound**: An incoming email triggers a `POST` request to the Postmark webhook endpoint (`/api/inbound`).
2. **Parse**: The payload is extracted — sender email, display name, subject, message body, and message ID.
3. **AI Processing**: The message body is sent to the local Ollama server hosting the `qwen2.5:3b` model along with a system prompt that defines email assistant behavior.
4. **Reply**: The AI-generated plain-text reply is sent back to the sender via Postmark's email API, threaded using `In-Reply-To` and `References` headers.
5. **Storage**: Both the inbound message and the AI reply are persisted to SQLite for audit and logging.
6. **Dashboard**: A Next.js-rendered UI displays contacts, message logs, and provides a broadcast form.

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, React 19) |
| Language | TypeScript 5 |
| Database | SQLite via `better-sqlite3` + Drizzle ORM |
| Email Ingestion | Postmark Inbound Webhook |
| Email Sending | Postmark Server API (`postmark` npm package) |
| AI Inference | Ollama REST API (`fetch`-based, no SDK) |
| AI Model | `qwen2.5:3b` (local, self-hosted) |
| Styling | Tailwind CSS 4 (via `@tailwindcss/postcss`) |
| Linting | ESLint 9 with `eslint-config-next` |

---

## File Structure

```
AIEmailAssistant/
├── app/
│   ├── layout.tsx              # Root layout — wraps all pages with HTML shell
│   ├── page.tsx                # Home page — dashboard with contacts, logs, broadcast
│   ├── actions/
│   │   └── broadcast.ts        # Server action for sending broadcast emails
│   └── api/
│       └── inbound/
│           └── route.ts        # Postmark webhook handler — AI reply orchestration
├── components/
│   ├── ContactList.tsx         # Renders the list of contacts with welcome status
│   ├── EmailLog.tsx            # Renders the message log with inbound/sent badges
│   └── BroadcastForm.tsx       # Client-side form for broadcasting to all contacts
├── lib/
│   ├── ollama.ts               # Ollama inference utility (native fetch)
│   ├── email.ts                # Postmark email sending functions
│   ├── db.ts                   # Drizzle ORM — SQLite schema and queries
│   ├── types.ts                # Shared TypeScript types
│   └── prompts/
│       └── inbound-assistant.ts # System prompt for the Qwen AI assistant
├── styles/
│   ├── index.css               # CSS entry point — imports Tailwind and custom styles
│   ├── tokens.css              # Design tokens (CSS custom properties)
│   ├── base.css                # Tailwind theme bridge + body defaults
│   └── ui.css                  # Component-specific utility classes
├── drizzle.config.ts           # Drizzle ORM configuration (SQLite dialect)
│   └── next.config.ts          # Next.js configuration (minimal defaults)
├── tsconfig.json               # TypeScript compiler configuration
├── eslint.config.mjs           # ESLint configuration (Next.js core web vitals + TS)
├── package.json                # Project dependencies and scripts
└── email-template.html         # HTML template for Postmark welcome emails
```

---

## Features and Functions

### 1. Inbound Email Processing (`app/api/inbound/route.ts`)

The core API route that handles incoming emails via Postmark webhooks.

**Functions used:**

| Import | Source | Purpose |
|--------|--------|---------|
| `NextResponse` | `next/server` | Returns HTTP responses for the webhook endpoint |
| `saveMessage` | `@/lib/db` | Persists inbound and outbound messages to SQLite |
| `upsertContactFromInbound` | `@/lib/db` | Inserts or updates contact info from sender email |
| `shouldSendWelcome` | `@/lib/db` | Checks if a welcome email has already been sent to this contact |
| `markWelcomeSent` | `@/lib/db` | Marks a contact as having received the welcome email |
| `sendWelcomeEmail` | `@/lib/email` | Sends a welcome email via Postmark using a templated message |
| `sendAssistantReplyEmail` | `@/lib/email` | Sends the AI-generated reply back to the sender via Postmark |
| `inboundAssistantSystemPrompt` | `@/lib/prompts/inbound-assistant` | System prompt defining AI assistant behavior |
| `ollamaChat` | `@/lib/ollama` | Sends user message to Ollama and returns the AI-generated reply |

**Execution steps:**

1. Parses the `InboundPayload` from the Postmark webhook JSON body.
2. Extracts sender email, display name, subject, plain-text body, and message ID.
3. Skips empty messages early with a `{status: "empty message, skipped"}` response.
4. Upserts the sender as a contact in the database.
5. If the contact has not received a welcome email, sends one via Postmark template.
6. Saves the inbound message to the message log.
7. Calls `ollamaChat()` to generate an AI reply using the Qwen model.
8. Sends the AI reply back to the sender via Postmark with proper threading headers.
9. Saves the outbound reply to the message log.
10. Returns `{status: "ok"}` to Postmark.

**Error handling:** Errors during welcome email or Ollama processing are caught and logged. If Ollama fails, a fallback reply is sent ("Sorry, I was unable to generate a response right now.").

---

### 2. Ollama Inference Utility (`lib/ollama.ts`)

A lightweight module that communicates with the local Ollama server using native `fetch` — no external SDK required.

**`ollamaChat(systemPrompt, userMessage, timeoutMs?)`**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `systemPrompt` | `string` | — | The system-level instructions sent to the model |
| `userMessage` | `string` | — | The actual user message to process |
| `timeoutMs` | `number` | `30000` | Request timeout in milliseconds |

**Returns:** `Promise<string>` — the AI-generated response text.

**Behavior:**

- Reads `OLLAMA_HOST` (default `http://localhost:11434`) and `OLLAMA_MODEL` (default `qwen2.5:3b`) from environment variables.
- Sends a `POST` request to `{OLLAMA_HOST}/api/chat` with a JSON body containing the model name, message thread (system + user), and streaming disabled.
- Includes `AbortController` with configurable timeout for resilience against hanging requests.
- Validates the response structure (`data.message.content`) before returning.
- Throws descriptive errors on HTTP failures or malformed responses.

---

### 3. Postmark Email Functions (`lib/email.ts`)

Handles all email delivery through Postmark's Server API.

**Functions:**

| Function | Signature | Purpose |
|----------|-----------|---------|
| `getPostmark()` | `() => ServerClient` | Lazy-initializes and returns a Postmark `ServerClient` using `POSTMARK_SERVER_TOKEN` |
| `requireSender()` | `() => string` | Returns `SENDER_EMAIL` env var or throws |
| `sendAssistantReplyEmail()` | `(args: AssistantReplyEmailParams) => Promise<void>` | Sends the AI reply with `In-Reply-To` and `References` headers for email threading |
| `sendWelcomeEmail()` | `(to: string, displayName: string \| null) => Promise<void>` | Sends a templated welcome email using a Postmark template |
| `sendBroadcastEmails()` | `(contacts, subject, body) => Promise<number>` | Sends the same email to all contacts on the `broadcast` message stream, returns count |

**Threading:** Replies include `In-Reply-To` and `References` headers set to the original message ID, ensuring proper email conversation threading in the sender's inbox.

---

### 4. Database Layer (`lib/db.ts`)

SQLite-based persistence using Drizzle ORM with `better-sqlite3`.

**Schema:**

| Table | Columns | Purpose |
|-------|---------|---------|
| `messages` | `id`, `threadId`, `role` (`"user"` \| `"assistant"`), `content`, `createdAt` | Stores all inbound and outbound messages |
| `contacts` | `id`, `email`, `displayName`, `welcomeSentAt`, `createdAt`, `updatedAt` | Tracks contacts and whether they received a welcome email |

**Functions:**

| Function | Signature | Purpose |
|----------|-----------|---------|
| `saveMessage()` | `(threadId, role, content) => Promise<void>` | Inserts a message into the database |
| `getRecentMessageLog()` | `(limit?: number) => Promise<MessageLogRow[]>` | Retrieves recent messages ordered by creation date descending |
| `upsertContactFromInbound()` | `(email, displayName) => Promise<void>` | Inserts a new contact or updates an existing one on conflict |
| `markWelcomeSent()` | `(email) => Promise<void>` | Sets `welcomeSentAt` timestamp for a contact |
| `shouldSendWelcome()` | `(email) => Promise<boolean>` | Returns `true` if the contact has not yet received a welcome email |
| `getAllContacts()` | `() => Promise<ContactRow[]>` | Returns all contacts ordered by email address |

**Configuration:** Uses WAL (Write-Ahead Logging) mode for concurrent read performance.

---

### 5. Prompt System (`lib/prompts/inbound-assistant.ts`)

Defines the system prompt that instructs the Qwen AI model on how to behave as an email assistant.

**Prompt instructions:**

1. Be a helpful, concise, and direct email assistant.
2. Output plain text only — no markdown formatting.
3. Treat each email independently (no cross-message memory).
4. Detect and ignore quoted/forwarded text — answer only the new content.
5. Recognize common quote markers: `"On … wrote:"`, `"From:"`, `"---Original Message---"`, and `">`" lines.
6. If the visible new content is empty, ask the user what they need.

The prompt is joined with newline separators (`\n`) for Ollama's chat API format.

---

### 6. Dashboard UI (`app/page.tsx`)

The home page provides three sections rendered in parallel:

| Section | Component | Data Source | Description |
|---------|-----------|-------------|-------------|
| **Contacts** | `ContactList` | `getAllContacts()` | Lists all contacts with welcome email status |
| **Email Log** | `EmailLog` | `getRecentMessageLog(200)` | Displays the last 200 messages with inbound/sent badges |
| **Broadcast** | `BroadcastForm` | `useActionState(sendBroadcast)` | Form to send a broadcast email to all contacts |

**`dynamic = "force-dynamic"`** ensures the page is server-rendered on every request rather than statically generated.

---

### 7. Broadcast Functionality (`app/actions/broadcast.ts` + `components/BroadcastForm.tsx`)

**Server Action — `sendBroadcast(prevState, formData)`**

1. Extracts `subject` and `body` from the `FormData`.
2. Validates that both fields are non-empty.
3. Fetches all contacts from the database.
4. Calls `sendBroadcastEmails()` to send the email to every contact via Postmark.
5. Returns a success message with the count of recipients, or an error message.

**Client Component — `BroadcastForm`**

- Uses React's `useActionState` hook to manage form state, pending status, and server action invocation.
- Displays success or error messages from the server action.
- Disables the submit button while the broadcast is in progress.

---

### 8. Type Definitions (`lib/types.ts`)

Centralized TypeScript types used across the application:

| Type | Purpose |
|------|---------|
| `InboundPayload` | Shape of the Postmark inbound webhook JSON |
| `MessageLogRow` | Shape of a message record from the database |
| `ContactRow` | Shape of a contact record from the database |
| `BroadcastContact` | Minimal contact shape for broadcast operations |
| `BroadcastState` | State shape for the broadcast form (error/success/sentCount) |
| `AssistantReplyEmailParams` | Parameters for sending an AI reply email |

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `POSTMARK_SERVER_TOKEN` | Yes | — | Postmark server API token for sending email |
| `SENDER_EMAIL` | Yes | — | The sender email address used in all outbound messages |
| `POSTMARK_WELCOME_TEMPLATE_ASLIAS` | No | `"welcome"` | Postmark template alias for welcome emails |
| `OLLAMA_HOST` | No | `"http://localhost:11434"` | Ollama server base URL |
| `OLLAMA_MODEL` | No | `"qwen2.5:3b"` | Ollama model identifier |

---

## Setup & Installation

### Prerequisites

- **Node.js** 20.x or higher
- **Ollama** installed and running locally

### Steps

```bash
# 1. Clone and enter the project directory
cd AIEmailAssistant

# 2. Install dependencies
npm install

# 3. Start Ollama and pull the model
ollama serve &
ollama pull qwen2.5:3b

# 4. Push the database schema
npm run db:push

# 5. Configure environment variables
# Create a .env.local file with:
#   POSTMARK_SERVER_TOKEN=your_postmark_token
#   SENDER_EMAIL=your_email@example.com

# 6. Run the development server
npm run dev
```

The application will be available at `http://localhost:3000`.

---

## Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `npm run db:push && next dev` | Pushes DB schema and starts the dev server |
| `build` | `npm run db:push && next build` | Produces an optimized production build |
| `start` | `next start` | Starts the production server |
| `lint` | `eslint` | Runs ESLint on the project |
| `db:push` | `drizzle-kit push` | Pushes Drizzle schema to the SQLite database |

---

## Key Design Decisions

1. **No cloud AI SDKs**: All AI inference uses native `fetch` against the local Ollama API. This eliminates dependency on cloud LLM providers, avoids API key management, and ensures data never leaves the local machine.

2. **SQLite + Drizzle ORM**: A file-based SQLite database kept in the project root (`emails.db`) simplifies deployment and requires no external database server.

3. **Postmark for email**: Postmark provides reliable transactional email delivery with webhook support for inbound processing and templated emails for onboarding.

4. **Plain-text replies**: The system prompt enforces plain-text output without markdown, ensuring emails render correctly in all mail clients.

5. **Thread-safe email replies**: `In-Reply-To` and `References` headers maintain conversation threading in the sender's email client.
