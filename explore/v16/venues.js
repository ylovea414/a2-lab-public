// The room hash is shareable, while the previous Explore layout and camera stay mounted.


const venues = new Map();
let active;
let returnHash = '';
let sound;

const entry = new URLSearchParams(location.search);
const chapterRooms = ['records','lens','time-machine','playground'];
const previousPage = document.referrer ? new URL(document.referrer) : null;
const fromChapter = previousPage?.origin === location.origin && ['/', '/a2-lab-public/home', '/a2-lab-public/home/'].includes(previousPage.pathname);
const sourceRoom = fromChapter && entry.get('source') === 'home-curiosity' && chapterRooms.includes(entry.get('room'))
  ? entry.get('room') : history.state?.a2SourceRoom;
if (sourceRoom && sourceRoom !== history.state?.a2SourceRoom) {
  history.replaceState({...history.state,a2SourceRoom:sourceRoom}, '');
}

function restoreSource(room) {
  if (!room || room !== sourceRoom) return false;
  history.back();
  return true;
}

export function connectSourceExits() {
  function activeSpace() {
    if (document.fullscreenElement || document.querySelector('dialog[open], #detail:not([hidden]), #morph-bar:not([hidden])')) return;
    if (document.body.classList.contains('time-active')) return 'time-machine';
    if (document.body.classList.contains('playground-active')) return 'playground';
  }
  window.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented || !restoreSource(activeSpace())) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  document.addEventListener('click',event=>{
    if (!event.target.closest('#time-exit,#playground-toggle') || !restoreSource(activeSpace())) return;
    event.preventDefault();
    event.stopPropagation();
  },true);
}

export function connectVenueSound(engine) {
  sound = engine;
}
export function playVenueSound(kind = 'light') {
  sound?.play(kind);
}

function syncSound(button) {
  const source = document.getElementById('sound-toggle');
  const enabled = source.getAttribute('aria-pressed') === 'true';
  button.textContent = enabled ? '音效开' : '音效关';
  button.setAttribute('aria-pressed', String(enabled));
}
function addSoundControl(closeButton) {
  const source = document.getElementById('sound-toggle');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'venue-audio-toggle';
  button.setAttribute('aria-label', '装置音效');
  button.onclick = () => source.click();
  closeButton.before(button);
  syncSound(button);
  new MutationObserver(() => syncSound(button)).observe(source, {
    attributes: true, attributeFilter: ['aria-pressed'],
  });
}

function finish(venue, returning) {
  if (active !== venue) return;
  active = undefined;
  for (const drawer of venue.dialog.querySelectorAll('.immersive-drawer[open]')) {
    if (!drawer.hasAttribute('data-default-open')) drawer.open = false;
  }
  venue.closed?.();
  if (!returning || location.hash !== venue.hash) return;
  if (restoreSource(venue.hash.slice(1))) return;
  history.replaceState(history.state, '', location.pathname + location.search + returnHash);
  playVenueSound('layout');
  if (venue.trigger.getClientRects().length) venue.trigger.focus({preventScroll:true});
  else document.getElementById('nav-collections').focus({preventScroll:true});
}

function enter(venue, fromRoute = false) {
  if (venue === active || !document.getElementById('detail').hidden) return;
  const existing = document.querySelector('dialog[open]');
  if (existing && existing !== active?.dialog) return;
  if (active) {
    const previous = active;
    previous.dialog.close();
    finish(previous, false);
  } else {
    returnHash = fromRoute ? '' : location.hash;
  }
  if (location.hash !== venue.hash) history.replaceState(history.state, '', venue.hash);
  document.dispatchEvent(new Event('a2-venue-enter'));
  active = venue;
  venue.dialog.showModal();
  venue.closeButton.focus({preventScroll:true});
  venue.opened?.();
  playVenueSound('layout');
}

function reconcile() {
  const next = venues.get(location.hash);
  if (next) enter(next, true);
  else if (active) {
    const previous = active;
    previous.dialog.close();
    finish(previous, false);
  }
}
window.addEventListener('hashchange', reconcile);

export function registerVenue(name, {dialog, trigger, close, opened, closed}) {
  const hash = '#' + name;
  const venue = {hash, dialog, trigger, closeButton:close, opened, closed};
  venues.set(hash, venue);
  trigger.onclick = () => enter(venue);
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (!dialog.open) finish(venue, true);
  });
  addSoundControl(close);
  connectPanels(dialog);
  if (location.hash === hash) enter(venue, true);
  else if (!location.hash && new URLSearchParams(location.search).get('room')===name) {
    const url=new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(history.state,'',url);
    enter(venue,true);
  }
}

function connectPanels(room) {
  let outside;
  const drawer = () => [...room.querySelectorAll('.immersive-drawer[open]')].at(-1);
  room.addEventListener('pointerdown', event => {
    const panel = drawer();
    outside = event.isPrimary && event.button === 0 && panel && !panel.contains(event.target) &&
      !event.target.closest('button, summary, a, input, select, label, #lens-view, .collection-import-sheet')
      ? {panel, x:event.clientX, y:event.clientY, id:event.pointerId} : undefined;
  }, true);
  room.addEventListener('pointerup', event => {
    const start = outside;
    outside = undefined;
    if (start?.id !== event.pointerId || Math.hypot(event.clientX-start.x,event.clientY-start.y)>6 ||
        start.panel.contains(event.target) || event.target.closest('button, summary, a, input, select, label')) return;
    // Device handlers still receive the original gesture.
    start.panel.open = false;
  }, true);
  room.addEventListener('pointermove', event => {
    if (outside?.id===event.pointerId && Math.hypot(event.clientX-outside.x,event.clientY-outside.y)>6) outside=undefined;
  }, true);
  room.addEventListener('pointercancel', () => { outside=undefined; }, true);
  const dismissTop = event => {
    if (event.defaultPrevented || room.querySelector('#lens-view:not([hidden]), dialog[open]')) return;
    const panel = drawer();
    if (!panel) return;
    event.preventDefault();
    const front = [...panel.querySelectorAll('details[open]')].at(-1) ?? panel;
    front.open = false;
    front.querySelector('summary').focus();
    event.stopPropagation();
  };
  room.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismissTop(event);
  }, true);
  room.addEventListener('cancel', dismissTop);
}

