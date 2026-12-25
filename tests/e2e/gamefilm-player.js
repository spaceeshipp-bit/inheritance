// What the player does in gamefilm.ts: called before every frame with the seconds since the visit began. They have only
// what a player has: keys, the mouse, and somewhere they want to be. Each scene ends when it is done, or has gone on too long.
(() => {
  const held = new Set();
  const key = (code, down) => { if (held.has(code) === down) return; down ? held.add(code) : held.delete(code); if (code.startsWith('Mouse')) (down ? document.querySelector('canvas') : window).dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button: +code.slice(5), bubbles: true })); else window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace(/Key|Digit/, '').toLowerCase(), bubbles: true })); };
  const later = []; let now = 0, scene = 0, since = 0, spin = 0;
  const at = (s, fn) => later.push([now + s, fn]);
  const tap = (code, s = 0.12) => { key(code, true); at(s, () => key(code, false)); };
  const wheel = (code, n) => { key(code, true); at(0.9, () => tap(`Digit${n}`)); at(1.1, () => key(code, false)); };
  const S = () => window.__inh.state, last = () => { const s = S(); return s.buf[s.buf.length - 1]; };
  const me = () => last().chars.get(S().selfId), nana = () => last().chars.get(S().grandmaId), prop = (id) => last().props.get(id);
  const far = (p, q = me().pos) => Math.hypot(p.x - q.x, p.z - q.z), to = (p) => { const m = me().pos; return Math.atan2(-(p.x - m.x), -(p.z - m.z)); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  /** Turn towards a bearing as a hand on a mouse does: quick, then settling. */
  const turn = (yaw, pitch, dt, k = 1) => { const I = window.__inh.input, want = Math.max(-3.4, Math.min(3.4, wrap(yaw - I.yaw) * 5)) * k; spin += (want - spin) * Math.min(1, dt * 9); I.yaw += spin * dt; I.pitch += (pitch - I.pitch) * Math.min(1, dt * 3.5); };
  const go = (p, stop, dt, run = false, pitch = -0.1) => { const d = far(p), off = Math.abs(wrap(to(p) - window.__inh.input.yaw)); turn(to(p), pitch, dt); key('KeyW', d > stop && off < 0.9); key('ShiftLeft', run && d > stop + 0.6); return d <= stop; };
  const stop = () => { for (const k of ['KeyW', 'ShiftLeft']) key(k, false); };
  const cousin = () => [...last().chars.values()].filter((c) => c.role === 'cousin' && c.id !== S().selfId && c.state === 'normal' && Math.abs(c.pos.y - me().pos.y) < 0.5).sort((a, b) => far(a.pos) - far(b.pos))[0];
  let mark = null;
  const SCENES = [
    ['look', 2.2, (t, dt) => { turn(t < 0.9 ? 0.1 : 0.9, 0.02, dt, 0.5); }],
    ['to Nana', 7, (t, dt) => go({ ...nana().pos }, 2.5, dt)],
    ['hearts', 4.6, (t, dt, first) => { stop(); turn(to(nana().pos) + (t > 1 ? 0.42 : 0.2), -0.12, dt); if (first) wheel('KeyZ', 1); }],
    ['behind her', 5, (t, dt) => { const n = nana(), b = { x: n.pos.x + Math.sin(n.yaw) * 1.7, z: n.pos.z + Math.cos(n.yaw) * 1.7 }; const ok = go(b, 0.5, dt); return ok || (t > 2 && far(n.pos) < 2.4 && Math.abs(wrap(to(n.pos) - n.yaw)) < 1); }],
    ['rude', 3.9, (t, dt, first) => { stop(); turn(to(nana().pos) + 0.42, -0.12, dt); if (first) wheel('KeyZ', 4); }],
    ['chase', 7, (t, dt) => { const c = cousin(); return c && go(c.pos, 1.15, dt, true); }],
    ['shove', 1.9, (t, dt, first) => { const c = cousin(); stop(); if (first) { mark = window.__inh.input.yaw; tap('KeyF'); } turn(mark, -0.18, dt); }],
    ['to the teapot', 8, (t, dt) => { const p = prop('heirloom-teapot'); return go(p.pos, 1.25, dt, true); }],
    ['take it', 1.2, (t, dt) => { stop(); turn(to(prop('heirloom-teapot').pos), -0.15, dt); if (t > 0.35) key('Mouse0', true); }],
    ['throw it', 3.4, (t, dt) => { if (t < 0.1) mark = window.__inh.input.yaw - 1.9; turn(mark, 0.02, dt); if (t > 1.0 && t < 1.75) key('Mouse2', true); if (t >= 1.75) key('Mouse2', false); if (t >= 2) key('Mouse0', false); }],
    ['into the open', 4, (t, dt) => go({ x: -2.6, z: 0.6 }, 0.5, dt, true)],
    ['dance', 6.5, (t, dt, first) => { if (first) { mark = window.__inh.input.yaw; at(0.1, () => wheel('KeyX', 3)); } turn(-0.75 + 0.06 * t, -0.12, dt); }],
  ];
  let first = true, told = -1;
  window.__locked = true;
  window.__play = (t, dt) => {
    now = t;
    if (!last() || !me() || scene >= SCENES.length) return;
    for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= t) later.splice(i, 1)[0][1]();
    if (me().state !== 'normal') { stop(); since += dt; return; } // flat out: wait
    const [name, most, act] = SCENES[scene], was = first; first = false;
    const done = act(t - since, dt, was);
    if (was || t - told > 1) { told = t; const m = me(), n = nana(), c = cousin(); console.log('[film]', t.toFixed(1), name, `me ${m.pos.x.toFixed(1)},${m.pos.z.toFixed(1)} yaw ${m.yaw.toFixed(1)} ${m.emote ? JSON.stringify(m.emote) : ''} ${m.state} ${m.holding || ''}; nana ${n.pos.x.toFixed(1)},${n.pos.z.toFixed(1)} yaw ${n.yaw.toFixed(1)} ${n.emote ? JSON.stringify(n.emote) : ''}; next ${c ? c.id + ' ' + far(c.pos).toFixed(1) : '-'}; teapot ${JSON.stringify(prop('heirloom-teapot')?.pos)} ${prop('heirloom-teapot')?.broken}`); }
    if (done || t - since > most) { scene++; since = t; first = true; if (scene >= SCENES.length) { stop(); console.log('[film] over at', t.toFixed(1)); } }
  };
})();
