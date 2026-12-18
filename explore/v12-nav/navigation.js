const menu = document.querySelector('.tier-menu');
const tabs = [...menu.querySelectorAll('[role="tab"]')];
const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let selected = 0;
let animation;

function select(index, focus = false) {
  if (tabs[index].disabled) return;
  if (focus) tabs[index].focus();
  if (index === selected) return;
  animation?.cancel();
  const outgoing = panels[selected];
  const incoming = panels[index];
  selected = index;
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
  panels.forEach(panel => { panel.hidden = panel !== outgoing && panel !== incoming; });
  outgoing.inert = true;
  incoming.inert = false;
  if (reducedMotion.matches) {
    outgoing.hidden = true;
    return;
  }
  const fade = outgoing.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 95 });
  fade.onfinish = () => { if (panels[selected] !== outgoing) outgoing.hidden = true; };
  animation = incoming.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
}

function updateAvailability() {
  const classes = document.body.classList;
  const locked = classes.contains('playground-active') ? 1 :
    classes.contains('cemetery-active') || classes.contains('time-active') ? 2 : -1;
  if (locked !== -1 && selected !== locked) {
    tabs[locked].disabled = false;
    select(locked);
  }
  tabs.forEach((tab, i) => { tab.disabled = locked !== -1 && i !== locked; });
  const experiments = document.querySelector('#playground-toggle');
  if (!classes.contains('playground-active') && experiments.textContent.trim() !== 'Experiments') {
    experiments.textContent = 'Experiments';
  }
}

tabs.forEach((tab, index) => {
  tab.onclick = () => select(index);
  tab.addEventListener('keydown', event => {
    if (event.code === 'Space') event.stopPropagation();
    const enabled = tabs.filter(item => !item.disabled);
    const current = enabled.indexOf(tab);
    const keys = { ArrowLeft: (current + enabled.length - 1) % enabled.length,
      ArrowRight: (current + 1) % enabled.length, Home: 0, End: enabled.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    select(tabs.indexOf(enabled[keys[event.key]]), true);
  });
});
new MutationObserver(updateAvailability).observe(document.body, { attributes: true, attributeFilter: ['class'] });
updateAvailability();
