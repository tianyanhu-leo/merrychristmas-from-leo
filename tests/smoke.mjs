// Headless smoke test — drives a local Chrome/Edge over the DevTools Protocol.
// No npm dependencies (Node 22+ built-ins only).
//
//   node tests/smoke.mjs [url] [chromePath] [--shots <dir>]
//
// Requires the site to be served over HTTP (see README). Exits 0 when every check passes.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const shotsIdx = args.indexOf('--shots');
const shotsDir = shotsIdx >= 0 ? args[shotsIdx + 1] : null;
const positional = args.filter((a, i) => !a.startsWith('--') && (shotsIdx < 0 || i !== shotsIdx + 1));
const URL = positional[0] || 'http://127.0.0.1:8137/';
const CHROME = positional[1] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const profile = mkdtempSync(join(tmpdir(), 'xmas-fw-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--window-size=1280,800',
    '--autoplay-policy=no-user-gesture-required',
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

async function getTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch (e) {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error('Chrome DevTools endpoint did not come up');
}

let ws;
let seq = 0;
const pending = new Map();
const events = [];

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression, awaitPromise = false) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
  if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}

async function shot(name) {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(shotsDir, name), Buffer.from(r.data, 'base64'));
}

async function click(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

try {
  const target = await getTarget();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });

  // Wait for module boot.
  let booted = false;
  for (let i = 0; i < 40; i++) {
    await sleep(200);
    try {
      booted = await evaluate('!!(window.__xmasApp && document.readyState === "complete")');
      if (booted) break;
    } catch (e) {
      /* navigating */
    }
  }
  check('页面加载并完成模块初始化', booted);

  const boot = await evaluate(`(() => {
    const app = window.__xmasApp;
    const c = document.getElementById('fx-canvas');
    return {
      quality: document.body.dataset.quality,
      canvasW: c.width, canvasH: c.height, cssW: c.clientWidth, cssH: c.clientHeight,
      dpr: devicePixelRatio,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      started: app.started,
      startVisible: getComputedStyle(document.getElementById('start-screen')).visibility,
    };
  })()`);
  check('Canvas 按 DPR 建立缓冲', boot.canvasW === 1280 && boot.canvasH === 800, JSON.stringify(boot));
  check('无横向溢出', boot.overflowX <= 0, `overflowX=${boot.overflowX}`);
  check('初始画质档位已标记', ['high', 'medium', 'low'].includes(boot.quality), boot.quality);
  await shot('01-start.png');

  // Click the start button with a real mouse event (user gesture).
  const rect = await evaluate(`(() => { const r = document.getElementById('btn-start').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await click(rect.x, rect.y);
  await sleep(600);

  const afterStart = await evaluate(`(() => {
    const app = window.__xmasApp;
    return {
      started: app.started,
      overlayHidden: document.getElementById('start-screen').classList.contains('is-hidden'),
      audioState: app.audio.ctx ? app.audio.ctx.state : 'none',
      musicPlaying: app.music.playing,
      startedClass: document.body.classList.contains('is-started'),
    };
  })()`);
  check('点击“开始”后进入游戏', afterStart.started && afterStart.overlayHidden && afterStart.startedClass, JSON.stringify(afterStart));
  check('音频上下文已解锁', afterStart.audioState === 'running', afterStart.audioState);
  check('背景音乐已启动', afterStart.musicPlaying);

  // Fire a rapid combo of 5 clicks.
  const pts = [
    [420, 300], [520, 250], [640, 280], [760, 240], [860, 310],
  ];
  for (const [x, y] of pts) {
    await click(x, y);
    await sleep(120);
  }
  // Still inside the 1.5s combo window, and rockets/particles should be in flight.
  await sleep(600);
  const play = await evaluate(`(() => {
    const app = window.__xmasApp;
    return {
      score: app.score, combo: app.combo, active: app.fw.activeCount, rockets: app.fw.rockets.length,
      poolSize: app.fw.pool.size, limit: app.quality.maxParticles,
      scoreText: document.getElementById('score').textContent,
      comboHidden: document.getElementById('combo').hidden,
      hintHidden: document.getElementById('hint').classList.contains('is-hidden'),
    };
  })()`);
  check('连击计分正确 (10+20+30+40+50=150)', play.score === 150 && play.combo === 5, JSON.stringify(play));
  check('HUD 分数与连击同步', play.scoreText === '150' && !play.comboHidden && play.hintHidden, JSON.stringify(play));
  check('对象池复用且未超出粒子上限', play.poolSize > 0 && play.poolSize <= play.limit && play.active > 0 && play.active <= play.poolSize, `active=${play.active} pool=${play.poolSize} limit=${play.limit}`);
  await shot('02-play.png');

  // Combo decays after the window.
  await sleep(1900);
  const decayed = await evaluate(`(() => ({ combo: window.__xmasApp.combo, hidden: document.getElementById('combo').hidden }))()`);
  check('连击超时后自动复位', decayed.combo === 1 && decayed.hidden, JSON.stringify(decayed));

  // Idle ambient show should start launching on its own.
  await sleep(3600);
  const ambient = await evaluate(`(() => ({ active: window.__xmasApp.fw.activeCount, rockets: window.__xmasApp.fw.rockets.length, score: window.__xmasApp.score }))()`);
  check('空闲时自动烟花不改变分数', ambient.score === 150 && (ambient.active > 0 || ambient.rockets > 0), JSON.stringify(ambient));
  await shot('03-ambient.png');

  // Toggles + persistence.
  await evaluate(`document.getElementById('btn-music').click(); document.getElementById('btn-sfx').click();`);
  await sleep(200);
  const toggles = await evaluate(`(() => {
    const app = window.__xmasApp;
    return {
      music: app.audio.musicOn, sfx: app.audio.sfxOn, playing: app.music.playing,
      musicPressed: document.getElementById('btn-music').getAttribute('aria-pressed'),
      stored: localStorage.getItem('xmas-fireworks:v1'),
    };
  })()`);
  check('音乐/音效开关生效并持久化', toggles.music === false && toggles.sfx === false && toggles.playing === false && toggles.musicPressed === 'false' && /"music":false/.test(toggles.stored || ''), JSON.stringify(toggles));

  // Visibility pause/resume.
  await evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));`);
  await sleep(150);
  const hiddenState = await evaluate(`({ running: window.__xmasApp.loop.running, audio: window.__xmasApp.audio.ctx.state })`);
  check('页面隐藏时暂停循环与音频', hiddenState.running === false && hiddenState.audio === 'suspended', JSON.stringify(hiddenState));
  await evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'));`);
  // ctx.resume() is asynchronous and can take a few hundred ms on a loaded headless browser: poll.
  let visibleState = { running: false, audio: 'suspended' };
  for (let i = 0; i < 20; i++) {
    await sleep(100);
    visibleState = await evaluate(`({ running: window.__xmasApp.loop.running, audio: window.__xmasApp.audio.ctx.state })`);
    if (visibleState.running === true && visibleState.audio === 'running') break;
  }
  check('页面恢复后循环与音频继续', visibleState.running === true && visibleState.audio === 'running', JSON.stringify(visibleState));

  // Replay resets score.
  await evaluate(`document.getElementById('btn-replay').click()`);
  await sleep(100);
  const replay = await evaluate(`({ score: window.__xmasApp.score, text: document.getElementById('score').textContent, active: window.__xmasApp.fw.activeCount })`);
  check('重新开始清零分数与粒子', replay.score === 0 && replay.text === '0' && replay.active === 0, JSON.stringify(replay));

  // Keyboard launch.
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await sleep(200);
  const kb = await evaluate(`({ score: window.__xmasApp.score })`);
  check('空格键可发射并得分', kb.score === 10, JSON.stringify(kb));

  // 10,000 points triggers the "Merry Christmas" banner once per run.
  await evaluate(`(() => { const app = window.__xmasApp; app.replay(); for (let i = 0; i < 44; i++) app.userLaunch(520, 320); return null; })()`);
  const greetBefore = await evaluate(`({ score: window.__xmasApp.score, hidden: document.getElementById('greeting').hidden, shown: window.__xmasApp.greetingShown })`);
  check('9,900 分时未触发圣诞祝福', greetBefore.score === 9900 && greetBefore.hidden === true && greetBefore.shown === false, JSON.stringify(greetBefore));
  await evaluate(`window.__xmasApp.userLaunch(520, 320)`);
  await sleep(400);
  await shot('07-greeting.png');
  const greetAt = await evaluate(`(() => {
    const app = window.__xmasApp;
    const el = document.getElementById('greeting');
    return {
      score: app.score, hidden: el.hidden, showClass: el.classList.contains('is-show'),
      title: el.querySelector('.greeting__title').textContent, shown: app.greetingShown, volley: app.show.volley,
      aria: el.getAttribute('role'),
    };
  })()`);
  check('达到 10,000 分弹出 Merry Christmas 祝福', greetAt.score === 10350 && greetAt.hidden === false && greetAt.showClass === true && greetAt.title === 'Merry Christmas' && greetAt.shown === true && greetAt.aria === 'status', JSON.stringify(greetAt));
  const greetAfter = await evaluate(`(() => {
    const app = window.__xmasApp;
    for (let i = 0; i < 5; i++) app.userLaunch(520, 320);
    const after = { score: app.score, shown: app.greetingShown };
    app.replay();
    const el = document.getElementById('greeting');
    return { after, reset: { hidden: el.hidden, showClass: el.classList.contains('is-show'), shown: app.greetingShown } };
  })()`);
  check('祝福只触发一次；重新开始后可再次触发', greetAfter.after.score === 12750 && greetAfter.after.shown === true && greetAfter.reset.hidden === true && greetAfter.reset.showClass === false && greetAfter.reset.shown === false, JSON.stringify(greetAfter));

  // Uncapped combo + scientific notation from 100 upward.
  const fmt = await evaluate(
    `(async () => {
      const m = await import(new URL('js/ui/format.js', document.baseURI).href);
      return {
        c8: m.formatCombo(8), c99: m.formatCombo(99), c100: m.formatCombo(100), c1234: m.formatCombo(1234),
        s50500: m.formatScore(50500), s999999: m.formatScore(999999), s1000000: m.formatScore(1000000),
      };
    })()`,
    true
  );
  check('数字格式：连击 <100 原样，≥100 科学计数法；分数 ≥1e6 科学计数法', fmt.c8 === '8' && fmt.c99 === '99' && fmt.c100 === '1.00×10²' && fmt.c1234 === '1.23×10³' && fmt.s50500 === '50,500' && fmt.s999999 === '999,999' && fmt.s1000000 === '1.00×10⁶', JSON.stringify(fmt));

  const sci = await evaluate(`(() => {
    const app = window.__xmasApp;
    app.replay();
    for (let i = 0; i < 100; i++) app.userLaunch(400 + (i % 7) * 40, 300);
    const at100 = { combo: app.combo, score: app.score, badge: document.getElementById('combo').textContent, hidden: document.getElementById('combo').hidden, scoreText: document.getElementById('score').textContent };
    for (let i = 0; i < 900; i++) app.userLaunch(400 + (i % 7) * 40, 300);
    const at1000 = { combo: app.combo, score: app.score, badge: document.getElementById('combo').textContent, scoreText: document.getElementById('score').textContent };
    app.replay();
    return { at100, at1000 };
  })()`);
  check('连击无上限：到 100 徽标切科学计数法 (×1.00×10²)，分数 50,500', sci.at100.combo === 100 && sci.at100.score === 50500 && sci.at100.badge === '×1.00×10²' && sci.at100.scoreText === '50,500' && !sci.at100.hidden, JSON.stringify(sci.at100));
  check('连击到 1000 继续累加：徽标 ×1.00×10³，分数切科学计数法', sci.at1000.combo === 1000 && sci.at1000.score === 5005000 && sci.at1000.badge === '×1.00×10³' && /^5\.0[01]×10⁶$/.test(sci.at1000.scoreText), JSON.stringify(sci.at1000));

  // Happy New Year mode: photo button, clip SFX, 0.5s cooldown.
  const btnInfo = await evaluate(`(() => {
    const btn = document.getElementById('btn-happy');
    const img = btn.querySelector('img');
    return { exists: !!btn, imgSrc: img ? img.getAttribute('src') : '', imgLoaded: !!img && img.complete && img.naturalWidth > 0, pressed: btn.getAttribute('aria-pressed'), size: Math.round(btn.getBoundingClientRect().width) };
  })()`);
  check('HUD 存在 Happy New Year 图片按钮', btnInfo.exists && btnInfo.imgLoaded && /btn-happy-new-year\.png$/.test(btnInfo.imgSrc) && btnInfo.pressed === 'false' && btnInfo.size >= 44, JSON.stringify(btnInfo));

  // SFX was toggled off earlier in this run: turn it back on, then enable the mode.
  await evaluate(`document.getElementById('btn-sfx').click(); document.getElementById('btn-happy').click();`);
  let clip = { hasBuffer: false, duration: 0, errors: {}, plays: 0 };
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    clip = await evaluate(`(() => { const a = window.__xmasApp.audio; return { hasBuffer: !!a.clips.happy, duration: a.clips.happy ? a.clips.happy.duration : 0, errors: a.clipErrors, plays: a.clipPlays }; })()`);
    if (clip.hasBuffer) break;
  }
  const happyOn = await evaluate(`(() => { const app = window.__xmasApp; return { mode: app.happyMode, pressed: document.getElementById('btn-happy').getAttribute('aria-pressed'), sfx: app.audio.sfxOn }; })()`);
  check('点击图片按钮开启 Happy New Year 模式', happyOn.mode === true && happyOn.pressed === 'true' && happyOn.sfx === true, JSON.stringify(happyOn));
  check('Happy New Year 音频解码成功（约 1.05s）', clip.hasBuffer && Math.abs(clip.duration - 1.045) < 0.05, JSON.stringify(clip));

  // Cooldown: launches inside 0.5s are ignored completely.
  await evaluate(`(() => { const app = window.__xmasApp; app.replay(); app._lastLaunchAt = -Infinity; app.userLaunch(400, 300); return null; })()`);
  const cd1 = await evaluate(`(() => { const app = window.__xmasApp; app.userLaunch(450, 300); app.userLaunch(460, 280); return { score: app.score, combo: app.combo, rockets: app.fw.rockets.length }; })()`);
  check('0.5s 冷却内的发射被忽略（不计分、不叠连击）', cd1.score === 10 && cd1.combo === 1 && cd1.rockets === 1, JSON.stringify(cd1));
  await sleep(560);
  const cd2 = await evaluate(`(() => { const app = window.__xmasApp; app.userLaunch(500, 300); return { score: app.score, combo: app.combo, rockets: app.fw.rockets.length }; })()`);
  check('间隔满 0.5s 后可再次发射（连击继续）', cd2.score === 30 && cd2.combo === 2 && cd2.rockets >= 1, JSON.stringify(cd2));

  let played = { plays: 0, active: 0 };
  for (let i = 0; i < 25; i++) {
    await sleep(100);
    played = await evaluate(`({ plays: window.__xmasApp.audio.clipPlays, active: window.__xmasApp.fw.activeCount })`);
    if (played.plays >= 1) break;
  }
  check('Happy 模式下爆炸改为播放音频片段', played.plays >= 1, JSON.stringify(played));
  await sleep(250);
  await shot('08-happy.png');

  // Turning the mode off restores unlimited launching; state persists.
  await evaluate(`document.getElementById('btn-happy').click(); window.__xmasApp.replay();`);
  const off1 = await evaluate(`(() => {
    const app = window.__xmasApp;
    app.userLaunch(400, 300); app.userLaunch(450, 300); app.userLaunch(500, 300);
    const r = { mode: app.happyMode, pressed: document.getElementById('btn-happy').getAttribute('aria-pressed'), score: app.score, combo: app.combo, stored: localStorage.getItem('xmas-fireworks:v1') };
    app.replay();
    return r;
  })()`);
  check('关闭模式后恢复无间隔连发，状态写入 localStorage', off1.mode === false && off1.pressed === 'false' && off1.score === 60 && off1.combo === 3 && /"happy":false/.test(off1.stored || ''), JSON.stringify(off1));

  // Keyboard accessibility: Space on a focused HUD button activates the button, not a firework.
  await evaluate(`(() => { const app = window.__xmasApp; app.replay(); document.getElementById('btn-sfx').focus(); return null; })()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await sleep(150);
  const kbFocus = await evaluate(`({ sfx: window.__xmasApp.audio.sfxOn, score: window.__xmasApp.score, focused: document.activeElement.id })`);
  check('焦点在 HUD 按钮上按空格：激活按钮而非发射烟花', kbFocus.sfx === false && kbFocus.score === 0 && kbFocus.focused === 'btn-sfx', JSON.stringify(kbFocus));
  await evaluate(`document.getElementById('btn-sfx').click()`); // restore sfx on

  // Mouse click on a HUD button releases focus so Space keeps firing fireworks afterwards.
  const replayRect = await evaluate(`(() => { const r = document.getElementById('btn-replay').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await click(replayRect.x, replayRect.y);
  await sleep(150);
  const blurRes = await evaluate(`({ active: document.activeElement.tagName, score: window.__xmasApp.score, sfx: window.__xmasApp.audio.sfxOn })`);
  check('鼠标点击 HUD 按钮后焦点释放（空格仍用于发射）', blurRes.active !== 'BUTTON' && blurRes.score === 0 && blurRes.sfx === true, JSON.stringify(blurRes));

  // Mobile viewport.
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await evaluate(`window.dispatchEvent(new Event('resize'))`);
  await sleep(700);
  const mobile = await evaluate(`(() => {
    const c = document.getElementById('fx-canvas');
    const btns = [...document.querySelectorAll('.icon-btn')].map(b => { const r = b.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); });
    return {
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      canvasW: c.width, canvasH: c.height, dpr: devicePixelRatio,
      btns,
      hudRight: Math.round(document.querySelector('.hud__actions').getBoundingClientRect().right),
      vw: window.innerWidth,
    };
  })()`);
  check('390×844 视口无横向溢出', mobile.overflowX <= 0, JSON.stringify(mobile));
  check('移动端 Canvas 按 DPR≤2 重建', mobile.canvasW === 390 * 2 && mobile.canvasH === 844 * 2, `buffer=${mobile.canvasW}x${mobile.canvasH} dpr=${mobile.dpr}`);
  check('移动端按钮触控区 ≥ 44px', mobile.btns.every((n) => n >= 44), mobile.btns.join(','));
  check('HUD 未超出视口', mobile.hudRight <= mobile.vw, `right=${mobile.hudRight} vw=${mobile.vw}`);

  // Touch tap launches a firework.
  const before = await evaluate(`window.__xmasApp.score`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 360, id: 1 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(200);
  const after = await evaluate(`window.__xmasApp.score`);
  check('触屏点击可发射', after > before, `${before} -> ${after}`);
  await sleep(1500);
  await shot('04-mobile.png');

  // Quality tiers apply immediately.
  const quality = await evaluate(`(() => {
    const app = window.__xmasApp;
    app._setQuality('low');
    const low = { name: document.body.dataset.quality, limit: app.fw.quality.maxParticles, snow: app.snow.flakes.length };
    app._setQuality('high');
    const high = { name: document.body.dataset.quality, limit: app.fw.quality.maxParticles, snow: app.snow.flakes.length };
    return { low, high };
  })()`);
  check('画质档位切换生效 (粒子上限/雪花数)', quality.low.name === 'low' && quality.low.limit === 1100 && quality.low.snow === 36 && quality.high.limit === 4200 && quality.high.snow === 150, JSON.stringify(quality));

  // Landscape phone: start screen must fit without scrolling.
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  await sleep(1300);
  const land = await evaluate(`(() => {
    const b = document.getElementById('btn-start').getBoundingClientRect();
    const t = document.querySelector('.start__title').getBoundingClientRect();
    return { btnBottom: Math.round(b.bottom), titleTop: Math.round(t.top), vh: window.innerHeight, overflowX: document.documentElement.scrollWidth - window.innerWidth, tipDisplay: getComputedStyle(document.querySelector('.start__tip')).display };
  })()`);
  check('844×390 横屏开始界面完整可见', land.btnBottom <= land.vh && land.titleTop >= 0 && land.overflowX <= 0 && land.tipDisplay === 'none', JSON.stringify(land));
  await shot('05-landscape.png');

  // 320px narrow phone.
  await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  await sleep(1300);
  const narrow = await evaluate(`(() => {
    const t = document.querySelector('.start__title').getBoundingClientRect();
    const b = document.getElementById('btn-start').getBoundingClientRect();
    return { titleLeft: Math.round(t.left), titleRight: Math.round(t.right), btnH: Math.round(b.height), overflowX: document.documentElement.scrollWidth - window.innerWidth, vw: window.innerWidth };
  })()`);
  check('320×568 开始界面不溢出且按钮 ≥ 48px', narrow.titleLeft >= 0 && narrow.titleRight <= narrow.vw && narrow.overflowX <= 0 && narrow.btnH >= 48, JSON.stringify(narrow));
  await shot('06-narrow.png');

  // Console / runtime errors.
  const errors = events.filter(
    (e) =>
      e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
      (e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
  );
  check('无控制台错误 / 未捕获异常', errors.length === 0, errors.map((e) => JSON.stringify(e.params).slice(0, 300)).join(' | '));
} catch (err) {
  check('测试脚本执行', false, String(err && err.stack ? err.stack : err));
} finally {
  try {
    ws && ws.close();
  } catch (e) {}
  chrome.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
