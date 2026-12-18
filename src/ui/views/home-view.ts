import { COPY, levelTitle } from '../../copy/en-GB.js';
import type { AppState, Command } from '../../application/types.js';
import type { ProgressSummary } from '../../domain/types.js';
import { svgArrowRight, svgComet, svgMap, svgSettings, svgStar } from '../icons.js';

type FullState = AppState & { progress: ProgressSummary };

function renderBooting(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const wrap = document.createElement('main');
  wrap.className = 'home-view';
  wrap.innerHTML = `${svgComet(96)}<h1 class="wordmark"><span class="wordmark-comet">Comet</span><span class="wordmark-sudoku">Sudoku</span></h1><p class="home-tagline">${COPY.loadingApp}</p>`;
  if (state.bootTimedOut) {
    const actions = document.createElement('div');
    actions.className = 'home-actions';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'primary-btn';
    retry.textContent = COPY.tryAgain;
    retry.addEventListener('click', () => window.location.reload());
    const temp = document.createElement('button');
    temp.type = 'button';
    temp.className = 'secondary-btn';
    temp.textContent = COPY.playForNow;
    temp.addEventListener('click', () => dispatch({ type: 'STORAGE_BOOT_TEMPORARY' }));
    actions.append(retry, temp);
    wrap.appendChild(actions);
  }
  return wrap;
}

function appendPlayButton(actions: HTMLDivElement, state: FullState, dispatch: (c: Command) => void): void {
  const target = state.progress.continueTarget;
  if (target.kind !== 'play') return;
  const lv = state.progress.levels.get(target.levelId);
  const label = lv ? levelTitle(lv.difficulty, lv.ordinal) : 'Easy 1';
  const primary = document.createElement('button');
  primary.type = 'button';
  primary.className = 'primary-btn';
  primary.dataset['testid'] = 'home-primary-cta';
  const mainText = target.isContinue ? COPY.continue : `Play ${label}`;
  primary.setAttribute('aria-label', target.isContinue ? `${COPY.continue} ${label}` : mainText);
  primary.innerHTML = `<span>${mainText}</span>${svgArrowRight()}`;
  primary.addEventListener('click', () => dispatch({ type: 'OPEN_LEVEL', levelId: target.levelId, from: 'home' }));
  actions.appendChild(primary);
  if (target.isContinue) {
    const sub = document.createElement('div');
    sub.className = 'home-sub-label';
    sub.textContent = label;
    actions.appendChild(sub);
  }
}

function buildPrimaryAction(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const actions = document.createElement('div');
  actions.className = 'home-actions';
  appendPlayButton(actions, state, dispatch);
  const levelsBtn = document.createElement('button');
  levelsBtn.type = 'button';
  levelsBtn.className = state.progress.continueTarget.kind === 'levels' ? 'primary-btn' : 'secondary-btn';
  levelsBtn.dataset['testid'] = 'home-levels-btn';
  levelsBtn.innerHTML = `<span>${COPY.levels}</span>${svgMap()}`;
  levelsBtn.addEventListener('click', () => dispatch({ type: 'NAVIGATE', route: { view: 'levels' } }));
  actions.appendChild(levelsBtn);
  return actions;
}

export function renderHomeView(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const container = document.createElement('div');
  container.className = 'app-shell';

  const topbar = document.createElement('header');
  topbar.className = 'topbar';
  const spacer = document.createElement('span');
  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.className = 'icon-btn';
  settingsBtn.setAttribute('aria-label', COPY.settings);
  settingsBtn.innerHTML = svgSettings();
  settingsBtn.addEventListener('click', () => dispatch({ type: 'OPEN_SETTINGS' }));
  topbar.append(spacer, settingsBtn);
  container.appendChild(topbar);

  if (state.bootStatus === 'booting') {
    container.appendChild(renderBooting(state, dispatch));
    return container;
  }

  const main = document.createElement('main');
  main.className = 'home-view';
  main.innerHTML = `${svgComet(112)}<h1 class="wordmark" aria-label="${COPY.appTitle}"><span class="wordmark-comet">Comet</span><span class="wordmark-sudoku">Sudoku</span></h1><p class="home-tagline">${state.progress.allComplete ? COPY.allComplete : COPY.tagline}</p>`;
  main.appendChild(buildPrimaryAction(state, dispatch));

  const stars = document.createElement('div');
  stars.className = 'star-progress';
  stars.setAttribute('aria-label', `${state.progress.totalDone} of ${state.progress.totalCount} levels complete`);
  stars.innerHTML = `${svgStar(true, 22)}<span>${state.progress.totalDone} / ${state.progress.totalCount}</span>`;
  main.appendChild(stars);

  container.appendChild(main);
  return container;
}
