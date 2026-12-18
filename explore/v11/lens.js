import { createPhotoSpace } from './space.js';
import {asset,fetchReleases} from '../release-feed.js';

const $ = id => document.getElementById(id);
const dialog = $('lens');
const editor = $('lens-edit');
const viewer = $('lens-view');
const image = $('lens-photo');
const stage = $('lens-stage');
const album = $('lens-album');
const fields = [
  ['title', '作品名称'], ['description', '作品描述', 'textarea'], ['date', '拍摄日期', 'date'],
  ['camera', '相机'], ['lens', '镜头'], ['aperture', '光圈（f 值）'], ['shutter', '快门（秒）'],
  ['iso', 'ISO'], ['focal', '焦距（mm）'], ['album', '相册'],
];
for (const [key, title, type] of fields) {
  const label = document.createElement('label');
  const input = document.createElement(type === 'textarea' || type === 'select' ? type : 'input');
  input.name = key; input.readOnly = true;
  if (input.tagName === 'INPUT') input.type = type || 'text';
  if (type === 'select') input.append(new Option('私人', 'private'), new Option('公开（本机标记）', 'public'));
  else if (type !== 'date') input.placeholder = '未填写';
  label.append(title, input);
  $('lens-fields').append(label);
}

let photos = [];
let filtered = [];
let current = 0;
let selected = null;
let mode = 'film';
let drag;
let suppressClick = false;
let version = 0;
let photoRequest;
let originalUrl;
const space = createPhotoSpace(stage, openPhoto);

function sorted() {
  photos.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
}

function render() {
  const hasPhotos = photos.length > 0;
  $('lens-empty').hidden = hasPhotos;
  $('lens-library').hidden = !hasPhotos;
  $('lens-position').textContent = filtered.length ? `${current + 1} / ${filtered.length}` : '没有符合筛选条件的照片';
  $('lens-prev').disabled = current <= 0;
  $('lens-next').disabled = current >= filtered.length - 1;
  renderFilm();
  const compact = mode === 'film' && !gallery.classList.contains('lens-expanded');
  film.hidden = !compact;
  stage.hidden = compact;
  if (!compact) { space.update(filtered, current, mode); space.resize(); }
  else if (filtered[current]) {
    const selectedTile = film.children[current];
    if (selectedTile.offsetLeft < film.scrollLeft || selectedTile.offsetLeft + selectedTile.offsetWidth > film.scrollLeft + film.clientWidth) {
      film.scrollLeft = selectedTile.offsetLeft - film.clientWidth / 2 + selectedTile.offsetWidth / 2;
    }
  }
}

function filter() {
  const keep = filtered[current]?.id;
  const from = $('lens-from').value;
  const to = $('lens-to').value;
  const collection = album.value;
  album.replaceChildren(new Option('全部', ''), ...[...new Set(photos.map(photo => photo.album).filter(Boolean))]
    .sort().map(name => new Option(name, name)));
  album.value = [...album.options].some(option => option.value === collection) ? collection : '';
  filtered = photos.filter(photo => (!album.value || photo.album === album.value) &&
    (!from || photo.date && photo.date >= from) && (!to || photo.date && photo.date <= to));
  current = Math.max(0, filtered.findIndex(photo => photo.id === keep));
  render();
}

function change(delta) {
  if (!filtered.length) return;
  current = Math.max(0, Math.min(filtered.length - 1, current + delta));
  render();
}

function clearOriginal() {
  version++;
  if (originalUrl) URL.revokeObjectURL(originalUrl);
  originalUrl = undefined;
  image.removeAttribute('src');
}

function zoom() {
  const scale = Number($('lens-zoom').value);
  const scroll = $('lens-photo-scroll');
  const ratio = (image.naturalWidth || 1) / (image.naturalHeight || 1);
  const fittedWidth = Math.min(scroll.clientWidth, scroll.clientHeight * ratio);
  image.style.width = `${fittedWidth * scale}px`;
  image.style.height = `${fittedWidth * scale / ratio}px`;
}
image.onload = zoom;
$('lens-zoom').oninput = zoom;
new ResizeObserver(zoom).observe($('lens-photo-scroll'));

function populate() {
  for (const [key] of fields) editor.elements[key].value = selected[key] || (key === 'visibility' ? 'private' : '');
  $('lens-caption').textContent = [selected.title, selected.date || '拍摄日期未知', selected.description].filter(Boolean).join(' · ');
  $('lens-export').disabled = !selected.download;
  image.alt = selected.title || '摄影作品';
}

async function openPhoto(id) {
  const photo = filtered.find(photo => photo.id === id);
  if (!photo || stage.inert) return;
  if (viewer.hidden) photoTrigger = document.activeElement;
  clearOriginal();
  const expected = version;
  selected = photo;
  current = filtered.indexOf(photo);
  for (const sibling of dialog.children) if (sibling !== viewer) sibling.inert = true;
  viewer.hidden = false;
  $('lens-zoom').value = 1;
  $('lens-edit-status').textContent = '';
  populate();
  $('lens-back').focus();
  try {
    const file = await asset(photo.image);
    if (expected !== version) return;

    originalUrl = URL.createObjectURL(file);
    image.src = originalUrl;
  } catch {
    if (expected === version) $('lens-caption').textContent += ' · 原图无法读取';
  }
}

function closePhoto() {
  clearOriginal();
  viewer.hidden = true;
  for (const sibling of dialog.children) sibling.inert = false;
  selected = null;
  editor.hidden = true;
  $('lens-details').setAttribute('aria-expanded', 'false');
  render();
  if (photoTrigger?.getClientRects().length) photoTrigger.focus({preventScroll:true});
  else if (dialog.open) gallery.closest('details').querySelector('summary').focus({preventScroll:true});
}

function nextPhoto(delta) {
  if (!filtered.length) return;
  const index = Math.max(0, filtered.findIndex(photo => photo.id === selected?.id));
  void openPhoto(filtered[(index + delta + filtered.length) % filtered.length].id);
}

$('lens-toggle').addEventListener('keydown', event => {
  if (event.code === 'Space') event.stopPropagation();
});
dialog.addEventListener('a2-venue-open', () => {
  space.resize();
  void refreshPhotos();
});
dialog.addEventListener('close', closePhoto);
dialog.addEventListener('cancel', event => {
  if (!viewer.hidden) {
    event.preventDefault();
    closePhoto();
  }
});
dialog.addEventListener('keydown', event => {
  event.stopPropagation();
  if (event.target.closest('#buncam, input, textarea, select')) return;
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const delta = event.key === 'ArrowLeft' ? -1 : 1;
  if (viewer.hidden) change(delta);
  else nextPhoto(delta);
});

const film = $('lens-filmstrip');
const gallery = $('lens-gallery');
let filmPhotos;
let photoTrigger;
function renderFilm() {
  if (filmPhotos !== filtered) {
    filmPhotos = filtered;
    film.replaceChildren(...filtered.map(photo => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.photo = photo.id;
      button.setAttribute('aria-label', photo.title);
      const preview = new Image();
      preview.src = photo.thumbnail;
      preview.loading = 'lazy';
      preview.alt = '';
      button.append(preview);
      button.onclick = () => openPhoto(photo.id);
      return button;
    }));
  }
  for (const button of film.children) button.setAttribute('aria-current', String(button.dataset.photo === filtered[current]?.id));
}
$('lens-expand').onclick = event => {
  const expanded = gallery.classList.toggle('lens-expanded');
  event.currentTarget.setAttribute('aria-pressed', String(expanded));
  event.currentTarget.textContent = expanded ? '收起完整档案' : '完整档案';
  render();
  space.resize();
};
viewer.addEventListener('click', event => {
  if (event.target === viewer || event.target === $('lens-photo-scroll')) closePhoto();
});
$('lens-layouts').onclick = event => {
  const button = event.target.closest('[data-mode]');
  if (!button) return;
  mode = button.dataset.mode;
  $('lens-layouts').querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  render();
};
for (const input of [album, $('lens-from'), $('lens-to')]) input.onchange = filter;
$('lens-clear').onclick = () => { album.value = $('lens-from').value = $('lens-to').value = ''; filter(); };
$('lens-prev').onclick = () => change(mode === 'gallery' ? -9 : -1);
$('lens-next').onclick = () => change(mode === 'gallery' ? 9 : 1);
$('lens-back').onclick = closePhoto;
$('lens-view-prev').onclick = () => nextPhoto(-1);
$('lens-view-next').onclick = () => nextPhoto(1);
$('lens-details').onclick = () => {
  editor.hidden = !editor.hidden;
  $('lens-details').setAttribute('aria-expanded', String(!editor.hidden));
  if (!editor.hidden) editor.elements.title.focus();
};

$('lens-export').onclick = async () => {
  if (!selected?.download || !originalUrl) return;
  const requested = selected;
  if (!await refreshPhotos()) return;
  if (selected?.id !== requested.id || selected.version !== requested.version || !selected.download || !originalUrl) return;
  const link=document.createElement('a');
  link.href=originalUrl; link.download='lens-'+selected.id+'.png'; link.click();
};

stage.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  suppressClick = false;
  drag = { id: event.pointerId, start: event.clientX, delta: 0 };
});
stage.addEventListener('pointermove', event => {
  if (event.pointerId !== drag?.id) return;
  drag.delta = event.clientX - drag.start;
  if (!suppressClick && Math.abs(drag.delta) > 9) {
    suppressClick = true;
    stage.setPointerCapture(event.pointerId);
  }
  if (suppressClick) space.update(filtered, current, mode, drag.delta);
});
stage.addEventListener('pointerup', event => {
  if (event.pointerId !== drag?.id) return;
  if (Math.abs(drag.delta) > 35) {
    change(-Math.sign(drag.delta) * (mode === 'gallery' ? 9 : Math.max(1, Math.round(Math.abs(drag.delta) / 138))));
  } else render();
  drag = null;
});
for (const type of ['pointercancel', 'pointerleave']) stage.addEventListener(type, () => { drag = null; render(); });
stage.addEventListener('click', event => {
  if (suppressClick && event.detail) {
    event.stopPropagation();
    suppressClick = false;
  }
}, true);

async function refreshPhotos() {
  photoRequest?.abort();
  const request = new AbortController();
  photoRequest = request;
  stage.inert = true;
  let approved = [], unavailable = false;
  try {
    approved = (await fetchReleases('lens', {signal:request.signal}))
      .filter(item => item.image)
      .map(item => ({...item, focal:item.focalLength,
        thumbnail:(item.thumbnail || item.image) + '?v=' + encodeURIComponent(item.version ?? 0)}));
  } catch {
    unavailable = true;
  }
  if (request.signal.aborted || !dialog.open) return;
  photos = approved;
  sorted();
  if (selected) {
    const fresh = photos.find(photo => photo.id === selected.id);
    if (!fresh || fresh.version !== selected.version) closePhoto();
    else { selected = fresh; populate(); }
  }
  stage.inert = false;
  filter();
  $('lens-status').textContent = unavailable ? '无法读取公开摄影档案。' : '';
  return !unavailable;
}
dialog.addEventListener('close', () => photoRequest?.abort());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dialog.open) void refreshPhotos();
});
if (dialog.open) dialog.dispatchEvent(new Event('a2-venue-open'));
