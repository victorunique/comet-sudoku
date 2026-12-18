import { COPY, difficultyLabel, levelTitle } from '../../copy/en-GB.js';
import type { AppState, Command } from '../../application/types.js';
import type { Difficulty, ProgressSummary, ResolvedLevelProgress } from '../../domain/types.js';
import { svgArrowRight, svgBack, svgComet, svgLock, svgPlanet, svgSettings, svgStar } from '../icons.js';

type FullState = AppState & { progress: ProgressSummary };

function buildLevelAria(lv: ResolvedLevelProgress): string {
  const name = levelTitle(lv.difficulty, lv.ordinal);
  if (lv.status === 'locked') {
    return `${name}, locked. Finish ${difficultyLabel(lv.difficulty)} ${lv.prerequisiteOrdinal ?? 1} first.`;
  }
  if (lv.status === 'replaying') return `${name}, completed, continue replay.`;
  if (lv.status === 'completed') return `${name}, completed.`;
  if (lv.status === 'in_progress') return `${name}, in progress.`;
  return `${name}, ready to play.`;
}

function createLevelNode(lv: ResolvedLevelProgress, dispatch: (c: Command) => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `level-node is-${lv.status}`;
  btn.dataset['levelId'] = lv.id;
  btn.setAttribute('aria-label', buildLevelAria(lv));
  if (!lv.unlocked) btn.setAttribute('aria-disabled', 'true');

  let inner = `<span>${lv.ordinal}</span>`;
  if (lv.status === 'in_progress' || lv.status === 'replaying') {
    inner += `<span class="level-comet-badge">${svgComet(28)}</span>`;
  }
  if (!lv.unlocked) {
    inner += `<span class="level-lock-badge">${svgLock()}</span>`;
  }
  btn.innerHTML = inner;
  btn.addEventListener('click', () => dispatch({ type: 'OPEN_LEVEL', levelId: lv.id, from: 'levels' }));
  return btn;
}

function buildDifficultyTabs(selected: Difficulty, dispatch: (c: Command) => void): HTMLElement {
  const group = document.createElement('div');
  group.className = 'diff-tabs';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Difficulty');
  const diffs: Difficulty[] = ['easy', 'medium', 'hard'];
  for (const diff of diffs) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'diff-tab';
    tab.setAttribute('role', 'radio');
    tab.setAttribute('aria-checked', selected === diff ? 'true' : 'false');
    tab.textContent = difficultyLabel(diff);
    tab.addEventListener('click', () => dispatch({ type: 'SELECT_DIFFICULTY', difficulty: diff }));
    group.appendChild(tab);
  }
  return group;
}

function buildStarMap(levels: ResolvedLevelProgress[], dispatch: (c: Command) => void): HTMLElement {
  const map = document.createElement('div');
  map.className = 'star-map';
  for (let i = 0; i < levels.length; i += 5) {
    const row = document.createElement('div');
    row.className = 'star-row';
    for (const lv of levels.slice(i, i + 5)) {
      row.appendChild(createLevelNode(lv, dispatch));
    }
    map.appendChild(row);
  }
  return map;
}

function buildLevelsTopbar(dispatch: (c: Command) => void): HTMLElement {
  const topbar = document.createElement('header');
  topbar.className = 'topbar';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'icon-btn';
  backBtn.setAttribute('aria-label', 'Back to Home');
  backBtn.innerHTML = svgBack();
  backBtn.addEventListener('click', () => dispatch({ type: 'NAVIGATE', route: { view: 'home' } }));

  const title = document.createElement('h1');
  title.className = 'topbar-title';
  title.textContent = COPY.levels;

  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.className = 'icon-btn';
  settingsBtn.setAttribute('aria-label', COPY.settings);
  settingsBtn.innerHTML = svgSettings();
  settingsBtn.addEventListener('click', () => dispatch({ type: 'OPEN_SETTINGS' }));
  topbar.append(backBtn, title, settingsBtn);
  return topbar;
}

function buildLevelsFooter(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const dp = state.progress.byDifficulty[state.selectedDifficulty];
  const footer = document.createElement('div');
  footer.className = 'levels-footer';
  const rec = dp.recommendedLevelId ? state.progress.levels.get(dp.recommendedLevelId) : undefined;
  if (rec) {
    const cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'primary-btn';
    const verb = rec.hasActive ? COPY.continue : 'Play';
    cta.innerHTML = `<span>${verb} ${levelTitle(rec.difficulty, rec.ordinal)}</span>${svgArrowRight()}`;
    cta.addEventListener('click', () => dispatch({ type: 'OPEN_LEVEL', levelId: rec.id, from: 'levels' }));
    footer.appendChild(cta);
  } else {
    const doneNote = document.createElement('p');
    doneNote.className = 'home-tagline';
    doneNote.textContent = `${difficultyLabel(dp.difficulty)} complete! (${dp.done}/${dp.total})`;
    footer.appendChild(doneNote);
  }
  return footer;
}

export function renderLevelsView(state: FullState, dispatch: (c: Command) => void): HTMLElement {
  const container = document.createElement('div');
  container.className = 'app-shell';
  container.appendChild(buildLevelsTopbar(dispatch));

  const main = document.createElement('main');
  main.appendChild(buildDifficultyTabs(state.selectedDifficulty, dispatch));

  const dp = state.progress.byDifficulty[state.selectedDifficulty];
  const header = document.createElement('div');
  header.className = 'levels-header';
  header.innerHTML = `<div class="levels-header-left">${svgPlanet(dp.difficulty, 36)}<span>${difficultyLabel(dp.difficulty)}</span></div><div class="star-progress">${svgStar(true, 22)}<span>${dp.done} / ${dp.total}</span></div>`;
  main.appendChild(header);

  if (state.feedback?.key === 'lockedLevel' && state.feedback.levelName) {
    const note = document.createElement('div');
    note.className = 'status-card';
    note.setAttribute('role', 'status');
    note.textContent = `Finish ${state.feedback.levelName.replace(/^./, (c) => c.toUpperCase())} first.`;
    main.appendChild(note);
  }

  main.appendChild(buildStarMap(dp.levels, dispatch));
  main.appendChild(buildLevelsFooter(state, dispatch));
  container.appendChild(main);
  return container;
}
