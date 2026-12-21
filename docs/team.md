# 团队版配置

桌面端负责采集，团队服务接收快照并保存选题、留言和个人创作记录。以下是自行部署的配置清单。只需本机使用时，运行 [本地体验](../README.md#本地体验) 即可。

## 服务端

- 准备独立的 Linux 主机、Python 3.10 或更高版本、bcrypt、systemd 和 Caddy。示例服务在本机回环地址监听 17836，和 Mac 采集端分机运行。
- 把 `cloud.py`、`push.py`、`studio_site.py` 放在 `/opt/topicdesk/`。在其 `public/` 子目录放入 `index.html`、`login.html`、`review.html`、`app.js`、`theme.js`、`style.css`、`quality.js`、`charts.js`、`signals.js`、`insights.js`。
- 在部署副本中统一替换 `yuntu.example.org`，包括服务端、前端、Mac 同步端和 `site.caddy`。用自己的 HTTPS 域名。不要把内部服务端口直接暴露到公网。
- `cloud.py` 的 `REVIEWERS` 是成员显示名，`LOGIN_REVIEWER` 把登录名映射到成员。示例中 `admin` 和 `editor` 对应同一个成员，部署前请按团队需要修改。保留登录校验使用的 `admin` 键，或同步修改校验逻辑。
- 在服务器私下创建 `/opt/topicdesk/users`，每行一个登录名、空格、bcrypt 密码哈希。登录名集合必须与 `LOGIN_REVIEWER` 完全相同。每个账号使用独立密码。服务通过 systemd 的 `LoadCredential` 读取此文件。
- 生成一份随机设备密钥，把原文单独存入 Mac 项目的 `data/cloud-device`，将去掉首尾空白后计算的 SHA-256 十六进制摘要存入服务器的 `/opt/topicdesk/device.sha256`。只授予所需的读取权限，切勿提交这两个文件。
- 参考 `topicdesk.service` 和 `site.caddy` 配置服务与反向代理。先确认未登录不能读取 `/api`，再启动 Mac 同步端。首次同步前确认域名和数据范围，因为快照包含选题、作品记录和笔记。

## 可选功能

- 需要飞书通知时再启用 `topicdesk-push.service`，在团队工作台单独填写自己的机器人地址。封面上传还需要在本地 `chrome.jxa` 的 `cardId` 填入自己的飞书卡片 ID。
- `studio_site.py` 提供独立创作复盘系统的接入接口。该系统的前端资源和设备端不在此仓库。无需接入时将 `studio_site.py` 的 `ROLES` 设置为 `{}`，隐藏入口。
- 原片拆解页提供一份虚构案例。可在自己的部署目录替换 `review.html`。
