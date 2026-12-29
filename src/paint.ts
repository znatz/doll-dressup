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
  controls.minDistance = 0.35; controls.maxDistance = 6;
  controls.maxPolarAngle = Math.PI * 0.95;
  controls.enablePan = false;
  controls.autoRotateSpeed = 2.5;

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false);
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

  // ---------- paint canvases ----------
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; return c; };
  const baseC = mk(), paintC = mk(), compC = mk();
  const bctx = baseC.getContext('2d')!, pctx = paintC.getContext('2d', { willReadFrequently: true })!, cctx = compC.getContext('2d')!;
  const originalC = mk(); originalC.getContext('2d')!.drawImage(srcImage, 0, 0, TEX, TEX);
  const whiteC = mk();
  {
    // Coloring-book base: light grey shading from the original so the forms stay readable.
    const ctx = whiteC.getContext('2d')!;
    ctx.drawImage(originalC, 0, 0);
    const d = ctx.getImageData(0, 0, TEX, TEX), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      const v = Math.max(0, Math.min(255, 228 + (l - 128) * 0.55));
      p[i] = v; p[i + 1] = v; p[i + 2] = Math.min(255, v + 3);
    }
    ctx.putImageData(d, 0, 0);
  }
  let base: Base = 'white';
  const applyBase = () => { bctx.clearRect(0, 0, TEX, TEX); bctx.drawImage(base === 'white' ? whiteC : originalC, 0, 0); };
  applyBase();

  const texture = new THREE.CanvasTexture(compC);
  texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, metalness: 0 });
  mesh.material = mat;
  srcMat.dispose();

  let dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;
  const markDirty = (x: number, y: number, r: number) => {
    const x0 = Math.max(0, Math.floor(x - r - 2)), y0 = Math.max(0, Math.floor(y - r - 2));
    const x1 = Math.min(TEX, Math.ceil(x + r + 2)), y1 = Math.min(TEX, Math.ceil(y + r + 2));
    if (!dirty) dirty = { x0, y0, x1, y1 };
    else { dirty.x0 = Math.min(dirty.x0, x0); dirty.y0 = Math.min(dirty.y0, y0); dirty.x1 = Math.max(dirty.x1, x1); dirty.y1 = Math.max(dirty.y1, y1); }
  };
  const compositeAll = () => { cctx.clearRect(0, 0, TEX, TEX); cctx.drawImage(baseC, 0, 0); cctx.drawImage(paintC, 0, 0); texture.needsUpdate = true; };
  const flush = () => {
    if (!dirty) return;
    const { x0, y0, x1, y1 } = dirty, w = x1 - x0, h = y1 - y0;
    if (w > 0 && h > 0) {
      cctx.clearRect(x0, y0, w, h);
      cctx.drawImage(baseC, x0, y0, w, h, x0, y0, w, h);
      cctx.drawImage(paintC, x0, y0, w, h, x0, y0, w, h);
      texture.needsUpdate = true;
    }
    dirty = null;
  };
  compositeAll();

  // Place doll (bottom-center pivot, height 1; Tripo exports face +X) and optional stand.
  doll.rotation.y = -Math.PI / 2;
  scene.add(doll);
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
    doll.position.y = top;
    controls.target.y = 0.55 + top; HOME.y += top;
    standGroup.add(s);
  }, undefined, () => { /* no stand: doll on the floor */ });

  // Soft shadow disc under the stand.
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), new THREE.MeshBasicMaterial({ color: 0xe0558b, transparent: true, opacity: 0.12 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.002; scene.add(shadow);

  loading.hidden = true;

  // ---------- state ----------
  let tool: Tool = 'brush', stamp: Stamp = 'heart', color = '#ff7bac', size = 24, soft = false, alpha = 1, orbitMode = false;
  const undoStack: Blob[] = [], redoStack: Blob[] = [];
  const MAX_UNDO = 25;
  const setUndoUI = () => { $<HTMLButtonElement>('undo').disabled = !undoStack.length; $<HTMLButtonElement>('redo').disabled = !redoStack.length; };
  const snapshot = () => new Promise<Blob>(res => paintC.toBlob(b => res(b!), 'image/png'));
  const restore = async (b: Blob) => {
    const img = await createImageBitmap(b);
    pctx.clearRect(0, 0, TEX, TEX); pctx.drawImage(img, 0, 0, TEX, TEX); img.close(); // scale: desktop saves 2K, phones 1K
    compositeAll();
  };
  let saveTimer = 0;
  const autosave = () => { clearTimeout(saveTimer); saveTimer = window.setTimeout(async () => dbSet(DB_KEY, { base, blob: await snapshot() }), 800); };
  let pending: Promise<Blob> | null = null;
  const beginStroke = () => { pending = snapshot(); };
  const endStroke = async () => {
    if (!pending) return;
    const before = await pending; pending = null;
    undoStack.push(before); if (undoStack.length > MAX_UNDO) undoStack.shift();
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

  // ---------- drawing primitives (texture space) ----------
  const hexToRgba = (hex: string, a: number) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const dab = (x: number, y: number) => {
    const r = size / 2;
    pctx.save();
    if (tool === 'eraser') pctx.globalCompositeOperation = 'destination-out';
    pctx.globalAlpha = tool === 'eraser' ? 1 : alpha;
    if (soft) {
      const g = pctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, hexToRgba(color, 1)); g.addColorStop(0.5, hexToRgba(color, 0.6)); g.addColorStop(1, hexToRgba(color, 0));
      pctx.fillStyle = g;
    } else pctx.fillStyle = color;
    pctx.beginPath(); pctx.arc(x, y, r, 0, Math.PI * 2); pctx.fill();
    pctx.restore();
    markDirty(x, y, r);
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const d = Math.hypot(x1 - x0, y1 - y0), step = Math.max(1, size * (soft ? 0.12 : 0.25));
    const n = Math.max(1, Math.ceil(d / step));
    for (let i = 1; i <= n; i++) dab(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  };
  const stampPath = (kind: Stamp): Path2D => {
    const p = new Path2D();
    if (kind === 'dot') { p.arc(0, 0, 1, 0, Math.PI * 2); return p; }
    if (kind === 'heart') {
      p.moveTo(0, 0.95);
      p.bezierCurveTo(-1.4, -0.1, -0.9, -1.15, 0, -0.45);
      p.bezierCurveTo(0.9, -1.15, 1.4, -0.1, 0, 0.95);
      return p;
    }
    if (kind === 'star') {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.45 : 1, a = -Math.PI / 2 + i * Math.PI / 5;
        i ? p.lineTo(Math.cos(a) * r, Math.sin(a) * r) : p.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      p.closePath(); return p;
    }
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; p.moveTo(0, 0); p.arc(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.5, 0, Math.PI * 2); }
    p.arc(0, 0, 0.3, 0, Math.PI * 2);
    return p;
  };
  const stamps: Record<Stamp, Path2D> = { heart: stampPath('heart'), star: stampPath('star'), flower: stampPath('flower'), dot: stampPath('dot') };
  const putStamp = (x: number, y: number) => {
    const r = size * 1.6;
    pctx.save(); pctx.globalAlpha = alpha; pctx.translate(x, y); pctx.rotate((Math.random() - 0.5) * 0.6); pctx.scale(r, r);
    pctx.fillStyle = color; pctx.fill(stamps[stamp]);
    if (stamp === 'flower') { pctx.fillStyle = '#fff3a3'; pctx.beginPath(); pctx.arc(0, 0, 0.3, 0, Math.PI * 2); pctx.fill(); }
    pctx.restore(); markDirty(x, y, r * 1.6);
  };

  // ---------- pointer handling ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitUV = (ev: PointerEvent): THREE.Vector2 | null => {
    const r = glCanvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(mesh, false)[0];
    return hit?.uv ? hit.uv.clone().multiplyScalar(TEX) : null;
  };
  const pointers = new Set<number>();
  let painting = false, last: THREE.Vector2 | null = null, lastStampT = 0;
  const stopStroke = () => { if (painting) { painting = false; last = null; flush(); void endStroke(); } };

  glCanvas.addEventListener('pointerdown', ev => {
    pointers.add(ev.pointerId);
    stage.classList.add('dragging');
    if (orbitMode || ev.button !== 0 || pointers.size > 1) { stopStroke(); return; }
    const uv = hitUV(ev);
    if (!uv) return;
    if (tool === 'picker') {
      const px = cctx.getImageData(Math.floor(uv.x), Math.floor(uv.y), 1, 1).data;
      setColor('#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join(''));
      say('色をひろいました。'); return;
    }
    painting = true; beginStroke();
    if (tool === 'stamp') { putStamp(uv.x, uv.y); lastStampT = performance.now(); }
    else dab(uv.x, uv.y);
    last = uv; flush();
  });
  glCanvas.addEventListener('pointermove', ev => {
    if (!painting || pointers.size > 1) return;
    const uv = hitUV(ev);
    if (!uv) { last = null; return; }
    if (tool === 'stamp') {
      if (performance.now() - lastStampT > 140 && (!last || uv.distanceTo(last) > size * 1.2)) { putStamp(uv.x, uv.y); lastStampT = performance.now(); last = uv; }
      return;
    }
    // Do not interpolate across UV seams.
    if (last && uv.distanceTo(last) < TEX * 0.06) line(last.x, last.y, uv.x, uv.y); else dab(uv.x, uv.y);
    last = uv;
  });
  const up = (ev: PointerEvent) => { pointers.delete(ev.pointerId); if (!pointers.size) stage.classList.remove('dragging'); stopStroke(); };
  glCanvas.addEventListener('pointerup', up); glCanvas.addEventListener('pointercancel', up);
  glCanvas.addEventListener('lostpointercapture', up);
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
    base = b.dataset.base as Base; pressGroup('#baserow button', 'base', base); applyBase(); compositeAll(); autosave();
  });
  const sizeEl = $<HTMLInputElement>('size'), alphaEl = $<HTMLInputElement>('alpha');
  sizeEl.oninput = () => { size = +sizeEl.value * (TEX / 2048); $('sizeval').textContent = sizeEl.value; };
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
    pctx.clearRect(0, 0, TEX, TEX); compositeAll(); setUndoUI(); autosave(); say('まっさらになりました。');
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
  $('export').onclick = () => paintC.toBlob(b => { if (b) { download(b, `doll-paint-${stamp8()}.png`); say('ぬりえを書き出しました。'); } }, 'image/png');
  const fileEl = $<HTMLInputElement>('file');
  $('import').onclick = () => fileEl.click();
  fileEl.onchange = async () => {
    const f = fileEl.files?.[0]; fileEl.value = ''; if (!f) return;
    try {
      const img = await createImageBitmap(f);
      undoStack.push(await snapshot()); redoStack.length = 0;
      pctx.clearRect(0, 0, TEX, TEX); pctx.drawImage(img, 0, 0, TEX, TEX); img.close();
      compositeAll(); setUndoUI(); autosave(); say('ぬりえを読みこみました。');
    } catch { say('この画像は読みこめませんでした。'); }
  };

  // ---------- render loop ----------
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    controls.update(dt);
    flush();
    renderer.render(scene, camera);
  });
}

init().catch(err => { console.error(err); say('エラーが発生しました。再読み込みしてください。'); });
