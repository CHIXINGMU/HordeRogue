// 极简 WebAudio 合成音效：不加载任何音频文件。
let ctx = null, master = null, noiseBuf = null;
let sfxBus = null, musicBus = null;
let targetSfx = 1, targetMusic = 1;   // 总线还没建好时先记着目标音量
let muted = false;
let voices = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  if (ctx) ctx.onstatechange = () => { if (ctx.state === "running" && !ctx._amb) startAmbient(); };
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  master = ctx.createGain();
  master.gain.value = 0.3;
  master.connect(ctx.destination);
  // 两条独立总线：音乐与音效分别调音量（建总线时就用上已保存的档位）
  sfxBus = ctx.createGain();
  sfxBus.gain.value = targetSfx;
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = targetMusic;
  musicBus.connect(master);
  const len = ctx.sampleRate * 0.6;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}

/** 浏览器在用户交互前会挂起 AudioContext，此时任何调度都无意义且会在控制台刷警告。 */
function live() {
  return !!ctx && !muted && ctx.state === "running";
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.3; }
export function isMuted() { return muted; }

/** 分离音量：sfx/music 都是 0~1 的增益系数。 */
export function setVolumes(sfxV, musicV) {
  const s = Math.max(0, Math.min(1, Number(sfxV) || 0));
  const m = Math.max(0, Math.min(1, Number(musicV) || 0));
  targetSfx = s; targetMusic = m;
  if (sfxBus) sfxBus.gain.value = s;
  if (musicBus) musicBus.gain.value = m;
}

function tone(freq, dur, type = "square", gain = 0.25, slide = 0, delay = 0) {
  if (!live() || voices > 22) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g).connect(sfxBus);
  o.start(t0); o.stop(t0 + dur + 0.02);
  voices++;
  o.onended = () => { voices--; };
}

function noise(dur, gain = 0.2, hp = 600, lp = 4000, delay = 0) {
  if (!live() || !noiseBuf) return;
  const t0 = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f1 = ctx.createBiquadFilter(); f1.type = "highpass"; f1.frequency.value = hp;
  const f2 = ctx.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.value = lp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  s.connect(f1).connect(f2).connect(g).connect(sfxBus);
  s.start(t0); s.stop(t0 + dur + 0.02);
}

const last = {};
export function sfx(name) {
  if (!live()) return;
  const now = ctx.currentTime;
  if (last[name] && now - last[name] < 0.035) return;
  last[name] = now;
  switch (name) {
    case "hit": tone(190 + Math.random() * 40, 0.05, "square", 0.13, -60); break;
    case "slash": noise(0.09, 0.16, 900, 5200); break;
    case "bolt": tone(640, 0.09, "triangle", 0.12, -260); break;
    case "boom": tone(120, 0.3, "sine", 0.3, -80); noise(0.22, 0.18, 200, 1800); break;
    case "thunder": noise(0.34, 0.24, 300, 6000); tone(70, 0.3, "sawtooth", 0.18, -30); break;
    case "gem": tone(920, 0.06, "sine", 0.1, 260); break;
    case "kill": tone(300, 0.07, "square", 0.1, -160); break;
    case "hurt": tone(180, 0.18, "sawtooth", 0.25, -110); noise(0.12, 0.12, 300, 2500); break;
    case "dash": noise(0.14, 0.12, 700, 3000); break;
    case "upgrade": [520, 660, 880].forEach((f, i) => tone(f, 0.12, "triangle", 0.16, 0, i * 0.06)); break;
    case "levelup": [440, 554, 659, 880].forEach((f, i) => tone(f, 0.16, "square", 0.13, 0, i * 0.07)); break;
    case "evolve": [330, 440, 660, 990, 1320].forEach((f, i) => tone(f, 0.3, "sine", 0.16, 0, i * 0.08)); break;
    case "chest": [660, 880, 1100].forEach((f, i) => tone(f, 0.1, "triangle", 0.14, 0, i * 0.05)); break;
    case "pickup": tone(760, 0.06, "sine", 0.1, 200); break;
    case "eshoot": tone(420, 0.08, "sawtooth", 0.07, -180); break;
    case "tide": tone(90, 0.9, "sawtooth", 0.16, 30); noise(0.7, 0.1, 120, 1200); break;
    case "frenzy": [220, 330, 440, 660].forEach((f, i) => tone(f, 0.2, "square", 0.15, 0, i * 0.05)); break;
    case "boss": tone(60, 1.4, "sawtooth", 0.22, 20); tone(90, 1.2, "sine", 0.16, -10); break;
    case "bossdash": noise(0.3, 0.2, 150, 1800); tone(80, 0.25, "square", 0.14, -40); break;
    case "bossshot": tone(300, 0.2, "sawtooth", 0.12, -150); break;
    case "bossdie": [200, 160, 120, 80, 50].forEach((f, i) => tone(f, 0.6, "sawtooth", 0.18, -20, i * 0.12)); break;
    case "die": [220, 180, 140, 90, 60].forEach((f, i) => tone(f, 0.4, "square", 0.16, -20, i * 0.09)); noise(0.6, 0.14, 100, 1400); break;
    default: tone(440, 0.05, "sine", 0.08);
  }
}

// ---------------------------------------------------------------- 分层音乐
// 四层常驻振荡器，靠增益交叉淡入淡出切换，避免为了换 BGM 反复建/销毁节点。
//   pad   夜色底噪（一直都在）
//   pulse 血潮：低频脉动
//   stab  狂怒：高频快速抖动
//   dread 夜王：小二度不谐和音簇
let musicNodes = null;
let musicMode = "night";
const MUSIC_LEVELS = {
  night: { pad: 1, pulse: 0, stab: 0, dread: 0 },
  tide: { pad: 1, pulse: 1, stab: 0, dread: 0 },
  frenzy: { pad: 0.55, pulse: 0.8, stab: 0.9, dread: 0 },
  boss: { pad: 0.5, pulse: 0, stab: 0, dread: 1 },
};

function makeLayer(type, freq, level, lp, lfoType, lfoRate, lfoDepth) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = 0.0001;   // 初始静音，由 setMusic 交叉淡入
  let node = o;
  if (lp) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = lp;
    o.connect(f);
    node = f;
  }
  node.connect(g).connect(musicBus);
  if (lfoRate) {
    const lfo = ctx.createOscillator();
    lfo.type = lfoType || "sine";
    lfo.frequency.value = lfoRate;
    const lg = ctx.createGain();
    lg.gain.value = level * (lfoDepth || 0.5);
    lfo.connect(lg).connect(g.gain);
    lfo.start();
  }
  o.start();
  return { gain: g, base: level };
}

/** 环境底噪 + 分层音乐，进游戏后开一次。 */
export function startAmbient() {
  if (!live() || ctx._amb) return;
  ctx._amb = true;
  musicNodes = {
    pad: makeLayer("sawtooth", 42, 0.030, 220, null, 0, 0),
    pulse: makeLayer("triangle", 84, 0.055, 400, "sine", 0.55, 0.75),
    stab: makeLayer("square", 168, 0.016, 1800, "square", 7.4, 0.8),
    dread: makeLayer("sawtooth", 33, 0.048, 160, "sine", 2.2, 0.55),
  };
  // 小二度：33 + 35Hz 叠在一起，制造"不谐和"的压迫感
  const d2 = ctx.createOscillator();
  d2.type = "sine";
  d2.frequency.value = 35;
  const dg = ctx.createGain();
  dg.gain.value = 0.02;
  d2.connect(dg).connect(musicNodes.dread.gain);
  d2.start();
  musicMode = "night";
  applyMusic();
}

function applyMusic() {
  if (!musicNodes || !ctx) return;
  const lv = MUSIC_LEVELS[musicMode] || MUSIC_LEVELS.night;
  const now = ctx.currentTime;
  for (const k of Object.keys(musicNodes)) {
    const n = musicNodes[k];
    // 用极小的底值代替 0：WebAudio 的 setTargetAtTime 目标为 0 时是收敛曲线，
    // 反复切换会因为"永远到不了 0"而残留极轻的层。
    const target = Math.max(0.0001, (lv[k] || 0) * n.base);
    n.gain.gain.setTargetAtTime(target, now, 0.5);
  }
}

/** 切换音乐层：night | tide | frenzy | boss */
export function setMusic(mode) {
  if (mode === musicMode) return;
  musicMode = mode;
  applyMusic();
}

export function getMusic() { return musicMode; }
