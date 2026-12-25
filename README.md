# Christmas Fireworks · 圣诞烟花

在线地址：<https://tianyanhu-leo.github.io/merrychristmas-from-leo/>（GitHub Pages，推送 `main` 自动部署）
仓库：<https://github.com/tianyanhu-leo/merrychristmas-from-leo>

跨平台圣诞烟花互动网页。纯静态前端：HTML + CSS + 原生 ES Modules，零依赖、零构建、零外部素材（图形与音频全部由代码生成）。

## 功能

- **烟花**：Canvas 粒子系统，5 种形态（牡丹 peony、环形 ring、柳枝 willow、爱心 heart、闪光 crackle），带拖尾、余烬、闪光与火箭升空。
- **交互**：鼠标点击 / 拖拽、触屏单指与多指点按 / 滑动、空格键发射；连击计分（1.5 秒内连续发射叠倍率，**无上限**，每次发射得 `10 × 连击` 分）。
- **数字显示**：连击 ≥ 100 时徽标切换为科学计数法（`×1.00×10²`）；分数 ≥ 1,000,000 时同样切换（`1.00×10⁶`），更小数值保持原样 / 千分位。规则集中在 `js/ui/format.js`。连击提示音音高在连击 15 后封顶（2 个八度），避免超出舒适听域。
- **氛围**：空闲 1.8 秒后自动放烟花，每 24–38 秒一次小高潮齐射；雪花、星空、圣诞树剪影。
- **彩蛋**：单局首次达到 **10,000 分** 弹出 `Merry Christmas` 祝福横幅（约 4 秒后淡出，不阻挡操作），同时响起上行琶音与 5 发齐射；同一局只触发一次，重新开始后可再次触发。
- **Happy New Year 模式**：点击 HUD 右侧的图片按钮（`assets/btn-happy-new-year.png`，按下后金色描边发光）切换。开启后：
  - 每次烟花爆炸改为播放 `assets/happy-new-year.m4a`（约 1.05 秒）代替合成爆炸声，并静音升空呼啸；连击提示音与 ♪ 背景音乐不变；受 ✦ 音效开关控制。
  - 任意两次烟花（手动点击、拖拽、空格、空闲自动、齐射）之间至少间隔 **0.5 秒**；冷却内的点击被完全忽略（不计分、不改变连击、不发射），自动演出顺延到冷却结束后。
  - 音频在开始游戏时后台 `fetch` + `decodeAudioData` 解码一次；若浏览器不支持该编码，自动回退到 `<audio>` 元素播放。开关状态写入 `localStorage`。
- **音频**：Web Audio API 实时合成——爆炸声（噪声主体 + 低频冲击 + 噼啪尾音）、升空呼啸、连击提示音，以及《Jingle Bells》（传统民谣，公有领域）的合成编曲。音乐与音效可分别开关，偏好写入 `localStorage`。
- **适配**：DPR 缩放（上限 2×）、`resize` / 横竖屏重算、刘海安全区、44px 触控区、`prefers-reduced-motion` 降级。
- **性能**：粒子对象池 + 全局粒子预算；帧率监测自动降档（high → medium → low），连续 8 秒流畅后回升。

## 本地运行

ES Modules 必须经 HTTP 加载，不能直接双击 `index.html`（`file://` 会被 CORS 拦截）。

```bash
cd christmas-fireworks
python -m http.server 8080          # 或：npx serve -l 8080
# 浏览器打开 http://localhost:8080
```

手机联调：手机与电脑连同一 Wi-Fi，访问 `http://<电脑局域网IP>:8080`。

### 自动化冒烟测试（可选）

需要本机有 Chrome 或 Edge 与 Node 22+，无任何 npm 依赖：

```bash
node tests/smoke.mjs http://127.0.0.1:8080/ "C:/Program Files/Google/Chrome/Application/chrome.exe" --shots tests/shots
```

脚本通过 DevTools 协议驱动无头浏览器，检查：模块加载、Canvas DPR 缓冲、开始流程、音频解锁与音乐启动、连击计分、HUD 同步、对象池上限、连击超时复位、空闲自动烟花不计分、开关与持久化、页面隐藏暂停/恢复、重新开始、空格键发射、10,000 分圣诞祝福横幅、连击无上限与科学计数法切换、Happy New Year 模式（图片按钮、音频解码、0.5 秒冷却、片段播放、关闭后恢复连发）、HUD 键盘焦点、390×844 移动端布局、触屏发射、画质档位切换、844×390 横屏与 320×568 窄屏开始界面、控制台零报错（共 41 项）。`--shots` 可省略，省略后不落盘截图。

## 文件结构

```
christmas-fireworks/
├─ index.html                  单页入口：双 Canvas、场景 SVG、HUD、提示、开始遮罩
├─ css/
│  ├─ base.css                 重置、变量、夜空背景、Canvas 与场景层级
│  └─ ui.css                   HUD、按钮、开始界面、响应式断点、reduced-motion
├─ js/
│  ├─ main.js                  App：装配、状态机、计分、帧循环、画质自适应
│  ├─ config.js                画质档位、圣诞调色板、烟花类型、存储键
│  ├─ core/
│  │  ├─ loop.js               rAF 循环（dt 钳制、可暂停）
│  │  ├─ canvas.js             Stage：CSS 像素坐标系 + DPR 缓冲
│  │  ├─ pool.js               对象池（swap-remove）
│  │  └─ math.js               随机、缓动、HSL→RGB
│  ├─ fx/
│  │  ├─ particle.js           粒子数据、生成、更新、加色绘制
│  │  ├─ firework.js           火箭与 5 种爆炸形态、拖尾淡出
│  │  ├─ snow.js               雪花 + 闪烁星空（独立背景层）
│  │  └─ show.js               自动演出编排与齐射
│  ├─ audio/
│  │  ├─ audioEngine.js        AudioContext、总线、压缩器、噪声缓冲、开关
│  │  ├─ sfx.js                升空 / 爆炸 / 连击音效合成
│  │  └─ music.js              前瞻式步进音序器 + Jingle Bells 编曲
│  ├─ input/pointer.js         Pointer Events（鼠标/触屏/多指）+ 键盘
│  └─ ui/
│     ├─ hud.js                DOM 层：分数、连击、提示、按钮
│     └─ format.js             数字格式化：科学计数法阈值与上标指数
├─ assets/
│  ├─ favicon.svg
│  ├─ btn-happy-new-year.png   Happy New Year 模式按钮图片（用户提供）
│  └─ happy-new-year.m4a       Happy New Year 模式烟花音频（用户提供，约 1.05s AAC）
├─ tests/
│  ├─ smoke.mjs                CDP 无头冒烟测试
│  └─ checklist.md             分阶段人工验收清单
└─ README.md
```

## 画质与性能

| 档位 | 粒子上限 | 拖尾淡出 | 光晕 | 雪花 | 适用 |
|---|---|---|---|---|---|
| high | 4200 | 0.17 | 开 | 150 | 桌面 |
| medium | 2400 | 0.21 | 关 | 80 | 手机 / 低核数设备（默认起点） |
| low | 1100 | 0.27 | 关 | 36 | 自动降档兜底，DPR 上限降至 1.25 |

当前档位写在 `<body data-quality="...">`，便于调试与验收。初始档位：粗指针（触屏）或 ≤2 核 → medium，其余 → high；之后按每秒实测帧率自适应。

## 部署为可访问链接

站点为纯静态文件，以下任一方式均可（均带 HTTPS，音频与后续 PWA 都依赖 HTTPS）：

| 方案 | 步骤 |
|---|---|
| GitHub Pages | 推送仓库 → Settings → Pages → Source 选 `main` 分支根目录 → `https://<user>.github.io/<repo>/` |
| Cloudflare Pages | 连接仓库，Build command 留空，Output directory 填 `.`（或直接拖拽上传文件夹） |
| Netlify | 连接仓库或把 `christmas-fireworks/` 拖到 Netlify Drop，Publish directory 填 `.` |
| Vercel | 导入仓库，Framework Preset 选 Other，Root 为项目目录 |
| 一键发布 | 在 WorkBuddy 中使用“发布为应用”能力直接生成分享链接 |

注意事项：

- 所有资源均为相对路径，可托管在子路径下；无需重写规则（单页，无前端路由）。
- `index.html` 建议 `Cache-Control: no-cache`；静态资源（js/css/svg）可短缓存。
- 若日后加入 Service Worker / manifest，缓存版本号需随发布递增。

## 已知限制

- 移动端静音拨片 / 低电量模式下浏览器会静音 Web Audio，页面无法也不应绕过；音量取决于系统媒体音量。
- 首次交互前浏览器禁止出声，因此有“开始”遮罩作为手势解锁入口。
- Happy New Year 模式的 `.m4a`（AAC）通过 Web Audio 解码；个别缺少 AAC 解码器的浏览器会自动回退到 `<audio>` 播放（回退路径不受 ✦ 增益总线控制，但仍受系统音量控制）。
- 后台标签页由 `visibilitychange` 暂停循环与音频，返回后继续。
- 不采集任何数据，不依赖后端；仅 `localStorage` 保存音乐/音效开关。
