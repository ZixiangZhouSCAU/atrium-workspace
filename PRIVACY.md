# Privacy Policy & Data Handling

Atrium is designed from the ground up as a **local-first** workspace. Your personal data stays on your own machine by default.

## 1. Local Storage
- All workspace entities (projects, journals, papers, credentials, transactions, tasks, and contacts) are stored locally in an SQLite database (`data/grados.sqlite`).
- Uploaded attachments (PDFs, certificate scans, background images) are stored locally under `data/uploads/`.
- The local API server binds exclusively to `127.0.0.1` (loopback) and is not exposed to your local network or the public internet.

## 2. External Network Requests (Opt-In / Explicit)
Atrium only initiates outbound network requests when you explicitly trigger a feature that requires external data:
- **AI Providers**: Only when you manually configure an API key and endpoint in **Settings → AI Assistant & API**. When enabled, Atrium's **Local PII Redaction Shield** automatically masks ID numbers, phone numbers, email addresses, and bank card numbers before sending prompts.
- **Paper Metadata Lookup**: When you paste an arXiv link/ID or DOI into the Paper Library importer (`export.arxiv.org` / `api.crossref.org`).
- **Weather Widget**: Queries `open-meteo.com` for the selected city with a 15-minute local cache and graceful offline fallback.

## 3. Backups & Credentials
- Full JSON backups exported from **Settings → Data & Backup** automatically strip sensitive secrets (`apiKey`, `authHash`, `authSalt`) so backup files can be stored safely without exposing credentials.
- You own 100% of your data and can export credentials to `.xlsx` or full workspace data to open JSON at any time.
