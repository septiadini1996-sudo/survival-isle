// EMBER ISLE — the WebGL renderer. One shader, one merged mesh for the whole
// island, and small per-frame meshes for the player, wolves and fire. No library:
// every triangle here is built by the code below, so the dossier shows our own work.
import { WORLD } from './config.js';
import { heightAt } from './world.js';

// ---------- tiny matrix helpers (column-major, like WebGL expects) ----------
function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
  out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
  out[8] = 0; out[9] = 0; out[10] = (far + near) / (near - far); out[11] = -1;
  out[12] = 0; out[13] = 0; out[14] = (2 * far * near) / (near - far); out[15] = 0;
  return out;
}

function lookAt(out, eye, center, up) {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function multiply(out, a, b) {
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// ---------- mesh builder: triangles in world space, per-vertex colour ----------
export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
  }

  get vertexCount() { return this.pos.length / 3; }

  vertex(x, y, z, nx, ny, nz, r, g, b, a = 1) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(r, g, b, a);
    return this.pos.length / 3 - 1;
  }

  tri(a, b, c) { this.idx.push(a, b, c); }

  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // Axis-aligned box centred at (cx, cy, cz), size (sx, sy, sz), one colour.
  // ry rotates it around Y first (for trees and rocks that should not look grid-aligned).
  box(cx, cy, cz, sx, sy, sz, color, ry = 0, alpha = 1) {
    const [r, g, b] = color;
    const hx = sx / 2; const hy = sy / 2; const hz = sz / 2;
    const cos = Math.cos(ry); const sin = Math.sin(ry);
    const P = [];
    for (const [lx, ly, lz] of [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
    ]) {
      const x = cx + lx * cos + lz * sin;
      const z = cz - lx * sin + lz * cos;
      P.push([x, cy + ly, z]);
    }
    const faces = [
      [0, 1, 2, 3, 0, 0, -1], [5, 4, 7, 6, 0, 0, 1],
      [4, 0, 3, 7, -1, 0, 0], [1, 5, 6, 2, 1, 0, 0],
      [4, 5, 1, 0, 0, -1, 0], [3, 2, 6, 7, 0, 1, 0],
    ];
    for (const [i0, i1, i2, i3, nx, ny, nz] of faces) {
      const ia = this.vertex(...P[i0], nx, ny, nz, r, g, b, alpha);
      const ib = this.vertex(...P[i1], nx, ny, nz, r, g, b, alpha);
      const ic = this.vertex(...P[i2], nx, ny, nz, r, g, b, alpha);
      const id = this.vertex(...P[i3], nx, ny, nz, r, g, b, alpha);
      this.quad(ia, ib, ic, id);
    }
  }

  // Four-sided pyramid (cone) — foliage, tent roofs, flame tips.
  pyramid(cx, baseY, cz, half, height, color) {
    const [r, g, b] = color;
    const top = this.vertex(cx, baseY + height, cz, 0, 1, 0, r, g, b);
    const corners = [];
    for (const [dx, dz, nx, nz] of [[-1, -1, -0.7, -0.7], [1, -1, 0.7, -0.7], [1, 1, 0.7, 0.7], [-1, 1, -0.7, 0.7]]) {
      corners.push(this.vertex(cx + dx * half, baseY, cz + dz * half, nx, 0.5, nz, r * 0.85, g * 0.85, b * 0.85));
    }
    for (let i = 0; i < 4; i += 1) this.tri(corners[i], corners[(i + 1) % 4], top);
    const bi = this.vertex(cx, baseY, cz, 0, -1, 0, r * 0.7, g * 0.7, b * 0.7);
    for (let i = 0; i < 4; i += 1) this.tri(bi, corners[(i + 1) % 4], corners[i]);
  }

  // Low-poly sphere (lat/long) — heads, berries, boulders with a soft silhouette.
  sphere(cx, cy, cz, radius, color, segments = 8, rings = 5) {
    const [r, g, b] = color;
    const ringStart = [];
    for (let ring = 0; ring <= rings; ring += 1) {
      const phi = (ring / rings) * Math.PI;
      const y = cy + Math.cos(phi) * radius;
      const rr = Math.sin(phi) * radius;
      const start = this.pos.length / 3;
      ringStart.push(start);
      for (let seg = 0; seg <= segments; seg += 1) {
        const theta = (seg / segments) * Math.PI * 2;
        const x = cx + Math.cos(theta) * rr;
        const z = cz + Math.sin(theta) * rr;
        const nx = rr === 0 ? 0 : Math.cos(theta);
        const nz = rr === 0 ? 0 : Math.sin(theta);
        this.vertex(x, y, z, nx, Math.cos(phi), nz, r, g, b);
      }
    }
    for (let ring = 0; ring < rings; ring += 1) {
      for (let seg = 0; seg < segments; seg += 1) {
        const a = ringStart[ring] + seg;
        const b = ringStart[ring] + seg + 1;
        const c = ringStart[ring + 1] + seg;
        const d = ringStart[ring + 1] + seg + 1;
        this.quad(a, c, d, b);
      }
    }
  }

  // Flat dark disc under a creature — the cheap shadow that grounds it.
  disc(cx, y, cz, radius, color, alpha = 0.42) {
    const [r, g, b] = color;
    const centre = this.vertex(cx, y, cz, 0, 1, 0, r, g, b, alpha);
    const rim = [];
    const N = 12;
    for (let i = 0; i < N; i += 1) {
      const a = (i / N) * Math.PI * 2;
      rim.push(this.vertex(cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius, 0, 1, 0, r, g, b, alpha));
    }
    for (let i = 0; i < N; i += 1) this.tri(centre, rim[i], rim[(i + 1) % N]);
  }

  blobShadow(cx, y, cz, radius) {
    this.disc(cx, y, cz, radius, [0.05, 0.05, 0.04], 0.4);
  }
}

// ---------- palette ----------
const C = {
  sand: [0.85, 0.75, 0.52],
  grass: [0.32, 0.52, 0.22],
  grassDry: [0.55, 0.58, 0.28],
  rock: [0.48, 0.46, 0.42],
  trunk: [0.32, 0.2, 0.11],
  leaf: [0.16, 0.38, 0.14],
  leaf2: [0.22, 0.46, 0.16],
  stone: [0.55, 0.55, 0.58],
  berry: [0.75, 0.2, 0.3],
  bush: [0.2, 0.42, 0.18],
  water: [0.1, 0.35, 0.55],
  jacket: [0.12, 0.45, 0.5],
  skin: [0.85, 0.65, 0.45],
  pants: [0.22, 0.22, 0.28],
  wolf: [0.32, 0.32, 0.36],
  wolfDark: [0.2, 0.2, 0.24],
  eye: [1.0, 0.15, 0.1],
  fire: [1.0, 0.55, 0.1],
  flame: [1.0, 0.85, 0.25],
  smoke: [0.75, 0.75, 0.78],
  tent: [0.75, 0.55, 0.3],
  log: [0.4, 0.26, 0.14],
};

// ---------- the renderer ----------
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!this.gl) throw new Error('WebGL2 is required to play EMBER ISLE');
    const gl = this.gl;
    const vs = `#version 300 es
      in vec3 aPos; in vec3 aNor; in vec4 aCol;
      uniform mat4 uMVP; uniform vec3 uCamPos;
      out vec3 vNor; out vec4 vCol; out float vDist;
      void main() {
        vec4 p = uMVP * vec4(aPos, 1.0);
        gl_Position = p;
        vNor = aNor; vCol = aCol; vDist = distance(aPos, uCamPos);
      }`;
    const fs = `#version 300 es
      precision highp float;
      in vec3 vNor; in vec4 vCol; in float vDist;
      uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb;
      uniform vec3 uFogCol; uniform float uFogNear; uniform float uFogFar;
      out vec4 frag;
      void main() {
        vec3 n = normalize(vNor);
        float diff = max(dot(n, normalize(uSunDir)), 0.0);
        vec3 light = uAmb + uSunCol * diff;
        vec3 rgb = vCol.rgb * light;
        float fog = smoothstep(uFogNear, uFogFar, vDist);
        rgb = mix(rgb, uFogCol, fog);
        frag = vec4(rgb, vCol.a);
      }`;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    this.u = {
      mvp: gl.getUniformLocation(prog, 'uMVP'),
      camPos: gl.getUniformLocation(prog, 'uCamPos'),
      sunDir: gl.getUniformLocation(prog, 'uSunDir'),
      sunCol: gl.getUniformLocation(prog, 'uSunCol'),
      amb: gl.getUniformLocation(prog, 'uAmb'),
      fogCol: gl.getUniformLocation(prog, 'uFogCol'),
      fogNear: gl.getUniformLocation(prog, 'uFogNear'),
      fogFar: gl.getUniformLocation(prog, 'uFogFar'),
    };
    this.a = {
      pos: gl.getAttribLocation(prog, 'aPos'),
      nor: gl.getAttribLocation(prog, 'aNor'),
      col: gl.getAttribLocation(prog, 'aCol'),
    };
    this.buffers = {};
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.buildTerrain();
    this.buildWater();
    this.buildStars();
  }

  upload(name, builder) {
    const gl = this.gl;
    const b = this.buffers[name] || (this.buffers[name] = {
      pos: gl.createBuffer(), nor: gl.createBuffer(), col: gl.createBuffer(), idx: gl.createBuffer(), count: 0,
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.pos), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.nor);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.nor), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.col);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.col), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(builder.idx), gl.STATIC_DRAW);
    b.count = builder.idx.length;
    return b;
  }

  draw(name) {
    const gl = this.gl;
    const b = this.buffers[name];
    if (!b || b.count === 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos);
    gl.enableVertexAttribArray(this.a.pos);
    gl.vertexAttribPointer(this.a.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.nor);
    gl.enableVertexAttribArray(this.a.nor);
    gl.vertexAttribPointer(this.a.nor, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.col);
    gl.enableVertexAttribArray(this.a.col);
    gl.vertexAttribPointer(this.a.col, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx);
    gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, 0);
  }

  buildTerrain() {
    const m = new MeshBuilder();
    const N = WORLD.grid;
    const half = WORLD.size / 2;
    const step = WORLD.size / N;
    const heights = [];
    for (let j = 0; j <= N; j += 1) {
      heights.push([]);
      for (let i = 0; i <= N; i += 1) {
        heights[j].push(heightAt(-half + i * step, -half + j * step));
      }
    }
    const colorAt = (x, z, h) => {
      const slope = Math.abs(heightAt(x + 1, z) - h) + Math.abs(heightAt(x, z + 1) - h);
      if (h < 0.75) return C.sand;
      if (h > 3.4 || slope > 0.9) return C.rock;
      const dry = ((x * 7 + z * 13) % 10) / 10;
      return dry > 0.72 ? C.grassDry : C.grass;
    };
    for (let j = 0; j < N; j += 1) {
      for (let i = 0; i < N; i += 1) {
        const x0 = -half + i * step;
        const z0 = -half + j * step;
        const h00 = heights[j][i]; const h10 = heights[j][i + 1];
        const h01 = heights[j + 1][i]; const h11 = heights[j + 1][i + 1];
        const n = (hA, hB, hC) => {
          const ux = hB - hA; const uz = hC - hA;
          const nx = -ux / step; const nz = -uz / step;
          const len = Math.hypot(nx, 1, nz);
          return [nx / len, 1 / len, nz / len];
        };
        const n00 = n(h00, h10, h01);
        const n10 = n(h10, h11, h00);
        const n01 = n(h01, h00, h11);
        const n11 = n(h11, h01, h10);
        const c00 = colorAt(x0, z0, h00);
        const c10 = colorAt(x0 + step, z0, h10);
        const c01 = colorAt(x0, z0 + step, h01);
        const c11 = colorAt(x0 + step, z0 + step, h11);
        const a = m.vertex(x0, h00, z0, ...n00, ...c00);
        const b = m.vertex(x0 + step, h10, z0, ...n10, ...c10);
        const c = m.vertex(x0 + step, h11, z0 + step, ...n11, ...c11);
        const d = m.vertex(x0, h01, z0 + step, ...n01, ...c01);
        m.quad(a, b, c, d);
      }
    }
    this.upload('terrain', m);
  }

  buildWater() {
    const m = new MeshBuilder();
    const S = WORLD.size * 1.6;
    const y = WORLD.seaLevel;
    const a = m.vertex(-S, y, -S, 0, 1, 0, ...C.water, 0.82);
    const b = m.vertex(S, y, -S, 0, 1, 0, ...C.water, 0.82);
    const c = m.vertex(S, y, S, 0, 1, 0, ...C.water, 0.82);
    const d = m.vertex(-S, y, S, 0, 1, 0, ...C.water, 0.82);
    m.quad(a, b, c, d);
    this.upload('water', m);
  }

  buildStars() {
    const m = new MeshBuilder();
    let s = 12345;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 240; i += 1) {
      const theta = rnd() * Math.PI * 2;
      const phi = rnd() * Math.PI * 0.42;
      const r = 190;
      const x = Math.cos(theta) * Math.sin(phi) * r;
      const y = Math.cos(phi) * r + 8;
      const z = Math.sin(theta) * Math.sin(phi) * r;
      const bright = 0.6 + rnd() * 0.4;
      m.vertex(x, y, z, 0, 1, 0, bright, bright, bright, 0.95);
      m.vertex(x + 0.7, y, z, 0, 1, 0, bright, bright, bright, 0.95);
      m.vertex(x, y + 0.7, z, 0, 1, 0, bright, bright, bright, 0.95);
      const base = m.vertexCount - 3;
      m.tri(base, base + 1, base + 2);
    }
    this.upload('stars', m);
  }

  // Rebuild everything that can change: trees, rocks, bushes, campfires, shelters,
  // signal fires. Called on load and whenever the player gathers or builds.
  rebuildStatics(world, time) {
    const m = new MeshBuilder();
    for (const t of world.trees) {
      if (!t.alive) continue;
      const s = t.scale;
      m.box(t.x, t.y + 1.1 * s, t.z, 0.5 * s, 2.2 * s, 0.5 * s, C.trunk, t.seed);
      m.pyramid(t.x, t.y + 2.0 * s, t.z, 1.6 * s, 2.4 * s, t.seed > 0.5 ? C.leaf : C.leaf2);
      m.pyramid(t.x, t.y + 3.2 * s, t.z, 1.1 * s, 1.8 * s, C.leaf);
    }
    for (const r of world.rocks) {
      if (!r.alive) continue;
      const s = r.scale;
      m.box(r.x, r.y + 0.45 * s, r.z, 1.3 * s, 0.9 * s, 1.1 * s, C.stone, r.seed * 3);
      m.pyramid(r.x, r.y + 0.8 * s, r.z, 0.7 * s, 0.7 * s, C.rock);
    }
    for (const b of world.bushes) {
      if (!b.alive) continue;
      m.sphere(b.x, b.y + 0.5 * b.scale, b.z, 0.85 * b.scale, C.bush, 7, 4);
      for (let k = 0; k < 4; k += 1) {
        const a = b.seed * 6 + k * 1.7;
        m.sphere(b.x + Math.cos(a) * 0.6, b.y + 0.7 * b.scale, b.z + Math.sin(a) * 0.6, 0.16, C.berry, 5, 3);
      }
    }
    for (const f of world.campfires) this.buildCampfire(m, f, time, false);
    for (const s of world.shelters) this.buildShelter(m, s);
    for (const s of world.signals) this.buildCampfire(m, s, time, true);
    this.upload('statics', m);
  }

  buildCampfire(m, f, time, isSignal) {
    const s = isSignal ? 1.7 : 1;
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      m.box(f.x + Math.cos(a) * 0.9 * s, f.y + 0.2, f.z + Math.sin(a) * 0.9 * s, 0.5, 0.4, 0.4, C.stone, a);
    }
    m.box(f.x, f.y + 0.35, f.z, 1.1 * s, 0.25, 0.3, C.log, 0.5);
    m.box(f.x, f.y + 0.35, f.z, 0.3, 0.25, 1.1 * s, C.log, -0.4);
    if (f.lit) {
      const flick = 1 + Math.sin(time * 9 + f.x) * 0.15;
      m.pyramid(f.x, f.y + 0.4, f.z, 0.55 * s * flick, 1.5 * s * flick, C.fire);
      m.pyramid(f.x, f.y + 0.7, f.z, 0.32 * s * flick, 1.0 * s * flick, C.flame);
      if (isSignal) {
        // A rescue smoke column, tall enough to see from anywhere on the isle:
        // narrow, translucent puffs drifting with the wind, not a pillar.
        for (let k = 0; k < 6; k += 1) {
          const drift = k * 0.55;
          const wob = Math.sin(time * 0.8 + k * 1.3) * 0.35;
          m.box(f.x + drift + wob, f.y + 3 + k * 1.5, f.z + Math.cos(time * 0.6 + k) * 0.3, 1.0 - k * 0.06, 1.4, 1.0 - k * 0.06, C.smoke, k * 0.7, 0.34);
        }
      }
    }
  }

  buildShelter(m, s) {
    m.box(s.x, s.y + 0.7, s.z, 0.4, 1.4, 0.4, C.log, 0.3);
    m.box(s.x + 2.2, s.y + 0.7, s.z, 0.4, 1.4, 0.4, C.log, 0.3);
    m.pyramid(s.x + 1.1, s.y + 1.2, s.z, 1.9, 1.5, C.tent);
    m.box(s.x + 1.1, s.y + 0.25, s.z, 2.6, 0.3, 1.6, C.log, 0.2);
  }

  // Player and wolves change every frame, so they get their own small mesh.
  buildActors(player, wolves, time) {
    const m = new MeshBuilder();
    const p = player;
    const bob = Math.sin(time * 9) * (p.moving ? 0.05 : 0);
    m.blobShadow(p.x, p.y + 0.03, p.z, 0.7);
    // Legs (walk swing), body, arms, head — a little castaway in a teal jacket.
    const swing = p.moving ? Math.sin(time * 10) * 0.35 : 0;
    const fx = Math.sin(p.yaw); const fz = Math.cos(p.yaw);
    const rx = Math.cos(p.yaw); const rz = -Math.sin(p.yaw);
    const legL = [p.x - rx * 0.18 + fx * swing, p.y + 0.45, p.z - rz * 0.18 + fz * swing];
    const legR = [p.x + rx * 0.18 - fx * swing, p.y + 0.45, p.z + rz * 0.18 - fz * swing];
    m.box(legL[0], legL[1], legL[2], 0.26, 0.9, 0.26, C.pants);
    m.box(legR[0], legR[1], legR[2], 0.26, 0.9, 0.26, C.pants);
    m.box(p.x, p.y + 1.25 + bob, p.z, 0.62, 0.75, 0.4, C.jacket);
    m.box(p.x + fx * 0.28, p.y + 1.15 + bob, p.z + fz * 0.28, 0.3, 0.22, 0.3, C.skin); // pack strap hint
    m.box(p.x - rx * 0.42, p.y + 1.25 + bob, p.z - rz * 0.42, 0.2, 0.6, 0.2, C.jacket);
    m.box(p.x + rx * 0.42, p.y + 1.25 + bob, p.z + rz * 0.42, 0.2, 0.6, 0.2, C.jacket);
    m.sphere(p.x, p.y + 1.85 + bob, p.z, 0.3, C.skin, 8, 5);
    // A straw hat, so the castaway reads at a glance even shrunk small.
    m.box(p.x, p.y + 2.02 + bob, p.z, 0.85, 0.06, 0.85, [0.85, 0.72, 0.4]);
    m.box(p.x, p.y + 2.12 + bob, p.z, 0.42, 0.16, 0.42, [0.85, 0.72, 0.4]);
    for (const w of wolves) {
      m.blobShadow(w.x, w.y + 0.03, w.z, 0.8);
      const wfx = Math.sin(w.yaw); const wfz = Math.cos(w.yaw);
      const wrx = Math.cos(w.yaw); const wry = -Math.sin(w.yaw);
      m.box(w.x, w.y + 0.75, w.z, 0.55, 0.6, 1.35, C.wolf, w.yaw);
      m.box(w.x + wfx * 0.85, w.y + 0.95, w.z + wfz * 0.85, 0.42, 0.4, 0.45, C.wolfDark, w.yaw);
      m.box(w.x + wfx * 0.85 - wrx * 0.16, w.y + 1.22, w.z + wfz * 0.85 - wry * 0.16, 0.12, 0.22, 0.12, C.wolfDark);
      m.box(w.x + wfx * 0.85 + wrx * 0.16, w.y + 1.22, w.z + wfz * 0.85 + wry * 0.16, 0.12, 0.22, 0.12, C.wolfDark);
      m.box(w.x - wfx * 0.85, w.y + 0.85, w.z - wfz * 0.85, 0.18, 0.18, 0.5, C.wolfDark, w.yaw);
      m.box(w.x + wfx * 1.02 - wrx * 0.14, w.y + 0.98, w.z + wfz * 1.02 - wry * 0.14, 0.08, 0.06, 0.08, C.eye);
      m.box(w.x + wfx * 1.02 + wrx * 0.14, w.y + 0.98, w.z + wfz * 1.02 + wry * 0.14, 0.08, 0.06, 0.08, C.eye);
      for (const [lx, lz] of [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]]) {
        m.box(w.x + wrx * lx + wfx * lz, w.y + 0.3, w.z + wry * lx + wfz * lz, 0.16, 0.6, 0.16, C.wolfDark);
      }
    }
    this.upload('actors', m);
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  // light: { sunDir:[x,y,z], sunCol:[r,g,b], amb:[r,g,b], sky:[r,g,b], fog:[r,g,b], night:0..1 }
  render(camera, light, world, player, time) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    gl.clearColor(light.sky[0], light.sky[1], light.sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const proj = new Float32Array(16);
    perspective(proj, (62 * Math.PI) / 180, w / h, 0.1, 400);
    const eye = camera.eye;
    const center = camera.center;
    const view = new Float32Array(16);
    lookAt(view, eye, center, [0, 1, 0]);
    const mvp = new Float32Array(16);
    multiply(mvp, proj, view);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.mvp, false, mvp);
    gl.uniform3fv(this.u.camPos, eye);
    gl.uniform3fv(this.u.sunDir, light.sunDir);
    gl.uniform3fv(this.u.sunCol, light.sunCol);
    gl.uniform3fv(this.u.amb, light.amb);
    gl.uniform3fv(this.u.fogCol, light.fog);
    gl.uniform1f(this.u.fogNear, 45);
    gl.uniform1f(this.u.fogFar, 150);
    this.draw('terrain');
    if (light.night > 0.25) this.draw('stars');
    this.draw('statics');
    this.buildActors(player, world.wolves, time);
    this.draw('actors');
    this.draw('water');
  }
}
