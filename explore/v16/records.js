import {fetchReleases,ownerMode} from '../release-feed.js';
import { recordsAudio } from './records-audio.js';
import { playVenueSound, registerVenue } from './venues.js';

const $ = id => document.getElementById(id);
const room = $('records');
const viewport = $('r01-viewport');

const demo = { id: 'demo', title: 'A² Lab · 演示唱片' };
let tracks = [];
let lyricCues = [];
let selection = demo;
let mounted = demo;
let mechanics = { on: false, open: true, cue: 'parked', arm: .59, volume: .65, speed: 33, view: 'studio' };
let deck, loadingDeck;
let placedRecords = 0;
let collectionRequest;
let transportMode = 'mechanical';
let lastPhase = 'idle';
let reportedAudioError = false;
let spectrumFrame = 0;

const min = seconds => Number.isFinite(seconds)
  ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00';

async function refreshCollection() {
  collectionRequest?.abort();
  const request = new AbortController();
  collectionRequest = request;
  let next = [];
  let unavailable = false;
  try {
    next = (await fetchReleases('records', {signal:request.signal})).filter(entry => entry.audio);
  } catch {
    if (request.signal.aborted) return;
    unavailable = true;
  }
  if (request.signal.aborted) return;
  tracks = next;
  selection = validRecord(selection) ?? demo;
  mounted = validRecord(mounted);
  deck?.setRecord(mounted);
  const {track} = recordsAudio.snapshot();
  const approved = validRecord(track);
  if (track && (!approved || track.version !== approved.version)) {
    recordsAudio.clear();
    deck?.park(false);
  }
  $('records-status').textContent = unavailable ? '暂时无法读取唱片收藏。' : '';
  renderShelf();
  renderSelection();
  syncMechanics(mechanics);
}

function validRecord(record) {
  if (!record) return null;
  return record.id === demo.id ? demo : tracks.find(item => item.id === record.id) ?? null;
}

function renderShelf() {
  const container = $('record-covers');
  const buttons = [demo, ...tracks].map(track => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'r01-sleeve';
    button.dataset.record = track.id;
    button.setAttribute('aria-label', track.title);
    if (track.image) {
      const image = new Image();
      image.loading = 'lazy';
      image.alt = '';
      image.src = track.image;
      button.append(image);
    }
    const title = document.createElement('span');
    title.textContent = track.title;
    button.append(title);
    button.onclick = () => selectRecord(track);
    return button;
  });
  container.replaceChildren(...buttons);
  $('r01-count').textContent = `${tracks.length} 张${ownerMode ? '' : '公开'}唱片`;
}

function selectRecord(track) {
  selection = track;
  renderSelection();
  syncMechanics(mechanics);
}

function renderSelection() {
  for (const button of $('record-covers').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.record === selection.id));
  }
  $('records-player').hidden = selection === demo;
  $('record-title').textContent = selection === demo ? '' : selection.title;
  $('record-meta').textContent = [selection.artist, selection.album, selection.date].filter(Boolean).join(' · ');
  $('record-inspiration').textContent = selection.inspiration || '';
  lyricCues = (selection.timedLyrics || '').split(/\r?\n/).flatMap(line => {
    const matches=[...line.matchAll(/\[(\d{1,3}):(\d{2}(?:\.\d{1,3})?)\]/g)];
    const text=line.slice((matches.at(-1)?.index ?? 0)+(matches.at(-1)?.[0].length ?? 0)).trim();
    return matches.map(match=>({at:Number(match[1])*60+Number(match[2]),text}));
  }).sort((a,b)=>a.at-b.at);
  $('record-lyrics').textContent = [selection.lyrics, selection.timedLyrics].filter(Boolean).join('\n\n') || '暂无歌词。';
  $('record-prev').disabled = $('record-next').disabled = tracks.length < 2;
  syncPlayback();
}

function syncMechanics(state) {
  mechanics = state;
  $('r01-power').setAttribute('aria-pressed', String(state.on));
  $('r01-lid').setAttribute('aria-expanded', String(state.open));
  $('r01-lid').textContent = state.open ? '合上防尘盖' : '打开防尘盖';
  $('r01-cue').disabled = !state.open || (state.cue === 'raised' && (!mounted || state.arm > .04));
  $('r01-park').disabled = !state.open || state.cue === 'parked';
  $('r01-cue').textContent = state.cue === 'parked' ? '移入唱臂' : state.cue === 'down' ? '抬起唱针' : '放下唱针';
  $('r01-volume').value = state.volume;
  recordsAudio.setVolume(state.volume);
  $('r01-mount').disabled = !state.open;
  $('r01-mount').textContent = selection.id === mounted?.id ? '取下唱片' : mounted ? '更换唱片' : '放上唱片';
  for (const button of room.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === state.view));
  }
  const arm = {parked:'唱臂归位', raised:'唱针抬起', down:'唱针已落下'}[state.cue];
  const playback = recordsAudio.snapshot();
  const phase = playback.track && playback.track.id === mounted?.id ? playback.phase : 'idle';
  const suffix = {playing:' · 播放中', loading:' · 正在缓冲', paused:' · 已暂停', error:' · 音频不可用'}[phase] ?? '';
  const status = `${state.on ? '已通电' : '电源关闭'} · ${state.speed} RPM · ${arm} · ${mounted?.title ?? '未装唱片'}${suffix}`;
  if ($('r01-deck-status').textContent !== status) $('r01-deck-status').textContent = status;
  $('r01-deck-status').dataset.audioState = phase;
  $('r01-deck-status').dataset.cue = state.cue;
  $('r01-deck-status').dataset.mounted = mounted?.id ?? '';
}

function setMounted(record) {
  if (mounted?.id === record?.id) return;
  mounted = record;
  if (recordsAudio.snapshot().track?.id !== mounted?.id) recordsAudio.clear();
  deck?.setRecord(mounted);
  syncMechanics(mechanics);
}
function mountSelection() {
  if (!deck || !mechanics.open) return;
  playVenueSound('light');
  const record = mounted?.id === selection.id ? null : selection;
  setMounted(record);
  if (record && ++placedRecords % 5 === 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    viewport.querySelector('.r01-visitor').hidden = false;
  }
}
function handleMechanics(state, action) {
  syncMechanics(state);
  if (action) playVenueSound(action === 'arm-drop' ? 'light' : 'layout');
  if (!mounted?.audio || !action) return;
  const {track} = recordsAudio.snapshot();
  const matches = track?.id === mounted.id;
  if (action === 'arm-drop') {
    if (state.on) {
      transportMode = 'mechanical';
      void recordsAudio.play(mounted, state.progress);
    }
  } else if (action === 'arm-raise' && matches) {
    recordsAudio.pause();
  } else if (action === 'arm-seek' && matches) {
    recordsAudio.seek(state.progress);
  } else if (action === 'park' && matches) {
    recordsAudio.pause({reset: true});
  } else if (action === 'power') {
    if (!state.on && matches) recordsAudio.pause();
    else if (state.on && state.cue === 'down') {
      transportMode = 'mechanical';
      void recordsAudio.play(mounted, matches ? undefined : state.progress);
    }
  }
}

async function loadDeck() {
  if (deck || loadingDeck) return;
  $('r01-retry').hidden = true;
  $('r01-model-status').textContent = '正在加载唱片机…';
  loadingDeck = true;
  try {
    const { createRecordsModel } = await import('./records-model.js');
    deck = await createRecordsModel(viewport, handleMechanics, lost => {
      $('r01-model-status').textContent = lost ? '三维渲染暂时中断，正在恢复。' : '';
    });
    deck.setActive(room.open);
    deck.setRecord(mounted);
    deck.view('studio', true);
    const playback = recordsAudio.snapshot();
    if (playback.track?.id === mounted?.id && ['playing', 'loading'].includes(playback.phase)) {
      deck.engage(recordsAudio.progress() ?? 0);
    }
    syncPlayback(playback);
    $('r01-model-status').textContent = '';
    viewport.dataset.ready = 'true';
  } catch (error) {
    console.warn('Records model unavailable:', error);
    $('r01-model-status').textContent = '无法加载三维唱片机。请检查浏览器的 WebGL 支持。';
    $('r01-retry').hidden = false;
  } finally {
    loadingDeck = false;
  }
}

function openRoom() {
  renderShelf();
  renderSelection();
  syncMechanics(mechanics);
  deck?.setActive(true);
  void loadDeck();
  void refreshCollection();
}

$('r01-retry').onclick = loadDeck;
$('r01-power').onclick = () => deck?.setPower(!mechanics.on);
$('r01-lid').onclick = () => deck?.setLid(!mechanics.open);
$('r01-mount').onclick = mountSelection;
$('r01-cue').onclick = () => deck?.cue();
$('r01-park').onclick = () => deck?.park();
$('r01-volume').oninput = event => deck?.setVolume(Number(event.currentTarget.value));
viewport.addEventListener('r01-mount-request', mountSelection);
const visitor = viewport.querySelector('.r01-visitor');
visitor.addEventListener('animationend', () => { visitor.hidden = true; });
for (const button of room.querySelectorAll('[data-view]')) {
  button.onclick = () => deck?.view(button.dataset.view);
}
room.addEventListener('keydown', event => event.stopPropagation());
$('records-background').addEventListener('keydown', event => event.stopPropagation());
registerVenue('records', {
  dialog: room,
  trigger: $('records-toggle'),
  close: $('records-close'),
  opened: openRoom,
  closed() {
    deck?.setActive(false);
    collectionRequest?.abort();
    visitor.hidden = true;
    if (!recordsAudio.snapshot().background) recordsAudio.pause();
    clearSpectrum();
    syncPlayback();
  },
});

// Standard controls use the same deck and audio transport as the stylus.
function syncPlayback(playback = recordsAudio.snapshot()) {
  const { track, phase, playing, duration, currentTime, loop, background } = playback;
  const selected = track?.id === selection.id;
  const active = playing || phase === 'loading';
  $('record-play').textContent = selected && active ? '暂停' : '播放';
  $('record-loop').setAttribute('aria-pressed', String(loop));
  $('record-bg').setAttribute('aria-pressed', String(background));
  $('records-background').hidden = !background || room.open || !track;
  $('records-background-toggle').textContent = `${active ? '暂停' : '播放'} · ${track?.title ?? ''}`;
  const seek = $('record-seek');
  seek.disabled = !selected || duration <= 0;
  seek.max = selected ? duration : 0;
  seek.value = selected ? currentTime : 0;
  const lyric = selected ? lyricCues.findLast(cue=>cue.at<=currentTime)?.text : '';
  $('record-current-lyric').hidden = !lyric;
  if($('record-current-lyric').textContent !== (lyric || '')) $('record-current-lyric').textContent = lyric || '';
  $('record-clock').textContent = min(selected ? currentTime : 0);
  $('record-duration').textContent = min(selected ? duration : 0);
  deck?.setTransport(track ? { id:track.id, playing, progress:recordsAudio.progress } : undefined);
  syncMechanics(mechanics);
  if (phase === 'error' && !reportedAudioError) {
    $('records-status').textContent = '这张唱片的音频暂时不可用。';
    reportedAudioError = true;
  } else if (phase !== 'error' && reportedAudioError) {
    $('records-status').textContent = '';
    reportedAudioError = false;
  }
  if (!spectrumFrame && room.open && playing && selected && !document.hidden &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    spectrumFrame = requestAnimationFrame(drawSpectrum);
  } else if (spectrumFrame && (!selected || !playing)) clearSpectrum();
}

function drawSpectrum() {
  spectrumFrame = 0;
  const canvas = $('record-spectrum');
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  const playback = recordsAudio.snapshot();
  if (!room.open || !playback.playing || playback.track?.id !== selection.id || document.hidden ||
    matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const bins = recordsAudio.spectrum();
  if (!bins) return;
  context.fillStyle = '#cda7df';
  for (let i = 0; i < 30; i++) {
    const height = bins[i + 1] / 255 * canvas.height;
    context.fillRect(i * 8, canvas.height - height, 4, height);
  }
  spectrumFrame = requestAnimationFrame(drawSpectrum);
}
function clearSpectrum() {
  cancelAnimationFrame(spectrumFrame);
  spectrumFrame = 0;
  const canvas = $('record-spectrum');
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

function playFromControls(track) {
  if (!track?.audio) return;
  const playback = recordsAudio.snapshot();
  const sameTrack = playback.track?.id === track.id;
  const position = sameTrack && playback.phase !== 'ended' ? recordsAudio.progress() ?? 0 : 0;
  setMounted(track);
  deck?.engage(position);
  transportMode = 'controls';
  void recordsAudio.play(track, sameTrack && playback.phase !== 'ended' ? undefined : position);
}

function selectAdjacent(step, play, origin = selection) {
  if (tracks.length < 2) return;
  const index = tracks.findIndex(track => track.id === origin.id);
  selectRecord(tracks[(index + step + tracks.length) % tracks.length]);
  if (play) playFromControls(selection);
}
const isActive = ({playing, phase}) => playing || phase === 'loading';
$('record-prev').onclick = () => selectAdjacent(-1, isActive(recordsAudio.snapshot()));
$('record-next').onclick = () => selectAdjacent(1, isActive(recordsAudio.snapshot()));
$('record-play').onclick = () => {
  const playback = recordsAudio.snapshot();
  if (playback.track?.id === selection.id && isActive(playback)) recordsAudio.pause();
  else playFromControls(selection);
};
$('record-bg').onclick = () => recordsAudio.setBackground(!recordsAudio.snapshot().background);
$('record-loop').onclick = () => recordsAudio.setLoop(!recordsAudio.snapshot().loop);
$('record-seek').oninput = event => {
  const {track, duration} = recordsAudio.snapshot();
  if (track?.id === selection.id && duration > 0) recordsAudio.seek(Number(event.currentTarget.value) / duration);
};
$('records-background-toggle').onclick = () => {
  const playback = recordsAudio.snapshot();
  if (isActive(playback)) recordsAudio.pause();
  else playFromControls(playback.track);
};
$('records-background-stop').onclick = () => {
  recordsAudio.setBackground(false);
  recordsAudio.pause();
};
recordsAudio.subscribe(playback => {
  const ended = lastPhase !== 'ended' && playback.phase === 'ended';
  lastPhase = playback.phase;
  syncPlayback(playback);
  if (!ended) return;
  if (transportMode === 'controls' && tracks.length > 1 && (room.open || playback.background)) {
    selectAdjacent(1, true, playback.track);
  } else {
    deck?.park(false);
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearSpectrum();
  else {
    syncPlayback();
    if (room.open || recordsAudio.snapshot().background) void refreshCollection();
  }
});

room.addEventListener('a2-venue-reset-view', () => room.querySelector('[data-view="studio"]').click());

export function playRecordFromVenue(track) {
  const old = recordsAudio.snapshot();
  if (old.track?.id === track?.id && isActive(old)) return recordsAudio.pause();
  recordsAudio.setBackground(true);
  selectRecord(track);
  playFromControls(track);
}

room.addEventListener('a2-owner-collection-refresh', () => { if(room.open)void refreshCollection(); });
