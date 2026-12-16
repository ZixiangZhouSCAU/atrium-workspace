# Atrium Roadmap

## v0.4.0 (Current — Public Open-Source Alpha)
- [x] Remove hardcoded personal profile & separate Demo / Blank workspace modes
- [x] Fix database re-seeding on empty business tables
- [x] Symmetric full-table & attachment backup/restore (excluding secrets)
- [x] Configurable sidebar module visibility
- [x] Open-source documentation, MIT license, and GitHub Actions CI

## v0.5.0 — Reliability & Security Hardening
- [ ] OS keychain / Electron `safeStorage` integration for API keys
- [ ] Unified local session token middleware for backend routes
- [ ] Automated scheduled backups & trash/recycle bin recovery
- [ ] Standalone Markdown / BibTeX / CSV export per module

## v0.6.0 — Unified Knowledge Graph & UX Polish
- [ ] Stable object IDs for wikilinks (rename-safe cross-module references)
- [ ] Centralized JSON i18n locale files (`zh-CN`, `en-US`, community translations)
- [ ] Split large feature pages into modular directories with strict TypeScript interfaces

## v0.7.0 — Native Installers & Releases
- [ ] Electron Builder packaging for Windows (`Setup.exe` & `Portable.zip`)
- [ ] Dynamic port allocation & single-instance lock
- [ ] macOS (`.dmg`) & Linux (`.AppImage`) builds
