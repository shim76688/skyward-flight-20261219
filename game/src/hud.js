// hud.js — brass-and-teal instrument panel: big readable ALT / SPD / HDG,
// attitude ball, compass tape, fuel & hull bars, objective banner, menus.
import { headingDegrees } from './aircraft.js';

export const INK = '#f7e8c3';
export const GOLD = '#ffc95e';
export const TEAL = '#3fd2c0';

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(16,24,36,${alpha})`;
  ctx.strokeStyle = 'rgba(255,201,94,.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size, color = INK, align = 'left', weight = '700') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawTopInstruments(ctx, w, plane, agl) {
  panel(ctx, w / 2 - 275, 14, 550, 78);
  const alt = Math.round(plane.y * 3.281);
  const spd = Math.round(plane.speed * 1.944);
  const hdg = Math.round(headingDegrees(plane));
  const cells = [
    ['ALTITUDE', `${alt.toLocaleString()} ft`, w / 2 - 182],
    ['AIRSPEED', `${spd} kt`, w / 2],
    ['HEADING', `${String(hdg).padStart(3, '0')}°`, w / 2 + 182],
  ];
  for (const [name, value, x] of cells) {
    label(ctx, name, x, 34, 15, TEAL, 'center');
    label(ctx, value, x, 66, 34, INK, 'center');
  }
}

export function drawCompassTape(ctx, w, plane) {
  const cx = w / 2, y = 112, half = 190;
  panel(ctx, cx - half, y - 16, half * 2, 32, 0.55);
  const hdg = headingDegrees(plane);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - half + 4, y - 15, half * 2 - 8, 30); ctx.clip();
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = cx + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * 3.1;
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    label(ctx, names[deg] || String(deg), x, y, names[deg] ? 19 : 14, names[deg] ? GOLD : INK, 'center');
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(cx - 7, y - 18); ctx.lineTo(cx + 7, y - 18); ctx.lineTo(cx, y - 8); ctx.closePath(); ctx.fill();
}

export function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#3a6ea8'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  for (const off of [-30, -15, 15, 30]) {
    ctx.beginPath(); ctx.moveTo(-16, pitchPx + off); ctx.lineTo(16, pitchPx + off); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x - 10, y); ctx.lineTo(x, y + 7); ctx.lineTo(x + 10, y); ctx.lineTo(x + 34, y);
  ctx.stroke();
  label(ctx, 'ATTITUDE', x, y + r + 16, 13, TEAL, 'center');
}

function bar(ctx, x, y, w, frac, color, name, value) {
  label(ctx, name, x, y - 13, 14, TEAL, 'left');
  label(ctx, value, x + w, y - 13, 15, INK, 'right');
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = frac < 0.25 ? '#ff6a4d' : color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * Math.max(0, Math.min(1, frac))), 13, 6); ctx.fill();
}

export function drawSideGauges(ctx, w, h, plane, crates, agl = 999) {
  panel(ctx, 18, h - 196, 236, 178);
  drawAttitude(ctx, 86, h - 118, 52, plane);
  bar(ctx, 158, h - 158, 82, plane.throttle, GOLD, 'THR', `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, 158, h - 112, 82, plane.fuel / 100, TEAL, 'FUEL', `${Math.round(plane.fuel)}`);
  bar(ctx, 158, h - 66, 82, plane.hull / 100, '#9fe870', 'HULL', `${Math.round(plane.hull)}`);
  label(ctx, `G ${plane.gLoad.toFixed(1)} · AGL ${Math.max(0, Math.round(agl))}m`, 82, h - 34, 13, agl < 60 ? '#ff7a5c' : INK, 'center');
  if (crates !== null) label(ctx, `CRATES ${crates}`, 202, h - 34, 14, GOLD, 'center');
  void w;
}

export function drawObjective(ctx, w, mission, done, total, score, timeLeft, targetInfo) {
  panel(ctx, w - 356, 14, 338, 118);
  label(ctx, mission.name.toUpperCase(), w - 336, 40, 21, GOLD, 'left');
  label(ctx, `Objectives ${done}/${total}   Score ${score}`, w - 336, 70, 19, INK, 'left');
  const mm = Math.max(0, Math.floor(timeLeft / 60)), ss = Math.max(0, Math.floor(timeLeft % 60));
  label(ctx, `Time ${mm}:${String(ss).padStart(2, '0')}`, w - 336, 98, 18, timeLeft < 30 ? '#ff7a5c' : TEAL, 'left');
  if (targetInfo) label(ctx, targetInfo, w - 40, 98, 17, INK, 'right');
}

export function drawWarning(ctx, w, text, blink) {
  if (!text || !blink) return;
  panel(ctx, w / 2 - 170, 150, 340, 46, 0.85);
  label(ctx, text, w / 2, 174, 26, '#ff8a66', 'center');
}

export function drawTargetMarker(ctx, x, y, dist, bearing) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(bearing);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(11, 10); ctx.lineTo(0, 3); ctx.lineTo(-11, 10); ctx.closePath(); ctx.fill();
  ctx.restore();
  label(ctx, `${Math.round(dist)} m`, x, y + 30, 16, INK, 'center');
}

export function drawMenu(ctx, w, h, missions, selected) {
  ctx.fillStyle = 'rgba(10,14,28,.55)'; ctx.fillRect(0, 0, w, h);
  label(ctx, 'SKYWARD RINGS', w / 2, 108, 72, GOLD, 'center');
  label(ctx, 'Canyon courier flights at dusk — pick a sortie', w / 2, 158, 24, INK, 'center', '400');
  missions.forEach((m, i) => {
    const x = w / 2 - 430 + i * 222, y = 220;
    panel(ctx, x, y, 204, 238, i === selected ? 0.92 : 0.72);
    if (i === selected) { ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x, y, 204, 238, 12); ctx.stroke(); }
    label(ctx, m.icon, x + 102, y + 52, 44, TEAL, 'center');
    label(ctx, `${i + 1}. ${m.name}`, x + 102, y + 104, 21, GOLD, 'center');
    wrapText(ctx, m.brief, x + 102, y + 140, 176, 17, INK);
  });
  label(ctx, 'Press 1–4 or click a card · Arrows/A D steer · W S throttle · Space drop · C camera', w / 2, 540, 20, INK, 'center', '400');
  label(ctx, 'Watch the stall: under 66 kt the nose drops. Hard banks bend the airframe.', w / 2, 576, 18, '#ffb59a', 'center', '400');
}

export function wrapText(ctx, text, cx, y, maxWidth, size, color) {
  ctx.font = `400 ${size}px Georgia, serif`;
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      label(ctx, line, cx, yy, size, color, 'center', '400'); yy += size + 6; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) label(ctx, line, cx, yy, size, color, 'center', '400');
  return yy;
}

export function drawDebrief(ctx, w, h, title, lines, grade) {
  ctx.fillStyle = 'rgba(10,14,28,.62)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 320, 130, 640, 420, 0.94);
  label(ctx, title, w / 2, 188, 44, GOLD, 'center');
  lines.forEach((line, i) => label(ctx, line, w / 2, 252 + i * 38, 23, INK, 'center', '400'));
  if (grade) {
    ctx.strokeStyle = TEAL; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(w / 2 + 232, 210, 52, 0, 7); ctx.stroke();
    label(ctx, grade, w / 2 + 232, 212, 58, TEAL, 'center');
  }
  label(ctx, 'R fly it again · Esc back to sorties', w / 2, 512, 20, TEAL, 'center', '400');
}
