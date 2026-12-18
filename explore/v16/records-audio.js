// One transport for Records and other Explore rooms. This module owns the
// HTMLMediaElement; consumers never create an additional player.
const audio = new Audio();
audio.preload = 'metadata';
audio.volume = .65;

let track;
let graph;
let volume = .65;
let background = true;
let phase = 'idle';
let pendingPosition;
let revision = 0;
const listeners = new Set();
const isPlaying = () => phase === 'playing' && !audio.paused && !audio.ended && !audio.seeking;

function snapshot() {
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  return {track, phase, playing:isPlaying(), duration, currentTime, loop:audio.loop, background};
}
function notify() {
  for (const listener of listeners) listener(snapshot());
}
function progress() {
  if (pendingPosition !== undefined) return pendingPosition;
  return audio.duration > 0 && Number.isFinite(audio.duration)
    ? Math.min(1, audio.currentTime / audio.duration) : null;
}
function applyPosition() {
  if (pendingPosition === undefined || !(audio.duration > 0 && Number.isFinite(audio.duration))) return;
  // Seeking exactly to duration would end the track before playback can start.
  audio.currentTime = Math.min(audio.duration * pendingPosition, Math.max(0, audio.duration - .02));
  pendingPosition = undefined;
}
function seek(fraction) {
  if (!track || !Number.isFinite(fraction)) return;
  pendingPosition = Math.max(0, Math.min(1, fraction));
  applyPosition();
  notify();
}
function connect() {
  if (graph || !window.AudioContext) return;
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  const gain = context.createGain();
  analyser.fftSize = 256;
  gain.gain.value = volume;
  context.createMediaElementSource(audio).connect(analyser);
  analyser.connect(gain);
  gain.connect(context.destination);
  graph = {context, analyser, gain, bins:new Uint8Array(analyser.frequencyBinCount)};
  audio.volume = 1;
}
async function play(next, offset) {
  if (!next?.audio) return;
  const request = ++revision;
  if (track?.id !== next.id || track.version !== next.version || phase === 'error') {
    audio.pause();
    pendingPosition = undefined;
    track = next;
    audio.src = next.audio;
  }
  if (offset !== undefined) seek(offset);
  else if (audio.ended) seek(0);
  phase = isPlaying() ? 'playing' : 'loading';
  notify();
  try {
    connect();
    const resume = graph?.context.state === 'suspended' ? graph.context.resume() : undefined;
    const start = audio.play();
    await Promise.all([resume, start]);
    if (request !== revision) return;
    if (!audio.paused && !audio.seeking && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) phase = 'playing';
  } catch {
    if (request !== revision) return;
    phase = 'error';
    audio.pause();
  }
  notify();
}
function pause({ reset = false } = {}) {
  revision++;
  audio.pause();
  if (track && phase !== 'error') phase = 'paused';
  if (reset) seek(0);
  else notify();
}
function clear() {
  revision++;
  track = undefined;
  phase = 'idle';
  pendingPosition = undefined;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  notify();
}

const setPhase = value => {
  if (!track) return;
  phase = value;
  notify();
};
audio.addEventListener('playing', () => {
  if (!audio.paused) setPhase('playing');
});
audio.addEventListener('waiting', () => {
  if (!audio.paused) setPhase('loading');
});
audio.addEventListener('seeking', () => {
  if (!audio.paused) setPhase('loading');
});
audio.addEventListener('seeked', () => {
  if (!audio.paused && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) setPhase('playing');
  else notify();
});
audio.addEventListener('pause', () => {
  if (audio.paused && !['ended', 'error'].includes(phase)) setPhase(audio.ended ? 'ended' : 'paused');
});
audio.addEventListener('ended', () => setPhase('ended'));
audio.addEventListener('error', () => {
  if (audio.error) setPhase('error');
});
audio.addEventListener('loadedmetadata', () => { applyPosition(); notify(); });
for (const event of ['durationchange', 'timeupdate', 'emptied']) audio.addEventListener(event, notify);

export const recordsAudio = {
  snapshot, progress, play, pause, clear, seek,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  setBackground(value) { background = value; notify(); },
  setLoop(value) { audio.loop = value; notify(); },
  setVolume(value) {
    volume = value;
    if (graph) graph.gain.gain.value = volume;
    else audio.volume = volume;
  },
  spectrum() {
    if (!graph) return null;
    graph.analyser.getByteFrequencyData(graph.bins);
    return graph.bins;
  },
};
