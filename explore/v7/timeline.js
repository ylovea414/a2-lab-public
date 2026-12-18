const DAY = 86400000;
const format = day => new Date(day * DAY).toISOString().slice(0, 10);
const parse = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const day = Date.parse(value + 'T00:00:00Z') / DAY;
  return Number.isInteger(day) && format(day) === value ? day : null;
};

export function setupTimeline({ projects, history, objects, getLayout, restoreLayout, canToggle, clearPreview }) {
  const panel = document.querySelector('#time-machine');
  const toggle = document.querySelector('#time-toggle');
  const slider = document.querySelector('#time-range');
  const play = document.querySelector('#time-play');
  const date = document.querySelector('#time-date');
  const eventLabel = document.querySelector('#time-event');
  const note = document.querySelector('#time-note');
  const indexButtons = new Map([...document.querySelectorAll('#work-list button')].map((button,i)=>[projects.filter(Boolean)[i]?.slot,button]));
  const present = parse(new Intl.DateTimeFormat('sv-SE').format(new Date()));
  const start = Math.min(present,...history.map(event=>parse(event.date)).filter(day=>day!==null));
  const today = Math.max(start, parse(new Intl.DateTimeFormat('sv-SE').format(new Date())));
  const events = history.flatMap(event=>{const day=parse(event.date);return day===null||day>today?[]:[{day,text:event.title,source:event.description}];});
  const firstEvidence = projects.map(project => {
    const timeline = project.timeline;
    const releasedDates=history.filter(event=>event.projectId===project.id).map(event=>parse(event.date)).filter(day=>day!==null&&day<=today);
    const entries = [
      { date: timeline?.startedAt, title: '诞生', source: timeline?.source },
      { date: timeline?.releasedAt, title: '发布', source: timeline?.source },
      ...(project.evolution ?? []).filter(entry =>
        !(entry.date === timeline?.startedAt && entry.title === '创作起点')),
    ];
    const dated = entries.flatMap(entry => {
      const day = parse(entry.date);
      if (day === null || !entry.source || day < start || day > today) return [];
      events.push({ day, text: `${project.name} · ${entry.title}`, source: entry.source });
      return [day];
    });
    return dated.length ? Math.min(...dated,...releasedDates) : releasedDates.length ? Math.min(...releasedDates) : Infinity;
  });
  events.sort((a, b) => a.day - b.day);
  const stops = [...new Set(events.map(event => event.day))];
  const unknownDates = projects.filter((_, i) => firstEvidence[i] === Infinity).map(project => project.name);
  const versionOnly = projects.filter((project, i) =>
    firstEvidence[i] !== Infinity && parse(project.timeline?.startedAt) === null).map(project => project.name);
  const historyNote = [
    !events.length ? '暂无已发布创作记录。' : '',
    unknownDates.length ? `未知日期 · ${unknownDates.join('、')}。` : '',
    versionOnly.length ? `${versionOnly.join('、')}按最早可核查记录点亮，诞生日期未知。` : '',
  ].filter(Boolean).join(' ');
  let active = false;
  let playing = false;
  let savedLayout;
  let current = start;
  let position = start;
  let lastFrame = 0;
  let dwellUntil = 0;
  let lastEventText = '';

  slider.min = start;
  slider.max = today;
  document.querySelector('#time-start').textContent = format(start);
  document.querySelector('#time-end').textContent = '今天';

  function canOpen(index) {
    return !active || current === today || firstEvidence[index] <= current;
  }

  function updateAccess() {
    projects.forEach((_, index) => {
      const element = objects[index].element;
      const available = canOpen(index);
      element.classList.toggle('time-dim', !available);
      element.tabIndex = available ? 0 : -1;
      if (available) element.removeAttribute('aria-disabled');
      else element.setAttribute('aria-disabled', 'true');
      if (indexButtons.has(index)) indexButtons.get(index).disabled = !available;
    });
  }

  function show(day) {
    current = day;
    slider.value = day;
    slider.setAttribute('aria-valuetext', format(day));
    date.textContent = day === today ? `${format(day)} · 今天` : format(day);
    // Keep the last recorded milestone visible on dates without an event.
    const latest = events.findLast(event => event.day <= day)?.day;
    const matches = events.filter(event => event.day === latest);
    const text = matches.map(event => `${event.text}（${event.source}）`).join(' / ');
    const nextText = text && latest < day ? `${format(latest)} · 最近记录 · ${text}` : text;
    if (nextText !== lastEventText) {
      eventLabel.textContent = nextText;
      lastEventText = nextText;
    }
    note.textContent = day === today
      ? '今天展示全部现有作品，历史日期仍以档案为准。'
      : historyNote;
    updateAccess();
  }

  function pause() {
    playing = false;
    play.textContent = '播放';
    lastFrame = 0;
    dwellUntil = 0;
  }

  function exit() {
    if (!active || !canToggle()) return;
    pause();
    clearPreview();
    active = false;
    document.body.classList.remove('time-active');
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    updateAccess();
    if (getLayout() !== savedLayout) restoreLayout(savedLayout);
    toggle.focus({ preventScroll: true });
  }

  toggle.onclick = () => {
    if (!canToggle()) return;
    if (active) return exit();
    active = true;
    document.body.classList.add('time-active');
    savedLayout = getLayout();
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    position = start;
    show(start);
    slider.focus({ preventScroll: true });
  };
  document.querySelector('#time-exit').onclick = exit;
  document.querySelector('#time-now').onclick = () => {
    pause();
    clearPreview();
    position = today;
    show(today);
  };
  slider.oninput = () => {
    pause();
    clearPreview();
    position = slider.valueAsNumber;
    show(position);
  };
  play.onclick = () => {
    if (playing) return pause();
    if (current === today) {
      position = start;
      show(start);
    }
    playing = true;
    play.textContent = '暂停';
  };
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active && canToggle() && !event.target.closest('dialog')) exit();
  }, true);

  function update(now) {
    if (!playing) return;
    const elapsed = lastFrame ? Math.min(now - lastFrame, 80) : 0;
    lastFrame = now;
    if (now < dwellUntil) return;
    const next = Math.min(today, position + elapsed * Math.max(1, today - start) / 14000);
    const milestone = stops.find(day => day > position && day <= next);
    position = milestone ?? next;
    if (milestone !== undefined) dwellUntil = now + 1100;
    if (Math.floor(position) !== current) show(Math.floor(position));
    if (position >= today) pause();
  }

  return { canOpen, pause, update, inspect: () => ({ active, playing, day: format(current), available: projects.filter((_, i) => canOpen(i)).map(project => project.id) }) };
}
