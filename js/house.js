/* RENOTECH — house.js
   「一本の線から、暮らしの灯りまで。」
   完成写真（光が巡る家）の住宅を、間取り・骨組み・外装まで再現し、
   敷地の読み取り → 間取り → 骨組み → 外観 → 夕景の灯り → 完成写真 をスクロールで見せる。 */
(() => {
  const root = document.documentElement;
  const bp = document.querySelector('[data-blueprint]');
  const canvas = document.getElementById('houseGL');
  if (!window.THREE || !bp || !canvas || !root.classList.contains('has-webgl')) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = matchMedia('(max-width:767px)').matches;
  const DPR = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2);

  /* ---------- renderer / scene ---------- */
  if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;   // 色をsRGBとして正しく扱う（白っぽさを防ぐ）
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(DPR);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(mobile ? 42 : 30, 1, .5, 600);

  /* ---------- 小さな道具 ---------- */
  // 乱数は固定シード：毎回まったく同じ景色になり、完成写真と画角をぴったり合わせられる
  let seed = 20261204; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const C = (h) => new THREE.Color(h);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const seg = (x, a, b) => clamp((x - a) / (b - a));
  const sm = (x) => x * x * (3 - 2 * x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const MODEL_WHITE = C(0xe9e5de), DRAW = C(0x3b4641);
  const modelMats = [];            // 白模型 → 実際の色 に変わる素材
  const mat = (color, o = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? .85, metalness: o.m ?? 0, side: o.side || THREE.FrontSide, flatShading: !!o.flat });
    m.userData.target = C(color);
    if (o.map) m.userData.map = o.map;
    if (o.model !== false) modelMats.push(m);
    return m;
  };
  const box = (w, h, d, m, x, y, z, parent, shadow = true) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };

  /* ---------- 手描きのテクスチャ（canvas） ---------- */
  const canvasTex = (w, h, draw, rx = 1, ry = 1) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  };
  const woodTex = (vertical) => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6e4a30'; g.fillRect(0, 0, w, h);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const l = 27 + rnd() * 14;
      g.fillStyle = `hsl(26,${30 + rnd() * 12}%,${l}%)`;
      if (vertical) g.fillRect(i * w / n, 0, w / n - 1.5, h); else g.fillRect(0, i * h / n, w, h / n - 1.5);
      for (let k = 0; k < 30; k++) { // 木目
        g.fillStyle = `rgba(60,35,20,${rnd() * .12})`;
        if (vertical) g.fillRect(i * w / n + rnd() * w / n, rnd() * h, 1, 20 + rnd() * 60);
        else g.fillRect(rnd() * w, i * h / n + rnd() * h / n, 20 + rnd() * 60, 1);
      }
    }
  });
  const noiseTex = (base, spread, rx, ry) => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * spread})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
  }, rx, ry);
  const woodV = woodTex(true), woodH = woodTex(false);
  woodV.repeat.set(2, 1); woodH.repeat.set(1, 2);

  /* ---------- 素材 ---------- */
  const M = {
    ground: mat(0xb9b4a6, { map: noiseTex('#b9b4a6', .12, 40, 40) }),
    lawn: mat(0x7c8a58, { map: noiseTex('#7c8a58', .2, 8, 8) }),
    paving: mat(0xa49d94, { map: noiseTex('#a49d94', .15, 6, 4), r: .6 }),
    gravel: mat(0xd9d6cf, { map: noiseTex('#d9d6cf', .3, 10, 4) }),
    asphalt: mat(0x45484a, { map: noiseTex('#45484a', .1, 30, 4), r: .9 }),
    curb: mat(0xa9a7a2),
    block: mat(0xb3afa7),
    concrete: mat(0xa8a6a1),
    plaster: mat(0xdcd7cf),
    plasterIn: mat(0xf1eee8, { model: false }),
    woodV: mat(0xffffff, { map: woodV }),
    woodV2: mat(0xffffff, { map: woodV }),
    woodH: mat(0xffffff, { map: woodH }),
    soffit: mat(0xc8986a, { map: woodV }),
    roof: mat(0x4b4e51, { r: .6, m: .2 }),
    dark: mat(0x36383a, { r: .5, m: .3 }),
    frame: mat(0xcda57a, { model: false }),
    furniture: mat(0xd8d2c8, { model: false }),
    trunk: mat(0x5b4636),
    maple: mat(0x9d4651, { flat: true }), maple2: mat(0xb9645a, { flat: true }),
    green: mat(0x52653d, { flat: true }), green2: mat(0x687c47, { flat: true }),
    shrub: mat(0x4f5e3a, { flat: true })
  };
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2c3a40, roughness: .08, metalness: .6, transparent: true, opacity: .62, emissive: C(0xffa25a), emissiveIntensity: 0 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd6a0, transparent: true, opacity: 0 });
  const lineMat = new THREE.LineBasicMaterial({ color: 0xe8e3dd, transparent: true, opacity: 0 });
  const lineAccent = new THREE.LineBasicMaterial({ color: 0xc8a273, transparent: true, opacity: 0 });
  const envLineMat = new THREE.LineBasicMaterial({ color: 0xe8e3dd, transparent: true, opacity: 0 });

  /* ---------- 空（グラデーションのドーム） ---------- */
  const skyU = { top: { value: C(0x26302c) }, bottom: { value: C(0x26302c) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top,bottom;varying vec3 vP;void main(){float t=smoothstep(-.05,.55,vP.y);gl_FragColor=vec4(mix(bottom,top,t),1.);\n#include <encodings_fragment>\n}'
  }));
  scene.add(sky);
  scene.fog = new THREE.Fog(0x26302c, 90, 260);

  /* ---------- 光 ---------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6b6656, .6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3e0, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  scene.add(sun); scene.add(sun.target);
  const roomLights = [];
  [[-.5, 1.9, 2.4], [4.2, 1.9, 2.4], [-4.8, 1.9, 2.6], [1.5, 4.8, 1.2], [-3.5, 4.8, 1.2]].forEach(([x, y, z]) => {
    const l = new THREE.PointLight(0xffb36b, 0, 9, 2); l.position.set(x, y, z); scene.add(l); roomLights.push(l);
  });

  /* =========================================================
     敷地と周辺
     ========================================================= */
  const world = new THREE.Group(); scene.add(world);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M.ground); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
  // 南側道路（幅6m）・歩道・縁石・センターライン
  const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 6.5), M.asphalt); road.rotation.x = -Math.PI / 2; road.position.set(0, .02, 13.2); road.receiveShadow = true; world.add(road);
  box(400, .15, .25, M.curb, 0, 0, 9.85, world, false);
  box(400, .15, .25, M.curb, 0, 0, 16.55, world, false);
  for (let x = -120; x < 120; x += 5) { const d = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .14), new THREE.MeshBasicMaterial({ color: 0xe9e6de })); d.rotation.x = -Math.PI / 2; d.position.set(x, .03, 13.2); world.add(d); }

  const envEdges = [];
  const edgeOf = (mesh) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), envLineMat); e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); e.scale.copy(mesh.scale); mesh.parent.add(e); envEdges.push(e); };

  // 隣家（切妻の2階建て・平屋）
  const gable = (w, d, h, roofH, wallM, roofM, x, z, rot = 0) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; world.add(g);
    const body = box(w, h, d, wallM, 0, 0, 0, g); edgeOf(body);
    const s = new THREE.Shape(); s.moveTo(-w / 2 - .5, 0); s.lineTo(w / 2 + .5, 0); s.lineTo(0, roofH); s.closePath();
    const rg = new THREE.ExtrudeGeometry(s, { depth: d + 1, bevelEnabled: false }); rg.translate(0, 0, -(d + 1) / 2);
    const r = new THREE.Mesh(rg, roofM); r.position.y = h; r.castShadow = r.receiveShadow = true; g.add(r); edgeOf(r);
    // 窓
    for (let i = -1; i <= 1; i += 2) { const wdw = box(1.4, 1.1, .05, M.dark, i * w / 4, h * .62, d / 2 + .01, g, false); wdw.material = M.dark; }
    return g;
  };
  const nbW = [mat(0xc9c2b6), mat(0xa9aeac), mat(0xd6d0c4), mat(0xb9a98f), mat(0x85898a)];
  const nbR = [mat(0x4e5256), mat(0x6b5a4c), mat(0x3f4a52), mat(0x5d5f60)];
  gable(9, 8, 6, 2.4, nbW[0], nbR[0], -19, -1, 0);
  gable(8, 9, 5.8, 2.2, nbW[1], nbR[1], 18.5, -1.5, Math.PI / 2);
  gable(10, 8, 6.2, 2.6, nbW[2], nbR[2], -9, -18, 0);
  gable(9, 8, 3.4, 2.2, nbW[3], nbR[3], 8, -19, 0);
  gable(10, 8, 6, 2.4, nbW[4], nbR[0], -15, 32, Math.PI);
  gable(9, 9, 6, 2.4, nbW[0], nbR[2], 14, 33, Math.PI);
  gable(8, 8, 5.6, 2.2, nbW[2], nbR[1], 29, 31, Math.PI);
  gable(9, 8, 6, 2.4, nbW[1], nbR[3], -33, 2, 0);
  gable(9, 8, 6, 2.4, nbW[3], nbR[0], 31, 0, 0);
  gable(10, 8, 6, 2.4, nbW[2], nbR[1], 26, -19, 0);
  gable(9, 8, 6, 2.4, nbW[4], nbR[2], -27, -19, 0);
  // 隣家の車
  const car = new THREE.Group(); car.position.set(-18.5, 0, 6.4); world.add(car);
  box(1.8, .75, 4.3, mat(0x8a9298, { r: .35, m: .4 }), 0, .3, 0, car); box(1.6, .6, 2.2, M.dark, 0, 1.05, -.2, car);

  // 電柱と電線（日本の住宅地らしさ）
  const poles = [-24, -6, 12, 30].map((x) => { box(.3, 11, .3, M.concrete, x, 0, 10.2, world); box(2.2, .14, .14, M.concrete, x, 9.6, 10.2, world, false); return new THREE.Vector3(x, 9.6, 10.2); });
  const wirePts = []; for (let i = 0; i < poles.length - 1; i++) for (const dx of [-.9, .9]) {
    const a = poles[i].clone().setX(poles[i].x + dx * 0), b = poles[i + 1].clone(); a.z += dx * .3; b.z += dx * .3;
    for (let k = 0; k < 16; k++) { const t0 = k / 16, t1 = (k + 1) / 16; const s0 = Math.sin(t0 * Math.PI) * .6, s1 = Math.sin(t1 * Math.PI) * .6;
      wirePts.push(new THREE.Vector3().lerpVectors(a, b, t0).setY(lerp(a.y, b.y, t0) - s0), new THREE.Vector3().lerpVectors(a, b, t1).setY(lerp(a.y, b.y, t1) - s1)); }
  }
  world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wirePts), new THREE.LineBasicMaterial({ color: 0x2a2a2a, transparent: true, opacity: .5 })));

  // 樹木
  const tree = (x, z, s, leaf, parent = world) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.08, .16, 2.2, 6), M.trunk); t.position.y = 1.1; t.castShadow = true; g.add(t);
    for (let i = 0; i < 4; i++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(.03, .06, 1.4, 5), M.trunk); br.position.set(0, 2.1, 0); br.rotation.set((rnd() - .5) * 1.2, i * 1.6, .7 + rnd() * .3); g.add(br); }
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 2.0;
      const geo = new THREE.IcosahedronGeometry(.2 + rnd() * .2, 0);
      const b = new THREE.Mesh(geo, leaf[i % 2]);
      b.position.set(Math.cos(a) * r, 2.3 + rnd() * 1.5 - r * .25, Math.sin(a) * r * .9);
      b.scale.set(1.4, .55 + rnd() * .3, 1.2); b.rotation.set(rnd(), rnd() * 3, rnd());
      b.castShadow = true; g.add(b);
    }
    return g;
  };
  [[-30, -8], [-26, 22], [12, -28], [38, 22], [-40, -24], [-4, 36], [40, -10]].forEach(([x, z]) => tree(x, z, 1 + rnd() * .4, [M.green, M.green2]));

  /* =========================================================
     敷地（区画）— 全体を 0.8 倍で扱う：間口 11.2m × 奥行 7.2m の住宅
     ========================================================= */
  const S = .8;
  const lot = new THREE.Group(); lot.scale.setScalar(S); world.add(lot);
  // 敷地境界 20 × 16.5（× 0.8 = 16m × 13.2m ≒ 64坪）
  const SX0 = -10, SX1 = 10, SZ0 = -8, SZ1 = 8.5;
  const lawn = box(SX1 - SX0, .04, SZ1 - SZ0, M.lawn, 0, .01, (SZ0 + SZ1) / 2, lot, false);
  box(12.4, .06, 4.2, M.paving, -.4, .02, 6.45, lot, false);          // アプローチと駐車スペース
  box(4.2, .06, 4.2, M.gravel, 7.6, .02, 6.45, lot, false);           // 白い砂利
  // ブロック塀（側面と背面）
  box(.2, 1.2, SZ1 - SZ0 - 2, M.block, SX0, 0, (SZ0 + SZ1) / 2 - 1, lot); box(.2, 1.2, SZ1 - SZ0 - 2, M.block, SX1, 0, (SZ0 + SZ1) / 2 - 1, lot);
  box(SX1 - SX0, 1.2, .2, M.block, 0, 0, SZ0, lot);
  // 植栽（写真と同じ、左右に赤い紅葉）
  const maples = [tree(-8.6, 5.6, 1.35, [M.maple, M.maple2], lot), tree(8.6, 4.8, 1.5, [M.maple, M.maple2], lot), tree(-8.2, -5.8, 1.1, [M.green, M.green2], lot), tree(7.6, -6.2, 1.2, [M.green, M.green2], lot)];
  for (let i = 0; i < 22; i++) { const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(.3 + rnd() * .25, 0), i % 3 ? M.shrub : M.green2); sh.scale.set(1.4, .6 + rnd() * .4, 1.1); const xx = -6.8 + i * .62; if (xx > -3.6 && xx < -1.9) continue; sh.position.set(xx, .25, 5.0 + (rnd() - .5) * .5); sh.rotation.y = rnd() * 3; sh.castShadow = true; lot.add(sh); }
  const plants = [...maples, ...lot.children.filter((c) => c.geometry && c.geometry.type === 'IcosahedronGeometry')];
  plants.forEach((m) => { m.userData.s = m.scale.clone(); });

  /* =========================================================
     住宅 — 光が巡る家（1F：LDK22帖・和室・玄関・水まわり・階段／2F：バルコニー）
     座標：x -7〜7（間口14）, z -4.5〜4.5（奥行9）, 南（道路側）= +z
     ========================================================= */
  const house = new THREE.Group(); lot.add(house);
  const FL = .45, H1 = 2.9, SLAB = .25, H2 = 2.7;
  const Y2 = FL + H1 + SLAB;          // 2F 床
  const YR = Y2 + H2;                 // 屋根下端
  const T = .18;                      // 壁厚

  // 段階ごとのグループ
  const G = {}; ['found', 'posts1', 'beams1', 'joists', 'posts2', 'beams2', 'rafters', 'stairs', 'inWalls', 'furn', 'walls1', 'slab2', 'walls2', 'roof', 'balcony'].forEach((k) => { G[k] = new THREE.Group(); house.add(G[k]); });

  // 基礎（ベタ基礎＋立ち上がり）
  box(14.2, .15, 9.2, M.concrete, 0, 0, 0, G.found);
  [[0, -4.5, 14.2, .16], [0, 4.5, 14.2, .16]].forEach(([x, z, w, d]) => box(w, FL, d, M.concrete, x, 0, z, G.found));
  [[-7, 0], [7, 0], [-3.4, 0], [-1.2, 0], [1, 0]].forEach(([x, z]) => box(.16, FL, 9.2, M.concrete, x, 0, z, G.found));

  // 骨組み：910mm モジュールの柱・梁・根太・垂木
  const post = (x, z, y, h, g) => box(.12, h, .12, M.frame, x, y, z, g);
  for (let x = -7; x <= 7.01; x += 1.75) { post(x, -4.5, FL, H1, G.posts1); post(x, 4.5, FL, H1, G.posts1); post(x, -4.5, Y2, H2, G.posts2); post(x, 3, Y2, H2, G.posts2); }
  for (let z = -4.5 + 1.8; z < 4.5; z += 1.8) { post(-7, z, FL, H1, G.posts1); post(7, z, FL, H1, G.posts1); if (z < 3) { post(-7, z, Y2, H2, G.posts2); post(7, z, Y2, H2, G.posts2); } }
  [[-3.4, 1], [-1.2, 0], [1, 0], [-3.4, -1.5], [2.5, -1.5]].forEach(([x, z]) => post(x, z, FL, H1, G.posts1));
  const beam = (x, y, z, w, d, g) => box(w, .24, d, M.frame, x, y, z, g);
  beam(0, FL + H1 - .24, -4.5, 14.1, .12, G.beams1); beam(0, FL + H1 - .24, 4.5, 14.1, .12, G.beams1);
  beam(-7, FL + H1 - .24, 0, .12, 9.1, G.beams1); beam(7, FL + H1 - .24, 0, .12, 9.1, G.beams1); beam(0, FL + H1 - .24, 0, 14.1, .12, G.beams1);
  for (let x = -6.09; x < 7; x += .91) beam(x, FL + H1, 0.4, .06, 10, G.joists);    // 2F 床根太（バルコニーへ張り出す）
  beam(0, YR - .24, -4.5, 14.1, .12, G.beams2); beam(0, YR - .24, 3, 14.1, .12, G.beams2);
  beam(-7, YR - .24, -.75, .12, 7.6, G.beams2); beam(7, YR - .24, -.75, .12, 7.6, G.beams2);
  for (let x = -7.3; x < 7.5; x += .91) beam(x, YR, .3, .06, 11.6, G.rafters);       // 垂木（深い軒）

  // 階段（13段）
  for (let i = 0; i < 13; i++) box(2.1, .22, .26, M.frame, -.1, FL + i * (H1 + SLAB) / 13, -.6 - i * .28, G.stairs);

  // 間仕切り壁（1F）
  const inWalls = [
    [-7, 1, -4.4, 1], [-3.6, 1, -3.4, 1], [-3.4, 1, -3.4, 4.5],            // 和室
    [-1.2, 2, -1.2, 4.5], [-1.2, 1.2, -1.2, 2.0], [-1.2, 0, -1.2, .4],      // 玄関・LDK入口
    [-1.2, 0, .2, 0], [-1.2, -4.5, -1.2, 0], [1, -4.5, 1, 0],               // 階段
    [2.5, -4.5, 2.5, -1.5], [1, -1.5, 1.7, -1.5],                           // パントリー
    [-3.4, -4.5, -3.4, -4.2], [-3.4, -3.5, -3.4, -2.6], [-3.4, -1.9, -3.4, -.4], [-3.4, .4, -3.4, 1], // 廊下
    [-7, -1.5, -6.2, -1.5], [-5.4, -1.5, -3.4, -1.5], [-5, -4.5, -5, -1.5], [-5, -3, -3.4, -3]      // 浴室・洗面・WC・収納
  ];
  const planSegs = [], planAccent = [];
  const pushRect = (arr, x0, z0, x1, z1) => { arr.push([x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]); };
  inWalls.forEach(([x0, z0, x1, z1]) => {
    const len = Math.hypot(x1 - x0, z1 - z0); const w = new THREE.Mesh(new THREE.BoxGeometry(len, H1, .12).translate(0, H1 / 2, 0), M.plasterIn);
    w.position.set((x0 + x1) / 2, FL, (z0 + z1) / 2); w.rotation.y = -Math.atan2(z1 - z0, x1 - x0); w.castShadow = w.receiveShadow = true; G.inWalls.add(w);
    // 平面図では壁厚を二重線で描く
    const nx = -(z1 - z0) / len * .06, nz = (x1 - x0) / len * .06;
    planSegs.push([x0 + nx, z0 + nz, x1 + nx, z1 + nz], [x0 - nx, z0 - nz, x1 - nx, z1 - nz]);
  });

  // 外壁（開口つき）。pieces = [長さ, 種類 w壁/g窓/d扉, 腰高, 内法高]
  const wallRun = (x0, z0, x1, z1, y0, h, pieces, wallM, group) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, rot = -Math.atan2(uz, ux);
    let s = 0;
    const put = (w, hh, yy, m, at, depth = T, shadow = true) => {
      const g = new THREE.BoxGeometry(w, hh, depth); g.translate(0, hh / 2, 0);
      const mesh = new THREE.Mesh(g, m); mesh.position.set(x0 + ux * at, yy, z0 + uz * at); mesh.rotation.y = rot;
      mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh); return mesh;
    };
    pieces.forEach(([l, type, sill = 0, head = h]) => {
      const c = s + l / 2;
      if (type === 'w') put(l, h, y0, wallM, c);
      else {
        if (sill > 0) put(l, sill, y0, wallM, c);
        if (head < h) put(l, h - head, y0 + head, wallM, c);
        if (type === 'g') {
          put(l - .04, head - sill, y0 + sill, glassMat, c, .03, false);
          put(l, .06, y0 + sill, M.dark, c, .1); put(l, .06, y0 + head - .06, M.dark, c, .1);
          put(.06, head - sill, y0 + sill, M.dark, s + .03, .1); put(.06, head - sill, y0 + sill, M.dark, s + l - .03, .1);
          if (l > 2) for (let k = 1; k < Math.round(l / 1.3); k++) put(.05, head - sill, y0 + sill, M.dark, s + k * l / Math.round(l / 1.3), .08);
        } else { put(l - .1, head, y0, M.woodH, c, .08); }
        // 平面図：開口は細い三本線
        planAccent.push([x0 + ux * s, z0 + uz * s, x0 + ux * (s + l), z0 + uz * (s + l)]);
      }
      s += l;
    });
    const nx = -uz * T / 2, nz = ux * T / 2;
    planSegs.push([x0 + nx, z0 + nz, x1 + nx, z1 + nz], [x0 - nx, z0 - nz, x1 - nx, z1 - nz]);
  };
  // 1F：正面は木の板張りと大開口（写真と同じ構成）
  wallRun(-7, 4.5, 7, 4.5, FL, H1, [[1, 'w'], [2.2, 'g', .5, 2.4], [.4, 'w'], [1, 'd', 0, 2.3], [1.2, 'w'], [3.8, 'g', 0, 2.6], [1.2, 'w'], [2.6, 'g', 0, 2.6], [.6, 'w']], M.woodV, G.walls1);
  wallRun(7, -4.5, -7, -4.5, FL, H1, [[2, 'w'], [1.6, 'g', 1, 2.2], [3, 'w'], [.8, 'g', 1.4, 2.2], [2.6, 'w'], [1.2, 'g', 1.2, 2.2], [2.8, 'w']], M.plaster, G.walls1);
  wallRun(-7, -4.5, -7, 4.5, FL, H1, [[1, 'w'], [.8, 'g', 1.4, 2.2], [3, 'w'], [1.8, 'g', .5, 2.4], [2.4, 'w']], M.woodV2, G.walls1);
  wallRun(7, 4.5, 7, -4.5, FL, H1, [[1.5, 'w'], [2.4, 'g', .9, 2.4], [2.2, 'w'], [1.2, 'g', 1, 2.2], [1.7, 'w']], M.woodV2, G.walls1);
  // 2F 床（バルコニーまで張り出し）＋軒裏
  box(14.4, SLAB, 10.0, M.plaster, 0, FL + H1, .5, G.slab2);
  box(12.0, .04, 1.9, M.soffit, -1.2, FL + H1 - .04, 5.05, G.slab2, false);
  const downlights = [];
  for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(.09, 12), glowMat); d.rotation.x = Math.PI / 2; d.position.set(-6 + i * 2.1, FL + H1 - .05, 5.1); G.slab2.add(d); downlights.push(d); }
  // 2F：バルコニー側（z=3）に大きなガラス、端部は縦張りの木
  wallRun(-7, 3, 7, 3, Y2, H2, [[1.2, 'w'], [4.2, 'g', .4, 2.3], [.8, 'w'], [5.6, 'g', .2, 2.3], [2.2, 'w']], M.woodV, G.walls2);
  wallRun(7, -4.5, -7, -4.5, Y2, H2, [[2, 'w'], [1.6, 'g', .9, 2.2], [2.5, 'w'], [1.6, 'g', .9, 2.2], [2.5, 'w'], [1.6, 'g', .9, 2.2], [2.2, 'w']], M.plaster, G.walls2);
  wallRun(-7, -4.5, -7, 3, Y2, H2, [[2, 'w'], [1.6, 'g', .9, 2.2], [3.9, 'w']], M.woodV2, G.walls2);
  wallRun(7, 3, 7, -4.5, Y2, H2, [[2.5, 'w'], [1.6, 'g', .9, 2.2], [3.4, 'w']], M.woodV2, G.walls2);
  // バルコニーの手すり：左はガラス、中央は横張りの木
  box(4, 1.1, .06, glassMat, -5.1, Y2, 5.45, G.balcony, false); box(4, .05, .08, M.dark, -5.1, Y2 + 1.1, 5.45, G.balcony);
  for (let i = 0; i < 6; i++) box(8.2, .13, .06, M.woodH, .9, Y2 + .08 + i * .18, 5.45, G.balcony);
  box(.06, 1.1, 2.5, M.dark, -7.1, Y2, 4.2, G.balcony);
  // 屋根：深い軒の緩勾配、鼻先は濃いグレー、軒裏は木
  const roofG = new THREE.Group(); roofG.position.y = YR; G.roof.add(roofG);
  box(16.4, .3, 12.2, M.roof, .1, 0, .55, roofG); box(16.0, .04, 11.8, M.soffit, .1, -.04, .55, roofG, false);
  box(.9, 1.4, .9, M.dark, -1.5, .3, -2.4, roofG);                       // 煙突
  roofG.rotation.x = .025;

  // 家具（平面図にも描く）
  const furn = [
    ['ソファ', 3.6, 2.6, 6.4, 3.5, .42], ['', 6.4, 1.2, 6.9, 3.5, .42],   // L字ソファ
    ['', 4.3, 1.6, 5.6, 2.3, .38], ['', 0, 1.2, 1.8, 2.4, .72],           // ローテーブル・ダイニング
    ['', 3.2, -1.2, 6.2, -.4, .9], ['', 3, -4.5, 7, -3.85, .9],            // アイランド・背面収納
    ['', -6.8, -4.3, -5.2, -3.0, .55], ['', -6.9, -1.3, -5.3, -.7, .85],  // 浴槽・洗面台
    ['', -4.6, -4.4, -4.1, -3.7, .4]                                        // トイレ
  ];
  furn.forEach(([, x0, z0, x1, z1, h]) => { box(x1 - x0, h, z1 - z0, M.furniture, (x0 + x1) / 2, FL, (z0 + z1) / 2, G.furn); pushRect(planSegs, x0, z0, x1, z1); });
  // 椅子・畳割り・階段の段鼻・扉の軌跡
  for (let i = 0; i < 3; i++) { pushRect(planSegs, .1 + i * .6, .75, .5 + i * .6, 1.1); pushRect(planSegs, .1 + i * .6, 2.5, .5 + i * .6, 2.85); }
  [[-7, 1, -5.2, 2.8], [-5.2, 1, -3.4, 2.8], [-7, 2.8, -5.2, 4.5], [-5.2, 2.8, -3.4, 4.5]].forEach(([a, b, c, d]) => pushRect(planAccent, a + .05, b + .05, c - .05, d - .05));
  for (let i = 0; i < 13; i++) planSegs.push([-1.15, -.6 - i * .28, .95, -.6 - i * .28]);
  const arc = (cx, cz, r, a0, a1) => { const n = 10; for (let i = 0; i < n; i++) { const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; planAccent.push([cx + Math.cos(t0) * r, cz + Math.sin(t0) * r, cx + Math.cos(t1) * r, cz + Math.sin(t1) * r]); } };
  arc(-3.4, 4.5, 1, -Math.PI / 2, 0); arc(-4.4, 1, .8, 0, Math.PI / 2); arc(-1.2, .4, .8, 0, Math.PI / 2); arc(-6.2, -1.5, .8, -Math.PI / 2, 0); arc(-3.4, -4.2, .7, Math.PI / 2, Math.PI); arc(-3.4, -2.6, .7, Math.PI / 2, Math.PI);
  // 寸法線（間口・奥行）
  planAccent.push([-7, 6.2, 7, 6.2], [-7, 6, -7, 6.4], [7, 6, 7, 6.4], [8.2, -4.5, 8.2, 4.5], [8, -4.5, 8.4, -4.5], [8, 4.5, 8.4, 4.5]);
  // 敷地境界（一点鎖線風）
  const siteLine = [];
  [[SX0, SZ0, SX1, SZ0], [SX1, SZ0, SX1, SZ1], [SX1, SZ1, SX0, SZ1], [SX0, SZ1, SX0, SZ0]].forEach(([a, b, c, d]) => {
    const L = Math.hypot(c - a, d - b), n = Math.floor(L / .9);
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + .6) / n; siteLine.push([lerp(a, c, t0), lerp(b, d, t0), lerp(a, c, t1), lerp(b, d, t1)]); }
  });
  const toLines = (arr, m, y) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr.flatMap(([a, b, c, d]) => [a, y, b, c, y, d]), 3)); const l = new THREE.LineSegments(g, m); lot.add(l); return l; };
  const planLines = toLines(planSegs, lineMat, .08);
  const planAcc = toLines(planAccent, lineAccent, .085);
  const siteLines = toLines(siteLine, lineAccent, .09);
  // 太陽の軌道（冬至の低い南の太陽）
  const sunArc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, 18, 18, Math.PI * .12, Math.PI * .88).getPoints(60).map((p) => new THREE.Vector3(p.x, .1 + p.y * .0, 9 + p.y * .55))), new THREE.LineDashedMaterial({ color: 0xf2c98a, dashSize: .5, gapSize: .35, transparent: true, opacity: 0 }));
  sunArc.computeLineDistances(); lot.add(sunArc);

  /* ---------- 完成写真への「滲み」トランジション（同じ画角で、水彩がにじむように） ---------- */
  const fin = window.RT_FINALE;
  const fScene = new THREE.Scene(), fCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fU = { photo: { value: null }, img: { value: new THREE.Vector2(16, 9) }, res: { value: new THREE.Vector2(1, 1) }, t: { value: 0 }, time: { value: 0 } };
  if (fin) {
    const tx = new THREE.TextureLoader().load(fin.src); tx.encoding = THREE.sRGBEncoding; tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false;
    fU.photo.value = tx; fU.img.value.set(fin.w, fin.h);
    fScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: fU, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D photo; uniform vec2 img,res; uniform float t,time;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
        void main(){
          float ra=res.x/res.y, ri=img.x/img.y;
          vec2 sc = ra>ri ? vec2(1., ri/ra) : vec2(ra/ri, 1.);
          vec2 uv=(vUv-.5)*sc+.5;
          // にじみの形：大小のノイズ＋中心（家）から外へ広がる
          vec2 q=vUv*vec2(ra,1.);
          float f=fbm(q*2.2+vec2(0.,time*.03))*.62+fbm(q*7.)*.18+length((vUv-vec2(.5,.48))*vec2(ra*.6,1.))*.32;
          float a=1.-smoothstep(t-.16,t+.02,f);
          // 境目は紙ににじんだ絵の具のように少しだけ揺らす
          float edge=smoothstep(.0,.5,a)*(1.-smoothstep(.5,1.,a));
          vec2 wob=(vec2(fbm(q*9.+3.),fbm(q*9.+7.))-.5)*.012*edge;
          vec3 col=texture2D(photo,uv+wob).rgb;
          col=mix(col,col*vec3(1.04,.98,.93),edge);
          gl_FragColor=vec4(col,a);
          #include <encodings_fragment>
        }`
    })));
  }

  /* ---------- 室名ラベル（DOM） ---------- */
  const labelBox = bp.querySelector('.bp__labels');
  const labels = [
    ['LDK 22帖', 2.8, 2.3], ['キッチン', 4.7, -2.4], ['和室', -5.2, 2.9], ['玄関', -2.3, 3.3], ['階段', -.1, -2.2],
    ['浴室', -6, -2.6], ['洗面', -5.2, -.3], ['WC', -4.2, -3.75], ['パントリー', 1.75, -3], ['間口 11.2m', 0, 6.7, 1], ['奥行 7.2m', 9.4, 0, 1],
    ['南側道路 幅6m', 0, 13.2 / S, 2], ['敷地 約64坪', -6.5, -7, 2]
  ].map(([t, x, z, kind = 0]) => { const el = document.createElement('span'); el.textContent = t; el.className = 'bp__label' + (kind === 1 ? ' is-dim' : kind === 2 ? ' is-site' : ''); labelBox.appendChild(el); return { el, kind, v: new THREE.Vector3(x, .2, z) }; });

  /* =========================================================
     スクロール進捗 → 6つの工程
     ========================================================= */
  const steps = [...bp.querySelectorAll('[data-bp-step]')];
  const meter = bp.querySelector('.bp__meter b');
  const photo = bp.querySelector('.bp__photo');
  const scrim = bp.querySelector('.bp__scrim');
  let target = 0, prog = 0, visible = false, activeStep = -1, last = performance.now();
  const read = () => { const r = bp.getBoundingClientRect(); target = clamp(-r.top / (r.height - innerHeight)); };
  addEventListener('scroll', read, { passive: true });
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize(); read();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '200px' }).observe(canvas);

  // カメラの経路（真上の配置図 → 平面図 → 骨組みを俯瞰 → 外観 → 道路から見上げる構図）
  const K = [
    { p: 0, pos: [0, 78, 12], tgt: [0, 0, 3] },
    { p: .13, pos: [0, 46, 7], tgt: [0, 0, 2] },
    { p: .3, pos: [0, 21, 3.2], tgt: [0, 0, .6] },
    { p: .44, pos: [17, 17, 21], tgt: [0, 2, 0] },
    { p: .6, pos: [-21, 10, 23], tgt: [0, 2.8, 0] },
    { p: .74, pos: [9, 4.5, 24], tgt: [0, 3, 0] },
    { p: .86, pos: [1.6, 1.5, 25.5], tgt: [.3, 3.3, 0] },
    { p: 1, pos: [1.6, 1.5, 25.5], tgt: [.3, 3.3, 0] }
  ];
  const curve = new THREE.CatmullRomCurve3(K.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
  const tcurve = new THREE.CatmullRomCurve3(K.map((k) => new THREE.Vector3(...k.tgt)), false, 'centripetal');
  const camAt = (p) => {
    let i = 0; while (i < K.length - 2 && p > K[i + 1].p) i++;
    const t = sm(seg(p, K[i].p, K[i + 1].p));
    const u = (i + t) / (K.length - 1);
    return [curve.getPoint(u), tcurve.getPoint(u)];
  };

  const grow = (g, t) => { g.visible = t > .001; g.scale.y = Math.max(.001, t); };
  const C_DARK = C(0x26302c), DAY_T = C(0x9fb4c2), DAY_B = C(0xe9e4da), DUSK_T = C(0x3d467a), DUSK_B = C(0xf09c7c);
  const SUN_DAY = C(0xfff3e0), SUN_DUSK = C(0xff9a62);
  const tmpA = new THREE.Color(), tmpB = new THREE.Color(), v = new THREE.Vector3();
  let mapsOn = null;

  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (!visible) return;
    prog += (target - prog) * (reduce ? 1 : Math.min(1, dt * 5));
    const p = window.__rtForceP != null ? window.__rtForceP : reduce ? 1 : prog;

    /* 1 敷地を読む */
    const site = sm(seg(p, 0, .08));
    lineAccent.opacity = .9 * site * (1 - sm(seg(p, .46, .56)));
    sunArc.material.opacity = .8 * sm(seg(p, .03, .1)) * (1 - seg(p, .16, .24));
    /* 2 間取りを描く */
    const plan = sm(seg(p, .12, .3));
    planLines.geometry.setDrawRange(0, Math.floor(planSegs.length * plan) * 2);
    planAcc.geometry.setDrawRange(0, Math.floor(planAccent.length * sm(seg(p, .18, .32))) * 2);
    siteLines.geometry.setDrawRange(0, Math.floor(siteLine.length * sm(seg(p, .02, .12))) * 2);
    lineMat.opacity = .95 * (1 - sm(seg(p, .42, .52)));
    /* 3 骨組みを組む */
    grow(G.found, sm(seg(p, .3, .35)));
    grow(G.furn, sm(seg(p, .24, .32)));
    grow(G.inWalls, sm(seg(p, .33, .38)));
    grow(G.posts1, sm(seg(p, .35, .4)));
    grow(G.stairs, sm(seg(p, .37, .41)));
    grow(G.beams1, sm(seg(p, .39, .42)));
    grow(G.joists, sm(seg(p, .41, .44)));
    grow(G.posts2, sm(seg(p, .43, .47)));
    grow(G.beams2, sm(seg(p, .46, .48)));
    grow(G.rafters, sm(seg(p, .47, .5)));
    /* 4 外観をまとう */
    grow(G.walls1, sm(seg(p, .5, .56)));
    grow(G.slab2, sm(seg(p, .53, .56)));
    grow(G.walls2, sm(seg(p, .55, .61)));
    grow(G.balcony, sm(seg(p, .6, .64)));
    const rf = sm(seg(p, .59, .65)); G.roof.visible = rf > .001; G.roof.position.y = (1 - rf) * 6;
    const frameHide = p > .66; [G.posts1, G.posts2, G.beams1, G.beams2, G.joists, G.rafters].forEach((g) => { if (frameHide) g.visible = false; });
    // 白模型 → 実際の素材
    const real = sm(seg(p, .52, .7));
    const wm = sm(seg(p, .28, .42));
    modelMats.forEach((m) => { m.color.copy(DRAW).lerp(MODEL_WHITE, wm).lerp(m.userData.target, real); });
    const wantMaps = real > .25;
    if (wantMaps !== mapsOn) { mapsOn = wantMaps; modelMats.forEach((m) => { if (m.userData.map) { m.map = wantMaps ? m.userData.map : null; m.needsUpdate = true; } }); }
    envLineMat.opacity = .6 * sm(seg(p, 0, .1)) * (1 - sm(seg(p, .32, .44)));
    const pg = Math.max(.001, sm(seg(p, .62, .72))); plants.forEach((m) => m.scale.copy(m.userData.s).multiplyScalar(pg));
    /* 5 灯りがともる */
    const day = sm(seg(p, .3, .5)), dusk = sm(seg(p, .7, .84));
    tmpA.copy(C_DARK).lerp(DAY_T, day).lerp(DUSK_T, dusk); tmpB.copy(C_DARK).lerp(DAY_B, day).lerp(DUSK_B, dusk);
    skyU.top.value.copy(tmpA); skyU.bottom.value.copy(tmpB); scene.fog.color.copy(tmpB);
    sun.color.copy(SUN_DAY).lerp(SUN_DUSK, dusk);
    sun.intensity = lerp(.4, 2.6, day) * (1 - dusk * .45);
    const sunAng = lerp(-.4, 1.15, dusk);
    sun.position.set(Math.sin(sunAng) * 40 - 10, lerp(48, 14, dusk), 30);
    hemi.intensity = lerp(.6, .95, day) * (1 - dusk * .3);
    hemi.color.copy(C(0xffffff)).lerp(C(0x9aa2d6), dusk);
    const glow = sm(seg(p, .74, .86));
    glassMat.emissiveIntensity = 1.5 * glow; glassMat.opacity = lerp(.62, .94, glow); glassMat.metalness = lerp(.6, .1, glow);
    glowMat.opacity = glow;
    roomLights.forEach((l) => { l.intensity = 2.4 * glow; });
    renderer.toneMappingExposure = lerp(1.05, 1.15, dusk);

    /* カメラ */
    const [cp, ct] = camAt(p);
    if (mobile) { cp.sub(ct).multiplyScalar(lerp(1.7, 1, sm(seg(p, .7, .9)))).add(ct); }
    camera.position.copy(cp); camera.lookAt(ct);
    // 完成写真（16:9・縦画角30°）と同じ画角へ。画面比が違っても object-fit:cover と同じ切り抜きになる
    const fin = sm(seg(p, .8, .9));
    const baseFov = lerp(mobile ? 42 : 30, 30, fin);
    const IMG = 16 / 9, fovFit = camera.aspect > IMG ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(15)) * IMG / camera.aspect)) : 30;
    camera.fov = lerp(baseFov, fovFit, fin); camera.updateProjectionMatrix();
    if (!mobile) camera.translateX(-4.2 * (1 - sm(seg(p, .62, .82))));       // 見出しと重ならない位置へ
    else camera.translateY(lerp(9, 2, sm(seg(p, .5, .82))) * (1 - sm(seg(p, .8, .9))));

    camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    /* ラベル */
    const lab = sm(seg(p, .2, .3)) * (1 - sm(seg(p, .38, .44)));
    const siteLab = sm(seg(p, .04, .1)) * (1 - sm(seg(p, .18, .26)));
    const W = canvas.clientWidth, Hh = canvas.clientHeight;
    labels.forEach((L) => {
      const o = L.kind === 2 ? siteLab : lab;
      if (o < .01) { L.el.style.opacity = 0; return; }
      v.copy(L.v); lot.localToWorld(v); v.project(camera);
      L.el.style.opacity = o; L.el.style.transform = `translate(${(v.x * .5 + .5) * W}px,${(-v.y * .5 + .5) * Hh}px) translate(-50%,-50%)`;
    });

    /* 6 完成写真 */
    const ph = seg(p, .87, 1);
    fU.t.value = lerp(-.2, 1.25, ph); fU.time.value += dt; fU.res.value.set(canvas.clientWidth, canvas.clientHeight);
    if (photo) photo.classList.toggle('is-in', ph > .85);
    

    const s = p < .12 ? 0 : p < .3 ? 1 : p < .5 ? 2 : p < .68 ? 3 : p < .87 ? 4 : 5;
    if (s !== activeStep) { activeStep = s; steps.forEach((el, i) => el.classList.toggle('is-active', i === s)); }
    if (meter) meter.style.transform = `scaleY(${p})`;
    renderer.autoClear = true; renderer.render(scene, camera);
    if (fin && fU.t.value > -.15) { renderer.autoClear = false; renderer.render(fScene, fCam); renderer.autoClear = true; }
  };
  requestAnimationFrame(frame);
})();
