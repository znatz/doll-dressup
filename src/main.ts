import './style.css';

type Selection = Record<string, string | null>;
interface Category { id: string; label: string; zIndex: number; required: boolean; allowNone: boolean }
interface Item { id: string; category: string; name: string; src: string; tags?: string[]; conflicts: string[] }
interface Manifest { canvas: { width: number; height: number }; categories: Category[]; items: Item[] }
interface SavedOutfit { id: string; name: string; createdAt: string; selection: Selection; lockedCategories?: string[] }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const url = (p: string) => import.meta.env.BASE_URL + p;
const KEY = 'dressup.outfits', MAX = 30;
const say = (t: string) => { $('msg').textContent = t; };
const button = (text: string, onClick: () => void) => {
  const b = document.createElement('button');
  b.textContent = text; b.onclick = onClick;
  return b;
};

async function init() {
  const res = await fetch(url('assets/manifest.json'));
  if (!res.ok) throw new Error('manifest');
  const m: Manifest = await res.json();
  const cats = m.categories;
  const layers = [...cats].sort((a, b) => a.zIndex - b.zIndex);
  const byId = new Map(m.items.map(i => [i.id, i]));
  const images = new Map<string, HTMLImageElement>();
  await Promise.all(m.items.map(async i => {
    const img = new Image();
    img.src = url(i.src);
    await img.decode();
    images.set(i.id, img);
  }));

  // Drops unknown ids, fills required categories and resolves conflicts.
  const clean = (s: Selection): Selection => {
    const out: Selection = {};
    for (const c of cats) {
      const id = s?.[c.id];
      out[c.id] = id && byId.get(id)?.category === c.id ? id
        : c.required ? m.items.find(i => i.category === c.id)!.id : null;
    }
    for (const id of Object.values(out)) if (id) for (const x of byId.get(id)!.conflicts) out[x] = null;
    return out;
  };
  const initial = () => clean(Object.fromEntries(m.items.filter(i => i.tags?.includes('default')).map(i => [i.category, i.id])));

  let sel = initial(), tab = cats[0].id, mirror = false;
  const past: Selection[] = [], future: Selection[] = [], locked = new Set<string>();
  try {
    if (location.hash.length > 1) sel = clean(JSON.parse(atob(location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/'))));
  } catch { say('共有URLを読み込めませんでした。'); }

  const cv = $<HTMLCanvasElement>('cv');
  cv.width = m.canvas.width; cv.height = m.canvas.height;
  const draw = (target: HTMLCanvasElement, skipBg = false) => {
    const g = target.getContext('2d')!;
    g.clearRect(0, 0, target.width, target.height);
    g.save();
    if (mirror) { g.translate(target.width, 0); g.scale(-1, 1); }
    for (const c of layers) {
      const id = sel[c.id];
      if (id && !(skipBg && c.id === 'bg')) g.drawImage(images.get(id)!, 0, 0, target.width, target.height);
    }
    g.restore();
  };

  const change = (next: Selection) => {
    past.push(sel); if (past.length > 20) past.shift();
    future.length = 0; sel = next; render();
  };
  const pick = (item: Item | null) => {
    const next = { ...sel, [tab]: item?.id ?? null };
    if (item) for (const [cat, id] of Object.entries(next)) {
      if (cat !== item.category && (item.conflicts.includes(cat) || (id && byId.get(id)!.conflicts.includes(item.category)))) next[cat] = null;
    }
    change(next);
  };

  const load = (): SavedOutfit[] => {
    try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
  };
  const store = (v: SavedOutfit[]) => {
    try { localStorage.setItem(KEY, JSON.stringify(v)); return true; }
    catch { say('このブラウザでは保存できません。'); return false; }
  };
  const listOutfits = () => {
    const rows = load().map(o => {
      const li = document.createElement('li'), name = document.createElement('span');
      name.textContent = o.name;
      li.append(name,
        button('着る', () => { change(clean(o.selection)); $<HTMLDialogElement>('wardrobe').close(); }),
        button('削除', () => { store(load().filter(x => x.id !== o.id)); listOutfits(); }));
      return li;
    });
    $('list').replaceChildren(...(rows.length ? rows : ['保存したコーデはまだありません。']));
  };

  const undo = button('元に戻す', () => { future.push(sel); sel = past.pop()!; render(); });
  const redo = button('やり直す', () => { past.push(sel); sel = future.pop()!; render(); });
  const flip = button('左右反転', () => { mirror = !mirror; render(); });
  $('actions').append(undo, redo,
    button('ランダム', () => {
      const next = { ...sel };
      const free = cats.filter(c => !locked.has(c.id));
      for (const c of free) {
        const pool: (string | null)[] = m.items.filter(i => i.category === c.id).map(i => i.id);
        if (c.allowNone) pool.push(null);
        next[c.id] = pool[Math.floor(Math.random() * pool.length)];
      }
      // Locked items win over random ones that conflict with them.
      for (const l of locked) for (const c of free) {
        const a = next[l], b = next[c.id];
        if ((a && byId.get(a)!.conflicts.includes(c.id)) || (b && byId.get(b)!.conflicts.includes(l))) next[c.id] = null;
      }
      change(clean(next));
    }),
    button('リセット', () => { mirror = false; change(initial()); }),
    flip,
    button('PNG保存', () => {
      const out = document.createElement('canvas');
      out.width = cv.width; out.height = cv.height;
      draw(out, $<HTMLInputElement>('clear').checked);
      out.toBlob(blob => {
        if (!blob) return say('画像を作成できませんでした。');
        const d = new Date(), z = (n: number) => String(n).padStart(2, '0');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `doll-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
    }),
    button('コーデを保存', () => {
      const list = load();
      if (list.length >= MAX) return say(`保存は${MAX}件までです。コーデ帳から削除してください。`);
      const name = prompt('コーデの名前', `コーデ${list.length + 1}`);
      if (name === null) return;
      const o = { id: Date.now().toString(36), name: name || '名前なし', createdAt: new Date().toISOString(), selection: sel, lockedCategories: [...locked] };
      if (store([o, ...list])) say('コーデを保存しました。');
    }),
    button('コーデ帳', () => { listOutfits(); $<HTMLDialogElement>('wardrobe').showModal(); }),
    button('共有URLをコピー', async () => {
      const hash = btoa(JSON.stringify(sel)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      history.replaceState(null, '', '#' + hash);
      try { await navigator.clipboard.writeText(location.href); say('共有URLをコピーしました。'); }
      catch { say('アドレスバーのURLをコピーしてください。'); }
    }));
  $('close').onclick = () => $<HTMLDialogElement>('wardrobe').close();
  $<HTMLInputElement>('lock').onchange = e => {
    if ((e.target as HTMLInputElement).checked) locked.add(tab); else locked.delete(tab);
  };

  const tabs = cats.map((c, i) => {
    const b = button(c.label, () => { tab = c.id; render(); });
    b.setAttribute('role', 'tab');
    b.onkeydown = e => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      const n = (i + step + cats.length) % cats.length;
      tabs[n].click(); tabs[n].focus();
    };
    return b;
  });
  $('tabs').append(...tabs);

  function render() {
    draw(cv);
    tabs.forEach((b, i) => { b.setAttribute('aria-selected', String(cats[i].id === tab)); b.tabIndex = cats[i].id === tab ? 0 : -1; });
    $<HTMLInputElement>('lock').checked = locked.has(tab);
    const choice = (item: Item | null) => {
      const b = button(item?.name ?? 'なし', () => {
        pick(item);
        $('items').querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
      });
      b.setAttribute('aria-pressed', String(sel[tab] === (item?.id ?? null)));
      if (item) { const img = new Image(); img.src = url(item.src); img.alt = ''; b.prepend(img); }
      return b;
    };
    const list: (Item | null)[] = m.items.filter(i => i.category === tab);
    if (cats.find(c => c.id === tab)!.allowNone) list.unshift(null);
    $('items').replaceChildren(...list.map(choice));
    undo.disabled = !past.length; redo.disabled = !future.length;
    flip.setAttribute('aria-pressed', String(mirror));
  }
  render();
}
init().catch(() => say('読み込みに失敗しました。ページを再読み込みしてください。'));
