# Changelog

All notable changes to **Atrium** are documented in this file.

## [0.4.0] - 2026-12-16
### Added
- **Open-Source Public Release Preparation**: Removed personal hardcoded data, separated fictional demo workspace (`seed`) from blank workspace (`seedEmpty`), and added workspace mode reset controls.
- **Symmetric Full Backup & Restore**: Upgraded `/api/backup/export` and `/api/backup/import` to support all 19 SQLite tables + uploaded attachments with transactional rollback and automatic redaction of API keys and passcode hashes.
- **Modular Workspace Toggles**: Added sidebar module visibility management in Settings (hide unused modules without deleting data).
- **SiYuan-Style Live Markdown Journal**: Full live-preview block editing with interactive checkboxes, slash commands (`/`), `[[wikilinks]]`, code blocks, multi-line paste, and source toggle.
- **AI-Native Paper Research Workspace**: Dual-space design (Library & Radar + Focused PDF Reader), drag-and-drop PDF metadata extraction, arXiv/DOI resolver, selectable PDF text layer with floating AI actions, and 6-dimension reproduction/innovation digest.
- **3D Modular Growth Roadmap**: Interactive CSS 3D floating islands with orbit, pan, zoom, camera presets, and milestone cards.
- **Personal Vault Folder Auto-Import & `.xlsx` Export**: Batch folder scanning with smart categorization and categorized multi-sheet Excel export.
- **Editorial Dashboard Redesign**: Customizable landscape hero card, dedicated full-width finance strip with quick transaction entry, 7-day default Gantt chart, and 3D open diary book preview.
