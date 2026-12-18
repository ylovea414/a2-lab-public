import {catalogueStatus, projects} from './catalog.js';

export function connectRoutes({portfolio, experience, selectWork}) {
  const params = new URLSearchParams(location.search);
  const project = projects.find(item => item.id === params.get('project'));
  const requestedVenue = params.get('venue');
  const view = params.get('view') ?? 'archive';
  const maker = document.querySelector('#maker');
  const makerToggle = document.querySelector('#maker-toggle');
  const isMakerVenue = requestedVenue === 'maker-studio' &&
    (!params.has('project') || params.get('project') === 'a2-maker');

  function share(url, panel) {
    history.replaceState(history.state, '', url);

    function clear() {
      if (location.href === url.href) history.replaceState(history.state, '', '/a2-lab-public/explore/');
    }
    if (panel === maker) {
      maker.addEventListener('close', clear, {once: true});
    } else {
      const observer = new MutationObserver(() => {
        if (!panel.hidden) return;
        observer.disconnect();
        clear();
      });
      observer.observe(panel, {attributes: true, attributeFilter: ['hidden']});
    }
  }

  function appendLink(container, work, mode) {
    const link = document.createElement('a');
    link.href = work.href;
    link.textContent = '原创展示 ↗';
    const actions = container.querySelector('.archive-actions') ?? container;
    actions.append(link);
    const url = new URL('/a2-lab-public/explore/', location.href);
    url.searchParams.set('project', work.id);
    url.searchParams.set('view', mode);
    share(url, document.querySelector(mode === 'morph' ? '#morph-bar' : '#detail'));
  }

  makerToggle.addEventListener('click', () => {
    if (maker.open) share(new URL('/a2-lab-public/explore/?venue=maker-studio', location.href), maker);
  });

  const hasTarget = params.has('project') || params.has('view') || params.has('venue');
  // Genesis is optional and never delays a direct link.
  if (hasTarget || params.get('genesis') !== '1') experience.genesis.finish(true);
  else if (experience.genesis.active) document.querySelector('#genesis-skip').hidden = false;
  if (!hasTarget) return appendLink;

  if (isMakerVenue) {
    document.querySelector('#nav-playground').click();
    makerToggle.click();
  } else if (!requestedVenue && project && view === 'morph' && project.morph) {
    experience.enter(project.morph.pose);
    if (experience.mode === 'morph') {
      portfolio.state.morphSelected = project.slot;
      appendLink(document.querySelector('#morph-case'), project, 'morph');
    }
  } else if (!requestedVenue && project && view === 'archive') {
    // Wait until the main module has installed the returned link renderer.
    queueMicrotask(() => selectWork(project.slot));
  } else if (!catalogueStatus.textContent) {
    catalogueStatus.textContent = '这个项目或体验目前不可用。你可以继续探索已发布的作品。';
  }
  return appendLink;
}
