// The screenshot scenes behind ?shot=start|play|play2|end. Each one runs the real rules forward
// from a fresh world on a fixed script of loads and fuses, so the frame is what a short game
// really looks like and the same seed always gives the same frame. The script is a list of
// [seconds, action] pairs: load an ore, fuse the slots, or quench the furnace.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const PLAY2_SECONDS = 30;
const END_LIMIT_SECONDS = 120;
const SAMPLE = STEP;

/** Run the world forward, firing each scheduled action when its time comes. */
function runScripted(world, seconds, script) {
  let next = 0;
  for (let t = 0; t < seconds; t += SAMPLE) {
    while (next < script.length && script[next][0] <= t) {
      script[next][1](world);
      next += 1;
    }
    if (world.step(SAMPLE) & EVENT_OVER) break;
  }
}

const load = (ore) => (world) => world.loadOre(ore);
const fuse = (world) => world.fuse();
const quench = (world) => world.quench();

/** Forge four recipes, then quench and forge two more: a strong mid-game frame. */
const PLAY_SCRIPT = [
  [1, load('STAR')], [1.5, load('ART')], [2, fuse],
  [6, load('PLAN')], [6.5, load('ANT')], [7, fuse],
  [11, load('HEAR')], [11.5, load('ART')], [12, fuse],
  [16, load('GOLD')], [16.5, load('DEN')], [17, fuse],
  [22, load('WIND')], [22.5, load('DOW')], [23, fuse],
  [23.5, quench],
  [24, load('MONK')], [24.4, load('KEY')], [24.8, fuse],
];

/** Two recipes, then three slag fuses: heat near the top, the bin filling, no quench. */
const PLAY2_SCRIPT = [
  [1, load('STAR')], [1.5, load('ART')], [2, fuse],
  [6, load('PLAN')], [6.5, load('ANT')], [7, fuse],
  [11, load('SUN')], [11.5, load('NET')], [12, fuse],
  [16, load('MOON')], [16.5, load('NET')], [17, fuse],
  [21, load('DOG')], [21.5, load('GOLD')], [22, fuse],
];

/** Forge all eight recipes, then let the clock run out: a full round, ended on time. */
const END_SCRIPT = [
  ...PLAY_SCRIPT,
  [30, load('PAR')], [30.5, load('ARTY')], [31, fuse],
  [35, load('PLAN')], [35.5, load('NET')], [36, fuse],
];

/**
 * Set `world` to the named scene (start, play, play2 or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'play2' && name !== 'end') {
    // The title screen shows the forge mid-thought: STAR and ART waiting in the slots.
    // The clock does not run here: the round starts when the player starts it.
    world.loadOre('STAR');
    world.loadOre('ART');
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runScripted(world, PLAY_SECONDS, PLAY_SCRIPT);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'play2') {
    runScripted(world, PLAY2_SECONDS, PLAY2_SCRIPT);
    world.state.moment = { text: 'SLAG! THE FURNACE CHOKES', sub: '3 slag in the bin · heat 98° — quench now or cool down', left: 2.4, tone: 'bad' };
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  runScripted(world, END_LIMIT_SECONDS, END_SCRIPT);
  if (!world.state.over) {
    world.state.timeLeft = 0.001;
    world.step(STEP);
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
