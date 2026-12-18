import { statuses } from '../catalog.js';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderMedia(figure, item) {
  const asset = element(item.type === 'video' ? 'video' : 'img');
  asset.src = item.src;
  if (item.type === 'video') {
    asset.controls = true;
    asset.playsInline = true;
    asset.preload = 'metadata';
    if (item.poster) asset.poster = item.poster;
    if (item.captions) {
      const track = element('track');
      Object.assign(track, { kind: 'captions', src: item.captions, srclang: 'zh', label: '中文', default: true });
      asset.append(track);
    }
  } else {
    asset.alt = item.alt || item.label;
  }
  figure.replaceChildren(asset, element('figcaption', item.caption || item.label));
}

export function renderPreview(container, project) {
  container.replaceChildren(element('strong', project.name), element('br'),
    element('small', '点击浏览 · 长按聚焦场'));
  const first = project.gallery?.[0];
  const src = first?.type === 'video' ? first.poster : first?.src;
  if (src) {
    const img = element('img');
    img.src = src;
    img.alt = first.alt || first.label;
    container.append(img);
  }
}

export function renderArchive(container, project, enterMorph) {
  const title = element('h1', project.name);
  title.id = 'detail-title';
  container.replaceChildren(element('small', statuses[project.status]), title,
    element('p', project.overview || '项目简介待补充。', 'archive-lead'));

  if (project.gallery?.length) {
    const figure = element('figure');
    const choose = index => {
      figure.querySelector('video')?.pause();
      renderMedia(figure, project.gallery[index]);
      choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    };
    const choices = project.gallery.map((item, i) => {
      const button = element('button', item.label);
      button.onclick = () => choose(i);
      return button;
    });
    choose(0);
    container.append(figure);
    if (choices.length > 1) {
      const nav = element('div', '', 'archive-actions');
      nav.setAttribute('role', 'group');
      nav.setAttribute('aria-label', '作品媒体');
      nav.append(...choices);
      container.append(nav);
    }
  }

  const actions = element('div', '', 'archive-actions');
  if (project.play?.url) {
    const link = element('a', project.play.label);
    link.href = project.play.url;
    link.target = '_blank';
    link.rel = 'noopener';
    actions.append(link);
  }
  if (project.morph) {
    const button = element('button', 'Morph / 形态 ↗');
    button.onclick = enterMorph;
    actions.append(button);
  }
  if (actions.children.length) container.append(actions);

  const reading = element('div', '', 'archive-reading');
  const sections = [
    ['创作动机', project.origin],
    ['版本演变', project.evolution],
    ['技术实现', project.engineering],
    ['创作日志', project.journal],
    ['体验说明', project.play?.notes],
    ['待补资料', project.pending],
  ];
  for (const [label, body] of sections) {
    if (!body?.length) continue;
    const section = element('details');
    section.append(element('summary', label));
    if (typeof body === 'string') section.append(element('p', body));
    else {
      const list = element('ul');
      for (const entry of body) {
        const item = element('li', typeof entry === 'string' ? entry : entry.text);
        if (entry.title) {
          item.prepend(element('strong', [entry.date, entry.title].filter(Boolean).join(' · ')), element('br'));
        }
        list.append(item);
      }
      section.append(list);
    }
    reading.append(section);
  }
  container.append(reading);
}
