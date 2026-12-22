const CATS = ['T-shirt', 'Shirt', 'Jeans', 'Lower', 'Jacket', 'Hoodie', 'Cap', 'Shoes', 'Accessory'];
const MAX_FILE_MB = 10;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const opts = sel => CATS.map(c => `<option ${c === sel ? 'selected' : ''}>${c}</option>`).join('');

const ICONS = {
  Dashboard: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
  Closet: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  Outfits: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3 4 4-1-2 5v10H7V10L5 5l4 1 3-4z"/></svg>',
  Add: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  Edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  Trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  Sparkle: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2Z"/></svg>'
};

let items = [];
let outfits = [];
let view = 'Dashboard';
let query = '';
let cat = '';
let pick = new Set();
let editing = null;
let loading = true;
let original = null;
let photo = null;
let bgBusy = false;

const say = t => {
  const el = $('#msg');
  el.textContent = t;
  if (t) setTimeout(() => { if (el.textContent === t) el.textContent = ''; }, 4000);
};

/* ---------- IndexedDB Local Store (Zero-auth instant deploy) ---------- */
const DB_NAME = 'wardrobe_local_db';
const DB_VER = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('outfits')) db.createObjectStore('outfits', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAll(store) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result.sort((a, b) => b.created_at - a.created_at));
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(store, record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbDelete(store, id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- Image Compression ---------- */
async function compressImage(blob, maxDim = 1200, quality = 0.85) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();

  const hasAlpha = blob.type === 'image/png' || blob.type === 'image/webp';
  const outType = hasAlpha ? 'image/webp' : 'image/jpeg';
  return new Promise(resolve => canvas.toBlob(b => resolve(b || blob), outType, quality));
}

function revokeUrls() {
  items.forEach(i => { if (i.url) URL.revokeObjectURL(i.url); });
}

async function load() {
  loading = true;
  render();
  try {
    revokeUrls();
    items = await dbGetAll('items');
    outfits = await dbGetAll('outfits');
    items.forEach(i => {
      i.url = i.blob ? URL.createObjectURL(i.blob) : '';
    });
  } catch (e) {
    console.error(e);
    say('Could not load your wardrobe data.');
  } finally {
    loading = false;
    render();
  }
}

/* ---------- UI Templates ---------- */
const card = (i, picking) => `
  <article class="card ${picking && pick.has(i.id) ? 'pick' : ''}">
    <div class="img-wrap" data-a="zoom" data-id="${i.id}" title="Click to preview">
      <img src="${i.url}" alt="${esc(i.name)}" loading="lazy">
    </div>
    <div class="card-meta">
      <div class="card-title">${esc(i.name)}</div>
      <span class="badge">${esc(i.category)}</span>
    </div>
    <div class="card-actions">
      ${picking
        ? `<button class="${pick.has(i.id) ? 'on' : ''}" data-a="pick" data-id="${i.id}">${pick.has(i.id) ? 'Selected' : 'Select'}</button>`
        : `<button data-a="edit" data-id="${i.id}">${ICONS.Edit} Edit</button>
           <button class="danger" data-a="del" data-id="${i.id}">${ICONS.Trash} Delete</button>`}
    </div>
  </article>`;

const collage = ids => {
  const imgs = items.filter(i => ids.includes(i.id));
  if (!imgs.length) return '<div class="empty-state"><p>Items removed</p></div>';
  return `<div class="collage">${imgs.map(i => `<img src="${i.url}" alt="${esc(i.name)}">`).join('')}</div>`;
};

const savedOutfitsHtml = () => outfits.length
  ? `<div class="grid">${outfits.map(o => `
      <article class="card">
        ${collage(o.item_ids)}
        <div class="card-meta">
          <div class="card-title">${esc(o.name)}</div>
          <span class="badge">${o.item_ids.length} pcs</span>
        </div>
        <div class="card-actions">
          <button data-a="oedit" data-id="${o.id}">${ICONS.Edit} Edit</button>
          <button class="danger" data-a="odel" data-id="${o.id}">${ICONS.Trash} Delete</button>
        </div>
      </article>`).join('')}</div>`
  : `<div class="empty-state"><p>No outfits saved yet.</p><button class="primary" data-a="go" data-id="Outfits">${ICONS.Outfits} Build an outfit</button></div>`;

function renderNav() {
  const tabs = ['Dashboard', 'Closet', 'Outfits'];
  $('#nav').innerHTML =
    tabs.map(v => `<button class="${v === view ? 'on' : 'ghost'}" data-a="go" data-id="${v}">${ICONS[v]} ${v}</button>`).join('') +
    `<button class="primary" data-a="add">${ICONS.Add} Add item</button>`;

  $('#mobile-nav').innerHTML =
    tabs.map(v => `<button class="${v === view ? 'on' : ''}" data-a="go" data-id="${v}">${ICONS[v]}<span>${v}</span></button>`).join('') +
    `<button class="add-fab" data-a="add">${ICONS.Add}<span>Add</span></button>`;
}

function render() {
  renderNav();
  if (loading) {
    $('#app').innerHTML = `<div class="empty-state"><div class="row" style="justify-content:center"><span class="spinner"></span><span>Loading your wardrobe...</span></div></div>`;
    return;
  }

  let h = '';
  if (view === 'Dashboard') {
    h = `
      <div class="hero-bar">
        <div>
          <h2>Your Digital Wardrobe</h2>
          <div class="subtitle">Saved locally in your browser — instant & private</div>
        </div>
        <button class="primary" data-a="add">${ICONS.Add} Add new item</button>
      </div>
      <section class="bento-stats">
        <div class="stat-card"><div class="stat-label">Total Items</div><div class="stat-value">${items.length}</div></div>
        <div class="stat-card"><div class="stat-label">Saved Outfits</div><div class="stat-value">${outfits.length}</div></div>
        <div class="stat-card"><div class="stat-label">Categories Used</div><div class="stat-value">${new Set(items.map(i => i.category)).size}</div></div>
      </section>
      <div class="cat-pills">
        ${CATS.map(c => `<button class="cat-pill" data-a="filterCat" data-id="${c}">${c} <b>${items.filter(i => i.category === c).length}</b></button>`).join('')}
      </div>
      <h3>Recent Uploads</h3>
      ${items.length
        ? `<div class="grid">${items.slice(0, 4).map(i => card(i, false)).join('')}</div>`
        : `<div class="empty-state"><p>Your closet is empty. Add your first clothing item!</p><button class="primary" data-a="add">${ICONS.Add} Add item</button></div>`}
      <h3>Saved Outfits</h3>
      ${savedOutfitsHtml()}`;
  } else if (view === 'Closet') {
    h = `
      <div class="hero-bar">
        <div><h2>Closet</h2><div class="subtitle">${items.length} items total</div></div>
        <button class="primary" data-a="add">${ICONS.Add} Add item</button>
      </div>
      <div class="search-bar">
        <input id="q" placeholder="Search by item name..." value="${esc(query)}">
        <select id="cat"><option value="">All categories</option>${opts(cat)}</select>
      </div>
      <div class="grid" id="list"></div>`;
  } else {
    h = `
      <div class="hero-bar">
        <div><h2>${editing ? 'Edit Outfit' : 'Create Outfit'}</h2><div class="subtitle">Select items below to build a look</div></div>
      </div>
      <div class="card outfit-builder">
        ${pick.size ? collage([...pick]) : '<div class="empty-state" style="padding:24px"><p>Select items below to preview collage</p></div>'}
        <div class="row">
          <input id="oname" style="flex:1" placeholder="Outfit name (e.g. Friday Casual)" value="${esc(outfits.find(o => o.id === editing)?.name || '')}">
          <button class="primary" data-a="save">Save</button>
          <button data-a="clear">Clear</button>
        </div>
      </div>
      <h3>Pick Items</h3>
      ${items.length
        ? `<div class="grid">${items.map(i => card(i, true)).join('')}</div>`
        : `<div class="empty-state"><p>Add items to your closet first.</p><button class="primary" data-a="add">${ICONS.Add} Add item</button></div>`}
      <h3>Saved Outfits</h3>
      ${savedOutfitsHtml()}`;
  }

  $('#app').innerHTML = h;
  if (view === 'Closet') filter();
}

function filter() {
  const list = items.filter(i => (!cat || i.category === cat) && i.name.toLowerCase().includes(query.toLowerCase()));
  const el = $('#list');
  if (!el) return;
  el.innerHTML = list.length
    ? list.map(i => card(i, false)).join('')
    : `<div class="empty-state" style="grid-column:1/-1"><p>No matching items found.</p></div>`;
}

function form(item) {
  $('#dlg').innerHTML = `
    <h3>${item ? 'Edit Item' : 'Add Clothing Item'}</h3>
    <div class="dlg-fields">
      ${item ? '' : `
        <input type="file" id="file" accept="image/*">
        <div class="preview-box" id="prev-box" hidden><img id="prev" alt="Preview"></div>
        <button id="bg" data-a="bg" disabled>${ICONS.Sparkle} Remove background</button>
      `}
      <input id="name" placeholder="Item name (e.g. Black Oversized Tee)" value="${esc(item?.name || '')}">
      <select id="icat">${opts(item?.category)}</select>
      <div class="row">
        <button class="primary" style="flex:1" data-a="store" data-id="${item?.id || ''}">Save item</button>
        <button data-a="close">Cancel</button>
      </div>
    </div>`;
  $('#dlg').showModal();
}

document.addEventListener('input', e => {
  if (e.target.id === 'q') { query = e.target.value; filter(); }
  if (e.target.id === 'cat') { cat = e.target.value; filter(); }
  if (e.target.id === 'file') {
    const f = e.target.files[0];
    if (!f) return;
    if (!ALLOWED_TYPES.includes(f.type) && !f.type.startsWith('image/')) {
      say('Please select a valid image file (JPG, PNG, WebP).');
      e.target.value = '';
      return;
    }
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      say(`Image must be under ${MAX_FILE_MB} MB.`);
      e.target.value = '';
      return;
    }
    original = photo = f;
    $('#prev').src = URL.createObjectURL(photo);
    $('#prev-box').hidden = false;
    $('#bg').disabled = false;
    $('#bg').innerHTML = `${ICONS.Sparkle} Remove background`;
  }
});

const actions = {
  go: id => { view = id; render(); scrollTo(0, 0); },
  filterCat: id => { cat = id; view = 'Closet'; render(); scrollTo(0, 0); },
  add: () => { original = photo = null; bgBusy = false; form(); },
  edit: id => form(items.find(i => i.id === id)),
  close: () => $('#dlg').close(),
  closeZoom: () => $('#lightbox').close(),
  zoom: id => {
    const item = items.find(i => i.id === id);
    if (!item) return;
    $('#lightbox').innerHTML = `
      <img src="${item.url}" alt="${esc(item.name)}">
      <div class="lightbox-bar">
        <div><strong>${esc(item.name)}</strong> <span class="badge">${esc(item.category)}</span></div>
        <button data-a="closeZoom">Close</button>
      </div>`;
    $('#lightbox').showModal();
  },
  async bg(_, btn) {
    if (!original) return say('Choose a photo first.');
    bgBusy = true;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Removing background...`;
    try {
      const m = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm');
      photo = await (m.removeBackground || m.default)(original);
      $('#prev').src = URL.createObjectURL(photo);
      btn.innerHTML = `${ICONS.Sparkle} Background removed`;
    } catch (e) {
      console.error(e);
      say('Could not remove background. You can still save the original.');
      btn.disabled = false;
      btn.innerHTML = `${ICONS.Sparkle} Remove background`;
    } finally {
      bgBusy = false;
    }
  },
  async store(id, btn) {
    const name = $('#name').value.trim();
    const category = $('#icat').value;
    if (!name || (!id && !photo)) return say('Add a photo and a name.');
    if (bgBusy) return say('Wait for background removal to finish.');
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Saving...`;
    try {
      if (id) {
        const existing = items.find(i => i.id === id);
        await dbPut('items', { ...existing, name, category });
      } else {
        const compressed = await compressImage(photo);
        await dbPut('items', {
          id: crypto.randomUUID(),
          name,
          category,
          blob: compressed,
          created_at: Date.now()
        });
      }
      $('#dlg').close();
      say(id ? 'Item updated' : 'Item added');
      await load();
    } catch (e) {
      console.error(e);
      say('Failed to save item.');
    } finally {
      btn.disabled = false;
    }
  },
  async del(id) {
    if (!confirm('Delete this item?')) return;
    try {
      await dbDelete('items', id);
      // Clean up outfits containing this item
      for (const o of outfits) {
        if (o.item_ids.includes(id)) {
          const nextIds = o.item_ids.filter(x => x !== id);
          if (nextIds.length) await dbPut('outfits', { ...o, item_ids: nextIds });
          else await dbDelete('outfits', o.id);
        }
      }
      pick.delete(id);
      say('Item deleted');
      await load();
    } catch (e) {
      console.error(e);
      say('Could not delete item.');
    }
  },
  pick: id => {
    const name = $('#oname')?.value || '';
    pick.has(id) ? pick.delete(id) : pick.add(id);
    render();
    if ($('#oname')) $('#oname').value = name;
  },
  clear: () => { pick.clear(); editing = null; render(); },
  async save() {
    const name = $('#oname').value.trim();
    const item_ids = [...pick];
    if (!name || !item_ids.length) return say('Add items and an outfit name.');
    try {
      const existing = editing ? outfits.find(o => o.id === editing) : null;
      await dbPut('outfits', {
        id: existing ? existing.id : crypto.randomUUID(),
        name,
        item_ids,
        created_at: existing ? existing.created_at : Date.now()
      });
      pick.clear();
      editing = null;
      say('Outfit saved');
      await load();
    } catch (e) {
      console.error(e);
      say('Could not save outfit.');
    }
  },
  oedit: id => {
    const o = outfits.find(x => x.id === id);
    if (!o) return;
    editing = id;
    pick = new Set(o.item_ids.filter(x => items.some(i => i.id === x)));
    view = 'Outfits';
    render();
    scrollTo(0, 0);
  },
  async odel(id) {
    if (!confirm('Delete this outfit?')) return;
    await dbDelete('outfits', id);
    if (editing === id) { editing = null; pick.clear(); }
    say('Outfit deleted');
    await load();
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && actions[b.dataset.a]) actions[b.dataset.a](b.dataset.id, b);
});

load();
