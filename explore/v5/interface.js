export function setupInterface({ works, canBrowse, selectWork }) {
  const index = document.querySelector('#work-index');
  const about = document.querySelector('#about');
  const list = document.querySelector('#work-list');

  for (const panel of [index, about]) {
    panel.addEventListener('keydown', event => event.stopPropagation());
    panel.querySelector('[data-close]').onclick = () => panel.close();
    panel.addEventListener('click', event => {
      if (event.target !== panel) return;
      const bounds = panel.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) panel.close();
    });
  }

  document.querySelector('#about-toggle').onclick = () => about.showModal();
  document.querySelector('#index-toggle').onclick = () => {
    if (canBrowse()) index.showModal();
  };

  works.forEach(({ name, symbol }, position) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    const mark = document.createElement('span');
    mark.className = 'work-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = symbol;
    const label = document.createElement('span');
    label.textContent = name;
    const arrow = document.createElement('span');
    arrow.className = 'work-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    button.append(mark, label, arrow);
    button.onclick = () => {
      if (!canBrowse()) return;
      index.close();
      selectWork(position);
    };
    item.append(button);
    list.append(item);
  });
}
