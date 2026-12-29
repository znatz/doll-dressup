import './paint.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type Tool = 'brush' | 'eraser' | 'stamp' | 'picker';
type Stamp = 'heart' | 'star' | 'flower' | 'dot';
type Base = 'white' | 'original';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const url = (p: string) => import.meta.env.BASE_URL + p;
const say = (t: string) => { $('msg').textContent = t; };
const isMobile = matchMedia('(max-width: 860px)').matches || navigator.maxTouchPoints > 1;
const TEX = isMobile ? 1024 : 2048;
const PALETTE = [
  '#ff7bac', '#ffb3c6', '#ffd6e7', '#ff4f79', '#c93a6b', '#ff8a5c', '#ffcc66', '#fff3a3', '#fffaf0',
  '#b8f2cf', '#5cd6a9', '#8fd3ff', '#5aa9ff', '#7f6bff', '#c7b6ff', '#e2c6ff', '#a0522d', '#4a3550',
  '#ffffff', '#f2e9ee', '#bfb6c4', '#7a6a80', '#111111', '#ffe0b3', '#f7c6a0', '#e7a27a', '#8a5a3c',
];
const DB_KEY = 'doll-paint-v1';
const SHAPE: Record<Stamp, number> = { dot: 0, heart: 1, star: 2, flower: 3 };

// ---------- IndexedDB (single slot autosave) ----------
function openDB(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('doll-paint', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function dbSet(key: string, val: unknown) {
  try {
    const db = await openDB();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(val, key);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  } catch { /* storage unavailable: ignore */ }
}
async function dbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openDB();
    return await new Promise<T | undefined>((res, rej) => {
      const r = db.transaction('kv').objectStore('kv').get(key);
      r.onsuccess = () => res(r.result as T | undefined); r.onerror = () => rej(r.error);
    });
  } catch { return undefined; }
}

// ---------- shaders ----------
// Paints into the UV-space render target. Each fragment is a texel of the doll; it is covered
// when its 3D position lies inside the brush sphere and its screen projection falls inside the
// brush shape. This ignores UV seams entirely, so strokes stay continuous across islands.
const PAINT_VERT = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  }`;
const PAINT_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vWorld;
  uniform vec3 uCenter; uniform float uRadiusW;
  uniform mat4 uViewProj; uniform vec2 uViewport; uniform vec2 uScreenCenter; uniform float uScreenRadius;
  uniform float uRot; uniform int uShape; uniform float uHardness; uniform float uAlpha; uniform vec3 uColor; uniform int uErase;
  // 5-point star SDF (Inigo Quilez).
  float sdStar5(vec2 p, float r, float rf) {
    const vec2 k1 = vec2(0.809016994375, -0.587785252292);
    const vec2 k2 = vec2(-k1.x, k1.y);
    p.x = abs(p.x);
    p -= 2.0 * max(dot(k1, p), 0.0) * k1;
    p -= 2.0 * max(dot(k2, p), 0.0) * k2;
    p.x = abs(p.x);
    p.y -= r;
    vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
    float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
    return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
  }
  void main() {
    if (distance(vWorld, uCenter) > uRadiusW) discard;
    vec4 clip = uViewProj * vec4(vWorld, 1.0);
    vec2 scr = (clip.xy / clip.w * 0.5 + 0.5) * uViewport;
    vec2 d = (scr - uScreenCenter) / uScreenRadius;
    float c = cos(uRot), s = sin(uRot);
    d = mat2(c, -s, s, c) * d;
    float cov;
    if (uShape == 0) {
      float r = length(d);
      cov = 1.0 - smoothstep(uHardness, 1.0, r);
    } else if (uShape == 1) {
      vec2 p = d * 1.25; p.y = -p.y + 0.15;
      float f = pow(p.x * p.x + p.y * p.y - 1.0, 3.0) - p.x * p.x * p.y * p.y * p.y;
      cov = 1.0 - smoothstep(-0.25, 0.05, f);
    } else if (uShape == 2) {
      float sd = sdStar5(d, 1.0, 0.45);
      cov = 1.0 - smoothstep(-0.06, 0.02, sd);
    } else {
      float a = atan(d.y, d.x), r = length(d);
      float petal = 0.62 + 0.38 * cos(5.0 * a);
      cov = 1.0 - smoothstep(petal - 0.08, petal + 0.02, r);
    }
    cov *= uAlpha;
    if (cov <= 0.002) discard;
    gl_FragColor = uErase == 1 ? vec4(0.0, 0.0, 0.0, cov) : vec4(uColor * cov, cov);
  }`;
// Full-screen copy used to restore a saved PNG (straight alpha) into the premultiplied target.
const COPY_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const COPY_FRAG = /* glsl */`
  precision highp float; varying vec2 vUv; uniform sampler2D uTex;
  void main(){ vec4 t = texture2D(uTex, vUv); gl_FragColor = vec4(t.rgb * t.a, t.a); }`;

async function init() {
  const stage = $('stage');
  const glCanvas = $<HTMLCanvasElement>('gl');
  const loading = $('loading');
  const prog = $<HTMLProgressElement>('prog');

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    loading.innerHTML = '<p>このブラウザでは3D表示ができません。別のブラウザでお試しください。</p>';
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9ccff, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(1.5, 3, 2.5); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffe3ee, 0.6); fill.position.set(-2, 1, -2); scene.add(fill);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  const HOME = new THREE.Vector3(0, 0.62, 2.6);
  camera.position.copy(HOME);
  const controls = new OrbitControls(camera, glCanvas);
  controls.target.set(0, 0.55, 0);
  controls.enableDamping = true; controls.dampingFactor = 0.1;
  controls.minDistance = 0.25; controls.maxDistance = 6;
  controls.maxPolarAngle = Math.PI * 0.95;
  controls.enablePan = false;
  controls.autoRotateSpeed = 2.5;

  const viewport = new THREE.Vector2();
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); viewport.set(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage); resize();

  // ---------- load doll ----------
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise<Awaited<ReturnType<GLTFLoader['loadAsync']>>>((res, rej) =>
    loader.load(url('models/doll.glb'), res, e => { if (e.total) prog.value = (e.loaded / e.total) * 90; }, rej))
    .catch(() => { loading.innerHTML = '<p>ドールを読みこめませんでした。再読み込みしてください。</p>'; return null; });
  if (!gltf) return;
  prog.value = 92;

  const doll = gltf.scene;
  let mesh!: THREE.Mesh;
  doll.traverse(o => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
  const srcMat = mesh.material as THREE.MeshStandardMaterial;
  const srcImage = srcMat.map!.image as CanvasImageSource;
  srcMat.map!.dispose();

  // ---------- base textures (white coloring-book or original) ----------
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; return c; };
  const originalC = mk(); originalC.getContext('2d')!.drawImage(srcImage, 0, 0, TEX, TEX);
  const whiteC = mk();
  {
    // Light shading plus detected outlines, so eyes, mouth and clothing edges stay readable.
    const ctx = whiteC.getContext('2d')!;
    ctx.drawImage(originalC, 0, 0);
    const d = ctx.getImageData(0, 0, TEX, TEX), p = d.data, n = TEX * TEX;
    const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) lum[i] = 0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2];
    for (let y = 0; y < TEX; y++) {
      const y0 = Math.max(0, y - 1) * TEX, y1 = y * TEX, y2 = Math.min(TEX - 1, y + 1) * TEX;
      for (let x = 0; x < TEX; x++) {
        const x0 = Math.max(0, x - 1), x2 = Math.min(TEX - 1, x + 1);
        const gx = (lum[y0 + x2] + 2 * lum[y1 + x2] + lum[y2 + x2]) - (lum[y0 + x0] + 2 * lum[y1 + x0] + lum[y2 + x0]);
        const gy = (lum[y2 + x0] + 2 * lum[y2 + x] + lum[y2 + x2]) - (lum[y0 + x0] + 2 * lum[y0 + x] + lum[y0 + x2]);
        const edge = Math.min(1, Math.hypot(gx, gy) / 420);
        const l = lum[y1 + x];
        let v = 236 + (l - 128) * 0.28;
        v -= edge * 150;
        v = Math.max(70, Math.min(255, v));
        const i = (y1 + x) * 4;
        p[i] = v * 0.96; p[i + 1] = v * 0.9; p[i + 2] = v * 0.95; // faint mauve tint for the lines
      }
    }
    ctx.putImageData(d, 0, 0);
  }
  const baseC = mk(); const bctx = baseC.getContext('2d')!;
  let base: Base = 'white';
  const baseTex = new THREE.CanvasTexture(baseC);
  baseTex.flipY = false; baseTex.colorSpace = THREE.SRGBColorSpace;
  baseTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const applyBase = () => { bctx.clearRect(0, 0, TEX, TEX); bctx.drawImage(base === 'white' ? whiteC : originalC, 0, 0); baseTex.needsUpdate = true; };
  applyBase();

  // ---------- paint layer (render target in UV space, premultiplied sRGB) ----------
  const paintRT = new THREE.WebGLRenderTarget(TEX, TEX, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  renderer.setRenderTarget(paintRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(null);

  const paintUniforms = {
    uCenter: { value: new THREE.Vector3() }, uRadiusW: { value: 0.1 },
    uViewProj: { value: new THREE.Matrix4() }, uViewport: { value: new THREE.Vector2(1, 1) }, uScreenCenter: { value: new THREE.Vector2() }, uScreenRadius: { value: 20 },
    uRot: { value: 0 }, uShape: { value: 0 }, uHardness: { value: 0.85 }, uAlpha: { value: 1 }, uColor: { value: new THREE.Vector3(1, 0.48, 0.67) }, uErase: { value: 0 },
  };
  const paintMat = new THREE.ShaderMaterial({
    vertexShader: PAINT_VERT, fragmentShader: PAINT_FRAG, uniforms: paintUniforms,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const paintMesh = new THREE.Mesh(mesh.geometry, paintMat);
  paintMesh.frustumCulled = false; paintMesh.matrixAutoUpdate = false; paintMesh.matrixWorldAutoUpdate = false;
  const paintScene = new THREE.Scene(); paintScene.add(paintMesh);
  const rtCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const copyMat = new THREE.ShaderMaterial({ vertexShader: COPY_VERT, fragmentShader: COPY_FRAG, uniforms: { uTex: { value: null as THREE.Texture | null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const copyScene = new THREE.Scene(); copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat));

  const setErase = (on: boolean) => {
    paintUniforms.uErase.value = on ? 1 : 0;
    paintMat.blendSrc = on ? THREE.ZeroFactor : THREE.OneFactor;
    paintMat.blendSrcAlpha = on ? THREE.ZeroFactor : THREE.OneFactor;
  };
  const renderDab = () => {
    paintMesh.matrixWorld.copy(mesh.matrixWorld); // three only derives matrixWorld automatically from matrix when autoUpdate is on
    renderer.setRenderTarget(paintRT); renderer.autoClear = false;
    renderer.render(paintScene, rtCam);
    renderer.autoClear = true; renderer.setRenderTarget(null);
  };
  const clearPaint = () => { renderer.setRenderTarget(paintRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.setRenderTarget(null); };

  // Doll material: base texture with the paint layer composited on top.
  const mat = new THREE.MeshStandardMaterial({ map: baseTex, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = shader => {
    shader.uniforms.paintMap = { value: paintRT.texture };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D paintMap;')
      .replace('#include <map_fragment>', /* glsl */`
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        vec4 pm = texture2D( paintMap, vMapUv );
        vec3 pc = pm.a > 0.001 ? pow( pm.rgb / pm.a, vec3( 2.2 ) ) : vec3( 0.0 );
        sampledDiffuseColor.rgb = sampledDiffuseColor.rgb * ( 1.0 - pm.a ) + pc * pm.a;
        diffuseColor *= sampledDiffuseColor;`);
  };
  mesh.material = mat;
  srcMat.dispose();

  // Place doll (bottom-center pivot, height 1; Tripo exports face +X) and optional stand.
  doll.rotation.y = -Math.PI / 2;
  scene.add(doll);
  doll.updateMatrixWorld(true);
  const standGroup = new THREE.Group(); scene.add(standGroup);
  loader.load(url('models/stand.glb'), g => {
    const s = g.scene;
    s.rotation.y = -Math.PI / 2; // ribbon faces the camera
    const box = new THREE.Box3().setFromObject(s);
    const size = new THREE.Vector3(); box.getSize(size);
    const scale = 0.62 / Math.max(size.x, size.z);
    s.scale.setScalar(scale);
    box.setFromObject(s);
    s.position.y -= box.min.y;
    const top = box.max.y - box.min.y;
    doll.position.y = top; doll.updateMatrixWorld(true);
    controls.target.y = 0.55 + top; HOME.y += top;
    standGroup.add(s);
  }, undefined, () => { /* no stand: doll on the floor */ });

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), new THREE.MeshBasicMaterial({ color: 0xe0558b, transparent: true, opacity: 0.12 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.002; scene.add(shadow);

  loading.hidden = true;

  // ---------- state ----------
  let tool: Tool = 'brush', stamp: Stamp = 'heart', color = '#ff7bac', size = 40, soft = false, alpha = 1, orbitMode = false;
  const undoStack: Blob[] = [], redoStack: Blob[] = [];
  const MAX_UNDO = 20;
  const setUndoUI = () => { $<HTMLButtonElement>('undo').disabled = !undoStack.length; $<HTMLButtonElement>('redo').disabled = !redoStack.length; };

  // Snapshot: read the paint target back synchronously and un-premultiply; PNG encoding is deferred
  // so a stroke can start painting immediately.
  const readBuf = new Uint8Array(TEX * TEX * 4);
  const snapC = mk(); const snapCtx = snapC.getContext('2d')!;
  const readPaint = (): ImageData => {
    renderer.readRenderTargetPixels(paintRT, 0, 0, TEX, TEX, readBuf);
    const img = snapCtx.createImageData(TEX, TEX), d = img.data;
    for (let i = 0; i < readBuf.length; i += 4) {
      const a = readBuf[i + 3];
      if (a === 0) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; }
      const k = 255 / a;
      d[i] = Math.min(255, readBuf[i] * k); d[i + 1] = Math.min(255, readBuf[i + 1] * k); d[i + 2] = Math.min(255, readBuf[i + 2] * k); d[i + 3] = a;
    }
    return img;
  };
  let encodeQueue: Promise<unknown> = Promise.resolve();
  const encode = (img: ImageData): Promise<Blob> => {
    const job = encodeQueue.then(() => new Promise<Blob>(res => { snapCtx.putImageData(img, 0, 0); snapC.toBlob(b => res(b!), 'image/png'); }));
    encodeQueue = job.catch(() => undefined);
    return job;
  };
  const snapshot = () => encode(readPaint());
  const restore = async (b: Blob) => {
    const img = await createImageBitmap(b);
    const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    copyMat.uniforms.uTex.value = t;
    renderer.setRenderTarget(paintRT); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(copyScene, rtCam); renderer.setRenderTarget(null);
    t.dispose(); img.close();
  };
  let saveTimer = 0;
  const autosave = () => { clearTimeout(saveTimer); saveTimer = window.setTimeout(async () => dbSet(DB_KEY, { base, blob: await snapshot() }), 800); };
  let pendingImg: ImageData | null = null;
  let strokeDabs = 0;
  const beginStroke = () => { pendingImg = readPaint(); strokeDabs = 0; };
  const endStroke = async () => {
    const img = pendingImg; pendingImg = null;
    if (!img || !strokeDabs) return; // nothing was painted (drag never touched the doll)
    const b = await encode(img);
    undoStack.push(b); if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0; setUndoUI(); autosave();
  };

  // Restore previous session.
  const saved = await dbGet<{ base: Base; blob: Blob }>(DB_KEY);
  if (saved?.blob) {
    base = saved.base === 'original' ? 'original' : 'white'; applyBase();
    await restore(saved.blob);
    document.querySelectorAll<HTMLButtonElement>('#baserow button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.base === base)));
    say('前回のつづきを読みこみました。');
  }

  // ---------- brush application ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const viewProj = new THREE.Matrix4();
  type Hit = { world: THREE.Vector3; screen: THREE.Vector2; uv: THREE.Vector2; dist: number };
  const hitAt = (clientX: number, clientY: number): Hit | null => {
    const r = glCanvas.getBoundingClientRect();
    const sx = clientX - r.left, sy = clientY - r.top;
    ndc.set((sx / r.width) * 2 - 1, -(sy / r.height) * 2 + 1);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObject(mesh, false)[0];
    if (!h?.uv) return null;
    return { world: h.point.clone(), screen: new THREE.Vector2(sx, r.height - sy), uv: h.uv.clone(), dist: h.distance };
  };
  const prepareBrush = () => {
    const rect = glCanvas.getBoundingClientRect();
    paintUniforms.uViewport.value.set(rect.width, rect.height);
    camera.updateMatrixWorld();
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    paintUniforms.uViewProj.value.copy(viewProj);
    const isStamp = tool === 'stamp';
    paintUniforms.uShape.value = isStamp ? SHAPE[stamp] : 0;
    paintUniforms.uHardness.value = isStamp ? 0.9 : (soft ? 0.0 : 0.82);
    paintUniforms.uAlpha.value = tool === 'eraser' ? 1 : alpha;
    const n = parseInt(color.slice(1), 16);
    paintUniforms.uColor.value.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    setErase(tool === 'eraser');
  };
  const dab = (world: THREE.Vector3, screen: THREE.Vector2, dist: number, screenRadius: number, rot = 0) => {
    strokeDabs++;
    const worldPerPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / paintUniforms.uViewport.value.y;
    paintUniforms.uCenter.value.copy(world);
    paintUniforms.uRadiusW.value = screenRadius * worldPerPx * 1.7;
    paintUniforms.uScreenCenter.value.copy(screen);
    paintUniforms.uScreenRadius.value = screenRadius;
    paintUniforms.uRot.value = rot;
    renderDab();
  };

  const pointers = new Set<number>();
  let painting = false, last: Hit | null = null, lastStampT = 0, strokeStarted = false;
  const stopStroke = () => { if (painting) { painting = false; last = null; if (strokeStarted) void endStroke(); strokeStarted = false; } };

  glCanvas.addEventListener('pointerdown', ev => {
    pointers.add(ev.pointerId);
    stage.classList.add('dragging');
    if (orbitMode || ev.button !== 0 || pointers.size > 1) { stopStroke(); return; }
    const h = hitAt(ev.clientX, ev.clientY);
    if (tool === 'picker') {
      if (!h) return;
      const x = Math.min(TEX - 1, Math.floor(h.uv.x * TEX)), y = Math.min(TEX - 1, Math.floor(h.uv.y * TEX));
      const pm = new Uint8Array(4); renderer.readRenderTargetPixels(paintRT, x, y, 1, 1, pm);
      const bp = bctx.getImageData(x, y, 1, 1).data;
      const a = pm[3] / 255, mix = (i: number) => Math.round(bp[i] * (1 - a) + pm[i]);
      setColor('#' + [mix(0), mix(1), mix(2)].map(v => Math.min(255, v).toString(16).padStart(2, '0')).join(''));
      say('色をひろいました。'); return;
    }
    // Start the stroke even off the doll, so a drag that enters the doll paints from the edge in.
    painting = true; strokeStarted = true;
    beginStroke();
    prepareBrush();
    if (!h) { last = null; return; }
    if (tool === 'stamp') { dab(h.world, h.screen, h.dist, size * 0.9, (Math.random() - 0.5) * 0.5); lastStampT = performance.now(); }
    else dab(h.world, h.screen, h.dist, size / 2);
    last = h;
  });
  glCanvas.addEventListener('pointermove', ev => {
    if (!painting || !strokeStarted || pointers.size > 1) return;
    // Coalesced events are not used: some embedded browsers report them in a shifted coordinate space.
    {
      const h = hitAt(ev.clientX, ev.clientY);
      if (!h) { last = null; return; }
      const r = size / 2;
      if (tool === 'stamp') {
        if (performance.now() - lastStampT > 120 && (!last || h.screen.distanceTo(last.screen) > size * 1.1)) {
          prepareBrush(); dab(h.world, h.screen, h.dist, size * 0.9, (Math.random() - 0.5) * 0.5); lastStampT = performance.now(); last = h;
        }
        return;
      }
      prepareBrush();
      if (last) {
        const dScreen = h.screen.distanceTo(last.screen);
        const n = Math.min(32, Math.max(1, Math.ceil(dScreen / Math.max(1.5, r * 0.3))));
        const w = new THREE.Vector3(), s = new THREE.Vector2();
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          w.lerpVectors(last.world, h.world, t); s.lerpVectors(last.screen, h.screen, t);
          dab(w, s, last.dist + (h.dist - last.dist) * t, r);
        }
      } else dab(h.world, h.screen, h.dist, r);
      last = h;
    }
  });
  const up = (ev: PointerEvent) => { pointers.delete(ev.pointerId); if (!pointers.size) stage.classList.remove('dragging'); stopStroke(); };
  glCanvas.addEventListener('pointerup', up); glCanvas.addEventListener('pointercancel', up);
  glCanvas.addEventListener('contextmenu', e => e.preventDefault());

  const applyMode = () => {
    stage.classList.toggle('orbit', orbitMode);
    stage.classList.toggle('picker', !orbitMode && tool === 'picker');
    controls.mouseButtons.LEFT = orbitMode ? THREE.MOUSE.ROTATE : (-1 as unknown as THREE.MOUSE);
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = orbitMode ? THREE.TOUCH.ROTATE : (-1 as unknown as THREE.TOUCH);
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    $('mode-paint').setAttribute('aria-pressed', String(!orbitMode));
    $('mode-orbit').setAttribute('aria-pressed', String(orbitMode));
    $('hint').textContent = orbitMode
      ? 'ドラッグで回す ／ ホイール・ピンチでズーム'
      : (isMobile ? '1本指でぬる ／ 2本指で回す・ズーム' : 'ドラッグでぬる ／ 右ドラッグで回す ／ ホイールでズーム');
  };
  $('mode-paint').onclick = () => { orbitMode = false; applyMode(); };
  $('mode-orbit').onclick = () => { orbitMode = true; applyMode(); };
  applyMode();

  // ---------- tool UI ----------
  const pressGroup = (sel: string, attr: string, val: string) =>
    document.querySelectorAll<HTMLButtonElement>(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === val)));
  document.querySelectorAll<HTMLButtonElement>('#toolrow button').forEach(b => b.onclick = () => {
    tool = b.dataset.tool as Tool; pressGroup('#toolrow button', 'tool', tool);
    $('stamprow').hidden = tool !== 'stamp'; orbitMode = false; applyMode();
  });
  document.querySelectorAll<HTMLButtonElement>('#stamprow button').forEach(b => b.onclick = () => { stamp = b.dataset.stamp as Stamp; pressGroup('#stamprow button', 'stamp', stamp); });
  document.querySelectorAll<HTMLButtonElement>('#baserow button').forEach(b => b.onclick = () => {
    base = b.dataset.base as Base; pressGroup('#baserow button', 'base', base); applyBase(); autosave();
  });
  const sizeEl = $<HTMLInputElement>('size'), alphaEl = $<HTMLInputElement>('alpha');
  sizeEl.oninput = () => { size = +sizeEl.value; $('sizeval').textContent = sizeEl.value; };
  sizeEl.oninput(new Event('input'));
  alphaEl.oninput = () => { alpha = +alphaEl.value / 100; $('alphaval').textContent = alphaEl.value + '%'; };
  $<HTMLInputElement>('soft').onchange = e => { soft = (e.target as HTMLInputElement).checked; };

  const colorEl = $<HTMLInputElement>('color');
  const setColor = (c: string) => {
    color = c; colorEl.value = c; $('swatch').style.background = c;
    document.querySelectorAll<HTMLButtonElement>('#palette button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === c)));
  };
  const pal = $('palette');
  for (const c of PALETTE) {
    const b = document.createElement('button'); b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', c); b.title = c;
    b.onclick = () => { setColor(c); if (tool === 'eraser' || tool === 'picker') { tool = 'brush'; pressGroup('#toolrow button', 'tool', tool); $('stamprow').hidden = true; applyMode(); } };
    pal.appendChild(b);
  }
  colorEl.oninput = () => setColor(colorEl.value);
  setColor(color);

  // ---------- undo / redo / clear ----------
  $('undo').onclick = async () => {
    const b = undoStack.pop(); if (!b) return;
    redoStack.push(await snapshot()); await restore(b); setUndoUI(); autosave();
  };
  $('redo').onclick = async () => {
    const b = redoStack.pop(); if (!b) return;
    undoStack.push(await snapshot()); await restore(b); setUndoUI(); autosave();
  };
  $('clear').onclick = async () => {
    if (!confirm('ぬった色を全部けしますか？')) return;
    undoStack.push(await snapshot()); redoStack.length = 0;
    clearPaint(); setUndoUI(); autosave(); say('まっさらになりました。');
  };
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? $('redo') : $('undo')).click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); $('redo').click(); }
    if (e.key === ' ' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); if (!orbitMode) { orbitMode = true; applyMode(); } }
  });
  addEventListener('keyup', e => { if (e.key === ' ' && orbitMode) { orbitMode = false; applyMode(); } });

  // ---------- camera buttons ----------
  const spinBtn = $('spin');
  spinBtn.onclick = () => { controls.autoRotate = !controls.autoRotate; spinBtn.setAttribute('aria-pressed', String(controls.autoRotate)); };
  $('home').onclick = () => { camera.position.copy(HOME); controls.target.set(0, controls.target.y, 0); controls.update(); };
  controls.addEventListener('start', () => { if (controls.autoRotate) { controls.autoRotate = false; spinBtn.setAttribute('aria-pressed', 'false'); } });

  // ---------- save / export / import ----------
  const download = (blob: Blob, name: string) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const stamp8 = () => { const d = new Date(), z = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`; };
  $('photo').onclick = () => {
    const w = 1080, h = 1350;
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    const cam = camera.clone(); cam.aspect = w / h; cam.updateProjectionMatrix();
    const bg = scene.background; scene.background = new THREE.Color(0xffe9f2);
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); scene.background = bg;
    const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    ctx.putImageData(img, 0, 0);
    ctx.font = 'bold 36px "Hiragino Maru Gothic ProN","BIZ UDPGothic",sans-serif'; ctx.fillStyle = 'rgba(224,85,139,.85)'; ctx.textAlign = 'right';
    ctx.fillText('3Dドールぬりえ', w - 40, h - 40);
    c.toBlob(b => { if (b) { download(b, `doll-photo-${stamp8()}.png`); say('写真をほぞんしました。'); } }, 'image/png');
  };
  $('export').onclick = async () => { download(await snapshot(), `doll-paint-${stamp8()}.png`); say('ぬりえを書き出しました。'); };
  const fileEl = $<HTMLInputElement>('file');
  $('import').onclick = () => fileEl.click();
  fileEl.onchange = async () => {
    const f = fileEl.files?.[0]; fileEl.value = ''; if (!f) return;
    try {
      undoStack.push(await snapshot()); redoStack.length = 0;
      await restore(f);
      setUndoUI(); autosave(); say('ぬりえを読みこみました。');
    } catch { say('この画像は読みこめませんでした。'); }
  };

  // ---------- render loop ----------
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    controls.update(clock.getDelta());
    renderer.render(scene, camera);
  });
}

init().catch(err => { console.error(err); say('エラーが発生しました。再読み込みしてください。'); });
