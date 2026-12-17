<div align="center">

<img src="public/icon.png" alt="Atrium Logo" width="84" height="84" />

# Atrium

**面向学习、科研与个人成长的本地优先开源工作台**

[![License: MIT](https://img.shields.io/badge/License-MIT-2563EB.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.4.0--alpha-0EA5E9.svg)](CHANGELOG.md)
[![CI](https://github.com/ZixiangZhouSCAU/atrium-workspace/actions/workflows/ci.yml/badge.svg)](https://github.com/ZixiangZhouSCAU/atrium-workspace/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-16A34A.svg)](https://nodejs.org/)
[![Local-First](https://img.shields.io/badge/数据存储-100%25%20本地%20SQLite-1E3A8A.svg)](PRIVACY.md)

[产品官网](https://zixiangzhouscau.github.io/atrium-workspace/) · [English](README.md) · [简体中文](README.zh-CN.md) · [开发路线](ROADMAP.md) · [隐私说明](PRIVACY.md) · [参与贡献](CONTRIBUTING.md)

</div>

---

## Atrium 是什么？

**Atrium** 是一款为大学生、硕博研究生、科研人员与独立开发者打造的**本地优先（Local-First）开源个人工作台**。它把项目管理、每日小记、论文研读、个人档案与成长路线、个人财务、人脉地图与求职规划整合在同一个克制清爽的桌面应用中，所有数据由你自己掌控。

- **100% 本地优先**：全部业务数据与附件（PDF、证书扫描件、自定义背景）均存储在你本地的 SQLite 数据库与本地目录中，无云端锁定、无后台遥测。
- **模块化按需开关**：在 **系统设置 → 常规与语言 → 模块管理** 中可自由隐藏不需要的侧边栏模块，隐藏入口但完整保留数据。
- **自带本地知识引擎 & 可选接管 AI**：不配 API Key 也能开箱检索工作台数据；接入 OpenAI、Gemini、DeepSeek、OpenRouter 或本地 Ollama 时，内置 **本地隐私脱敏护盾** 自动屏蔽身份证、手机号、邮箱与银行卡。

---

## 界面预览

### 首页工作台 — 自定义风景顶栏、专属记账条、7 日甘特图与立体日记书
![Atrium 首页](docs/screenshots/dashboard.png)

### 思源笔记风格实时渲染 Markdown 小记与知识谱图
> 块级即时渲染、渲染态直接勾选待办、`/` 斜杠命令、`[[双链]]` 补全与双向链接网络。

![Atrium 每日小记](docs/screenshots/journal.png)

### AI 时代科研论文研读台
> 拖入 PDF 自动提取元数据与正文、arXiv/DOI 一键解析、原生可划词 PDF 文本层 + 浮动 AI 解释/翻译/高亮、面向科研复现与找创新点的六维主动拆解。

![Atrium 论文研读](docs/screenshots/papers.png)

### 3D 模块化成长路线与个人档案库
> 可自由旋转/平移/缩放的 3D 立体浮岛成长航道、支持上传文件夹自动分类解析入库，以及按材料类型分 Sheet 导出 `.xlsx` 表格。

![Atrium 3D 成长路线](docs/screenshots/roadmap.png)

---

## 核心功能模块

| 模块 | 核心特性 |
| :--- | :--- |
| **首页总览** | 可自定义风景背景的顶部信息卡片、整行专属记账总览与快捷「记一笔」、默认未来 7 天任务甘特时间轴（超 3 项自动滑动）、双栏立体 UI 日记书。 |
| **项目管理** | Markdown 大纲与交互式思维导图双栏联动，支持节点笔记与跨模块 `[[双链]]`。 |
| **每日小记** | 思源笔记风格无框实时渲染 Markdown 编辑器、斜杠菜单 `/`、源码切换、反链网络与 ECharts 知识谱图。 |
| **论文研读** | 文献总台 + 全屏沉浸研读双空间；拖入 PDF / 粘贴 arXiv 或 DOI 一键入库；PDF.js 高清画布 + 可划词文本层 + 科研复现/找创新点 AI 导读与问答。 |
| **个人档案** | 证书荣誉墙、证件卡包、水印复印件生成、**上传文件夹自动分类解析**、**分类型 `.xlsx` 导出**，以及 **3D 模块化成长路线图**。 |
| **个人财务** | 多账户资产负债管理、动效分类环形图、消费日历热力图、账单导入、定高滑动流水明细、预算与报销/AA 追踪。 |
| **好友地图 & 求职** | 基于 Leaflet 的好友地理分布地图、联系记录、求职投递看板、JD 技能匹配与 Offer 评分雷达图。 |
| **AI 助手** | 极简无边框侧边栏，支持 OpenAI 兼容接口、本地 Ollama 与工作台上下文问答，路由与上下文偏好统一收敛在设置中心。 |

---

## 技术栈

| 层级 | 技术选型 |
| :--- | :--- |
| **桌面壳** | Electron |
| **前端** | React 19, TypeScript 5.9, Vite 7, Tailwind CSS 4, Lucide Icons |
| **可视化与解析** | ECharts 6, Leaflet, PDF.js (`pdfjs-dist`), SheetJS (`xlsx`) |
| **后端与存储** | Node.js 22 (`node:sqlite`), Express 5, Multer |

---

## 快速开始

### 环境要求
- **Node.js >= 22**（使用 Node 内置 `node:sqlite`）
- **npm >= 10**

### 1. 克隆并安装依赖
```bash
git clone https://github.com/ZixiangZhouSCAU/atrium-workspace.git
cd atrium-workspace
npm install
```

### 2. 开发模式运行（Web）
```bash
npm run dev
```
在浏览器打开 `http://localhost:5173`。
- 首次启动默认加载**完全虚构的示例演示数据**，方便立即体验各模块；
- 如需从**纯空白工作台**开始，可在首次运行前设置环境变量 `ATRIUM_EMPTY_INIT=1`，或在界面中进入 **系统设置 → 数据与备份 → 初始化空白工作台**。

### 3. 本地构建与桌面端运行
```bash
npm run build
npm start        # 启动本地服务 http://127.0.0.1:3001
npm run desktop  # 启动 Electron 桌面客户端
```

### 4. 运行自动化测试
```bash
npm test
```

---

## 隐私、安全与数据备份

- **仅限本机访问**：后端服务严格监听 `127.0.0.1`，不向局域网或公网暴露。
- **全量对称备份与恢复**：在 **系统设置 → 数据与备份** 中可一键导出/恢复全部 19 张数据表与上传附件，事务级执行并在异常时自动回滚。
- **备份自动剔除敏感凭据**：导出备份时自动移除 `apiKey`、`authHash` 与 `authSalt`，避免密钥泄露。
- **本地隐私脱敏护盾**：向云端模型发送内容前自动屏蔽身份证、手机号、邮箱与银行卡号。

详细说明请查阅 [PRIVACY.md](PRIVACY.md) 与 [SECURITY.md](SECURITY.md)。

---

## 发展路线与参与贡献

当前版本为 **v0.4.0 Alpha**。欢迎查看 [ROADMAP.md](ROADMAP.md) 了解后续规划（系统凭据链存储、Windows/macOS/Linux 原生安装包、稳定对象 ID 双链、社区多语言包等），并阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 参与共建。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。

## Windows x64 桌面版

在 Windows 上使用 Node.js 22.21.1 或更新版本，依次执行 `npm install`、`npm test` 和 `npm run dist:win`。首次构建需要联网下载 Electron 和 NSIS 工具。仅生成解压版可用 `npm run pack:win`。构建后运行 `node scripts/verify-win.mjs`，用临时数据检查端口冲突、API 和页面加载。

在 `release` 中运行 Setup 安装向导选择语言和目录，或直接启动 Portable。使用解压版时请保留整个 `win-unpacked` 目录，双击其中的 `Atrium.exe`。运行时无需安装 Node.js。各版本默认共用 `%APPDATA%\Atrium\data`，可通过 `GRADOS_DATA` 覆盖。通过 Windows 设置卸载时保留数据。服务日志位于 `%APPDATA%\Atrium\logs\server.log`。
