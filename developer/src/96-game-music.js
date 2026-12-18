// ---- v0.99.157 Music for the side games (town, the Wilds, the Open World): generated chiptune-style tracks in the way of old console RPGs, made
// on the fly like the app's other music (no files). While a side game is open and music is on (Settings, Sound: Music, and "Side-game music"),
// the app's own music pauses and a track plays for where you are: the field by day, the night, a town, a dungeon, a battle, a boss. A fight you
// win plays a victory fanfare, a level up and a quest done their own jingles (those play whenever sound is on).
// Each track is a recipe: key (MIDI), scale, tempo, beats in a bar, a chord loop (scale degrees), a lead voice, a bass pattern, drums and a pad.
// Its melody is made once from a seed, so a track is the same tune every time you hear it.
const SG_SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
const SG_TRACKS = {
  field: { key: 60, scale: 'major', bpm: 116, beats: 4, prog: [0, 4, 5, 3, 0, 3, 4, 4], lead: 'pulse25', bass: 'rootfifth', drums: 'light', vol: 1, seed: 11 },
  night: { key: 57, scale: 'minor', bpm: 76, beats: 4, prog: [0, 5, 2, 6, 0, 5, 6, 4], lead: 'bell', bass: 'long', arp: true, pad: true, vol: 0.9, seed: 23, sparse: 0.45 },
  town: { key: 65, scale: 'major', bpm: 132, beats: 3, prog: [0, 3, 1, 4, 0, 3, 4, 0], lead: 'pluck', bass: 'oompah', drums: 'tick', vol: 1, seed: 37 },
  dungeon: { key: 50, scale: 'dorian', bpm: 84, beats: 4, prog: [0, 0, 6, 6, 0, 0, 3, 4], lead: 'pulse12', bass: 'long', drums: 'pulse', pad: true, vol: 0.85, seed: 41, sparse: 0.5 },
  battle: { key: 57, scale: 'minor', bpm: 152, beats: 4, prog: [0, 5, 6, 0, 0, 5, 6, 4], lead: 'pulse50', bass: 'drive', drums: 'full', vol: 0.95, seed: 53 },
  boss: { key: 52, scale: 'harm', bpm: 164, beats: 4, prog: [0, 5, 3, 4, 0, 5, 1, 4], lead: 'saw', bass: 'drive', drums: 'full', vol: 0.95, seed: 67 }
};
const sgRng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sgNote = (T, i) => T.key + 12 * Math.floor(i / 7) + SG_SCALES[T.scale][((i % 7) + 7) % 7];
// the melody: one note (a scale step, or null for a rest) and its length in eighths, for every eighth of the loop. Bars 5 and 6 repeat bars 1
// and 2 over their own chords, and the last bar comes home to the key's root
function sgMelody(T) {
  const R = sgRng(T.seed), steps = T.beats * 2, bars = T.prog.length, out = new Array(bars * steps).fill(null), rhythm = [];
  for (let b = 0; b < 2; b++) { const row = []; for (let s = 0; s < steps; s++) { const strong = s % 2 === 0; row.push(R() < (strong ? 0.92 : 0.55) * (1 - (T.sparse || 0) * (strong ? 0.4 : 1)) ? 1 : 0); } row[0] = 1; rhythm.push(row); }
  let prev = 7 + 2;
  const tones = d => [d, d + 2, d + 4, d + 7, d + 9, d + 11].filter(i => i >= 4 && i <= 15);
  for (let b = 0; b < bars; b++) { const row = rhythm[b % 2 === 0 ? 0 : 1], d = T.prog[b];
    for (let s = 0; s < steps; s++) { if (!row[s]) continue; let i;
      if (b === bars - 1 && s === 0) i = 7; else if (b === bars - 1) continue;
      else if (s % 2 === 0) { const ct = tones(d).sort((x, y) => Math.abs(x - prev) - Math.abs(y - prev)); i = ct[R() < 0.7 ? 0 : Math.min(1, ct.length - 1)]; }
      else { const m = R(); i = m < 0.65 ? prev + (R() < 0.5 ? 1 : -1) : m < 0.85 ? prev : prev + (R() < 0.5 ? 2 : -2); i = Math.max(4, Math.min(15, i)); }
      let len = 1; while (s + len < steps && !row[s + len] && len < 4) len++;
      if (b === bars - 1 && s === 0) len = steps / 2 + 1;
      out[b * steps + s] = [i, len]; prev = i; }
    if (b === 4 || b === 5) for (let s = 0; s < steps; s++) { const src = out[(b - 4) * steps + s]; if (src && s % 2 === 1) out[b * steps + s] = src; }   // the hook again
  }
  return out;
}
let sgM = null, sgPulse = {};
function sgWave(ac, duty) {
  const k = ac === (sgPulse.ac || null) ? sgPulse[duty] : (sgPulse = { ac }, null); if (k) return k;
  const n = 32, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) re[i] = 2 / (i * Math.PI) * Math.sin(i * Math.PI * duty);
  return sgPulse[duty] = ac.createPeriodicWave(re, im);
}
function sgVoice(M, kind, hz, t, dur, peak) {
  const ac = M.ac, o = ac.createOscillator(), g = ac.createGain();
  if (kind.startsWith('pulse')) o.setPeriodicWave(sgWave(ac, +kind.slice(5) / 100)); else o.type = kind === 'saw' ? 'sawtooth' : kind === 'tri' ? 'triangle' : kind === 'bell' ? 'sine' : 'triangle';
  o.frequency.value = hz; const fall = kind === 'pluck' ? Math.min(dur, 0.5) : kind === 'bell' ? Math.max(dur, 1.4) : dur;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + (kind === 'bell' ? 0.01 : 0.008));
  if (kind === 'pluck' || kind === 'bell') g.gain.exponentialRampToValueAtTime(0.0001, t + fall);
  else { g.gain.setValueAtTime(peak * 0.8, t + Math.max(0.02, dur - 0.04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03); }
  if (kind === 'saw') { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; o.connect(f); f.connect(g); } else o.connect(g);
  if (kind === 'bell') { const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = hz * 3.01; const g2 = ac.createGain(); g2.gain.value = 0.18; o2.connect(g2); g2.connect(g); o2.start(t); o2.stop(t + fall + 0.05); }
  g.connect(M.bus); o.start(t); o.stop(t + fall + 0.08);
}
function sgNoise(M, t, dur, freq, peak, type) {
  const ac = M.ac; if (!M.noise) { const b = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; M.noise = b; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = M.noise; f.type = type || 'highpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(M.bus); s.start(t); s.stop(t + dur + 0.02);
}
function sgKick(M, t, peak) { const ac = M.ac, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g); g.connect(M.bus); o.start(t); o.stop(t + 0.25); }
// one eighth of the loop
function sgStep(M, n, t) {
  const T = M.T, steps = T.beats * 2, bar = Math.floor(n / steps) % T.prog.length, s = n % steps, d = T.prog[bar], e = M.e, root = sgNote(T, d) - 24, fifth = sgNote(T, d + 4) - 24;
  const mel = M.mel[(bar * steps) + s]; if (mel) sgVoice(M, T.lead, midiHz(sgNote(T, mel[0])), t, mel[1] * e * 0.92, T.lead === 'bell' ? 0.16 : T.lead === 'pluck' ? 0.2 : 0.09);
  if (T.bass === 'rootfifth' && s % 2 === 0) sgVoice(M, 'tri', midiHz((s / 2) % 2 ? fifth : root), t, e * 1.8, 0.3);
  if (T.bass === 'drive') sgVoice(M, 'tri', midiHz(s % 2 ? root + 12 : root), t, e * 0.9, 0.32);
  if (T.bass === 'long' && s === 0) sgVoice(M, 'tri', midiHz(root), t, e * steps * 0.98, 0.26);
  if (T.bass === 'oompah') { if (s === 0) sgVoice(M, 'tri', midiHz(root), t, e * 1.6, 0.32); else if (s === 2 || s === 4) for (const i of [d + 2, d + 4]) sgVoice(M, 'pulse25', midiHz(sgNote(T, i)), t, e * 0.7, 0.035); }
  if (T.arp) sgVoice(M, 'tri', midiHz(sgNote(T, d + [0, 2, 4, 7][s % 4]) - 12), t, e * 0.9, 0.07);
  if (T.pad && s === 0) for (const i of [d, d + 2, d + 4]) sgVoice(M, 'tri', midiHz(sgNote(T, i) - 12), t, e * steps * 1.02, 0.04);
  if (T.drums === 'light') { if (s === 0 || s === 4) sgKick(M, t, 0.5); if (s === 2 || s === 6) sgNoise(M, t, 0.12, 1800, 0.18, 'bandpass'); if (s % 2) sgNoise(M, t, 0.03, 7000, 0.06); }
  if (T.drums === 'full') { if (s === 0 || s === 3 || s === 4) sgKick(M, t, 0.6); if (s === 2 || s === 6) sgNoise(M, t, 0.14, 1600, 0.26, 'bandpass'); sgNoise(M, t, 0.025, 8000, s % 2 ? 0.07 : 0.04); }
  if (T.drums === 'tick' && s % 2 === 0) sgNoise(M, t, 0.025, 6000, s === 0 ? 0.07 : 0.04);
  if (T.drums === 'pulse' && s === 0) sgKick(M, t, 0.35);
}
const sgVol = id => (typeof musicVolume === 'function' ? musicVolume() : 0.09) * 1.25 * ((SG_TRACKS[id] && SG_TRACKS[id].vol) || 1);
function sgPlay(id, delay) {
  sgHush(); const T = SG_TRACKS[id], ac = audio(); if (!T || !ac) return; const t0 = ac.currentTime + Math.max(0, delay || 0);   // delay: it starts after the encounter sting
  const bus = ac.createGain(); bus.gain.setValueAtTime(0.0001, ac.currentTime); bus.gain.setValueAtTime(0.0001, t0); bus.gain.linearRampToValueAtTime(sgVol(id) || 0.0001, t0 + 0.8);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; bus.connect(lp); lp.connect(ac.destination); const wet = ac.createGain(); wet.gain.value = 0.25; lp.connect(wet); try { wet.connect(reverbIn(ac)); } catch (e) { /* no reverb */ }
  const M = sgM = { id, T, ac, bus, e: 60 / T.bpm / 2, n: 0, next: t0 + 0.15, mel: sgMelody(T), timer: 0 };
  M.timer = setInterval(() => { try { while (M.next < ac.currentTime + 0.6) { sgStep(M, M.n, M.next); M.n++; M.next += M.e; } } catch (e) { /* never break the game */ } }, 150);
}
function sgHush() {
  const M = sgM; if (!M) return; sgM = null; clearInterval(M.timer);
  try { M.bus.gain.cancelScheduledValues(M.ac.currentTime); M.bus.gain.setValueAtTime(M.bus.gain.value, M.ac.currentTime); M.bus.gain.linearRampToValueAtTime(0.0001, M.ac.currentTime + 0.5); setTimeout(() => { try { M.bus.disconnect(); } catch (e) {} }, 900); } catch (e) {}
}
// what should play now: a track, 'hush' (silence: a fight just ended), or null (no side game open: the app's own music)
function sgMusicWant() {
  const so = typeof settings !== 'undefined' && settings.sound; if (!so || !so.on || !so.music || so.sgMusic === false) return null;
  const w = document.getElementById('wildsRoot'), town = document.getElementById('townRoot'); if (!w && !town) return null;
  if (w) {
    const D = wildsDuel; if (D && document.getElementById('wdBox')) { if (D.phase === 'won' || D.phase === 'lost') return 'hush'; const k = D.stop && D.stop.world;
      return ['boss', 'legend', 'shrine'].includes(k) || (!k && D.stop === WILDS_TRAIL.length - 1) ? 'boss' : 'battle'; }
    if (w.dataset.ow) { const st = owState(); if (st.dg) return 'dungeon'; if (st.room) return 'town'; if (owIsNight(st)) return 'night'; const reg = wwRegionAt(st.x, st.y); return WW_LANDS[reg.id] && (WW_LANDS[reg.id].rooms || []).length ? 'town' : 'field'; }
    return 'field';
  }
  return 'town';
}
let sgWas = null;
function sgMusicTick() {
  try {
    const want = sgMusicWant();
    if (want && want !== 'hush' && sgTransit > Date.now()) { if (music) stopMusic(); if (!sgM || sgM.id !== want) sgPlay(want, (sgTransit - Date.now()) / 1000); sgWas = want; return; }   // v0.99.160 the encounter sting first, then the battle's tune
    if (want) { if (music) stopMusic(); if (want === 'hush') { sgHush(); sgWas = 'hush'; return; } if (!sgM || sgM.id !== want) sgPlay(want); else { const v = sgVol(want); try { if (Math.abs(sgM.bus.gain.value - v) > 0.002 && sgM.ac.currentTime > 1) sgM.bus.gain.setTargetAtTime(v || 0.0001, sgM.ac.currentTime, 0.2); } catch (e) {} } sgWas = want; return; }
    if (sgM) sgHush(); if (sgWas && sgWas !== 'none' && !music) startMusic(); sgWas = 'none';
  } catch (e) { /* music is never allowed to break the game */ }
}
setInterval(sgMusicTick, 700);
// jingles: the victory fanfare, a level up, a quest done, a defeat. They play over a hush, whenever sound is on
const SG_JINGLES = {
  win: [[72, 0, 0.12], [72, 0.13, 0.12], [72, 0.26, 0.12], [72, 0.39, 0.5], [68, 0.95, 0.4], [70, 1.4, 0.4], [72, 1.85, 0.22], [70, 2.1, 0.12], [72, 2.25, 1.1]],
  level: [[67, 0, 0.1], [72, 0.1, 0.1], [76, 0.2, 0.1], [79, 0.3, 0.1], [84, 0.4, 0.6], [88, 0.55, 0.6]],
  quest: [[76, 0, 0.14], [79, 0.15, 0.14], [84, 0.3, 0.5]],
  hop: [[74, 0, 0.06], [79, 0.07, 0.08]],
  parry: [[84, 0, 0.05], [91, 0.05, 0.14]],   // v0.99.170 a timed hit   // v0.99.169 hopping down a bank
  lose: [[64, 0, 0.35], [63, 0.38, 0.35], [62, 0.76, 0.35], [59, 1.14, 1.0]],
  foil: [[84, 0, 0.08], [88, 0.07, 0.08], [91, 0.14, 0.08], [96, 0.21, 0.3], [91, 0.4, 0.08], [96, 0.47, 0.5]],   // v0.99.158
  boss: [[45, 0, 0.3], [46, 0.32, 0.3], [45, 0.64, 0.3], [52, 0.96, 0.9]],
  spot: [[76, 0, 0.07], [83, 0.08, 0.3]]   // v0.99.159 a duelist has seen you
};
// v0.99.160 the sting as a fight begins (src/95-wilds-encounter.js): a fast run up a minor scale with each note's neighbour a half step above it
// (the shiver), a rush of noise rising as the bars sweep in, and a stab on the beat; a boss's is lower and slower and ends on a clash
let sgTransit = 0;   // until then the music is hushed, so the sting is heard
function sgEncounter(kind) {
  const so = settings.sound; if (!so || !so.on) return; const ac = audio(); if (!ac) return;
  const bus = ac.createGain(), t0 = ac.currentTime + 0.03, boss = kind === 'boss'; bus.gain.value = Math.max(0.0001, (so.vol === undefined ? 0.5 : so.vol) * 0.3); bus.connect(ac.destination);
  const M = { ac, bus }, base = boss ? 52 : 64, step = boss ? 0.052 : 0.04, sc = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22];
  sc.forEach((d, k) => { const t = t0 + k * step; sgVoice(M, 'pulse12', midiHz(base + d), t, step * 0.9, 0.15); sgVoice(M, 'pulse25', midiHz(base + d + 1), t + step / 2, step * 0.45, 0.07); });
  for (let k = 0; k < 4; k++) sgNoise(M, t0 + 0.14 + k * 0.1, 0.18, 1400 + k * 1700, 0.05 + k * 0.015);
  const tEnd = t0 + sc.length * step;
  if (boss) { sgVoice(M, 'saw', midiHz(base - 12), tEnd, 0.55, 0.2); sgVoice(M, 'saw', midiHz(base - 11), tEnd, 0.55, 0.15); sgVoice(M, 'tri', midiHz(base - 24), tEnd, 0.8, 0.35); sgNoise(M, tEnd, 0.4, 160, 0.3, 'lowpass'); }
  else { for (const d of [0, 7, 12]) sgVoice(M, 'pulse25', midiHz(base + 12 + d), tEnd, 0.2, 0.11); sgVoice(M, 'tri', midiHz(base - 12), tEnd, 0.32, 0.3); sgNoise(M, tEnd, 0.14, 220, 0.22, 'lowpass'); }
  setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 2500);
}
function sgJingle(kind) {
  try {
    const so = settings.sound; if (!so || !so.on) return; const ac = audio(), J = SG_JINGLES[kind]; if (!ac || !J) return;
    const bus = ac.createGain(), t0 = ac.currentTime + 0.05; bus.gain.value = Math.max(0.0001, (so.vol === undefined ? 0.5 : so.vol) * 0.3); bus.connect(ac.destination);
    const M = { ac, bus };
    for (const [m, at, len] of J) { sgVoice(M, 'pulse25', midiHz(m), t0 + at, len, 0.22); if (kind === 'win' || kind === 'boss') sgVoice(M, 'tri', midiHz(m - (kind === 'boss' ? 12 : 24)), t0 + at, len, 0.3); }
    if (kind === 'win') for (const [m, at] of [[56, 0.95], [58, 1.4], [60, 1.85]]) sgVoice(M, 'tri', midiHz(m - 12), t0 + at, 0.42, 0.25);
    setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 4500);
  } catch (e) { /* no sound */ }
}
