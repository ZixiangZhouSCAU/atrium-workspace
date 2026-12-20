# Changelog

All notable changes to **Atrium** are documented in this file.

## [0.5.0] - 2026-12-20

这次更新把论文、项目和小记串联起来。你可以从一条记录找到相关资料，核对准备交给 AI 的摘录，再把回答保存为一篇新小记。

### 下载与安装

| 文件 | 适用场景 |
| --- | --- |
| Atrium-Setup-0.5.0-x64.exe | Windows 64 位安装版，支持选择安装目录 |
| Atrium-Portable-0.5.0-x64.exe | Windows 64 位免安装版，数据仍保存在用户目录 |
| Atrium-0.5.0-Android.apk | Android 正式签名版，需连接已升级的 Atrium 服务器 |
| SHA256SUMS.txt | 以上三个文件的 SHA-256 校验值 |

### 主要更新

- **知识中枢**。按标题检索论文、小记、项目与概念，沿关联记录返回原文。可预览并选择导入 Obsidian Markdown、Zotero RDF 或 JSON。自动跳过重复项，保留原文件，不同步附件。
- **AI 助手**。提供每日整理、每周复盘、知识关联、实验分析、创作选题与目标检查。可核对所选材料和发送目标，回答可另存为草稿。
- **定期复盘**。在「系统设置 → AI 助手与接口」启用日、周、月计划。默认使用工作台统计，定期调用模型需单独授权。按服务端时间执行，本地服务运行时检查，云端访问仪表盘时补生成最近到期的草稿。
- **界面与操作**。统一桌面和手机端的 HeroUI 控件，改进项目图、求职跟踪、论文阅读、全局搜索与财务趋势图。

### 升级须知

1. 升级前请备份工作台和附件。自托管用户请先将服务端升级到 v0.5.0，再连接新版 Android 客户端。
2. 旧 Android 调试包与正式包签名不同，无法覆盖安装。请先确认服务器数据、登录信息及本地备份可用，再卸载旧调试版并安装正式版。卸载会清除应用本地数据。
3. Windows 文件未使用 Authenticode 证书签名。请从本仓库下载并用 PowerShell 的 Get-FileHash 与 SHA256SUMS.txt 核对。
4. 本次通过自动化测试、浏览器多尺寸回归和安装包静态校验。未在 Android 真机或真实外部模型上验证。

[使用指南](https://github.com/ZixiangZhouSCAU/atrium-workspace/blob/v0.5.0/docs/knowledge-hub.zh-CN.md) · [合并记录 #1](https://github.com/ZixiangZhouSCAU/atrium-workspace/pull/1)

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
