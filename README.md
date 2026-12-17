<div align="center">

<img src="public/icon.png" alt="Atrium Logo" width="84" height="84" />

# Atrium

**A local-first, open-source workspace for learning, research, and personal growth.**

[![License: MIT](https://img.shields.io/badge/License-MIT-2563EB.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.4.0--alpha-0EA5E9.svg)](CHANGELOG.md)
[![CI](https://github.com/ZixiangZhouSCAU/atrium-workspace/actions/workflows/ci.yml/badge.svg)](https://github.com/ZixiangZhouSCAU/atrium-workspace/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-16A34A.svg)](https://nodejs.org/)
[![Local-First](https://img.shields.io/badge/Data-100%25%20Local%20SQLite-1E3A8A.svg)](PRIVACY.md)

[Website](https://zixiangzhouscau.github.io/atrium-workspace/) · [English](README.md) · [简体中文](README.zh-CN.md) · [Roadmap](ROADMAP.md) · [Privacy](PRIVACY.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## What is Atrium?

**Atrium** is an all-in-one, **local-first** desktop & web workspace built for university students, graduate researchers, and independent builders. Instead of scattering your projects, reading notes, papers, personal finances, credentials, and daily schedules across seven disconnected apps, Atrium unifies them in a single calm workspace backed by **your own local SQLite database**.

- **100% Local-First**: All data and attachments live on your machine (`data/grados.sqlite` & `data/uploads/`). No cloud lock-in, no telemetry.
- **Modular by Design**: Hide any module you don't need in **Settings → Modules** without losing data.
- **Bring Your Own AI**: Works offline with a built-in local knowledge engine, or connect OpenAI, Gemini, DeepSeek, OpenRouter, or local Ollama with an automatic **Local PII Redaction Shield**.

---

## Visual Tour

### Editorial Dashboard — Scenery Hero, Finance Strip, 7-Day Gantt & 3D Diary Book
![Atrium Dashboard](docs/screenshots/dashboard.png)

### SiYuan-Style Live Markdown Journal & Knowledge Graph
> Instant block-level Markdown rendering, interactive task checkboxes, `/` slash commands, `[[wikilinks]]`, and backlink graph.

![Atrium Journal](docs/screenshots/journal.png)

### AI-Native Paper Research Workspace
> Drag-and-drop PDF auto-extraction, arXiv/DOI one-click import, selectable PDF text layer with floating AI Q&A, 6-dimension reproduction/innovation digest, and multi-paper comparison matrix.

![Atrium Papers](docs/screenshots/papers.png)

### 3D Modular Growth Roadmap & Personal Vault
> Interactive 3D floating islands (orbit, pan, zoom, camera presets), batch folder auto-import for certificates/IDs, and categorized multi-sheet `.xlsx` export.

![Atrium Growth Roadmap](docs/screenshots/roadmap.png)

---

## Core Modules

| Module | Highlights |
| :--- | :--- |
| **Dashboard** | Customizable landscape hero card, dedicated finance overview with quick entry, 7-day minute-accurate Gantt timeline, and a 3D open diary book preview. |
| **Projects** | Dual-pane Markdown outline & interactive mind-map canvas with node notes and cross-module `[[wikilinks]]`. |
| **Daily Journal** | SiYuan-inspired live-preview Markdown editor, slash commands (`/`), bidirectional backlinks, and an ECharts knowledge graph. |
| **Research Papers** | Drag-and-drop PDF parsing (`pdfjs-dist`), arXiv/DOI metadata resolver, selectable PDF text layer with floating AI explain/translate/highlight toolbar, and reproduction-focused AI digest. |
| **Personal Vault** | Certificate & ID wallet, batch folder auto-categorization import, watermarked ID copy generator, categorized `.xlsx` export, and a 3D modular Growth Roadmap. |
| **Personal Finance** | Multi-account asset/liability tracking, animated category donut chart, calendar heatmap, bill import, budgets, and AA/reimbursement claims. |
| **Friends Map & Career** | Geographic contact map (Leaflet), interaction logs, job application pipeline, JD skill matching, and offer evaluation radar. |
| **AI Assistant** | Clean, distraction-free drawer supporting OpenAI-compatible APIs, local Ollama, and local workspace retrieval with PII masking. |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Desktop Shell** | Electron |
| **Frontend** | React 19, TypeScript 5.9, Vite 7, Tailwind CSS 4, Lucide Icons |
| **Visualization** | ECharts 6, Leaflet, PDF.js (`pdfjs-dist`), SheetJS (`xlsx`) |
| **Backend & Storage** | Node.js 22 (`node:sqlite`), Express 5, Multer |

---

## Quick Start

### Prerequisites
- **Node.js >= 22** (uses built-in `node:sqlite`)
- **npm >= 10**

### 1. Clone & Install
```bash
git clone https://github.com/ZixiangZhouSCAU/atrium-workspace.git
cd atrium-workspace
npm install
```

### 2. Run in Development Mode (Web)
```bash
npm run dev
```
Open `http://localhost:5173` in your browser.
- By default, first launch loads a **fictional demo dataset** so you can explore every module immediately.
- To start with a **completely blank workspace**, set `ATRIUM_EMPTY_INIT=1` before first run, or click **Settings → Data & Backup → Initialize Blank Workspace**.

### 3. Build & Run Locally (Production / Electron Desktop)
```bash
npm run build
npm start        # Starts local server at http://127.0.0.1:3001
npm run desktop  # Launches the Electron desktop app
```

### 4. Run Automated Tests
```bash
npm test
```

---

## Privacy, Security & Backup

- **Local Loopback Only**: The backend strictly listens on `127.0.0.1` and enforces origin checks.
- **Symmetric Full Backup**: Export and restore all 19 SQLite tables plus uploaded attachments atomically via **Settings → Data & Backup**.
- **Secret Exclusion**: Exported backups automatically exclude `apiKey`, `authHash`, and `authSalt`.
- **PII Redaction Shield**: Automatically masks sensitive identifiers (ID numbers, phones, emails, bank cards) before calling external LLM APIs.

See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md) for full details.

---

## Roadmap & Contributing

Atrium is currently at **v0.4.0 Alpha**. Check [ROADMAP.md](ROADMAP.md) for upcoming milestones (OS keychain secret storage, native Windows/macOS/Linux installers, rename-safe object IDs, and community i18n).

Contributions, bug reports, and ideas are warmly welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Released under the [MIT License](LICENSE).

## Windows x64 desktop

On Windows with Node.js 22.21.1 or later, run `npm install`, `npm test`, then `npm run dist:win`. The first build downloads Electron and NSIS tools. Use `npm run pack:win` for the unpacked directory alone. Run `node scripts/verify-win.mjs` to check port fallback, APIs and page loading with temporary data.

Under `release`, use Setup to choose a language and install location, run Portable directly, or keep the entire `win-unpacked` directory together and launch `Atrium.exe`. No system Node.js is required. All editions share `%APPDATA%\Atrium\data` unless you set `GRADOS_DATA`. Uninstalling through Windows Settings preserves data. See `%APPDATA%\Atrium\logs\server.log` for server logs.
