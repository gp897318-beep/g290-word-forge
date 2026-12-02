// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N is accepted for symmetry with the other entries (the forge's rain is a fixed bin).
// ?shot=start|play|play2|end (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, BEST_WORD_KEY, RUNS_KEY, STEP } from './config.js';
import { createWorld, EVENT_FORGE, EVENT_OVER, EVENT_SLAG } from './world.js';
import { ACTION_CONFIRM, ACTION_FUSE, ACTION_LOAD, ACTION_PAUSE, ACTION_QUENCH, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);

function readNumber(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function readText(key) {
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function save(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): records then last this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__game = {
    get state() {
      return scene.screen;
    },
    get player() {
      return { x: world.state.cursor };
    },
    get score() {
      return world.state.score;
    },
    debugEnd() {},
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { bestWord: 'GOLDEN', runs: 19 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  /** A click waiting to be applied, as logical field coordinates. */
  let pendingClick = null;
  const input = createInput(canvas, (fx, fy) => {
    const rect = canvas.getBoundingClientRect();
    pendingClick = renderer.toLogical(rect.left + fx * rect.width, rect.top + fy * rect.height);
  });
  let screen = SCREEN_TITLE;
  let best = readNumber(BEST_KEY);
  let bestWord = readText(BEST_WORD_KEY);
  let runs = readNumber(RUNS_KEY);
  let isNewBest = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each forge.
  function announce(message) {
    status.textContent = message;
  }

  // The screenshot and playtest hook: the live state, the bin cursor and the score.
  const game = {
    get state() {
      return screen;
    },
    get player() {
      return { x: world.state.cursor };
    },
    get score() {
      return world.state.score;
    },
    debugEnd() {
      world.state.timeLeft = 0.001;
    },
  };
  window.__game = game;

  function startGame() {
    world.reset();
    accumulator = 0;
    isNewBest = false;
    screen = SCREEN_PLAY;
    announce('Playing. Load two ore words that share a letter, then fuse them.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    runs += 1;
    save(RUNS_KEY, runs);
    if (world.state.score > best) {
      best = world.state.score;
      isNewBest = true;
      save(BEST_KEY, best);
    }
    if (world.state.longestForge.length > bestWord.length) {
      bestWord = world.state.longestForge;
      save(BEST_WORD_KEY, bestWord);
    }
    announce(`Round over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_LOAD) world.loadCursor();
      if (actions & ACTION_FUSE) {
        const events = world.fuse();
        if (events & EVENT_FORGE) announce(world.state.lastResult.text);
      }
      if (actions & ACTION_QUENCH) world.quench();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (pendingClick !== null) {
      const click = pendingClick;
      pendingClick = null;
      const events = world.clickAt(click.x, click.y);
      if (events & EVENT_FORGE) announce(world.state.lastResult.text);
      else if (events & EVENT_SLAG) announce('Slag. That fused into no word.');
      if (events & EVENT_OVER) endGame();
    }
    const cursorStep = input.cursorStep();
    if (cursorStep !== 0) world.moveCursor(cursorStep);
    const events = world.step(STEP);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { bestWord, runs, isNewBest });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lexicon Forge. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
