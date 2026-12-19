// terrain.js — procedural dusk canyon: height field, river, coast, town lights.
// The world is a pure function of (x, z) so physics, rendering and the
// screenshot states all agree on where the ground is.

function hashGrid(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hashGrid(ix, iz), b = hashGrid(ix + 1, iz);
  const c = hashGrid(ix, iz + 1), d = hashGrid(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x, z) {
  return smoothNoise(x, z) * 0.55
       + smoothNoise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.28
       + smoothNoise(x * 4.7 + 13.7, z * 4.7 + 9.2) * 0.17;
}

// The river snakes north; the flyable valley follows it.
export function riverCenterX(z) {
  return Math.sin(z * 0.00042) * 900 + Math.sin(z * 0.0016 + 1.7) * 260;
}

// Coastline: open water far to the west.
export function coastX(z) {
  return -3400 + Math.sin(z * 0.0005 + 0.6) * 500;
}

export const WATER_Y = 6;

export function heightAt(x, z) {
  const valley = Math.abs(x - riverCenterX(z));
  const walls = Math.pow(Math.min(valley / 1700, 1.5), 1.8) * 300;
  const hills = fbm(x * 0.00055, z * 0.00055) * 190;
  const detail = fbm(x * 0.004 + 40, z * 0.004 + 40) * 16;
  let h = 12 + walls + hills * Math.min(1, valley / 1100 + 0.12) + detail;
  // Flatten a shelf for the airstrip east of the river bend near z = 2600.
  const dx = (x - 620) / 520, dz = (z - 2600) / 900;
  const shelf = Math.exp(-(dx * dx + dz * dz));
  h = h * (1 - shelf * 0.92) + 42 * shelf * 0.92;
  // Sink into the sea west of the coast.
  const sea = Math.min(1, Math.max(0, (coastX(z) - x) / 700));
  h = h * (1 - sea) - 30 * sea;
  return h;
}

export function isWater(x, z) {
  if (heightAt(x, z) < WATER_Y + 2) return true;
  return Math.abs(x - riverCenterX(z)) < 85 && heightAt(x, z) < 90;
}

// Deterministic scatter: pines on slopes, lamps in the riverside town.
export function scatterPoints(cx, cz, radius) {
  const pts = [];
  const cell = 260;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const r = hashGrid(ix * 3 + 11, iz * 5 + 7);
      const x = ix * cell + r * cell;
      const z = iz * cell + hashGrid(ix + 31, iz + 17) * cell;
      const h = heightAt(x, z);
      if (h < WATER_Y + 3) continue;
      const nearTown = Math.hypot(x - (riverCenterX(900) + 420), z - 900) < 620;
      if (nearTown && r > 0.35) pts.push({ x, y: h, z, kind: 'lamp', r });
      else if (h > 60 && h < 520 && r > 0.45) pts.push({ x, y: h, z, kind: 'pine', r });
    }
  }
  return pts;
}

// Palette for one terrain quad: dusk gold on high ground, teal shadow low.
export function groundColor(h, slope, water, sun) {
  if (water) return [44, 104, 128];
  // Continuous ramp: meadow -> pine slope -> warm rock, no hard bands.
  const t = Math.min(1, Math.max(0, h / 420));
  const low = [86, 108, 62], mid = [52, 92, 66], high = [188, 142, 104];
  const mix = (a, b, k) => a + (b - a) * k;
  let r, g, b;
  if (t < 0.45) { const k = t / 0.45; r = mix(low[0], mid[0], k); g = mix(low[1], mid[1], k); b = mix(low[2], mid[2], k); }
  else { const k = (t - 0.45) / 0.55; r = mix(mid[0], high[0], k); g = mix(mid[1], high[1], k); b = mix(mid[2], high[2], k); }
  const shade = 0.78 + sun * 0.34 - Math.min(0.22, slope * 0.32);
  return [Math.min(255, r * shade), Math.min(255, g * shade), Math.min(255, b * shade)];
}
