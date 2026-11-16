/* =====================================================================
   CLEAR CUT CFI — cessna172s.js
   ---------------------------------------------------------------------
   Procedural 3D model of a Cessna 172S Skyhawk SP, built at 1:1 scale
   in metres from the published airframe dimensions:

     wingspan 36 ft 1 in (11.00 m)      length 27 ft 2 in (8.28 m)
     height 8 ft 11 in (2.72 m)         tailplane span 11 ft 4 in (3.45 m)
     wing root chord 64 in, tip 44.5 in NACA 2412, 1°44' dihedral,
     +1.5° root / -1.5° tip incidence   wheel track 8 ft 4.5 in (2.55 m)
     wheelbase 65 in (1.65 m)           76 in two-blade propeller

   Axes: +x aft (0 at the spinner tip), +y up (0 at the ground),
   +z toward the pilot's left.
   ===================================================================== */
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const DEG = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- Geometry helpers ---------- */

function centroid(ring) {
  const c = V(0, 0, 0);
  ring.forEach((p) => c.add(p));
  return c.multiplyScalar(1 / ring.length);
}

// Skin a series of closed rings (same point count each) into one geometry.
function loft(rings, { capStart = true, capEnd = true, uv = null } = {}) {
  const n = rings[0].length;
  const pos = [];
  const uvs = [];
  const idx = [];
  const push = (p) => {
    pos.push(p.x, p.y, p.z);
    if (uv) uvs.push(...uv(p));
    return pos.length / 3 - 1;
  };
  rings.forEach((r) => r.forEach(push));

  // Decide the winding once so normals face outward.
  const a = rings[0][0], b = rings[1][0], d = rings[0][1];
  const nrm = b.clone().sub(a).cross(d.clone().sub(a));
  const flip = nrm.dot(a.clone().sub(centroid(rings[0]))) < 0;

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      const p0 = i * n + j, p1 = (i + 1) * n + j, p2 = (i + 1) * n + j2, p3 = i * n + j2;
      if (flip) idx.push(p0, p3, p2, p0, p2, p1);
      else idx.push(p0, p1, p2, p0, p2, p3);
    }
  }

  const cap = (ring, away) => {
    const c = centroid(ring);
    const ci = push(c);
    const vi = ring.map(push);
    const out = c.clone().sub(away);
    const t = ring[0].clone().sub(c).cross(ring[1].clone().sub(c));
    const f = t.dot(out) < 0;
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      if (f) idx.push(ci, vi[j2], vi[j]);
      else idx.push(ci, vi[j], vi[j2]);
    }
  };
  if (capStart) cap(rings[0], centroid(rings[1]));
  if (capEnd) cap(rings[rings.length - 1], centroid(rings[rings.length - 2]));

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Superellipse cross-sections along x: fuselage, wheel fairings.
function body(stations, seg = 48, opts = {}) {
  const pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const rings = stations.map((s) => {
    const yc = (s.yb + s.yt) / 2, hh = (s.yt - s.yb) / 2;
    const ring = [];
    for (let j = 0; j < seg; j++) {
      const t = (2 * Math.PI * j) / seg;
      const cs = Math.cos(t), sn = Math.sin(t);
      const e = 2 / (sn >= 0 ? s.nt || 2.5 : s.nb || 2.5);
      ring.push(V(s.x, yc + hh * pw(sn, e), (s.zc || 0) + s.hw * pw(cs, e)));
    }
    return ring;
  });
  return loft(rings, opts);
}

// NACA 4-digit section as a closed loop of [x/c, y/c] between two chord fractions.
function airfoilLoop(c0, c1, n, m, p, t) {
  const thick = (x) =>
    5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const camber = (x) => {
    if (!m) return 0;
    return x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
  };
  const xs = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const e = c0 === 0 ? (1 - Math.cos(s * Math.PI)) / 2 : s; // bunch points at the leading edge
    xs.push(c0 + (c1 - c0) * e);
  }
  const up = xs.map((x) => [x, camber(x) + thick(x)]);
  const lo = xs.map((x) => [x, camber(x) - thick(x)]).reverse();
  if (c1 === 1) lo.shift();
  if (c0 === 0) lo.pop();
  const pts = up.concat(lo);
  if (c0 > 0) pts.push([c0 - 0.9 * thick(c0), camber(c0)]); // rounded nose on control surfaces
  return pts;
}

// Place an airfoil loop in space. Horizontal surfaces span along z,
// vertical ones (fin, rudder) span along y.
function sectionRing(sec, loop, vertical = false) {
  const inc = (sec.twist || 0) * DEG;
  const ci = Math.cos(inc), si = Math.sin(inc);
  return loop.map(([xc, yc]) => {
    const dx = (xc - 0.25) * sec.chord, dy = yc * sec.chord * (sec.tscale || 1);
    const X = sec.xLE + 0.25 * sec.chord + dx * ci + dy * si;
    const T = -dx * si + dy * ci;
    return vertical ? V(X, sec.s, T) : V(X, sec.y + T, sec.s);
  });
}

function lerpSec(defs, s) {
  for (let i = 0; i < defs.length - 1; i++) {
    const a = defs[i], b = defs[i + 1];
    if (s <= b.s || i === defs.length - 2) {
      const k = (s - a.s) / (b.s - a.s);
      const out = { s };
      for (const key of ['xLE', 'y', 'chord', 'twist', 'tscale']) {
        if (a[key] !== undefined) out[key] = a[key] + (b[key] - a[key]) * k;
      }
      return out;
    }
  }
}

// Elliptical tube between two points (struts, gear legs, pitot).
function tube(A, B, a, b = a, seg = 16, a2 = a, b2 = b) {
  const dir = B.clone().sub(A).normalize();
  const u = Math.abs(dir.x) > 0.9 ? V(0, 0, 1).cross(dir).normalize().cross(dir).negate() : V(1, 0, 0);
  const w = dir.clone().cross(u).normalize();
  const uu = w.clone().cross(dir).normalize();
  const ring = (P, ra, rb) => {
    const r = [];
    for (let j = 0; j < seg; j++) {
      const t = (2 * Math.PI * j) / seg;
      r.push(P.clone().addScaledVector(uu, ra * Math.cos(t)).addScaledVector(w, rb * Math.sin(t)));
    }
    return r;
  };
  return loft([ring(A, a, b), ring(B, a2, b2)]);
}

/* ---------- Paint and glass texture for the fuselage (side projection) ---------- */

const TEX = { x0: 0, x1: 8.4, y0: 0.4, y1: 2.5, w: 4096, h: 1024 };
const fuseUV = (p) => [(p.x - TEX.x0) / (TEX.x1 - TEX.x0), (p.y - TEX.y0) / (TEX.y1 - TEX.y0)];

const WINDOWS = [
  // windshield, as seen from the side: everything above the A-pillar line
  [[1.49, 1.615], [1.62, 1.535], [1.8, 1.5], [2.19, 1.95], [2.19, 2.4], [1.49, 2.4]],
  // cabin door window
  [[1.9, 1.5], [2.27, 1.93], [2.98, 1.93], [2.98, 1.5]],
  // rear side window
  [[3.08, 1.5], [3.08, 1.93], [3.7, 1.93], [4.22, 1.66], [4.12, 1.5]],
  // rear "Omni-Vision" window
  [[3.9, 2.4], [3.9, 1.955], [4.78, 1.6], [4.86, 1.67], [4.86, 2.4]],
];

function fuselageTextures(colors) {
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = TEX.w; c.height = TEX.h;
    return [c, c.getContext('2d')];
  };
  const X = (x) => ((x - TEX.x0) / (TEX.x1 - TEX.x0)) * TEX.w;
  const Y = (y) => (1 - (y - TEX.y0) / (TEX.y1 - TEX.y0)) * TEX.h;
  const path = (ctx, pts, close = true) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    if (close) ctx.closePath();
  };

  const [cc, c] = mk();
  c.fillStyle = colors.white;
  c.fillRect(0, 0, TEX.w, TEX.h);

  // Side stripes: a wide dark band with a thin light one above it,
  // running from the cowl back and sweeping up along the tailcone.
  const stripe = (off, width, color) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(X(0.2), Y(1.2 + off));
    c.lineTo(X(3.6), Y(1.2 + off));
    c.bezierCurveTo(X(5.2), Y(1.2 + off), X(6.4), Y(1.3 + off), X(8.3), Y(1.52 + off * 0.5));
    c.stroke();
  };
  stripe(0, 62, colors.stripe);
  stripe(0.115, 14, colors.stripe2);

  // Panel lines: cowl split, firewall, door, baggage door.
  c.strokeStyle = 'rgba(40,50,60,0.45)';
  c.lineWidth = 2.5;
  c.lineJoin = 'round';
  path(c, [[0.36, 1.3], [1.45, 1.3]], false); c.stroke();
  path(c, [[1.45, 0.6], [1.45, 1.7]], false); c.stroke();
  path(c, [[1.84, 1.46], [2.27, 1.97], [3.02, 1.97], [3.02, 0.72], [1.84, 0.72]]); c.stroke();
  path(c, [[3.75, 1.4], [4.3, 1.4], [4.3, 0.95], [3.75, 0.95]]); c.stroke();

  // Glass
  c.fillStyle = colors.glass;
  c.strokeStyle = colors.glass;
  c.lineWidth = 16;
  WINDOWS.forEach((w) => { path(c, w); c.fill(); c.stroke(); });
  c.strokeStyle = 'rgba(15,20,25,0.9)';
  c.lineWidth = 5;
  WINDOWS.slice(1, 3).forEach((w) => { path(c, w); c.stroke(); });

  // Roughness (green channel): satin paint, glossy glass.
  const [rc, r] = mk();
  r.fillStyle = 'rgb(0,95,0)';
  r.fillRect(0, 0, TEX.w, TEX.h);
  r.fillStyle = 'rgb(0,10,0)';
  r.strokeStyle = 'rgb(0,10,0)';
  r.lineWidth = 16;
  r.lineJoin = 'round';
  WINDOWS.forEach((w) => { path(r, w); r.fill(); r.stroke(); });

  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const rough = new THREE.CanvasTexture(rc);
  rough.anisotropy = 8;
  return { map, rough };
}

/* ---------- The aircraft ---------- */

export function buildCessna172S() {
  const colors = { white: '#f3f4f2', stripe: '#2C485F', stripe2: '#9FB6C9', glass: '#141d26' };
  const tex = fuselageTextures(colors);

  const M = {
    fuselage: new THREE.MeshStandardMaterial({ map: tex.map, roughnessMap: tex.rough, roughness: 1, metalness: 0, envMapIntensity: 1.1 }),
    white: new THREE.MeshStandardMaterial({ color: colors.white, roughness: 0.38 }),
    accent: new THREE.MeshStandardMaterial({ color: colors.stripe, roughness: 0.38 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.6 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.92 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.28, metalness: 0.9 }),
    prop: new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.35, metalness: 0.7 }),
    lens: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, emissive: 0xfff4d6, emissiveIntensity: 0.5 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd3202a, roughness: 0.2, emissive: 0xd3202a, emissiveIntensity: 0.6 }),
    green: new THREE.MeshStandardMaterial({ color: 0x14a05a, roughness: 0.2, emissive: 0x14a05a, emissiveIntensity: 0.6 }),
  };

  const plane = new THREE.Group();
  const add = (geo, mat, parent = plane) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* Fuselage: cowl, cabin, tailcone */
  const F = (x, yb, yt, hw, nt, nb) => ({ x, yb, yt, hw, nt, nb });
  add(body([
    F(0.30, 1.00, 1.50, 0.36, 2.8, 2.8),
    F(0.37, 0.96, 1.55, 0.43, 2.8, 2.8),
    F(0.60, 0.87, 1.595, 0.475, 2.8, 3.0),
    F(1.00, 0.75, 1.62, 0.51, 2.9, 3.2),
    F(1.50, 0.66, 1.62, 0.535, 3.0, 3.6),
    F(1.72, 0.64, 1.775, 0.545, 3.2, 3.8),
    F(1.94, 0.62, 1.925, 0.55, 3.4, 4.0),
    F(2.15, 0.61, 2.07, 0.55, 3.6, 4.0),
    F(2.60, 0.60, 2.09, 0.55, 3.6, 4.0),
    F(3.20, 0.61, 2.09, 0.54, 3.6, 4.0),
    F(3.85, 0.65, 2.07, 0.50, 3.4, 3.8),
    F(4.20, 0.70, 1.925, 0.455, 3.2, 3.5),
    F(4.55, 0.76, 1.78, 0.405, 3.0, 3.2),
    F(4.90, 0.82, 1.64, 0.355, 2.8, 3.0),
    F(5.50, 0.92, 1.605, 0.285, 2.6, 2.8),
    F(6.50, 1.09, 1.565, 0.19, 2.5, 2.6),
    F(7.30, 1.22, 1.535, 0.12, 2.4, 2.4),
    F(7.95, 1.33, 1.50, 0.055, 2.2, 2.2),
  ], 64, { uv: fuseUV }), M.fuselage);

  // Cooling inlets and the induction inlet on the cowl face
  [[1.345, 0.235, 0.075, 0.1], [1.345, -0.235, 0.075, 0.1], [1.075, 0, 0.035, 0.085]].forEach(([y, z, sy, sz]) => {
    const m = add(new THREE.SphereGeometry(1, 24, 16), M.dark);
    m.position.set(0.3, y, z);
    m.scale.set(0.012, sy, sz);
  });
  // Exhaust stack, lower right of the cowl
  add(tube(V(1.18, 0.82, -0.2), V(1.3, 0.6, -0.2), 0.028), M.metal);

  /* Wing: NACA 2412, constant chord to the strut, then tapered */
  const dihedral = Math.tan(1.733 * DEG);
  const W = (s, xLE, chord) => ({ s, xLE, chord, y: 2.0 + s * dihedral, twist: 1.5 - (3 * s) / 5.5 });
  const wingDef = [W(0, 2.12, 1.626), W(2.54, 2.12, 1.626), W(5.36, 2.25, 1.13)];
  const HINGE = 0.72;
  const full = airfoilLoop(0, 1, 26, 0.02, 0.4, 0.12);
  const box = airfoilLoop(0, HINGE, 22, 0.02, 0.4, 0.12);
  const aft = airfoilLoop(HINGE + 0.012, 1, 8, 0.02, 0.4, 0.12);
  const wr = (s, loop, mod) => sectionRing(Object.assign(lerpSec(wingDef, s), mod), loop);

  /* Tailplane and fin: symmetric sections */
  const stabDef = [{ s: 0, xLE: 6.72, chord: 1.26, y: 1.5 }, { s: 1.69, xLE: 7.08, chord: 0.8, y: 1.5 }];
  const sFront = airfoilLoop(0, 0.56, 14, 0, 0, 0.09);
  const sAft = airfoilLoop(0.575, 1, 6, 0, 0, 0.09);
  const sFull = airfoilLoop(0, 1, 18, 0, 0, 0.09);

  const flaps = [];

  function side(left) {
    const g = new THREE.Group();
    if (!left) g.scale.z = -1;
    plane.add(g);

    // centre section over the cabin, then the main box ahead of flap and aileron
    add(loft([wr(0, full), wr(0.585, full)], { capStart: false }), M.white, g);
    add(loft([wr(0.585, box), wr(2.54, box), wr(5.3, box)]), M.white, g);
    // tip
    add(loft([
      wr(5.3, full), wr(5.36, full),
      wr(5.44, full, { chord: 1.06, xLE: 2.29, tscale: 0.85 }),
      wr(5.485, full, { chord: 0.9, xLE: 2.37, tscale: 0.6 }),
      wr(5.5, full, { chord: 0.7, xLE: 2.47, tscale: 0.25 }),
    ]), M.accent, g);

    // flap (inboard) on its own pivot so it can extend
    const pivot = wr(0.6, [[HINGE + 0.03, -0.02]])[0];
    const fg = loft([wr(0.6, aft), wr(2.52, aft)]);
    fg.translate(-pivot.x, -pivot.y, 0);
    const flap = add(fg, M.white, g);
    flap.position.set(pivot.x, pivot.y, 0);
    flap.userData.home = pivot.clone();
    flaps.push(flap);
    // aileron (outboard)
    add(loft([wr(2.56, aft), wr(5.28, aft)]), M.white, g);

    // lift strut
    add(tube(V(2.5, 0.8, 0.5), V(2.63, 2.02, 2.54), 0.065, 0.02, 20), M.white, g);

    // fuel filler cap
    const cap = add(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), M.metal, g);
    cap.position.set(2.62, 2.172, 1.3);

    // tailplane and elevator
    const sr = (s, loop, mod) => sectionRing(Object.assign(lerpSec(stabDef, s), mod), loop);
    add(loft([sr(0, sFront), sr(1.69, sFront)]), M.white, g);
    add(loft([sr(0.07, sAft), sr(1.69, sAft)]), M.white, g);
    add(loft([sr(1.69, sFull), sr(1.715, sFull, { chord: 0.72, xLE: 7.13, tscale: 0.6 }), sr(1.725, sFull, { chord: 0.6, xLE: 7.2, tscale: 0.2 })]), M.white, g);

    // main gear: tubular spring leg, wheel, fairing
    add(tube(V(2.85, 0.72, 0.3), V(2.87, 0.3, 1.2), 0.05, 0.022, 16, 0.04, 0.018), M.white, g);
    const tire = add(new THREE.TorusGeometry(0.15, 0.07, 16, 32), M.tire, g);
    tire.position.set(2.88, 0.22, 1.275);
    const hub = add(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 20), M.metal, g);
    hub.rotation.x = Math.PI / 2;
    hub.position.copy(tire.position);
    add(body(pant(2.46, 3.38, 0.275, 0.165, 0.105, 1.275), 24), M.white, g);

    // navigation light and strobe at the tip
    const nav = add(new THREE.SphereGeometry(0.035, 16, 12), left ? M.red : M.green, g);
    nav.position.set(2.5, 2.165, 5.47);
    nav.scale.set(1.6, 0.8, 1);
    const strobe = add(new THREE.SphereGeometry(0.025, 12, 10), M.lens, g);
    strobe.position.set(2.72, 2.165, 5.49);

    if (left) {
      // landing and taxi lights in the left leading edge
      [3.28, 3.43].forEach((z) => {
        const p = wr(z, [[0.004, 0.004]])[0];
        const l = add(new THREE.SphereGeometry(0.055, 16, 12), M.lens, g);
        l.position.set(p.x + 0.03, p.y, z);
        l.scale.set(0.5, 0.9, 1);
      });
      // pitot tube under the left wing
      add(tube(V(2.5, 2.0, 2.95), V(2.5, 1.9, 2.95), 0.012), M.metal, g);
      add(tube(V(2.36, 1.9, 2.95), V(2.52, 1.9, 2.95), 0.011), M.metal, g);
    }
  }

  // teardrop wheel fairing
  function pant(x0, x1, yc, hh, hw, zc) {
    const st = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const r = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.62) * 0.985 + 0.015;
      st.push({ x: x0 + (x1 - x0) * u, yb: yc - hh * r, yt: yc + hh * r * (1 - 0.25 * u), hw: hw * r, zc, nt: 2.4, nb: 2.8 });
    }
    return st;
  }

  side(true);
  side(false);

  /* Fin, rudder, dorsal fillet */
  const finDef = [{ s: 1.5, xLE: 6.45, chord: 1.5 }, { s: 2.69, xLE: 7.49, chord: 0.79 }];
  const fr = (s, loop, mod) => sectionRing(Object.assign(lerpSec(finDef, s), mod), loop, true);
  const fFront = airfoilLoop(0, 0.6, 14, 0, 0, 0.09);
  const fAft = airfoilLoop(0.615, 1, 6, 0, 0, 0.09);
  add(loft([fr(1.5, fFront), fr(2.69, fFront)]), M.white);
  add(loft([fr(1.42, fAft), fr(2.69, fAft)]), M.white);
  add(loft([fr(2.69, sFull), fr(2.71, sFull, { chord: 0.74, xLE: 7.54, tscale: 0.6 }), fr(2.72, sFull, { chord: 0.62, xLE: 7.66, tscale: 0.2 })]), M.accent);
  add(loft([
    sectionRing({ s: 1.53, xLE: 5.25, chord: 1.9, tscale: 0.18 }, sFull, true),
    sectionRing({ s: 1.98, xLE: 6.87, chord: 0.3, tscale: 1.1 }, sFull, true),
  ]), M.white);

  // beacon on the fin, tail nav light
  const beacon = add(new THREE.SphereGeometry(0.035, 16, 12), M.red.clone());
  beacon.position.set(7.82, 2.735, 0);
  const tailLight = add(new THREE.SphereGeometry(0.022, 12, 10), M.lens);
  tailLight.position.set(7.97, 1.42, 0);

  // comm antennas on the cabin roof
  [2.9, 3.55].forEach((x, i) => {
    add(loft([
      sectionRing({ s: 2.12, xLE: x, chord: 0.16, tscale: 0.6 }, sFull, true),
      sectionRing({ s: 2.42, xLE: x + 0.2, chord: 0.07, tscale: 0.6 }, sFull, true),
    ]), M.white).position.z = i ? -0.2 : 0.2;
  });

  /* Nose gear */
  add(tube(V(1.3, 0.85, 0), V(1.2, 0.3, 0), 0.032), M.metal);
  const nt = add(new THREE.TorusGeometry(0.12, 0.058, 16, 28), M.tire);
  nt.position.set(1.2, 0.178, 0);
  add(body(pant(0.86, 1.62, 0.235, 0.14, 0.088, 0), 24), M.white);

  /* Propeller: 76 in, two blades, fixed pitch */
  const prop = new THREE.Group();
  prop.position.set(0.2, 1.27, 0);
  plane.add(prop);
  const bladeLoop = airfoilLoop(0, 1, 10, 0.03, 0.4, 0.1);
  const bladeRings = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    const r = 0.09 + (0.965 - 0.09) * u;
    const chord = 0.085 + 0.075 * Math.sin(Math.PI * Math.pow(u, 0.6)) * (1 - 0.35 * u) - 0.045 * u ** 6;
    const ts = 2.2 - 1.5 * Math.min(1, u * 2.2);
    const beta = Math.atan(1.52 / (2 * Math.PI * r));
    const cb = Math.cos(beta), sb = Math.sin(beta);
    bladeRings.push(bladeLoop.map(([xc, yc]) => {
      const a = (xc - 0.4) * chord, t = yc * chord * ts;
      return V(-a * sb - t * cb, r, a * cb - t * sb);
    }));
  }
  const bladeGeo = loft(bladeRings);
  const b1 = add(bladeGeo, M.prop, prop);
  const b2 = add(bladeGeo, M.prop, prop);
  b2.rotation.x = Math.PI;
  b1.rotation.x = 0;
  const spinPts = [];
  for (let i = 0; i <= 18; i++) {
    const u = i / 18;
    spinPts.push(new THREE.Vector2(0.165 * Math.sqrt(1 - Math.pow(1 - u, 2.2)) , 0.33 * (1 - u)));
  }
  const spinGeo = new THREE.LatheGeometry(spinPts.reverse(), 40);
  spinGeo.rotateZ(Math.PI / 2);
  const spinner = add(spinGeo, M.white, prop);
  spinner.position.x = 0.13;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.965, 64),
    new THREE.MeshBasicMaterial({ color: 0x30363c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
  );
  disc.rotation.y = Math.PI / 2;
  disc.visible = false;
  prop.add(disc);
  prop.rotation.x = 0.5;

  return { plane, prop, blades: [b1, b2], disc, flaps, beacon };
}

/* ---------- Viewer ---------- */

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#3f6f9e');
  sky.addColorStop(0.55, '#8fb3d1');
  sky.addColorStop(1, '#dfe8ee');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 256);
  const gnd = g.createLinearGradient(0, 256, 0, 512);
  gnd.addColorStop(0, '#cfd6da');
  gnd.addColorStop(0.12, '#949391');
  gnd.addColorStop(1, '#7a7977');
  g.fillStyle = gnd;
  g.fillRect(0, 256, 1024, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

export function createViewer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const sky = skyTexture();
  scene.background = sky;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(sky).texture;
  scene.fog = new THREE.Fog(0xcfd6da, 45, 160);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 1.35, 0);
  controls.minDistance = 3;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.autoRotateSpeed = 0.8;

  const sun = new THREE.DirectionalLight(0xfff3df, 2.6);
  sun.position.set(-7, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f94, 0.55));

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(200, 64),
    new THREE.MeshStandardMaterial({ color: 0x8d8c89, roughness: 0.95, envMapIntensity: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const model = buildCessna172S();
  model.plane.position.x = -4.14; // centre the airframe on the origin
  scene.add(model.plane);

  const VIEWS = {
    quarter: [-9.5, 3.4, 9.5],
    front: [-17, 1.6, 0.01],
    side: [0, 1.6, 19],
    top: [0, 24, 0.01],
    rear: [11, 3.6, -8],
  };
  function setView(name) {
    const v = VIEWS[name] || VIEWS.quarter;
    camera.position.set(v[0], v[1], v[2]);
    controls.target.set(0, 1.35, 0);
    controls.update();
  }
  setView('quarter');

  const state = { flapTarget: 0, flap: 0, spin: false };

  function applyFlaps() {
    const f = state.flap / 30;
    model.flaps.forEach((m) => {
      m.rotation.z = -state.flap * DEG;
      m.position.x = m.userData.home.x + 0.13 * f;
      m.position.y = m.userData.home.y - 0.035 * f;
    });
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    if (Math.abs(state.flapTarget - state.flap) > 0.01) {
      state.flap += Math.sign(state.flapTarget - state.flap) * Math.min(Math.abs(state.flapTarget - state.flap), 12 * dt);
      applyFlaps();
    }
    if (state.spin) model.prop.rotation.x += 38 * dt;
    model.beacon.material.emissiveIntensity = t % 1.2 < 0.12 ? 4 : 0.25;
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    setFlaps(deg) { state.flapTarget = Math.max(0, Math.min(30, deg)); },
    setProp(on) {
      state.spin = on;
      model.disc.visible = on;
      model.blades.forEach((b) => { b.visible = !on; });
    },
    setAutoRotate(on) { controls.autoRotate = on; },
    setView,
    _debug: { scene, camera, controls, model, renderer, state, applyFlaps },
  };
}
