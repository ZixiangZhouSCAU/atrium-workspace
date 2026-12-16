# Contributing to Atrium

Thank you for your interest in contributing to **Atrium**!

## Development Setup

```bash
git clone https://github.com/ZixiangZhouSCAU/atrium-workspace.git
cd atrium-workspace
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Local Express + SQLite API: `http://127.0.0.1:3001`
- Optional blank workspace initialization: set `ATRIUM_EMPTY_INIT=1` before first start.

## Running Checks & Tests

Before submitting a Pull Request, please make sure both build and tests pass:

```bash
npm run build
npm test
```

## Pull Request Guidelines
- Keep PRs focused on a single feature, bugfix, or refactor.
- Never commit personal databases (`data/`), API keys, or real personal information.
- Follow existing TypeScript and React conventions, and provide screenshots for UI changes.
