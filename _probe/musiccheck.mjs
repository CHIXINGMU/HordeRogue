// 直接跑分层音乐的状态机（不依赖浏览器）：确认切换不会抛错
import { getMusic, setMusic } from "../src/audio.js";
console.log("初始:", getMusic());
for (const m of ["tide", "frenzy", "boss", "night"]) { setMusic(m); console.log("切到:", getMusic()); }
