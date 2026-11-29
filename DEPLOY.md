# 长期开服指南

## 最快路径（Windows，双击即可）

把 `deploy\管理.bat` 双击打开，菜单里：

- `[1]` 立即后台常驻（node 服务端 + 隧道，关掉窗口也不会停）
- `[2]` 安装开机自启（登录 Windows 后自动运行，不需要管理员）
- `[3]` 安装 Tailscale（会弹 UAC，点是）
- `[4]` 开启固定公网地址（Tailscale Funnel，先完成 [3] 并登录）
- `[5]` 停止运行　`[6]` 卸载开机自启

> 沙箱/远程会话里无法代你点 UAC 和注册计划任务，所以这两步需要你亲自双击一次。



目标：**不依赖 AI 会话**，让游戏一直在线。四条路线，按"稳定 / 省事 / 花钱"排序。

| 路线 | 网址稳定 | 依赖你的电脑 | 花费 | 适合 |
|---|---|---|---|---|
| A. 部署到 Render | ✅ 固定 `https://xxx.onrender.com` | ❌ 不需要 | 免费（会休眠） | 想省事、电脑会关机 |
| B. 这台电脑 + Tailscale Funnel | ✅ 固定 `https://xxx.ts.net` | ✅ 需要 | 免费 | 电脑常开、不想注册云平台 |
| C. 这台电脑 + Cloudflare 命名隧道 | ✅ 固定自己的域名 | ✅ 需要 | 域名年费 | 有域名，想用自己的地址 |
| D. 只做本机开机自启 + 临时隧道 | ❌ 每次重启换地址 | ✅ 需要 | 免费 | 局域网自己和朋友玩 |

> 共同前提：服务端只有 **一个进程、一个端口**（HTTP 和 WebSocket 同端口），前端是纯静态文件，由同一进程托管，所以部署到任何能跑 Node 18+ 的地方都可以。

---

## A. 部署到 Render（推荐）

不占你的电脑，网址固定，别人随时能进。

1. 把 `pvz-duel` 目录推到一个 GitHub 仓库（公开或私有都行）。
2. 打开 <https://render.com> → **New** → **Web Service** → 连到你的仓库。
3. 参数（仓库里有 `render.yaml` 的话可以直接 **New → Blueprint** 一键完成）：

   | 项 | 值 |
   |---|---|
   | Runtime | Node |
   | Build Command | `npm install --omit=dev` |
   | Start Command | `node server/index.js` |
   | Health Check Path | `/healthz` |
   | Instance Type | Free |

4. 部署完成后拿到 `https://<服务名>.onrender.com`。

**免费实例的注意点**：15 分钟没有流量会休眠，冷启动要 30~60 秒（第一次打开慢是正常的，之后就正常）；对局进行中不会休眠（有 WebSocket 流量）。

也可以用 Docker：仓库里有 `Dockerfile`，Build 选 Docker 即可。

## B. 这台电脑 + Tailscale Funnel（当前采用）

给这台机器一个**固定的 HTTPS 地址**，不用买域名、不用路由器端口映射。代价是电脑要开着。

**一次性配置（约 3 分钟）**

1. 装 Tailscale 桌面版：<https://tailscale.com/download/windows>（或仓库里的 `bin\tailscale-setup.msi`）。
2. 登录并加入你的 tailnet：

   ```powershell
   & 'C:\Program Files\Tailscale\tailscale.exe' up
   ```

   浏览器会弹出授权页，登录一次即可（免费账号够用）。
3. 在管理后台把 Funnel 打开一次：<https://login.tailscale.com/f/funnel>。
4. 到这个目录下开 Funnel（会写成持久配置，重启不丢）：

   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\setup-funnel.ps1
   ```

   脚本最后会打印 `https://<你的机器名>.<tailnet>.ts.net/`，这就是固定的公网地址。

**开机自启**（服务端崩了自动拉起）

```powershell
powershell -ExecutionPolicy Bypass -File deploy\install-autostart.ps1
Start-ScheduledTask -TaskName PvZDuel
```

`start-forever.ps1` 会先看 `tailscale funnel status`：已经配好 Funnel 就不再起临时隧道，所以不会多出一个会变的地址。

**注意**
- 电脑休眠/关机就断，所以电源计划里把“睡眠”关了。
- Funnel 走 Tailscale 中转，延迟比直连略高，打牌够用。
- 免费账号的 Funnel 只允许 443/8443/10000 端口，脚本用的是 443，直接访问根域名即可。

## C. 这台电脑 + Cloudflare 命名隧道（有域名）

1. `cloudflared tunnel login`
2. `cloudflared tunnel create pvz-duel`
3. 按 `deploy/cloudflared.example.yml` 改好 `tunnel` 与 `credentials-file`
4. `cloudflared tunnel route dns pvz-duel pvz.你的域名.com`
5. `cloudflared tunnel run pvz-duel`，或 `cloudflared service install` 注册成 Windows 服务（开机就跑，不用登录）

## D. 只做本机常驻（临时隧道）

一条命令注册计划任务，登录后自动拉起服务端 + 隧道，进程崩了自动重启：

```powershell
powershell -ExecutionPolicy Bypass -File deploy\install-autostart.ps1
Start-ScheduledTask -TaskName PvZDuel
```

- 日志：`logs\supervisor.log`、`logs\server.log`、`logs\tunnel.err.log`
- 当前公网地址：`logs\public-url.txt`（**每次重启会变**，这就是临时隧道的代价）
- 取消：`powershell -ExecutionPolicy Bypass -File deploy\uninstall-autostart.ps1`

如果在这台机器上已经装好 Node（推荐装 LTS，别依赖 DSH 自带的运行时），脚本会自动用 PATH 里的 `node`。

---

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | 4173 | 监听端口（Render/Railway 会自动注入） |
| `BAN_SECONDS` | 15 | 单 ban 步倒计时 |
| `PICK_SECONDS` | 20 | 单 pick 步倒计时 |
| `PICK2_SECONDS` | 30 | 双 pick 步倒计时 |
| `READY_SECONDS` | 4 | 开战倒计时 |
| `SUN_BUDGET` | 900（改 `server/cards.js`） | 选卡阳光预算 |

## 运维小抄

```bash
curl https://你的地址/healthz     # {"ok":true,"rooms":N}，用来做探活
```

- 房间和对局都在**内存**里：进程重启 = 进行中的房间全部消失，正在打的局会断。选卡/战斗本身没有落盘，这是有意的（一局几分钟）。
- 单进程能撑多少？一个房间每 33ms 推两次快照，几十个并发房间没问题；真要上量再拆。
- 想换端口：`PORT=8080 node server/index.js`。
- Windows 上 `node` 不在 PATH 时，脚本会回落到 `D:\DSH\dsh-runtimes\...\node.exe`，长期跑建议单独装 Node LTS。
