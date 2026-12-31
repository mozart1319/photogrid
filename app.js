(function(){
'use strict';

var MAX_PHOTOS = 9;
var MIN_PHOTOS = 2;
var MAX_FILE_BYTES = 25 * 1024 * 1024;
var MAX_PIXELS = 60000000;
var WORKING_MAX_EDGE = 1600;
var EXPORT_LONG_EDGE = 2048;

var ASPECTS = {
  square:    { w: 900,  h: 900,  label: 'Square' },
  portrait:  { w: 900,  h: 1260, label: 'Portrait' },
  landscape: { w: 1260, h: 900,  label: 'Landscape' }
};

function rect(x,y,w,h){ return { x:x, y:y, w:w, h:h }; }

function rowsLayout(rowCounts){
  var cells = [];
  var rows = rowCounts.length;
  rowCounts.forEach(function(count, r){
    for (var i = 0; i < count; i++){
      cells.push(rect(i / count, r / rows, 1 / count, 1 / rows));
    }
  });
  return cells;
}

function colsLayout(colCounts){
  var cells = [];
  var cols = colCounts.length;
  colCounts.forEach(function(count, c){
    for (var i = 0; i < count; i++){
      cells.push(rect(c / cols, i / count, 1 / cols, 1 / count));
    }
  });
  return cells;
}

function layout(name, cells){ return { name: name, cells: cells }; }

var LAYOUTS_BY_COUNT = {
  2: [
    layout('Side by side', rowsLayout([2])),
    layout('Stacked', rowsLayout([1,1]))
  ],
  3: [
    layout('Hero top + 2 below', rowsLayout([1,2])),
    layout('Three across', rowsLayout([3])),
    layout('Three stacked', rowsLayout([1,1,1]))
  ],
  4: [
    layout('2 by 2 grid', rowsLayout([2,2])),
    layout('Hero left + 3 right', colsLayout([1,3])),
    layout('Four across', rowsLayout([4]))
  ],
  5: [
    layout('Hero left + 4 right', colsLayout([1,2,2])),
    layout('Hero top + 2 + 2', rowsLayout([1,2,2])),
    layout('Five across', rowsLayout([5]))
  ],
  6: [
    layout('3 by 2 grid', rowsLayout([3,3])),
    layout('Hero top + 3 + 2', rowsLayout([1,3,2])),
    layout('Hero left + 5 right', colsLayout([1,2,3]))
  ],
  7: [
    layout('Rows of 3, 2, 2', rowsLayout([3,2,2])),
    layout('Hero left + 6 right', colsLayout([1,3,3])),
    layout('Seven across', rowsLayout([7]))
  ],
  8: [
    layout('4 by 2 grid', rowsLayout([4,4])),
    layout('Hero top + 4 + 3', rowsLayout([1,4,3])),
    layout('Hero left + 7 right', colsLayout([1,3,4]))
  ],
  9: [
    layout('3 by 3 grid', rowsLayout([3,3,3])),
    layout('Hero left + 8 right', colsLayout([1,3,3,2])),
    layout('Hero top + 4 + 4', rowsLayout([1,4,4]))
  ]
};

function getLayouts(count){
  var list = LAYOUTS_BY_COUNT[count];
  return list ? list.slice() : [];
}

function computeCrop(iw, ih, cellW, cellH, zoom){
  var z = Math.max(1, Number(zoom) || 1);
  var target = cellW / cellH;
  var imgAspect = iw / ih;
  var sw, sh;
  if (imgAspect > target){
    sh = ih / z;
    sw = sh * target;
  } else {
    sw = iw / z;
    sh = sw / target;
  }
  return { sx: (iw - sw) / 2, sy: (ih - sh) / 2, sw: sw, sh: sh };
}

function validateFileMeta(file){
  var name = String((file && file.name) || '');
  var type = String((file && file.type) || '').toLowerCase();
  var lower = name.toLowerCase();
  var ext = '';
  var dot = lower.lastIndexOf('.');
  if (dot >= 0) ext = lower.slice(dot + 1);
  if (ext === 'heic' || ext === 'heif' || type === 'image/heic' || type === 'image/heif'){
    return { ok: false, error: name + ': HEIC/HEIF photos are not supported. Convert it to JPG or PNG first.' };
  }
  var okExt = ['jpg','jpeg','png','webp'].indexOf(ext) >= 0;
  var okType = ['image/jpeg','image/png','image/webp'].indexOf(type) >= 0;
  if (!okExt && !okType){
    return { ok: false, error: name + ': only JPG, PNG and WebP photos are supported.' };
  }
  var size = Number(file && file.size) || 0;
  if (size > MAX_FILE_BYTES){
    return { ok: false, error: name + ': file is too large (25 MB max).' };
  }
  return { ok: true, error: '' };
}

window.PhotoGridLib = {
  MAX_PHOTOS: MAX_PHOTOS,
  MIN_PHOTOS: MIN_PHOTOS,
  ASPECTS: ASPECTS,
  LAYOUTS_BY_COUNT: LAYOUTS_BY_COUNT,
  getLayouts: getLayouts,
  computeCrop: computeCrop,
  validateFileMeta: validateFileMeta,
  rowsLayout: rowsLayout,
  colsLayout: colsLayout
};

function $(id){ return document.getElementById(id); }
var els = {
  photoFiles: $('photoFiles'),
  photoList: $('photoList'),
  layoutSelect: $('layoutSelect'),
  aspectSelect: $('aspectSelect'),
  spacingRange: $('spacingRange'),
  spacingVal: $('spacingVal'),
  borderRange: $('borderRange'),
  borderVal: $('borderVal'),
  bgColor: $('bgColor'),
  previewCanvas: $('previewCanvas'),
  downloadPngBtn: $('downloadPngBtn'),
  downloadJpgBtn: $('downloadJpgBtn'),
  clearBtn: $('clearBtn'),
  status: $('status')
};

var state = {
  photos: [],
  layoutName: '',
  aspect: 'square',
  spacing: 8,
  border: 0,
  bg: '#ffffff'
};

function setStatus(text){ els.status.textContent = text; }

function currentLayout(){
  var layouts = getLayouts(state.photos.length);
  for (var i = 0; i < layouts.length; i++){
    if (layouts[i].name === state.layoutName) return layouts[i];
  }
  return layouts[0] || null;
}

function rebuildLayoutOptions(){
  var layouts = getLayouts(state.photos.length);
  var current = currentLayout();
  els.layoutSelect.innerHTML = '';
  if (!layouts.length){
    var opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Add photos first';
    els.layoutSelect.appendChild(opt);
    els.layoutSelect.disabled = true;
    els.downloadPngBtn.disabled = true;
    els.downloadJpgBtn.disabled = true;
    return;
  }
  layouts.forEach(function(l){
    var o = document.createElement('option');
    o.value = l.name;
    o.textContent = l.name + ' (' + l.cells.length + ' photos)';
    els.layoutSelect.appendChild(o);
  });
  els.layoutSelect.disabled = false;
  els.layoutSelect.value = current.name;
  state.layoutName = current.name;
  var ready = state.photos.length >= MIN_PHOTOS;
  els.downloadPngBtn.disabled = !ready;
  els.downloadJpgBtn.disabled = !ready;
}

function drawCollage(ctx, W, H){
  var ref = ASPECTS[state.aspect] || ASPECTS.square;
  ctx.fillStyle = state.bg;
  ctx.fillRect(0, 0, W, H);
  var layoutObj = currentLayout();
  if (!layoutObj || !state.photos.length) return;
  var borderX = state.border * (W / ref.w);
  var borderY = state.border * (H / ref.h);
  var innerX = borderX, innerY = borderY;
  var innerW = Math.max(1, W - 2 * borderX);
  var innerH = Math.max(1, H - 2 * borderY);
  var gapX = state.spacing * (W / ref.w);
  var gapY = state.spacing * (H / ref.h);
  layoutObj.cells.forEach(function(cell, i){
    var photo = state.photos[i];
    if (!photo) return;
    var dx = innerX + cell.x * innerW + gapX / 2;
    var dy = innerY + cell.y * innerH + gapY / 2;
    var dw = Math.max(1, cell.w * innerW - gapX);
    var dh = Math.max(1, cell.h * innerH - gapY);
    var crop = computeCrop(photo.w, photo.h, dw, dh, photo.zoom);
    ctx.drawImage(photo.source, crop.sx, crop.sy, crop.sw, crop.sh, dx, dy, dw, dh);
  });
}

function redrawPreview(){
  var ref = ASPECTS[state.aspect] || ASPECTS.square;
  els.previewCanvas.width = ref.w;
  els.previewCanvas.height = ref.h;
  var ctx = els.previewCanvas.getContext('2d');
  drawCollage(ctx, ref.w, ref.h);
}

function drawThumb(canvas, photo){
  var ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  var crop = computeCrop(photo.w, photo.h, canvas.width, canvas.height, photo.zoom);
  ctx.drawImage(photo.source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
}

function renderPhotoList(){
  els.photoList.innerHTML = '';
  if (!state.photos.length){
    var empty = document.createElement('p');
    empty.className = 'hint empty-state';
    empty.textContent = 'No photos yet. Add at least 2 photos to make a collage.';
    els.photoList.appendChild(empty);
  }
  state.photos.forEach(function(photo, index){
    var row = document.createElement('div');
    row.className = 'photo-row';
    row.setAttribute('data-index', String(index));

    var thumb = document.createElement('canvas');
    thumb.width = 96; thumb.height = 72;
    thumb.className = 'photo-thumb';
    drawThumb(thumb, photo);
    row.appendChild(thumb);

    var name = document.createElement('span');
    name.className = 'photo-name';
    name.textContent = (index + 1) + '. ' + photo.name + ' (' + photo.w + '×' + photo.h + ')';
    row.appendChild(name);

    function btn(label, action, title){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = action;
      b.textContent = label;
      b.title = title;
      b.setAttribute('data-action', action);
      b.setAttribute('data-index', String(index));
      if (action === 'move-left' && index === 0) b.disabled = true;
      if (action === 'move-right' && index === state.photos.length - 1) b.disabled = true;
      return b;
    }
    row.appendChild(btn('←', 'move-left', 'Move photo earlier'));
    row.appendChild(btn('→', 'move-right', 'Move photo later'));

    var zoomLabel = document.createElement('label');
    zoomLabel.className = 'zoom-label';
    zoomLabel.appendChild(document.createTextNode('Zoom '));
    var zoom = document.createElement('input');
    zoom.type = 'range';
    zoom.className = 'cell-zoom';
    zoom.min = '100'; zoom.max = '300'; zoom.step = '5';
    zoom.value = String(Math.round((photo.zoom || 1) * 100));
    zoom.setAttribute('data-index', String(index));
    zoomLabel.appendChild(zoom);
    row.appendChild(zoomLabel);

    row.appendChild(btn('×', 'remove-photo', 'Remove photo'));
    els.photoList.appendChild(row);
  });
  els.clearBtn.disabled = !state.photos.length;
}

function refresh(){
  rebuildLayoutOptions();
  renderPhotoList();
  redrawPreview();
}

function downscaleIfNeeded(source, w, h){
  var maxEdge = Math.max(w, h);
  if (maxEdge <= WORKING_MAX_EDGE) return { source: source, w: w, h: h };
  var scale = WORKING_MAX_EDGE / maxEdge;
  var nw = Math.max(1, Math.round(w * scale));
  var nh = Math.max(1, Math.round(h * scale));
  var c = document.createElement('canvas');
  c.width = nw; c.height = nh;
  c.getContext('2d').drawImage(source, 0, 0, nw, nh);
  return { source: c, w: nw, h: nh };
}

async function loadPhotoFile(file){
  var meta = validateFileMeta(file);
  if (!meta.ok) throw new Error(meta.error);
  var source, w, h, objectUrl = null;
  if (typeof createImageBitmap === 'function'){
    var bitmap = await createImageBitmap(file);
    source = bitmap; w = bitmap.width; h = bitmap.height;
  } else {
    objectUrl = URL.createObjectURL(file);
    var img = new Image();
    await new Promise(function(resolve, reject){
      img.onload = resolve;
      img.onerror = function(){ reject(new Error(file.name + ': could not read this photo.')); };
      img.src = objectUrl;
    });
    source = img; w = img.naturalWidth; h = img.naturalHeight;
  }
  if (!w || !h) throw new Error(file.name + ': could not read this photo.');
  if (w * h > MAX_PIXELS) throw new Error(file.name + ': photo has too many pixels (60 megapixels max).');
  var scaled = downscaleIfNeeded(source, w, h);
  return {
    name: file.name,
    source: scaled.source,
    w: scaled.w,
    h: scaled.h,
    zoom: 1,
    objectUrl: objectUrl
  };
}

async function addFiles(fileList){
  var files = Array.prototype.slice.call(fileList || []);
  if (!files.length) return;
  var errors = [];
  var added = 0;
  for (var i = 0; i < files.length; i++){
    var file = files[i];
    if (state.photos.length >= MAX_PHOTOS){
      errors.push(file.name + ': at most 9 photos. Extra photos were not added.');
      continue;
    }
    try {
      var photo = await loadPhotoFile(file);
      state.photos.push(photo);
      added++;
    } catch (e) {
      errors.push(e.message || (file.name + ': could not be added.'));
    }
  }
  refresh();
  var parts = [];
  if (added) parts.push('Added ' + added + ' photo' + (added === 1 ? '' : 's') + '. Total: ' + state.photos.length + ' of 9.');
  if (errors.length) parts.push(errors.join(' '));
  if (!parts.length) parts.push('No photos were added.');
  if (state.photos.length < MIN_PHOTOS && added) parts.push('Add at least 2 photos to enable download.');
  setStatus(parts.join(' '));
}

function movePhoto(index, delta){
  var target = index + delta;
  if (index < 0 || target < 0 || index >= state.photos.length || target >= state.photos.length) return;
  var tmp = state.photos[index];
  state.photos[index] = state.photos[target];
  state.photos[target] = tmp;
  refresh();
  setStatus('Photo order updated. Total: ' + state.photos.length + ' of 9.');
}

function removePhoto(index){
  var removed = state.photos.splice(index, 1)[0];
  if (removed && removed.objectUrl) URL.revokeObjectURL(removed.objectUrl);
  refresh();
  setStatus('Removed ' + (removed ? removed.name : 'photo') + '. Total: ' + state.photos.length + ' of 9.');
}

function clearPhotos(){
  state.photos.forEach(function(p){ if (p.objectUrl) URL.revokeObjectURL(p.objectUrl); });
  state.photos = [];
  state.layoutName = '';
  refresh();
  setStatus('Cleared. Add 2 to 9 JPG, PNG or WebP photos to start.');
}

function exportCanvas(){
  var ref = ASPECTS[state.aspect] || ASPECTS.square;
  var scale = EXPORT_LONG_EDGE / Math.max(ref.w, ref.h);
  var W = Math.round(ref.w * scale);
  var H = Math.round(ref.h * scale);
  var c = document.createElement('canvas');
  c.width = W; c.height = H;
  drawCollage(c.getContext('2d'), W, H);
  return c;
}

function downloadCollage(kind){
  if (state.photos.length < MIN_PHOTOS){
    setStatus('Add at least 2 photos before downloading.');
    return;
  }
  var canvas = exportCanvas();
  var mime = kind === 'jpg' ? 'image/jpeg' : 'image/png';
  var filename = kind === 'jpg' ? 'collage.jpg' : 'collage.png';
  canvas.toBlob(function(blob){
    if (!blob){ setStatus('Export failed in this browser. Try PNG instead.'); return; }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    setStatus('Done: downloaded ' + filename + ' (' + canvas.width + '×' + canvas.height + ').');
  }, mime, 0.92);
}

els.photoFiles.addEventListener('change', function(){
  var files = Array.prototype.slice.call(els.photoFiles.files);
  els.photoFiles.value = '';
  addFiles(files);
});

els.photoList.addEventListener('click', function(e){
  var target = e.target;
  if (!target || target.tagName !== 'BUTTON') return;
  var index = Number(target.getAttribute('data-index'));
  var action = target.getAttribute('data-action');
  if (action === 'move-left') movePhoto(index, -1);
  else if (action === 'move-right') movePhoto(index, 1);
  else if (action === 'remove-photo') removePhoto(index);
});

els.photoList.addEventListener('input', function(e){
  var target = e.target;
  if (!target || !target.classList || !target.classList.contains('cell-zoom')) return;
  var index = Number(target.getAttribute('data-index'));
  var photo = state.photos[index];
  if (!photo) return;
  photo.zoom = Number(target.value) / 100;
  var row = target.closest('.photo-row');
  if (row){
    var thumb = row.querySelector('.photo-thumb');
    if (thumb) drawThumb(thumb, photo);
  }
  redrawPreview();
});

els.layoutSelect.addEventListener('change', function(){
  state.layoutName = els.layoutSelect.value;
  redrawPreview();
});

els.aspectSelect.addEventListener('change', function(){
  state.aspect = els.aspectSelect.value || 'square';
  redrawPreview();
});

els.spacingRange.addEventListener('input', function(){
  state.spacing = Number(els.spacingRange.value);
  els.spacingVal.textContent = els.spacingRange.value;
  redrawPreview();
});

els.borderRange.addEventListener('input', function(){
  state.border = Number(els.borderRange.value);
  els.borderVal.textContent = els.borderRange.value;
  redrawPreview();
});

els.bgColor.addEventListener('input', function(){
  state.bg = els.bgColor.value;
  redrawPreview();
});

els.downloadPngBtn.addEventListener('click', function(){ downloadCollage('png'); });
els.downloadJpgBtn.addEventListener('click', function(){ downloadCollage('jpg'); });
els.clearBtn.addEventListener('click', clearPhotos);

if ('serviceWorker' in navigator){
  window.addEventListener('load', function(){
    navigator.serviceWorker.register('./sw.js').catch(function(){});
  });
}

refresh();
})();
