# 阿里云 ECS 云端多账号部署指南（Windows 与 Android 互通）

本指南适用于 **2 核 2G 及以上** 的阿里云 ECS（Ubuntu / Alibaba Cloud Linux / CentOS），通过 Docker Compose 一键部署 **Atrium 多账号云端服务**。

---

## 一、架构与数据存储说明

- **账号与会话库**：`./cloud-data/accounts.sqlite`（仅存加盐哈希密码与 Token 摘要，不存明文密码/Token）
- **用户隔离数据**：每位注册用户拥有独立隔离目录 `./cloud-data/users/<userId>/grados.sqlite` 与 `./cloud-data/users/<userId>/uploads/`，从物理层面杜绝跨账号越权。
- **双端实时互通**：Windows 桌面端与 Android APK 登录同一个账号后，读写同一云端工作台，实时同步。

---

## 二、阿里云安全组放行端口

在阿里云控制台 → **云服务器 ECS** → **安全组** → **配置规则（入方向）** 中添加：
- 测试期（IP 直连）：放行 TCP `3001`（或你在 `.env` 中自定义的 `PORT`）。
- 后续绑定域名（HTTPS）：放行 TCP `80` 和 `443`，并关闭 `3001` 对公网的直接暴露。

---

## 三、在 ECS 上部署（约 3 分钟）

### 1. 安装 Docker 与 Docker Compose（若未安装）
```bash
curl -fsSL https://get.docker.com | sh
sudo systemctl enable --now docker
```

### 2. 上传项目代码并准备 `.env`
```bash
git clone <你的仓库地址> atrium-workspace
cd atrium-workspace
cp .env.example .env
```

编辑 `.env`（IP 直连测试期示例）：
```env
PORT=3001
BIND_ADDRESS=0.0.0.0
ATRIUM_TRUST_PROXY=0
ATRIUM_CORS_ORIGINS=
ATRIUM_REMOTE_ORIGINS=https://api.openai.com
```

> 说明：`BIND_ADDRESS=0.0.0.0` 允许手机与外部网络访问；如果你后续配合 Nginx/Caddy 反向代理域名，可将 `BIND_ADDRESS` 改回 `127.0.0.1` 并把 `ATRIUM_TRUST_PROXY` 设为 `1`。

### 3. 启动云端服务
```bash
docker compose up -d --build
```

### 4. 验证服务是否启动成功
```bash
curl http://127.0.0.1:3001/api/health
```
返回 `{"ok":true,"version":"0.4.0","mode":"cloud"}` 即表示部署成功！

---

## 四、Windows 桌面端与 Android APK 互通使用

1. **Windows 桌面端**：
   - 打开安装好的 Atrium → 点击右上角锁图标或「设置 → 安全与账号 → 登录云端账号」。
   - 在登录界面选择 **「云端账号（多端互通）」**，服务器地址填 `http://<你的ECS公网IP>:3001`，点击 **「测试连通」**。
   - 注册一个账号（邮箱 + 6 位以上密码）并登录。
2. **Android 手机端（APK）**：
   - 获取 APK：推送代码到 GitHub 后，在仓库 **Actions → Build Android APK** 中点击下载 `Atrium-Android-APK`（或在装有 Android Studio 的电脑上运行 `npm run apk:debug` 生成 `android/app/build/outputs/apk/debug/app-debug.apk`）。
   - 安装到手机后打开 Atrium，输入同一个服务器地址 `http://<你的ECS公网IP>:3001` 并使用同一个邮箱与密码登录，即可与电脑实时互通。

---

## 五、日常备份与后续升级 HTTPS（绑定已备案域名）

### 1. 定时备份数据（推荐每天凌晨备份）
只需打包持久化目录 `./cloud-data/`：
```bash
tar -czf /root/atrium-backup-$(date +%F).tar.gz -C /path/to/atrium-workspace cloud-data
```

### 2. 备案域名后开启 HTTPS（Caddy 最简方案）
当你的域名完成阿里云 ICP 备案并解析到 ECS 公网 IP 后，将 `.env` 中 `BIND_ADDRESS=127.0.0.1`、`ATRIUM_TRUST_PROXY=1`，并在 ECS 上安装 Caddy 配置：
```caddy
atrium.yourdomain.com {
    reverse_proxy 127.0.0.1:3001
}
```
Caddy 会自动申请并续期免费 HTTPS 证书，客户端将服务器地址改为 `https://atrium.yourdomain.com` 即可。
