// Generates the app's royalty-free background music (original, synthesised here, no samples).
// Usage: node scripts/generate-music.cjs   -> public/music/<id>.mp3
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const SR = 32000;
const F = (m) => 440 * Math.pow(2, (m - 69) / 12);
function make({ bpm, root, minor, prog, bars, style }) {
  const beat = 60 / bpm, bar = beat * 4, total = bars * bar, n = Math.ceil(total * SR);
  const buf = new Float64Array(n);
  const add = (t0, dur, fn) => { const s = Math.max(0, Math.floor(t0 * SR)), e = Math.min(n, Math.ceil((t0 + dur) * SR)); for (let i = s; i < e; i++) buf[i] += fn((i - s) / SR, dur); };
  const env = (t, d, a, r) => (t < a ? t / a : t > d - r ? Math.max(0, (d - t) / r) : 1);
  const pad = (f, t0, d, amp) => add(t0, d, (t, dd) => amp * env(t, dd, 0.3, 0.6) * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2 * t + 0.4) + 0.3 * Math.sin(2 * Math.PI * f * 0.5 * t)));
  const pluck = (f, t0, amp, dec = 5, bright = 0.45) => add(t0, 1.4, (t) => amp * Math.exp(-t * dec) * (Math.sin(2 * Math.PI * f * t) + bright * Math.sin(2 * Math.PI * f * 2 * t) + bright * 0.4 * Math.sin(2 * Math.PI * f * 3 * t)));
  const bass = (f, t0, d, amp) => add(t0, d, (t, dd) => amp * env(t, dd, 0.01, 0.15) * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2 * t)));
  const kick = (t0, amp) => add(t0, 0.32, (t) => amp * Math.exp(-t * 15) * Math.sin(2 * Math.PI * (44 + 80 * Math.exp(-t * 28)) * t));
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);
  const hat = (t0, amp) => { let s = Math.floor(t0 * 9973) + 11; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5); add(t0, 0.05, (t) => amp * Math.exp(-t * 75) * r()); };
  const degs = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const chord = (d) => [0, 2, 4].map((k) => root + degs[(d + k) % 7] + 12 * Math.floor((d + k) / 7));
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, tones = chord(prog[b % prog.length]).map(F), low = F(root - 12 + degs[prog[b % prog.length] % 7]);
    const arp = [0, 1, 2, 1, 2, 0, 1, 2];
    if (style === "lofi" || style === "chill") {
      tones.forEach((f) => pad(f, t0, bar * 1.02, 0.055)); bass(low, t0, beat * 1.8, 0.22); bass(low, t0 + beat * 2, beat * 1.8, 0.22);
      if (style === "lofi") { kick(t0, 0.5); kick(t0 + beat * 2, 0.42); for (let k = 1; k < 8; k += 2) hat(t0 + (k * beat) / 2, 0.07); }
      [0, 3, 7, 10, 12].forEach((st, i) => { if (rnd() > -0.2) pluck(tones[i % 3] * 2 * (rnd() > 0.75 ? 1.122 : 1), t0 + (st * beat) / 4, 0.085, 3.2, 0.25); });
    } else if (style === "cinematic") {
      tones.forEach((f) => pad(f, t0, bar * 1.05, 0.07)); pad(tones[0] / 2, t0, bar * 1.05, 0.07); bass(low / 2, t0, bar, 0.2);
      if (b % 2 === 0) pluck(tones[2] * 2, t0 + beat * 2, 0.06, 1.6, 0.15);
    } else if (style === "acoustic") {
      bass(low, t0, beat * 0.9, 0.26); bass(low, t0 + beat * 2, beat * 0.9, 0.26);
      [0, 1, 2].forEach((k, i) => { pluck(tones[k], t0 + i * 0.045, 0.2, 3.5, 0.7); pluck(tones[k], t0 + beat * 2 + i * 0.045, 0.17, 3.5, 0.7); });
      [2, 3].forEach((k, i) => pluck(tones[k] * 2, t0 + beat * (k - 0.5), 0.085, 3.2, 0.6));
      if (b % 2 === 1) pluck(tones[1] * 2, t0 + beat * 3.5, 0.07, 3.5, 0.6);
    } else if (style === "quirky") {
      [0, 1.5, 2, 3.5].forEach((st, i) => pluck(tones[i % 3] * 2, t0 + st * beat, 0.17, 9, 0.8)); bass(low, t0, beat * 0.4, 0.22); bass(low, t0 + beat * 2, beat * 0.4, 0.2);
    } else {
      const kickAmp = style === "electronic" ? 0.62 : style === "upbeat" ? 0.5 : 0.32, hatAmp = style === "corporate" ? 0.045 : 0.08, pl = style === "corporate" ? 0.11 : 0.15;
      for (let k = 0; k < 4; k++) { kick(t0 + k * beat, k === 0 ? kickAmp : kickAmp * 0.82); hat(t0 + k * beat + beat / 2, hatAmp); if (style === "electronic") hat(t0 + k * beat + beat / 4, hatAmp * 0.5); }
      bass(low, t0, beat * 0.9, 0.26); bass(low, t0 + beat * 2, beat * 0.9, 0.26);
      for (let k = 0; k < 8; k++) pluck(tones[arp[k]] * 2, t0 + (k * beat) / 2, k % 2 ? pl * 0.7 : pl, 6, style === "electronic" ? 0.9 : 0.5);
      if (style === "electronic") pad(tones[0], t0, bar, 0.035);
    }
  }
  if (style === "lofi" || style === "chill") { let y = 0; for (let i = 0; i < n; i++) { y += 0.22 * (buf[i] - y); buf[i] = y; } }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(buf[i]));
  const g = peak > 0 ? 0.82 / peak : 1, fade = Math.floor(0.6 * SR), out = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) { const f = i < fade ? i / fade : i > n - fade ? (n - i) / fade : 1; out.writeInt16LE(Math.max(-1, Math.min(1, buf[i] * g * f)) * 32767, i * 2); }
  const head = Buffer.alloc(44); head.write("RIFF", 0); head.writeUInt32LE(36 + n * 2, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(n * 2, 40);
  return Buffer.concat([head, out]);
}
const S = {
  upbeat: { minor: false, prog: [0, 4, 5, 3] }, corporate: { minor: false, prog: [0, 3, 4, 3] }, electronic: { minor: true, prog: [0, 5, 3, 4] },
  lofi: { minor: true, prog: [0, 5, 2, 4] }, chill: { minor: true, prog: [0, 3, 5, 3] }, cinematic: { minor: true, prog: [0, 5, 3, 4] },
  acoustic: { minor: false, prog: [0, 4, 5, 3] }, quirky: { minor: false, prog: [0, 3, 4, 0] },
};
const tracks = [
  ["m_sunrise", "upbeat", 118, 62], ["m_paper", "upbeat", 124, 67], ["m_tapedeck", "lofi", 82, 57], ["m_rain", "lofi", 76, 55],
  ["m_ridge", "cinematic", 96, 52], ["m_horizon", "cinematic", 104, 57], ["m_boardroom", "corporate", 112, 60], ["m_focus", "corporate", 100, 65],
  ["m_porch", "acoustic", 90, 59], ["m_pixel", "electronic", 140, 52], ["m_wobble", "quirky", 108, 64], ["m_lantern", "acoustic", 92, 62],
];
const outDir = path.join(__dirname, "..", "public", "music"); fs.mkdirSync(outDir, { recursive: true });
const ff = path.join(__dirname, "..", "bin", "ffmpeg");
const result = {};
for (const [id, style, bpm, root] of tracks) {
  const bars = bpm >= 120 ? 16 : 8, wav = path.join(require("os").tmpdir(), id + ".wav"), mp3 = path.join(outDir, id + ".mp3");
  fs.writeFileSync(wav, make({ bpm, root, bars, style, ...S[style] }));
  execFileSync(ff, ["-v", "error", "-y", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "80k", mp3]);
  const info = spawnSync(ff, ["-hide_banner", "-i", mp3], { encoding: "utf8" }).stderr;
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(info); result[id] = +d[1] * 3600 + +d[2] * 60 + +d[3]; fs.unlinkSync(wav);
}
console.log(JSON.stringify(result));
