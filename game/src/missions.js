// missions.js — four sorties over the same canyon: ring race, cargo drops,
// a dusk landing, and low-level reconnaissance. Targets are plain data;
// main.js flies them, hud.js reports them.
import { heightAt, riverCenterX } from './terrain.js';

export const RUNWAY = { x: 620, z: 2600, heading: 0, length: 900, width: 64 };

function ring(x, y, z, heading) { return { kind: 'ring', x, y, z, heading, radius: 46, done: false }; }
function dropZone(x, z, label) {
  return { kind: 'drop', x, y: heightAt(x, z), z, label, radius: 130, done: false, score: 0 };
}
function photoPoint(x, z, label) {
  return { kind: 'photo', x, y: heightAt(x, z) + 120, z, label, radius: 260, maxAlt: 260, done: false };
}

export const MISSIONS = [
  {
    id: 'rings', name: 'Ring Run', icon: '◎',
    brief: 'Thread 8 gold rings down the canyon. Clean centres pay double.',
    wind: { x: 2.5, z: 0.5 }, parTime: 150,
    start: () => ({ x: riverCenterX(-1600), y: 330, z: -1600, heading: 0.06 }),
    targets: () => {
      const list = [];
      for (let i = 0; i < 8; i++) {
        const z = -900 + i * 720;
        const x = riverCenterX(z) + Math.sin(i * 1.9) * 330;
        list.push(ring(x, 300 + Math.sin(i * 2.4) * 95, z, Math.sin(i * 1.9) * 0.35));
      }
      return list;
    },
  },
  {
    id: 'cargo', name: 'Cargo Courier', icon: '▣',
    brief: 'Drop 3 crates (Space) onto the lit pads. Low and slow scores best.',
    wind: { x: -5, z: 1.5 }, parTime: 240,
    start: () => ({ x: riverCenterX(-1200) - 200, y: 380, z: -1200, heading: 0 }),
    targets: () => [
      dropZone(riverCenterX(200) + 430, 200, 'Riverside town pad'),
      dropZone(riverCenterX(1900) - 520, 1900, 'Ferry landing pad'),
      dropZone(620, 1500, 'Airstrip apron pad'),
    ],
  },
  {
    id: 'landing', name: 'Dusk Landing', icon: '🛬',
    brief: 'Line up on the lit strip, touch down gentle: sink under 4 m/s, speed under 55.',
    wind: { x: 6.5, z: -1 }, parTime: 180,
    start: () => ({ x: 150, y: 430, z: 200, heading: 0.18 }),
    targets: () => [{ kind: 'runway', x: RUNWAY.x, y: heightAt(RUNWAY.x, RUNWAY.z), z: RUNWAY.z, done: false }],
  },
  {
    id: 'recon', name: 'Low Recon', icon: '◉',
    brief: 'Photograph 4 landmarks from under 260 m above ground. Mind the walls.',
    wind: { x: 3.5, z: 2 }, parTime: 240,
    start: () => ({ x: riverCenterX(-1400), y: 300, z: -1400, heading: 0 }),
    targets: () => [
      photoPoint(riverCenterX(500) + 420, 500, 'Riverside town'),
      photoPoint(riverCenterX(1500) - 700, 1500, 'West falls'),
      photoPoint(620, 2600, 'Canyon airstrip'),
      photoPoint(riverCenterX(3600), 3600, 'North bend bridge'),
    ],
  },
];

export function gradeFor(score, maxScore) {
  const r = maxScore > 0 ? score / maxScore : 0;
  if (r >= 0.92) return 'S';
  if (r >= 0.78) return 'A';
  if (r >= 0.6) return 'B';
  if (r >= 0.42) return 'C';
  return 'D';
}

export function distanceTo(p, t) {
  return Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
}

export function bearingTo(p, t) {
  let d = Math.atan2(t.x - p.x, t.z - p.z) - p.heading;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
