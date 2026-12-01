// ============ Mapas: cidade, montanhas e Lua ============
// Cada mapa define: tema (céu, luz, neblina), gerador de chunks, altura do terreno, ponto de partida e limites de voo.

// ----- relevo (funções puras) -----
const hash2 = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y, oct) => { let s = 0, amp = 1, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f); n += amp; amp *= .5; f *= 2; } return s / n; };
const mountainH = (x, z) => {
  const base = fbm(x / 900, z / 900, 4), ridge = 1 - Math.abs(2 * fbm(x / 500 + 50, z / 500 + 50, 3) - 1);
  return Math.pow(base, 1.6) * 520 + ridge * ridge * 160 - 40;
};
const CRATER = 320;
const craters = (x, z) => {   // uma cratera possível por célula de 320 m, com borda elevada
  let h = 0; const gx = Math.floor(x / CRATER), gz = Math.floor(z / CRATER);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = gx + i, cz = gz + j; if (hash2(cx * 7 + 3, cz * 13 + 5) > .7) continue;
    const px = (cx + hash2(cx, cz + 99)) * CRATER, pz = (cz + hash2(cx + 77, cz)) * CRATER, R = 50 + hash2(cx + 5, cz + 9) * 110, d = Math.hypot(x - px, z - pz) / R;
    if (d < 1.7) h += (d < 1 ? -(1 - d * d) * .3 * R : 0) + .09 * R * Math.exp(-Math.pow((d - 1) / .13, 2));
  }
  return h;
};
const moonH = (x, z) => fbm(x / 700, z / 700, 4) * 160 + fbm(x / 120, z / 120, 2) * 14 + craters(x, z);
// ----- fim relevo -----

// Malha de terreno de um chunk (alturas, normais e cores calculadas pela posição no mundo: sem emendas entre chunks) + anéis
const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
function terrainChunk(cx, cz, hf, colorf) {
  const r = rng((cx * 73856093) ^ (cz * 19349663) ^ 0x5bd1), g = new THREE.Group(), rings = [];
  const geo = new THREE.PlaneGeometry(CH, CH, 40, 40); geo.rotateX(-Math.PI / 2);
  const P = geo.attributes.position, col = new Float32Array(P.count * 3), nor = new Float32Array(P.count * 3), e = 8;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) + cx * CH, z = P.getZ(i) + cz * CH, h = hf(x, z); P.setY(i, h);
    const dx = hf(x + e, z) - hf(x - e, z), dz = hf(x, z + e) - hf(x, z - e), l = Math.hypot(dx, 2 * e, dz);
    nor[i * 3] = -dx / l; nor[i * 3 + 1] = 2 * e / l; nor[i * 3 + 2] = -dz / l;
    col.set(colorf(h, nor[i * 3 + 1], x, z), i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, terrainMat); mesh.position.set(cx * CH, 0, cz * CH); g.add(mesh);
  for (let k = 0; k < 6; k++) {
    const id = cx + ',' + cz + ',' + k, x = cx * CH + (r() - .5) * CH * .9, z = cz * CH + (r() - .5) * CH * .9, y = hf(x, z) + 30 + r() * 90, rot = r() * Math.PI;
    if (collected.has(id)) continue;
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.set(x, y, z); ring.rotation.y = rot; ring.updateMatrixWorld(); ring.userData.id = id;
    g.add(ring); rings.push(ring);
  }
  scene.add(g);
  return { g, boxes: [], rings, cx, cz, meshes: [mesh] };
}
const mountainColor = (h, ny, x, z) => {
  const v = .88 + .24 * vnoise(x / 35, z / 35);
  if (h > 310 && ny > .62) return [.95 * v, .96 * v, v];      // neve
  if (ny < .76) return [.43 * v, .39 * v, .37 * v];           // rocha íngreme
  if (h > 200) return [.5 * v, .47 * v, .4 * v];              // rocha/pedregulho
  return [.2 * v, .4 * v, .17 * v];                           // vegetação
};
const moonColor = (h, ny, x, z) => { const s = (.5 + .24 * vnoise(x / 70, z / 70) - (h < 0 ? .06 : 0)) * (.8 + .2 * ny); return [s, s, s * .97]; };

// ----- Catálogo -----
const MAPS = {
  city: {
    name: 'Cidade ao Pôr do Sol', chunk: cityChunk, heightAt: () => 0,
    spawn: () => [CELL / 2, SPAWN_Y, CELL / 2], ceil: () => CEIL, demoY: () => 300,
    theme: { fog: 0xf0a06a, fogNear: 250, fogFar: 950, hemiSky: 0xffd2a8, hemiGround: 0x6b4a5a, hemiI: .95, sun: 0xffb070, sunI: 1, sunDir: [-.55, .16, -.82],
      skyHor: 0xffa861, skyMid: 0xc75980, skyTop: 0x291f61, disc: 0xfff2c8 }
  },
  mountains: {
    name: 'Montanhas', chunk: (cx, cz) => terrainChunk(cx, cz, mountainH, mountainColor), heightAt: mountainH,
    spawn: () => [0, mountainH(0, 0) + 110, 0], ceil: p => mountainH(p.x, p.z) + 240, demoY: p => mountainH(p.x, p.z) + 140,
    theme: { fog: 0xbcd4ee, fogNear: 300, fogFar: 1100, hemiSky: 0xcfe3ff, hemiGround: 0x5a6b4a, hemiI: .95, sun: 0xfff1d6, sunI: 1.15, sunDir: [-.4, .55, -.7],
      skyHor: 0xb8d3f2, skyMid: 0x73ade8, skyTop: 0x3373d9, disc: 0xffffff }
  },
  moon: {
    name: 'Lua', chunk: (cx, cz) => terrainChunk(cx, cz, moonH, moonColor), heightAt: moonH,
    spawn: () => [0, moonH(0, 0) + 110, 0], ceil: p => moonH(p.x, p.z) + 200, demoY: p => moonH(p.x, p.z) + 140,
    theme: { fog: 0x000000, fogNear: 350, fogFar: 1150, hemiSky: 0x8890a0, hemiGround: 0x1a1a22, hemiI: .4, sun: 0xffffff, sunI: 1.7, sunDir: [-.5, .3, -.8],
      skyHor: 0x000000, skyMid: 0x000003, skyTop: 0x000000, disc: 0xffffff }
  }
};
const MAP_IDS = Object.keys(MAPS); for (const k of MAP_IDS) MAPS[k].id = k;
let MAP = MAPS.city;

// Estrelas e Terra (só aparecem na Lua)
const stars = (() => {
  const a = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize().multiplyScalar(2300).toArray(a, i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, depthWrite: false }));
  p.frustumCulled = false; sky.add(p); return p;
})();
const earth = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 16), new THREE.MeshBasicMaterial({ color: 0x3f7fd8, fog: false }));
earth.position.set(.3, .42, -.85).normalize().multiplyScalar(2300); sky.add(earth);

function applyMap(id) {
  MAP = MAPS[id]; const T = MAP.theme;
  scene.background.set(T.fog); scene.fog.color.set(T.fog); scene.fog.near = T.fogNear; scene.fog.far = T.fogFar;
  hemi.color.set(T.hemiSky); hemi.groundColor.set(T.hemiGround); hemi.intensity = T.hemiI;
  SUN_DIR.set(...T.sunDir).normalize(); sun.color.set(T.sun); sun.intensity = T.sunI; sun.position.copy(SUN_DIR).multiplyScalar(500);
  skyU.hor.value.set(T.skyHor); skyU.mid.value.set(T.skyMid); skyU.top.value.set(T.skyTop);
  disc.position.copy(SUN_DIR).multiplyScalar(2400); disc.material.color.set(T.disc); disc.lookAt(sky.position);
  ground.visible = pyr.visible = id === 'city'; stars.visible = earth.visible = id === 'moon';
  clearChunks(); updateChunks(true);
  $('mname').textContent = MAP.name + '  (' + (MAP_IDS.indexOf(id) + 1) + '/' + MAP_IDS.length + ')';
  if (typeof renderRank === 'function') renderRank();
}

// ----- Seleção de mapa (setas ◀ ▶ na tela, ou ↑ ↓ no teclado) -----
let selMap = 0; try { selMap = Math.max(0, MAP_IDS.indexOf(localStorage.getItem('map'))); } catch (e) {}
function setMap(i) { selMap = (i + MAP_IDS.length) % MAP_IDS.length; try { localStorage.setItem('map', MAP_IDS[selMap]); } catch (e) {} applyMap(MAP_IDS[selMap]); }
$('mp').onclick = () => setMap(selMap - 1); $('mn').onclick = () => setMap(selMap + 1);
addEventListener('keydown', e => {
  if (!MAP_SELECT || $('panel').style.display === 'none' || $('admin').style.display !== 'none' || document.activeElement === $('name')) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); setMap(selMap + 1); } if (e.key === 'ArrowUp') { e.preventDefault(); setMap(selMap - 1); }
});
if (!MAP_SELECT) { selMap = Math.max(0, MAP_IDS.indexOf(FIXED_MAP)); $('msel').style.display = 'none'; }   // versão do evento
applyMap(MAP_IDS[selMap]);
