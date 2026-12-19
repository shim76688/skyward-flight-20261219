// aircraft.js — flight model (throttle, stall, G-load, wind, fuel, hull)
// and the hand-drawn courier plane seen from the chase camera.

export function makeAircraft(x, y, z, heading) {
  return {
    x, y, z, heading,          // heading: radians, 0 = north (+z), clockwise
    pitch: 0, roll: 0,         // radians; pitch + = nose up, roll + = right bank
    speed: 62,                 // m/s
    throttle: 0.62,            // 0..1
    vy: 0, gLoad: 1,
    fuel: 100, hull: 100,
    stalled: false, onGround: false, propAngle: 0,
  };
}

const STALL_SPEED = 34;
const MAX_SPEED = 128;

export function stepAircraft(p, ctl, dt, wind) {
  // Controls ease toward the pilot's demand so the plane feels weighted.
  const rollTarget = ctl.roll * 1.15;
  p.roll += (rollTarget - p.roll) * Math.min(1, dt * 3.2);
  const pitchTarget = ctl.pitch * 0.52;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.6);
  p.throttle = Math.max(0, Math.min(1, p.throttle + ctl.throttle * dt * 0.55));

  // Engine thrust vs drag vs gravity along the flight path.
  const thrust = p.throttle * 26;
  const drag = 0.0016 * p.speed * p.speed + Math.abs(p.roll) * 2.2;
  const gravityPull = Math.sin(p.pitch) * 21;
  p.speed += (thrust - drag - gravityPull) * dt;
  if (ctl.brake) p.speed -= 14 * dt;
  p.speed = Math.max(0, Math.min(MAX_SPEED, p.speed));

  // Stall: too slow and the nose drops whether the pilot likes it or not.
  p.stalled = p.speed < STALL_SPEED && !p.onGround;
  if (p.stalled) p.pitch -= dt * 0.9;

  // Banked flight turns; hard bank at speed loads the airframe.
  const turnRate = Math.tan(p.roll) * 9.8 / Math.max(26, p.speed);
  p.heading += turnRate * dt;
  p.gLoad = 1 / Math.max(0.35, Math.cos(p.roll)) + Math.abs(ctl.pitch) * p.speed / 160;
  if (p.gLoad > 4.6) p.hull = Math.max(0, p.hull - (p.gLoad - 4.6) * dt * 6);

  const climb = Math.sin(p.pitch) * p.speed - (p.stalled ? 9 : 0);
  p.vy += (climb - p.vy) * Math.min(1, dt * 2.2);
  const groundSpeed = Math.cos(p.pitch) * p.speed;
  p.x += (Math.sin(p.heading) * groundSpeed + wind.x) * dt;
  p.z += (Math.cos(p.heading) * groundSpeed + wind.z) * dt;
  p.y += p.vy * dt;
  p.propAngle += dt * (14 + p.throttle * 70);
  p.fuel = Math.max(0, p.fuel - dt * (0.25 + p.throttle * 1.15));
  if (p.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.4);
  return p;
}

export function headingDegrees(p) {
  let d = (p.heading * 180 / Math.PI) % 360;
  if (d < 0) d += 360;
  return d;
}

// --- drawing ------------------------------------------------------------
// A cream-and-teal bush plane: tapered fuselage, high wing, tail feathers,
// spinning prop disc, lit cabin windows. Drawn in screen space, banked.
export function drawPlaneChase(ctx, cx, cy, scale, roll, pitch, propAngle, throttle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll * 0.82);
  ctx.scale(scale, scale * (1 - Math.abs(pitch) * 0.18));
  const ink = '#20303c';
  // tail fin + horizontal stabiliser
  ctx.fillStyle = '#c8552e';
  ctx.beginPath();
  ctx.moveTo(-6, -34); ctx.lineTo(4, -62); ctx.lineTo(14, -60); ctx.lineTo(10, -30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-52, -26); ctx.lineTo(52, -26); ctx.lineTo(40, -16); ctx.lineTo(-40, -16);
  ctx.closePath(); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
  // main wing (behind fuselage top, tips swept slightly back)
  const wingGrad = ctx.createLinearGradient(-150, 0, 150, 0);
  wingGrad.addColorStop(0, '#b8481f'); wingGrad.addColorStop(0.5, '#e8703a'); wingGrad.addColorStop(1, '#b8481f');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-152, 14); ctx.lineTo(-30, -6); ctx.lineTo(30, -6); ctx.lineTo(152, 14);
  ctx.lineTo(146, 30); ctx.lineTo(28, 14); ctx.lineTo(-28, 14); ctx.lineTo(-146, 30);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // wing struts + navigation lights
  ctx.strokeStyle = 'rgba(32,48,60,.8)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-88, 16); ctx.lineTo(-18, 44); ctx.moveTo(88, 16); ctx.lineTo(18, 44); ctx.stroke();
  ctx.fillStyle = '#ff4b3e'; ctx.beginPath(); ctx.arc(-150, 20, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#3eff7a'; ctx.beginPath(); ctx.arc(150, 20, 5, 0, 7); ctx.fill();
  // fuselage: rounded body tapering to the tail
  const body = ctx.createLinearGradient(0, -30, 0, 58);
  body.addColorStop(0, '#f4ead2'); body.addColorStop(0.55, '#e3d3ac'); body.addColorStop(1, '#b89a68');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.bezierCurveTo(24, -34, 30, -6, 27, 22);
  ctx.bezierCurveTo(24, 48, 13, 60, 0, 60);
  ctx.bezierCurveTo(-13, 60, -24, 48, -27, 22);
  ctx.bezierCurveTo(-30, -6, -24, -34, 0, -38);
  ctx.closePath(); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2.4; ctx.stroke();
  // teal cheatline + cabin windows (lit)
  ctx.fillStyle = '#14666b';
  ctx.beginPath(); ctx.moveTo(-27, 26); ctx.quadraticCurveTo(0, 36, 27, 26);
  ctx.lineTo(25, 40); ctx.quadraticCurveTo(0, 50, -25, 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  for (const wx of [-15, 0, 15]) {
    ctx.beginPath(); ctx.roundRect(wx - 6, -16, 12, 15, 4); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(32,48,60,.65)'; ctx.lineWidth = 1.6;
  for (const wx of [-15, 0, 15]) { ctx.beginPath(); ctx.roundRect(wx - 6, -16, 12, 15, 4); ctx.stroke(); }
  // fixed gear with spats
  ctx.strokeStyle = ink; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-16, 52); ctx.lineTo(-30, 76); ctx.moveTo(16, 52); ctx.lineTo(30, 76); ctx.stroke();
  ctx.fillStyle = '#2c2c34';
  for (const gx of [-32, 32]) { ctx.beginPath(); ctx.ellipse(gx, 82, 9, 13, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#c8552e';
  for (const gx of [-32, 32]) { ctx.beginPath(); ctx.ellipse(gx, 74, 10, 8, 0, Math.PI, 0); ctx.fill(); }
  ctx.restore();
  // prop wash shimmer ahead of the nose is implied by the HUD; keep clean.
  void propAngle; void throttle;
}

// Cockpit nose + glareshield for the inside view.
export function drawCockpitNose(ctx, w, h, roll) {
  ctx.save();
  ctx.translate(w / 2, h);
  ctx.rotate(roll * 0.25);
  const grad = ctx.createLinearGradient(0, -190, 0, 0);
  grad.addColorStop(0, '#e8703a'); grad.addColorStop(1, '#8f3418');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, 0); ctx.quadraticCurveTo(-110, -104, 0, -118);
  ctx.quadraticCurveTo(110, -104, w * 0.34, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,34,.9)'; ctx.lineWidth = 5; ctx.stroke();
  // windscreen posts
  ctx.lineWidth = 9; ctx.strokeStyle = '#1c2733';
  ctx.beginPath(); ctx.moveTo(-w * 0.47, 0); ctx.lineTo(-w * 0.30, -h * 0.46);
  ctx.moveTo(w * 0.47, 0); ctx.lineTo(w * 0.30, -h * 0.46); ctx.stroke();
  ctx.restore();
}
