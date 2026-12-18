import {released} from '../content.js';
const fields = {
  kind: '分类', date: '打印日期', material: '耗材类型', color: '耗材颜色',
  duration: '打印时长', amount: '耗材用量', cost: '成本',
  author: '模型原作者', source: '模型来源', notes: '打印心得',
};
const node = (tag, value = '') => Object.assign(document.createElement(tag), { textContent: value });

export async function setupCollection($) {
  const shelf = $('maker-shelf');
  const status = $('maker-library-status');
  const exhibit = $('maker-exhibit');
  let prints = [];
  let active;
  let index = 0;
  let urls = [];
  let exhibitUrl;

  function drawShelf() {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    shelf.replaceChildren(...prints.map(print => {
      const button = node('button');
      button.type = 'button';
      button.className = 'maker-shelf-item';
      const img = node('img');
      img.alt = '';
      img.loading = 'lazy';
      const url = print.image;
      urls.push(url);
      img.src = url;
      button.append(img, node('span', print.title), node('small', print.kind));
      button.onclick = () => {
        active = print;
        index = 0;
        showExhibit();
      };
      return button;
    }));
    $('maker-empty').hidden = prints.length !== 0;
  }

  function showExhibit() {
    if (!active) return;
    if (exhibitUrl) URL.revokeObjectURL(exhibitUrl);
    exhibitUrl = active.image;
    const image = $('maker-exhibit-image');
    image.src = exhibitUrl;
    image.alt = active.title;
    $('maker-exhibit-title').textContent = active.title;
    $('maker-exhibit-counter').textContent = `${index + 1} / ${active.photos.length} · 成品照片`;
    $('maker-photo-prev').disabled = index === 0;
    $('maker-photo-next').disabled = index === active.photos.length - 1;
    $('maker-exhibit-fields').replaceChildren(...Object.entries(fields).flatMap(([key, label]) => {
      const description = node('dd', active[key] || '—');
      if (key === 'source' && /^https?:\/\//i.test(active.source)) {
        const link = node('a', '打开模型来源 ↗');
        link.href = active.source; link.target = '_blank'; link.rel = 'noopener noreferrer';
        description.replaceChildren(link);
      }
      return [node('dt', label), description];
    }));
    if (exhibit.hidden) {
      exhibit.hidden = false;
      shelf.hidden = true;
      $('maker-exhibit-close').focus();
    }
  }

  $('maker-exhibit-close').onclick = () => {
    exhibit.hidden = true;
    shelf.hidden = false;
    if (exhibitUrl) URL.revokeObjectURL(exhibitUrl);
    exhibitUrl = undefined;
    $('maker-exhibit-image').removeAttribute('src');
    const button = shelf.children[prints.indexOf(active)];
    active = undefined;
    button?.focus();
  };
  $('maker-photo-prev').onclick = () => { index--; showExhibit(); };
  $('maker-photo-next').onclick = () => { index++; showExhibit(); };
  try {
    prints = released('prints').map(item=>({...item,photos:[item.image]}));
    drawShelf();
  } catch {
    status.textContent = '无法读取公开成品。';
  }
}
