// ============ Obstáculos dos mapas ============
// Montanhas: árvores (pinheiros e carvalhos), castelos, ruínas de castelos e torres em ruínas.
// Lua: asteroides giratórios.  Ajuste a quantidade aqui:
const OBST = { trees: 1, structures: .22, asteroids: 6 };   // multiplicador de árvores, chance de estrutura por bloco, asteroides por bloco

// ----- Construção de modelos: junta várias peças (com cor) em uma única malha -----
const UB = new THREE.BoxGeometry(1, 1, 1), UC = new THREE.CylinderGeometry(1, 1, 1, 10), UCone = new THREE.ConeGeometry(1, 1, 9, 1, true);
const UPyr = new THREE.ConeGeometry(1, 1, 4, 1, true), UI = new THREE.IcosahedronGeometry(1, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _c = new THREE.Color();
function mergeParts(parts) {
  const pos = [], nor = [], col = [];
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.applyMatrix4(_m.compose(_v.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(0, p.ry || 0, 0)), new THREE.Vector3(p.sx, p.sy, p.sz)));
    g.computeVertexNormals(); _c.set(p.color);   // normais por face: visual "low-poly"
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(_c.r, _c.g, _c.b); }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
const part = (geo, x, y, z, sx, sy, sz, color, ry) => ({ geo, x, y, z, sx, sy, sz, color, ry });
const pb = (x, y0, z, w, h, d, c) => part(UB, x, y0 + h / 2, z, w, h, d, c);       // caixa (y0 = base)
const pc = (x, y0, z, r, h, c) => part(UC, x, y0 + h / 2, z, r, h, r, c);          // cilindro
const pk = (x, y0, z, r, h, c) => part(UCone, x, y0 + h / 2, z, r, h, r, c);       // cone
const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// ----- Árvores -----
const pineGeo = mergeParts([pc(0, 0, 0, .5, 4, 0x5a3d25), pk(0, 3, 0, 3.4, 5, 0x1f4d2b), pk(0, 6, 0, 2.7, 4.5, 0x24592f), pk(0, 8.6, 0, 2, 4, 0x2a6535), pk(0, 11, 0, 1.2, 3.2, 0x32733c)]);
const blob = (x, y, z, r, c) => part(UI, x, y, z, r, r * .85, r, c);
const oakGeo = mergeParts([pc(0, 0, 0, .6, 5, 0x5b4128), blob(0, 7.5, 0, 3.3, 0x3f7a2e), blob(-2.3, 6.3, 1, 2.6, 0x4c8f35), blob(2.4, 6.6, -1, 2.7, 0x4c8f35), blob(.3, 9.6, .4, 2.5, 0x5aa03c)]);

function mountainTrees(cx, cz, r, rings, st) {
  const S = CH / 16, x0 = cx * CH - CH / 2, z0 = cz * CH - CH / 2, pines = [], oaks = [], list = [];
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    const x = x0 + (i + r()) * S, z = z0 + (j + r()) * S, rr = r(), sc = r(), pick = r(), tn = r(), h = mountainH(x, z), f = vnoise(x / 160 + 11, z / 160 + 7);   // f = manchas de floresta
    if (h < 0 || h > 290 || rr > (f - .42) * 2.5 * OBST.trees) continue;
    const e = 6, dx = mountainH(x + e, z) - mountainH(x - e, z), dz = mountainH(x, z + e) - mountainH(x, z - e);
    if (2 * e / Math.hypot(dx, 2 * e, dz) < .8) continue;                                                  // encosta íngreme
    if (rings.some(q => Math.hypot(q.position.x - x, q.position.z - z) < 18) || (st && Math.hypot(st.x - x, st.z - z) < st.rad)) continue;
    const pine = h > 170 || (h > 90 && pick < .6) || pick < .25, s = pine ? 1.5 + sc * 1.6 : 1.3 + sc * 1.1;
    (pine ? pines : oaks).push({ x, y: h - .3, z, s, v: .85 + tn * .3, ry: tn * 6.28 });
    list.push({ k: 0, x, z, r: (pine ? 2.1 : 3.4) * s, y0: h, y1: h + (pine ? 14.2 : 11.3) * s });
  }
  const dummy = new THREE.Object3D(), col = new THREE.Color(), meshes = [];
  for (const [geo, arr] of [[pineGeo, pines], [oakGeo, oaks]]) {
    if (!arr.length) continue;
    const m = new THREE.InstancedMesh(geo, treeMat, arr.length);
    arr.forEach((a, k) => { dummy.position.set(a.x, a.y, a.z); dummy.rotation.y = a.ry; dummy.scale.setScalar(a.s); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); m.setColorAt(k, col.setRGB(a.v, a.v, a.v)); });
    m.frustumCulled = false; meshes.push(m);
  }
  return { meshes, list };
}

// ----- Castelos, ruínas e torres -----
const STONE = [0x8d8a84, 0x7d7a74, 0x9a968e];
function buildStructure(x0, y0, z0, fd, kind, r) {   // kind: 'castle' | 'ruin' | 'tower'; fd = profundidade da fundação
  const parts = [], prims = [], ruin = kind !== 'castle', W = 28, shade = () => STONE[(r() * 3) | 0];
  const box = (x, z, w, d, h, c) => { if (h < .5) return; parts.push(pb(x0 + x, y0, z0 + z, w, h, d, c)); prims.push({ k: 1, x: x0 + x, z: z0 + z, hw: w / 2 + 1, hd: d / 2 + 1, y0, y1: y0 + h }); };
  const tower = (x, z, rad, h, roof, c) => {
    parts.push(pc(x0 + x, y0, z0 + z, rad, h, c)); prims.push({ k: 0, x: x0 + x, z: z0 + z, r: rad + 1, y0, y1: y0 + h + (roof ? rad * 1.5 : 0) });
    if (roof) parts.push(pk(x0 + x, y0 + h, z0 + z, rad + 1.4, rad * 1.5, 0x7a3b2e));
  };
  let size = 20;
  if (kind === 'tower') tower(0, 0, 5.5, 14 + r() * 14, false, shade());
  else {
    size = 2 * W + 12;
    const gate = (r() * 4) | 0;
    for (let s = 0; s < 4; s++) for (let k = -1; k <= 1; k++) {                       // 4 muros com 3 trechos cada
      if (k === 0 && s === gate) continue;                                            // portão
      const h = ruin ? (r() < .35 ? 0 : 3 + r() * 10) : 13, a = s < 2, off = (s % 2 ? 1 : -1) * W, len = 18.6, c = shade();
      box(a ? k * len : off, a ? off : k * len, a ? len : 4, a ? 4 : len, h, c);
      if (!ruin) for (let m = -2; m <= 2; m++) parts.push(pb(x0 + (a ? k * len + m * 3.6 : off), y0 + h, z0 + (a ? off : k * len + m * 3.6), 2, 2.4, 2, c));   // ameias
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { if (ruin && r() < .25) continue; tower(sx * W, sz * W, 6, ruin ? 7 + r() * 15 : 22, !ruin, shade()); }
    const kh = ruin ? 12 + r() * 14 : 26; box(0, 0, 16, 16, kh, 0x85827b);                                                                            // torre de menagem
    if (!ruin) {
      parts.push(part(UPyr, x0, y0 + kh + 5, z0, 12, 10, 12, 0x7a3b2e, Math.PI / 4), pb(x0, y0 + kh + 10, z0, .5, 9, .5, 0x5a3d25), pb(x0 + 2.6, y0 + kh + 14, z0, 5, 3, .3, 0xc0392b));   // telhado e bandeira
      prims.push({ k: 1, x: x0, z: z0, hw: 9, hd: 9, y0: y0 + kh, y1: y0 + kh + 19 });
    }
  }
  for (let i = 0, n = ruin ? 14 : 4; i < n; i++) { const a = r() * 6.28, d = 8 + r() * 22, s = 1.2 + r() * 3.5; parts.push(part(UB, x0 + Math.cos(a) * d, y0 + s * .35, z0 + Math.sin(a) * d, s * 1.4, s * .7, s, shade(), r() * 3)); }   // escombros
  parts.push(pb(x0, y0 - fd, z0, size, fd, size, 0x5f5c57));                                                                                          // base de pedra
  prims.push({ k: 1, x: x0, z: z0, hw: size / 2, hd: size / 2, y0: y0 - fd, y1: y0 });
  return { geo: mergeParts(parts), prims, rad: kind === 'tower' ? 22 : 46 };
}

function mountainDeco(cx, cz, r, rings) {
  const x = cx * CH + (r() - .5) * CH * .5, z = cz * CH + (r() - .5) * CH * .5, roll = r(), kr = r(), meshes = [], list = [];
  let st = null;
  if (roll < OBST.structures && Math.hypot(x, z) > 130 && !rings.some(q => Math.hypot(q.position.x - x, q.position.z - z) < 55)) {
    const hs = []; for (let a = 0; a < 9; a++) hs.push(mountainH(x + (a ? Math.cos(a * .785) * 38 : 0), z + (a ? Math.sin(a * .785) * 38 : 0)));
    const hi = Math.max(...hs), lo = Math.min(...hs);
    if (hi - lo < 26 && hi < 330) {                                                // só em terreno razoavelmente plano
      const b = buildStructure(x, hi, z, hi - lo + 6, kr < .25 ? 'castle' : kr < .65 ? 'ruin' : 'tower', r);
      meshes.push(new THREE.Mesh(b.geo, treeMat)); list.push(...b.prims); st = { x, z, rad: b.rad };
    }
  }
  const t = mountainTrees(cx, cz, r, rings, st);
  return { add: [...meshes, ...t.meshes], unique: meshes, inst: t.meshes, list: [...list, ...t.list] };
}

// ----- Asteroides giratórios (Lua) -----
const rockMats = [0x8a8378, 0x6f6a63, 0x7d7468].map(c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
const rockGeos = [0, 1, 2, 3].map(k => {
  const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = .72 + .5 * vnoise(x * 2 + z * 1.3 + k * 10, y * 2.2 - z * .8 + k * 5); P.setXYZ(i, x * d, y * d, z * d); }
  g.computeVertexNormals(); return g;
});
function moonDeco(cx, cz, r, rings) {
  const x0 = cx * CH - CH / 2, z0 = cz * CH - CH / 2, add = [], list = [], rocks = [];
  for (let k = 0; k < OBST.asteroids; k++) {
    const x = x0 + r() * CH, z = z0 + r() * CH, rad = 12 + r() * r() * 34, y = moonH(x, z) + 35 + rad + r() * 110;
    const geo = rockGeos[(r() * 4) | 0], mat = rockMats[(r() * 3) | 0], sp = [(r() - .5) * 1.4, (r() - .5) * 1.4, (r() - .5) * 1.4], ph = r() * 6.28, sy = .85 + r() * .3;
    if (Math.hypot(x, z) < 220 || rings.some(q => q.position.distanceTo(_v.set(x, y, z)) < rad + 32)) continue;   // não bloqueia a largada nem os anéis
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(rad * sy, rad * (2 - sy) * .9, rad);
    add.push(m); rocks.push({ m, sp, ph }); list.push({ k: 2, x, y, z, r: rad * .95 });
  }
  return { add, unique: [], inst: [], list, anim: t => { for (const a of rocks) a.m.rotation.set(a.sp[0] * t + a.ph, a.sp[1] * t, a.sp[2] * t); } };
}

// ----- Liga os obstáculos aos mapas (cada bloco ganha colisão `hit` e animação `anim`) -----
const hitFn = list => p => {
  for (const o of list) {
    if (o.k === 2) { const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z; if (dx * dx + dy * dy + dz * dz < o.r * o.r) return true; continue; }
    if (p.y < o.y0 || p.y > o.y1) continue;
    if (o.k === 0) { const dx = p.x - o.x, dz = p.z - o.z; if (dx * dx + dz * dz < o.r * o.r) return true; }
    else if (Math.abs(p.x - o.x) < o.hw && Math.abs(p.z - o.z) < o.hd) return true;
  }
  return false;
};
function wrapMap(id, deco, salt) {
  const base = MAPS[id].chunk;
  MAPS[id].chunk = (cx, cz) => {
    const c = base(cx, cz), d = deco(cx, cz, rng(((cx * 73856093) ^ (cz * 19349663)) + salt), c.rings);
    for (const m of d.add) c.g.add(m);
    for (const m of d.unique) c.meshes.push(m);                                                  // geometria exclusiva do bloco: descartada junto com ele
    for (const m of d.inst) c.meshes.push({ geometry: { dispose: () => m.dispose() } });        // instâncias usam geometria compartilhada: só libera as instâncias
    c.hit = hitFn(d.list); c.anim = d.anim;
    return c;
  };
}
wrapMap('mountains', mountainDeco, 0x2a2a);
wrapMap('moon', moonDeco, 0x7e7e);
applyMap(MAP.id);   // regenera o mapa atual já com os obstáculos