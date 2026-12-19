// main.js — Skyward Rings: camera, projection, world rendering, game state.
// A dusk canyon courier game: rings, cargo, landing and low recon sorties.
import { heightAt, isWater, scatterPoints, groundColor, riverCenterX, WATER_Y } from './terrain.js';
import { makeAircraft, stepAircraft, drawPlaneChase, drawCockpitNose } from './aircraft.js';
import { MISSIONS, RUNWAY, gradeFor, distanceTo, bearingTo } from './missions.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import {
  drawTopInstruments, drawCompassTape, drawSideGauges, drawObjective,
  drawWarning, drawTargetMarker, drawMenu, drawDebrief, GOLD, TEAL, INK,
} from './hud.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const FOCAL = 660;
const input = makeInput(canvas);
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const game = {
  mode: 'menu', missionIndex: 0, mission: MISSIONS[0], targets: [],
  plane: makeAircraft(0, 340, -1600, 0), crates: [], crateStock: 0,
  score: 0, elapsed: 0, camera: 'chase', paused: false,
  message: '', messageUntil: 0, debrief: null, flash: 0, shake: 0,
  camHeading: 0, camPitch: 0, scatterCache: null, scatterKey: '',
  prevSides: new Map(), stallBeepAt: 0,
};

function startMission(index) {
  game.missionIndex = index;
  game.mission = MISSIONS[index];
  game.targets = game.mission.targets();
  const s = game.mission.start();
  game.plane = makeAircraft(s.x, s.y, s.z, s.heading);
  game.crates = [];
  game.crateStock = game.mission.id === 'cargo' ? 5 : 0;
  game.score = 0; game.elapsed = 0; game.mode = 'flying';
  game.paused = false; game.debrief = null; game.prevSides.clear();
  game.camHeading = s.heading; game.camPitch = 0;
  say(game.mission.brief, 5);
}

function say(text, seconds = 3) {
  game.message = text;
  game.messageUntil = performance.now() / 1000 + seconds;
}

function activeTarget() { return game.targets.find((t) => !t.done) || null; }
function doneCount() { return game.targets.filter((t) => t.done).length; }

// --- camera & projection -------------------------------------------------
function cameraBasis() {
  const p = game.plane;
  const h = game.camHeading, pitch = game.camPitch;
  const fwd = { x: Math.sin(h) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(h) * Math.cos(pitch) };
  let right = { x: Math.cos(h), y: 0, z: -Math.sin(h) };
  // x east / y up / z north is left-handed, so up = fwd x right.
  let up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  const roll = game.camera === 'cockpit' ? p.roll * 0.55 : p.roll * 0.38;
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = { x: right.x * cr + up.x * sr, y: right.y * cr + up.y * sr, z: right.z * cr + up.z * sr };
  const u2 = { x: up.x * cr - right.x * sr, y: up.y * cr - right.y * sr, z: up.z * cr - right.z * sr };
  right = r2; up = u2;
  const back = game.camera === 'cockpit' ? -2 : 42;
  const lift = game.camera === 'cockpit' ? 3.2 : 14;
  const cam = { x: p.x - fwd.x * back, y: p.y - fwd.y * back + lift, z: p.z - fwd.z * back };
  if (game.shake > 0) {
    cam.x += (Math.random() - 0.5) * game.shake;
    cam.y += (Math.random() - 0.5) * game.shake;
  }
  return { cam, fwd, right, up };
}

function project(basis, x, y, z) {
  const dx = x - basis.cam.x, dy = y - basis.cam.y, dz = z - basis.cam.z;
  const cz = dx * basis.fwd.x + dy * basis.fwd.y + dz * basis.fwd.z;
  const cx = dx * basis.right.x + dy * basis.right.y + dz * basis.right.z;
  const cy = dx * basis.up.x + dy * basis.up.y + dz * basis.up.z;
  return { x: W / 2 + (cx / cz) * FOCAL, y: H / 2 - (cy / cz) * FOCAL, z: cz };
}

function poly(basis, pts, fill) {
  const sp = pts.map((p) => project(basis, p[0], p[1], p[2]));
  if (sp.some((p) => p.z < 6)) return false;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(sp[0].x, sp[0].y);
  for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i].x, sp[i].y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = fill; ctx.lineWidth = 1.2; ctx.stroke();
  return true;
}

// --- world rendering -----------------------------------------------------
function drawSky() {
  const heading = game.camHeading;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1d2a55'); grad.addColorStop(0.42, '#5a4a7a');
  grad.addColorStop(0.62, '#c96a4a'); grad.addColorStop(0.78, '#e89a52'); grad.addColorStop(1, '#7a4a3a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // low sun in the west; it swings across the sky as you turn
  let rel = (-Math.PI / 2) - heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sunX = W / 2 + Math.tan(Math.max(-1.2, Math.min(1.2, rel))) * FOCAL, sunY = H * 0.60;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
  glow.addColorStop(0, 'rgba(255,214,140,.95)'); glow.addColorStop(0.25, 'rgba(255,170,90,.45)');
  glow.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffe3a8'; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 7); ctx.fill();
  // early stars up top
  ctx.fillStyle = 'rgba(255,244,214,.8)';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173.3) % W, sy = (i * 97.7) % (H * 0.34);
    ctx.fillRect(sx, sy, i % 5 === 0 ? 2.4 : 1.4, i % 5 === 0 ? 2.4 : 1.4);
  }
}

function drawClouds(basis) {
  ctx.fillStyle = 'rgba(255,205,170,.26)';
  for (let i = 0; i < 14; i++) {
    const x = Math.sin(i * 39.7) * 5200, z = (i * 977) % 9000 - 2500, y = 780 + (i % 4) * 90;
    const s = project(basis, x + game.plane.x * 0.15, y, z + game.plane.z * 0.15);
    if (s.z < 100 || s.x < -400 || s.x > W + 400) continue;
    const wdt = Math.min(560, 150000 / s.z);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, wdt, wdt * 0.16, 0, 0, 7);
    ctx.ellipse(s.x + wdt * 0.4, s.y + 6, wdt * 0.6, wdt * 0.12, 0, 0, 7);
    ctx.fill();
  }
}

function drawTerrain(basis) {
  const step = 115, half = 22;
  const cx = Math.round(basis.cam.x / step) * step;
  const cz = Math.round(basis.cam.z / step) * step;
  const verts = [];
  for (let iz = -half; iz <= half; iz++) {
    verts.push([]);
    for (let ix = -half; ix <= half; ix++) {
      const x = cx + ix * step, z = cz + iz * step;
      verts[iz + half].push([x, heightAt(x, z), z]);
    }
  }
  const quads = [];
  for (let iz = 0; iz < half * 2; iz++) {
    for (let ix = 0; ix < half * 2; ix++) {
      const a = verts[iz][ix], b = verts[iz][ix + 1], c = verts[iz + 1][ix + 1], d = verts[iz + 1][ix];
      const mx = (a[0] + c[0]) / 2, mz = (a[2] + c[2]) / 2;
      const dist = Math.hypot(mx - basis.cam.x, mz - basis.cam.z);
      quads.push({ pts: [a, b, c, d], mx, mz, dist, h: (a[1] + b[1] + c[1] + d[1]) / 4 });
    }
  }
  quads.sort((p, q) => q.dist - p.dist);
  for (const q of quads) {
    if (q.dist > 4300) continue;
    const water = q.h < WATER_Y + 2;
    const pts = water ? q.pts.map((p) => [p[0], Math.max(p[1], WATER_Y), p[2]]) : q.pts;
    const slope = Math.abs(q.pts[0][1] - q.pts[2][1]) / step;
    const [r, g, b] = groundColor(q.h, slope, water, 0.75);
    const fog = Math.min(0.72, q.dist / 5200);
    const fr = r + (172 - r) * fog, fg = g + (118 - g) * fog, fb = b + (112 - b) * fog;
    poly(basis, pts, `rgb(${fr | 0},${fg | 0},${fb | 0})`);
  }
  drawRiver(basis);
  drawScatter(basis);
}

function drawRiver(basis) {
  const segs = [];
  for (let z = basis.cam.z - 1600; z < basis.cam.z + 3800; z += 140) {
    const cx = riverCenterX(z), cx2 = riverCenterX(z + 140);
    const y1 = Math.max(WATER_Y, heightAt(cx, z) + 1.2);
    const y2 = Math.max(WATER_Y, heightAt(cx2, z + 140) + 1.2);
    segs.push({ pts: [[cx - 52, y1, z], [cx + 52, y1, z], [cx2 + 52, y2, z + 140], [cx2 - 52, y2, z + 140]],
                dist: Math.hypot(cx - basis.cam.x, z - basis.cam.z) });
  }
  segs.sort((a, b) => b.dist - a.dist);
  for (const seg of segs) poly(basis, seg.pts, 'rgba(52,128,152,.94)');
}

function drawScatter(basis) {
  const key = `${Math.round(game.plane.x / 600)},${Math.round(game.plane.z / 600)}`;
  if (key !== game.scatterKey) {
    game.scatterKey = key;
    game.scatterCache = scatterPoints(game.plane.x, game.plane.z, 2400);
  }
  const pts = [...game.scatterCache]
    .map((p) => ({ p, s: project(basis, p.x, p.y, p.z) }))
    .filter((o) => o.s.z > 30 && o.s.z < 3200 && o.s.x > -60 && o.s.x < W + 60)
    .sort((a, b) => b.s.z - a.s.z);
  for (const { p, s } of pts) {
    if (p.kind === 'lamp') {
      const r = Math.max(1.6, 900 / s.z);
      ctx.fillStyle = 'rgba(255,196,96,.35)';
      ctx.beginPath(); ctx.arc(s.x, s.y - r * 2, r * 3.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(s.x, s.y - r * 2, r, 0, 7); ctx.fill();
    } else {
      const hgt = Math.min(46, 5200 / s.z);
      if (hgt < 3) continue;
      ctx.fillStyle = '#1e4034';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - hgt); ctx.lineTo(s.x - hgt * 0.32, s.y); ctx.lineTo(s.x + hgt * 0.32, s.y);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawRunway(basis) {
  const { x, z, length, width } = RUNWAY;
  const y = heightAt(x, z) + 1.5;
  poly(basis, [
    [x - width / 2, y, z - length / 2], [x + width / 2, y, z - length / 2],
    [x + width / 2, y, z + length / 2], [x - width / 2, y, z + length / 2],
  ], '#33383f');
  // centreline dashes + threshold bars
  for (let i = 0; i < 12; i++) {
    const zz = z - length / 2 + 60 + i * 68;
    poly(basis, [[x - 2.2, y + 0.4, zz], [x + 2.2, y + 0.4, zz], [x + 2.2, y + 0.4, zz + 34], [x - 2.2, y + 0.4, zz + 34]], '#f2e8ce');
  }
  for (const end of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const xx = x + i * 11, zz = z + end * (length / 2 - 26);
      poly(basis, [[xx - 3, y + 0.4, zz - 16], [xx + 3, y + 0.4, zz - 16], [xx + 3, y + 0.4, zz + 16], [xx - 3, y + 0.4, zz + 16]], '#ffffff');
    }
  }
  // edge lights
  for (let i = 0; i <= 14; i++) {
    const zz = z - length / 2 + (length / 14) * i;
    for (const side of [-1, 1]) {
      const s = project(basis, x + side * (width / 2 + 5), y + 2, zz);
      if (s.z < 20) continue;
      const r = Math.max(1.8, 1100 / s.z);
      ctx.fillStyle = 'rgba(140,240,255,.4)';
      ctx.beginPath(); ctx.arc(s.x, s.y, r * 2.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#c8f6ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.fill();
    }
  }
}

function drawRing(basis, t, isActive, now) {
  const normal = { x: Math.sin(t.heading), z: Math.cos(t.heading) };
  const right = { x: Math.cos(t.heading), z: -Math.sin(t.heading) };
  const pulse = isActive ? 1 + Math.sin(now * 4) * 0.03 : 1;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    pts.push(project(basis,
      t.x + right.x * Math.cos(a) * t.radius * pulse,
      t.y + Math.sin(a) * t.radius * pulse,
      t.z + right.z * Math.cos(a) * t.radius * pulse));
  }
  if (pts.some((p) => p.z < 8)) return;
  ctx.lineJoin = 'round';
  for (const [width, style] of [[13, 'rgba(255,160,40,.28)'], [6, t.done ? '#7fe8a8' : GOLD]]) {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
  void normal;
}

function drawPad(basis, t, isActive, now) {
  const y = t.y + 2, r = t.radius * 0.55;
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    pts.push([t.x + Math.cos(a) * r, y, t.z + Math.sin(a) * r]);
  }
  const sp = pts.map((p) => project(basis, p[0], p[1], p[2]));
  if (sp.some((p) => p.z < 8)) return;
  ctx.strokeStyle = t.done ? '#7fe8a8' : GOLD;
  ctx.lineWidth = isActive ? 5 + Math.sin(now * 5) * 1.5 : 3;
  ctx.beginPath();
  sp.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  const c = project(basis, t.x, y + 26, t.z);
  if (c.z > 20 && isActive) {
    ctx.fillStyle = GOLD; ctx.font = '700 20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('▼ DROP', c.x, c.y);
  }
}

function drawCrates(basis) {
  for (const crate of game.crates) {
    const s = project(basis, crate.x, crate.y, crate.z);
    if (s.z < 10) continue;
    const size = Math.max(3, 2600 / s.z);
    ctx.fillStyle = '#a86a34';
    ctx.fillRect(s.x - size / 2, s.y - size / 2, size, size);
    ctx.strokeStyle = '#5e3a18'; ctx.lineWidth = 2;
    ctx.strokeRect(s.x - size / 2, s.y - size / 2, size, size);
    if (!crate.landed) { // little parachute
      ctx.fillStyle = '#e8703a';
      ctx.beginPath(); ctx.arc(s.x, s.y - size * 0.9, size * 0.85, Math.PI, 0); ctx.fill();
    }
  }
}

// --- gameplay ------------------------------------------------------------
function finishSortie(title, lines, success) {
  const maxScore = game.mission.id === 'rings' ? 12000
    : game.mission.id === 'cargo' ? 4500
    : game.mission.id === 'landing' ? 3000 : 4000;
  const bonus = success ? Math.round(game.plane.hull * 4 + game.plane.fuel * 3) : 0;
  if (success) game.score += bonus;
  game.mode = 'debrief';
  game.debrief = {
    title,
    lines: [...lines, `Score ${game.score}${success ? `  (hull+fuel bonus ${bonus})` : ''}`,
      `Objectives ${doneCount()}/${game.targets.length} · time ${Math.floor(game.elapsed / 60)}:${String(Math.floor(game.elapsed % 60)).padStart(2, '0')}`],
    grade: gradeFor(game.score, maxScore + 700),
  };
  audio.chime(success);
  audio.update(0, 0, false);
}

function checkTargets(dt) {
  const p = game.plane;
  const t = activeTarget();
  if (!t) return;
  if (t.kind === 'ring') {
    const normal = { x: Math.sin(t.heading), z: Math.cos(t.heading) };
    const side = (p.x - t.x) * normal.x + (p.z - t.z) * normal.z;
    const prev = game.prevSides.get(t);
    if (prev !== undefined && Math.sign(prev) !== Math.sign(side) && Math.abs(side) < 90) {
      const radial = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
      if (radial < t.radius) {
        t.done = true;
        const centre = radial < t.radius * 0.45;
        const pts = centre ? 1500 : 1000;
        game.score += pts;
        say(centre ? `Dead centre! +${pts}` : `Ring threaded +${pts}`, 2.4);
        audio.chime(true);
        if (!activeTarget()) finishSortie('Ring Run complete', ['Every gold ring threaded down the canyon.'], true);
      } else if (radial < t.radius * 1.7) {
        say('So close — outside the ring. Loop back!', 2.4); audio.chime(false);
      }
    }
    game.prevSides.set(t, side);
  } else if (t.kind === 'photo') {
    const agl = p.y - heightAt(p.x, p.z);
    if (distanceTo(p, t) < t.radius && agl < t.maxAlt) {
      t.done = true; game.score += 1000; game.flash = 0.35;
      say(`Photographed: ${t.label} +1000`, 2.6); audio.chime(true);
      if (!activeTarget()) finishSortie('Recon complete', ['Four landmarks in the camera, all from low level.'], true);
    }
  }
  void dt;
}

function updateCrates(dt) {
  for (const crate of game.crates) {
    if (crate.landed) continue;
    crate.vy -= 9.8 * dt * (crate.y - heightAt(crate.x, crate.z) > 60 ? 0.35 : 1);
    crate.x += crate.vx * dt; crate.y += crate.vy * dt; crate.z += crate.vz * dt;
    crate.vx *= (1 - dt * 0.55); crate.vz *= (1 - dt * 0.55);
    const ground = heightAt(crate.x, crate.z);
    if (crate.y <= ground + 2) {
      crate.y = ground + 2; crate.landed = true;
      const t = activeTarget();
      if (t && t.kind === 'drop') {
        const d = Math.hypot(crate.x - t.x, crate.z - t.z);
        if (d < t.radius) {
          const pts = Math.round(1500 - (d / t.radius) * 800);
          t.done = true; t.score = pts; game.score += pts;
          say(`${t.label}: crate down ${Math.round(d)} m from centre +${pts}`, 3.2);
          audio.chime(true);
          if (!activeTarget()) finishSortie('All cargo delivered', ['Three pads supplied before dark.'], true);
        } else {
          say(`Crate missed the pad by ${Math.round(d - t.radius)} m`, 3);
          audio.chime(false);
        }
      }
    }
  }
}

function dropCrate() {
  if (game.mission.id !== 'cargo' || game.crateStock <= 0) return;
  const p = game.plane;
  game.crateStock -= 1;
  game.crates.push({
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.85, vz: Math.cos(p.heading) * p.speed * 0.85,
    vy: p.vy, landed: false,
  });
  say(`Crate away — ${game.crateStock} left`, 1.8);
}

function checkGround() {
  const p = game.plane;
  const ground = heightAt(p.x, p.z);
  const agl = p.y - ground;
  if (agl > 3) { p.onGround = false; return; }
  const onRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6
    && Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2;
  const sink = -p.vy;
  if (isWater(p.x, p.z) && ground < WATER_Y + 2) {
    finishSortie('Ditched in the river', ['The courier plane is floating, cargo and all.', 'Keep some altitude over water next sortie.'], false);
    audio.thud(); return;
  }
  if (sink > 7 || p.speed > 82 || Math.abs(p.roll) > 0.55) {
    finishSortie('Hard arrival', [
      `Touchdown at ${Math.round(p.speed * 1.944)} kt, sinking ${sink.toFixed(1)} m/s.`,
      sink > 7 ? 'Flare earlier: ease the nose up just before the ground.' : 'Too fast or too banked for the gear to forgive.',
    ], false);
    audio.thud(); game.shake = 14; return;
  }
  p.y = ground + 3; p.onGround = true;
  if (onRunway && game.mission.id === 'landing') {
    const centre = Math.max(0, 1 - Math.abs(p.x - RUNWAY.x) / (RUNWAY.width / 2));
    const gentle = Math.max(0, 1 - sink / 6);
    const pts = Math.round(1800 + centre * 600 + gentle * 600);
    game.targets[0].done = true; game.score += pts;
    finishSortie('Touchdown!', [
      `On the strip at ${Math.round(p.speed * 1.944)} kt, sink ${sink.toFixed(1)} m/s.`,
      centre > 0.7 ? 'Right on the centreline. The tower applauds.' : 'Down safe, if a little off centre.',
    ], true);
  } else if (p.speed < 16) {
    finishSortie('Rolled to a stop', ['Down in one piece, short of the objective.', 'R to fly the sortie again.'], doneCount() === game.targets.length);
  } else {
    p.speed -= 18 * (1 / 60);
    if (Math.random() < 0.2) game.shake = 3;
  }
}

function update(dt, now) {
  const ctl = input.poll();
  if (input.wheel) game.plane.throttle = Math.max(0, Math.min(1, game.plane.throttle + input.wheel));
  if (game.mode === 'menu') {
    // Attract flight: a lazy circuit over the valley behind the cards.
    const p = game.plane;
    p.heading += dt * 0.11; p.roll = 0.42; p.pitch = Math.sin(now * 0.4) * 0.05;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y += (360 - p.y) * dt * 0.4;
    if (input.missionPick >= 0) { audio.unlock(); startMission(input.missionPick); }
  } else if (game.mode === 'flying' && !game.paused) {
    game.elapsed += dt;
    if (input.dropPressed) dropCrate();
    stepAircraft(game.plane, ctl, dt, game.mission.wind);
    checkTargets(dt);
    updateCrates(dt);
    if (game.mode === 'flying') checkGround();
    if (game.plane.hull <= 0 && game.mode === 'flying') {
      finishSortie('Airframe gave up', ['Too many hard banks at speed bent something vital.'], false);
    }
    if (game.elapsed > game.mission.parTime + 90 && game.mode === 'flying') {
      finishSortie('Out of daylight', ['Darkness closed the canyon before the sortie was done.'], false);
    }
    if (game.plane.stalled && now > game.stallBeepAt) { audio.stallHorn(); game.stallBeepAt = now + 0.7; }
  }
  if (input.cameraPressed && game.mode === 'flying') {
    game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
  }
  if (input.pausePressed && game.mode === 'flying') game.paused = !game.paused;
  if (input.mutePressed) say(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.5);
  if (input.restartPressed && game.mode !== 'menu') startMission(game.missionIndex);
  if (input.menuPressed) { game.mode = 'menu'; game.debrief = null; }
  if (input.anyKey) audio.unlock();
  // smooth camera chase
  let dh = game.plane.heading - game.camHeading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  game.camHeading += dh * Math.min(1, dt * 3.4);
  game.camPitch += ((game.plane.pitch * 0.55 - 0.04) - game.camPitch) * Math.min(1, dt * 2.6);
  game.shake = Math.max(0, game.shake - dt * 26);
  game.flash = Math.max(0, game.flash - dt);
  audio.update(game.plane.throttle, game.plane.speed, game.mode === 'flying' && !game.paused);
  input.consumeEdges();
}

canvas.addEventListener('click', (e) => {
  audio.unlock();
  if (game.mode !== 'menu') return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W;
  const y = (e.clientY - r.top) / r.height * H;
  for (let i = 0; i < 4; i++) {
    const cx = W / 2 - 430 + i * 222;
    if (x > cx && x < cx + 204 && y > 220 && y < 458) startMission(i);
  }
});

function render(now) {
  drawSky();
  const basis = cameraBasis();
  drawClouds(basis);
  drawTerrain(basis);
  drawRunway(basis);
  const active = activeTarget();
  for (const t of game.targets) {
    if (t.kind === 'ring') drawRing(basis, t, t === active, now);
    else if (t.kind === 'drop') drawPad(basis, t, t === active, now);
    else if (t.kind === 'photo' && !t.done) drawPad(basis, { ...t, y: heightAt(t.x, t.z), radius: 200 }, t === active, now);
  }
  drawCrates(basis);
  const p = game.plane;
  if (game.mode !== 'menu') {
    if (game.camera === 'chase') {
      drawPlaneChase(ctx, W / 2, H * 0.66, 1.05, p.roll, p.pitch, p.propAngle, p.throttle);
    } else {
      drawCockpitNose(ctx, W, H, p.roll);
    }
  }
  if (game.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${game.flash})`; ctx.fillRect(0, 0, W, H); }
  if (game.mode === 'menu') {
    drawMenu(ctx, W, H, MISSIONS, game.missionIndex);
    return;
  }
  const agl = p.y - heightAt(p.x, p.z);
  drawTopInstruments(ctx, W, p, agl);
  drawCompassTape(ctx, W, p);
  drawSideGauges(ctx, W, H, p, game.mission.id === 'cargo' ? game.crateStock : null, agl);
  const timeLeft = game.mission.parTime + 90 - game.elapsed;
  let targetInfo = '';
  if (active) targetInfo = `${Math.round(distanceTo(p, active))} m to target`;
  drawObjective(ctx, W, game.mission, doneCount(), game.targets.length, game.score, timeLeft, targetInfo);
  if (active && game.mode === 'flying') {
    const s = project(basis, active.x, active.y + 30, active.z);
    const onScreen = s.z > 10 && s.x > 60 && s.x < W - 60 && s.y > 150 && s.y < H - 60;
    const mx = onScreen ? s.x : W / 2 + Math.sin(bearingTo(p, active)) * 300;
    const my = onScreen ? Math.max(160, s.y - 70) : 190;
    drawTargetMarker(ctx, mx, my, distanceTo(p, active), bearingTo(p, active));
  }
  const warn = p.stalled ? '⚠ STALL — nose down, add power'
    : agl < 45 && p.vy < -6 ? '⚠ TERRAIN — pull up'
    : p.fuel < 15 ? '⚠ LOW FUEL' : '';
  drawWarning(ctx, W, warn, Math.floor(now * 2.4) % 2 === 0);
  if (game.message && performance.now() / 1000 < game.messageUntil) {
    ctx.fillStyle = 'rgba(16,24,36,.78)';
    ctx.beginPath(); ctx.roundRect(W / 2 - 360, H - 64, 720, 44, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,94,.5)'; ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '400 20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(game.message, W / 2, H - 36);
  }
  if (game.paused) {
    ctx.fillStyle = 'rgba(10,14,28,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = GOLD; ctx.font = '700 54px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Paused — P to resume', W / 2, H / 2);
  }
  if (game.mode === 'debrief' && game.debrief) {
    drawDebrief(ctx, W, H, game.debrief.title, game.debrief.lines, game.debrief.grade);
  }
  void TEAL;
}

// Screenshot states: real game states, frozen mid-flight for the camera.
function applyShot(shot) {
  if (shot === 'cover') {
    startMission(0);
    const t = game.targets[0];
    Object.assign(game.plane, { x: t.x - 26, y: t.y + 10, z: t.z - 430, heading: 0.04, roll: 0.2, pitch: 0.02, speed: 68, throttle: 0.72 });
  } else if (shot === 'cargo') {
    startMission(1);
    const t = game.targets[0];
    Object.assign(game.plane, { x: t.x - 90, y: t.y + 175, z: t.z - 560, heading: 0.14, roll: -0.16, speed: 56, throttle: 0.52 });
    game.crates.push({ x: t.x - 30, y: t.y + 95, z: t.z - 210, vx: 8, vz: 30, vy: -6, landed: false });
  } else if (shot === 'cockpit') {
    startMission(2);
    game.camera = 'cockpit';
    Object.assign(game.plane, { x: RUNWAY.x - 60, y: heightAt(RUNWAY.x, RUNWAY.z) + 150, z: RUNWAY.z - 1150, heading: 0.03, roll: 0.06, pitch: -0.05, speed: 52, throttle: 0.42 });
  } else if (shot === 'menu') {
    game.mode = 'menu';
    Object.assign(game.plane, { x: 0, y: 380, z: -600, heading: 0.3, roll: 0.4 });
  }
  game.camHeading = game.plane.heading;
  game.camPitch = game.plane.pitch * 0.55 - 0.04;
  game.message = ''; game.messageUntil = 0;
}

if (SHOT) applyShot(SHOT);
let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!SHOT) update(dt, nowMs / 1000);
  else { game.plane.propAngle += dt * 40; }
  render(nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
