const CATS = ['Other','T-shirt','Shirt','Jeans','Lower','Jacket','Hoodie','Cap','Shoes','Accessory'];
const OCATS = ['Other','Casual','Formal','Winter','Gym','College'];
const MAX_FILE_MB = 15;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const allCats = () => [...new Set([...CATS, ...items.map(i => i.category)])];
const allOCats = () => [...new Set([...OCATS, ...outfits.map(o => o.category || 'Other')])];
const opts = (sel, manual) => (manual ? `<option value="" hidden ${!sel?'selected':''}>Category</option><option value="__manual__">Enter manually</option>` : '') + allCats().map(c => `<option ${c===sel?'selected':''}>${esc(c)}</option>`).join('');
const oOpts = (sel, manual) => (manual ? `<option value="" hidden ${!sel?'selected':''}>Category</option><option value="__manual__">Enter manually</option>` : '') + allOCats().map(c => `<option ${c===sel?'selected':''}>${esc(c)}</option>`).join('');
const CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
let items = [], outfits = [], view = 'Dashboard', query = '', cat = '', oquery = '', ocat = '', pick = new Set(), editing = null;
const say = t => { $('#msg').textContent = t; if (t) setTimeout(() => { if ($('#msg').textContent === t) $('#msg').textContent = ''; }, 4000); };

/* ---------- Browser Local Storage (IndexedDB) ---------- */
const DB_NAME = 'my_wardrobe_db', DB_VER = 1;
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', {keyPath: 'id'});
      if (!db.objectStoreNames.contains('outfits')) db.createObjectStore('outfits', {keyPath: 'id'});
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbGetAll(store) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, 'readonly').objectStore(store).getAll();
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

async function compressImage(blob, maxDim = 1200, quality = 0.85) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const hasAlpha = blob.type === 'image/png' || blob.type === 'image/webp';
  return new Promise(resolve => canvas.toBlob(b => resolve(b || blob), hasAlpha ? 'image/webp' : 'image/jpeg', quality));
}

async function load() {
  try {
    items.forEach(i => { if (i.url) URL.revokeObjectURL(i.url); });
    items = await dbGetAll('items');
    outfits = await dbGetAll('outfits');
    items.forEach(i => { i.url = i.blob ? URL.createObjectURL(i.blob) : ''; });
    render();
  } catch (e) {
    console.error(e);
    say('Could not load saved wardrobe data.');
  }
}

const card = (i, picking) => `<div class="card ${picking && pick.has(i.id)?'pick':''}">
  <img src="${i.url}" alt="${esc(i.name)}" loading="lazy"><div>${esc(i.name)}</div><small>${esc(i.category)}</small>
  <div class="row">${picking ? `<button data-a="pick" data-id="${i.id}">${pick.has(i.id)?'Remove':'Add'}</button>`
  : `<button data-a="edit" data-id="${i.id}">Edit</button><button data-a="del" data-id="${i.id}">Delete</button>`}</div></div>`;
const collage = ids => `<div class="collage">${items.filter(i => ids.includes(i.id)).map(i => `<img src="${i.url}" alt="${esc(i.name)}">`).join('')}</div>`;
const saved = (list = outfits) => list.length ? `<div class="grid">${list.map(o => `<div class="card">${collage(o.item_ids)}<div>${esc(o.name)}</div><small>${esc(o.category || 'Other')}</small>
  <div class="row"><button data-a="oedit" data-id="${o.id}">Edit</button><button data-a="odel" data-id="${o.id}">Delete</button></div></div>`).join('')}</div>` : '<p>No outfits found. Tap + to add one.</p>';

function render() {
  $('#addBtn').hidden = false;
  $('#nav').innerHTML = ['Dashboard','Clothes','Outfits'].map(v => `<button class="${v===view?'on':''}" data-a="go" data-id="${v}">${v}</button>`).join('');
  let h;
  if (view === 'Dashboard') h = `<h2>${items.length} clothes, ${outfits.length} outfits</h2>
    <div class="row">${allCats().map(c => `<span class="card">${esc(c)}: <b>${items.filter(i => i.category===c).length}</b></span>`).join('')}</div>
    <h3>Recently added clothes</h3>${items.length ? `<div class="grid one-row">${items.slice(0,8).map(i => card(i)).join('')}</div>` : '<p>No clothes found.</p>'}
    <h3>Recently added outfits</h3>${outfits.length ? `<div class="grid one-row">${outfits.slice(0,8).map(o => `<div class="card">${collage(o.item_ids)}<div>${esc(o.name)}</div><small>${esc(o.category || 'Other')}</small><div class="row"><button data-a="oedit" data-id="${o.id}">Edit</button><button data-a="odel" data-id="${o.id}">Delete</button></div></div>`).join('')}</div>` : '<p>No outfits found.</p>'}`;
  else if (view === 'Clothes') h = `<div class="row"><input id="q" placeholder="Search by name" value="${esc(query)}"><select id="cat"><option value="">Filter</option>${opts(cat)}</select><button class="primary" data-a="add" aria-label="Add cloth">+</button></div><div id="list"></div>`;
  else h = `<div class="row"><input id="oq" placeholder="Search by name" value="${esc(oquery)}"><select id="ocat"><option value="">Filter</option>${oOpts(ocat)}</select><button class="primary" data-a="onew" aria-label="New outfit">+</button></div><div id="olist"></div>`;
  $('#app').innerHTML = h;
  if (view === 'Dashboard') trimRows();
  if (view === 'Closet' || view === 'Clothes') filter();
  if (view === 'Outfits') ofilter();
}
function trimRows() {
  document.querySelectorAll('.grid.one-row').forEach(g => {
    const cards = [...g.children];
    cards.forEach(c => { c.hidden = false; });
    if (!cards.length) return;
    const top = cards[0].offsetTop;
    cards.forEach(c => { if (c.offsetTop > top) c.hidden = true; });
  });
}
function ofilter() { $('#olist').innerHTML = saved(outfits.filter(o => (!ocat || (o.category || 'Other') === ocat) && o.name.toLowerCase().includes(oquery.toLowerCase()))); }
function builder(o) {
  stopCrop();
  editing = o?.id || null;
  pick = new Set((o?.item_ids || []).filter(x => items.some(i => i.id===x)));
  $('#dlg').className = 'wide';
  $('#dlg').innerHTML = `<h3>${o?'Edit outfit':'New outfit'}</h3><div id="opre"></div>
    <input id="oname" placeholder="Outfit name" value="${esc(o?.name||'')}">
    <select id="ocatsel">${oOpts(o?.category || '', true)}</select>
    <div id="ocustom-wrap" class="manual-wrap" hidden><input id="ocustom" maxlength="30" placeholder="Enter outfit category"><button type="button" data-a="backCat" data-id="ocatsel" aria-label="Back to list">${CHEV}</button></div>
    <div class="picker">${items.map(i => `<button class="${pick.has(i.id)?'pick':''}" data-a="pick" data-id="${i.id}"><img src="${i.url}" alt="">${esc(i.name)}</button>`).join('') || 'Add some clothes first.'}</div>
    <button class="primary" data-a="save">Save outfit</button><button data-a="close">Cancel</button>`;
  preview();
  $('#dlg').showModal();
}
function preview() { $('#opre').innerHTML = pick.size ? collage([...pick]) : '<small>Pick clothes below to build your collage.</small>'; }
function filter() {
  const list = items.filter(i => (!cat || i.category===cat) && i.name.toLowerCase().includes(query.toLowerCase()));
  $('#list').innerHTML = list.length ? `<div class="grid">${list.map(i => card(i)).join('')}</div>` : '<p>No cloths found. Tap + to add one.</p>';
}
let source, cropper;
let clip, run = 0;
const TYPES = [...CATS.filter(c => c !== 'Other'), 'Belt', 'Watch', 'Bag'];
const COLORS = ['black','white','grey','blue','red','green','yellow','brown','beige','pink','purple','orange','multicolour'];
async function detect(file) {
  const id = ++run, status = $('#ai'), url = URL.createObjectURL(file);
  if (!status) return;
  status.textContent = 'AI is detecting... first time takes longer';
  try {
    clip ||= import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2')
      .then(m => m.pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', {dtype: 'q8'}))
      .catch(e => { clip = null; throw e; });
    const ai = await clip;
    const type = (await ai(url, TYPES.map(t => t === 'Lower' ? 'track pants' : t)))[0].label.replace('track pants', 'Lower');
    const color = (await ai(url, COLORS.map(c => `${c} ${type}`)))[0].label.split(' ')[0];
    if (id !== run || !status.isConnected) return;
    if (!$('#name').dataset.typed) $('#name').value = `${color[0].toUpperCase()}${color.slice(1)} ${type.toLowerCase()}`;
    if (!$('#icat').dataset.typed && !$('#custom').dataset.typed) {
      const listed = allCats().includes(type);
      $('#icat').value = listed ? type : '__manual__';
      $('#icat').hidden = !listed;
      $('#custom-wrap').hidden = listed;
      $('#custom').value = listed ? '' : type;
    }
    status.textContent = 'AI filled the details. Review or edit before saving.';
  } catch (e) {
    console.error(e);
    if (id === run && status.isConnected) status.textContent = 'Could not auto-detect. Please enter the name and category.';
  } finally { URL.revokeObjectURL(url); }
}
const stopCrop = () => { cropper?.destroy(); cropper = null; };
function form(item) {
  stopCrop();
  $('#dlg').className = '';
  $('#dlg').innerHTML = `<h3>${item?'Edit cloth':'Add cloth'}</h3>${item?'':'<input type="file" id="file" accept="image/*"><div><img id="prev" hidden alt="preview" style="max-width:100%"></div><button id="crop" data-a="crop">Crop photo</button><button id="bg" data-a="bg">Remove background</button>'}
    ${item?'':'<small id="ai"></small>'}
    <input id="name" placeholder="Name" value="${esc(item?.name||'')}"><select id="icat">${opts(item?.category || '', true)}</select>
    <div id="custom-wrap" class="manual-wrap" hidden><input id="custom" maxlength="30" placeholder="Enter category (e.g. Belt)"><button type="button" data-a="backCat" data-id="icat" aria-label="Back to list">${CHEV}</button></div>
    <button class="primary" data-a="store" data-id="${item?.id||''}">Save cloth</button><button data-a="close">Cancel</button>`;
  $('#dlg').showModal();
}
let original, photo, bgBusy = false;
document.addEventListener('input', e => {
  if (['name','icat','custom'].includes(e.target.id)) e.target.dataset.typed = '1';
  if (e.target.id === 'icat' && e.target.value === '__manual__') {
    $('#icat').hidden = true;
    $('#custom-wrap').hidden = false;
    $('#custom').focus();
  }
  if (e.target.id === 'ocatsel' && e.target.value === '__manual__') {
    $('#ocatsel').hidden = true;
    $('#ocustom-wrap').hidden = false;
    $('#ocustom').focus();
  }
  if (e.target.id === 'oq') { oquery = e.target.value; ofilter(); }
  if (e.target.id === 'ocat') { ocat = e.target.value; ofilter(); }
  if (e.target.id === 'q') { query = e.target.value; filter(); }
  if (e.target.id === 'cat') { cat = e.target.value; filter(); }
  if (e.target.id === 'file') {
    stopCrop();
    const f = e.target.files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { say('Please select a valid image file.'); e.target.value = ''; return; }
    if (f.size > MAX_FILE_MB * 1024 * 1024) { say(`Image must be under ${MAX_FILE_MB} MB.`); e.target.value = ''; return; }
    source = original = photo = f;
    $('#crop').textContent = 'Crop photo';
    $('#prev').src = URL.createObjectURL(photo);
    $('#prev').hidden = false;
    $('#bg').disabled = false;
    $('#bg').classList.remove('undo');
    $('#bg').textContent = 'Remove background';
    detect(photo);
  }
});
const actions = {
  go: id => { view = id; render(); },
  add: () => { source = original = photo = null; bgBusy = false; form(); },
  edit: id => form(items.find(i => i.id===id)),
  backCat: id => {
    const sel = $('#' + id), wrap = $('#' + (id === 'icat' ? 'custom-wrap' : 'ocustom-wrap'));
    wrap.hidden = true; wrap.querySelector('input').value = '';
    sel.value = ''; sel.hidden = false; sel.focus();
    try { sel.showPicker(); } catch {}
  },
  close: () => { stopCrop(); $('#dlg').close(); },
  crop(_, btn) {
    if (!source) return say('Choose a photo first.');
    if (!cropper) {
      $('#prev').src = URL.createObjectURL(source);
      cropper = new Cropper($('#prev'), {viewMode: 1, autoCropArea: 0.9});
      btn.textContent = 'Apply crop'; $('#bg').disabled = true; return;
    }
    const canvas = cropper.getCroppedCanvas({maxWidth: 1600, maxHeight: 1600});
    if (!canvas) return say('Image is still loading.');
    canvas.toBlob(blob => {
      stopCrop(); original = photo = blob; $('#prev').src = URL.createObjectURL(blob);
      btn.textContent = 'Crop again'; $('#bg').disabled = false; $('#bg').classList.remove('undo'); $('#bg').textContent = 'Remove background';
      detect(blob);
    }, 'image/png');
  },
  async bg(_, btn) {
    if (!original) return say('Choose a photo first.');
    if (photo !== original) {
      photo = original;
      $('#prev').src = URL.createObjectURL(original);
      btn.classList.remove('undo');
      btn.textContent = 'Remove background';
      return;
    }
    bgBusy = true;
    btn.disabled = true; $('#crop').disabled = $('#file').disabled = true; btn.textContent = 'Removing... first time takes longer';
    try {
      const m = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm');
      photo = await (m.removeBackground || m.default)(original);
      $('#prev').src = URL.createObjectURL(photo);
      btn.disabled = false;
      btn.classList.add('undo');
      btn.textContent = 'Undo background removal';
    } catch (e) { console.error(e); say('Could not remove the background. You can save the original.'); btn.disabled = false; btn.classList.remove('undo'); btn.textContent = 'Remove background'; }
    finally { bgBusy = false; if ($('#crop')) $('#crop').disabled = $('#file').disabled = false; }
  },
  async store(id, btn) {
    const rawCat = $('#icat').value;
    const catVal = rawCat === '__manual__' ? $('#custom').value.trim() : (rawCat || 'Other');
    if (rawCat === '__manual__' && !catVal) return say('Enter a category name.');
    const row = {name: $('#name').value.trim(), category: allCats().find(c => c.toLowerCase() === catVal.toLowerCase()) || catVal};
    if (cropper) return say('Apply the crop first.');
    if (!row.name || (!id && !photo)) return say('Add a photo and a name.');
    if (bgBusy) return say('Wait for background removal to finish.');
    btn.disabled = true;
    try {
      if (id) {
        const existing = items.find(i => i.id === id);
        await dbPut('items', {...existing, ...row});
      } else {
        const compressed = await compressImage(photo);
        await dbPut('items', {id: crypto.randomUUID(), ...row, blob: compressed, created_at: Date.now()});
      }
      $('#dlg').close();
      say(id ? 'Cloth updated' : 'Cloth added');
      await load();
    } catch (e) {
      console.error(e);
      say('Failed to save cloth.');
    } finally { btn.disabled = false; }
  },
  async del(id) {
    if (!confirm('Delete this cloth?')) return;
    try {
      await dbDelete('items', id);
      for (const o of outfits) {
        if (o.item_ids.includes(id)) {
          const nextIds = o.item_ids.filter(x => x !== id);
          if (nextIds.length) await dbPut('outfits', {...o, item_ids: nextIds});
          else await dbDelete('outfits', o.id);
        }
      }
      pick.delete(id);
      say('Cloth deleted');
      await load();
    } catch (e) {
      console.error(e);
      say('Could not delete cloth.');
    }
  },
  pick: (id, btn) => { pick.has(id) ? pick.delete(id) : pick.add(id); btn.classList.toggle('pick'); preview(); },
  onew: () => builder(),
  async save() {
    const rawOcat = $('#ocatsel').value;
    const ocatVal = rawOcat === '__manual__' ? $('#ocustom').value.trim() : (rawOcat || 'Other');
    if (rawOcat === '__manual__' && !ocatVal) return say('Enter an outfit category.');
    const row = {name: $('#oname').value.trim(), category: allOCats().find(c => c.toLowerCase() === ocatVal.toLowerCase()) || ocatVal, item_ids: [...pick]};
    if (!row.name || !pick.size) return say('Add items and a name.');
    try {
      const existing = editing ? outfits.find(o => o.id === editing) : null;
      await dbPut('outfits', {
        id: existing ? existing.id : crypto.randomUUID(),
        ...row,
        created_at: existing ? existing.created_at : Date.now()
      });
      $('#dlg').close(); pick.clear(); editing = null; say('Outfit saved'); await load();
    } catch (e) {
      console.error(e);
      say('Could not save outfit.');
    }
  },
  oedit: id => builder(outfits.find(o => o.id===id)),
  async odel(id) { if (confirm('Delete this outfit?')) { await dbDelete('outfits', id); if (editing===id) { editing = null; pick.clear(); } say('Outfit deleted'); await load(); } }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) actions[b.dataset.a](b.dataset.id, b); });
document.addEventListener('click', e => { if (!e.target.closest('#addBtn summary')) $('#addBtn').open = false; });
$('#dlg').addEventListener('close', stopCrop);
window.addEventListener('resize', trimRows);

load();
