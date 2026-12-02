// Every tuning number, colour and layout rect in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the screen
// size. LEXICON FORGE: two ore words that share a letter are fused in the furnace; when the
// fused word is one the recipe book asks for, it is forged and scored.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A round lasts this long; a full slag bin can end it sooner. */
export const ROUND_SECONDS = 120;

/** How a fuse is scored: a recipe word of length n pays n*n*10, times combo and heat bonus. */
export const SCORE = {
  perLetterSquared: 10,
  /** A scrap word (a real word, but not a recipe) pays this per letter. */
  scrapPerLetter: 10,
  /** Heat from 40 to 80 is the perfect zone: forges there pay this much more. */
  perfectHeatBonus: 1.5,
  perfectHeatLow: 40,
  perfectHeatHigh: 80,
  /** Fusing at 90 heat or more is overheating: the fuse adds this much extra slag. */
  overheatAt: 90,
  overheatSlag: 1,
};

/** Heat added by each kind of fuse. */
export const HEAT = {
  recipe: 12,
  scrap: 8,
  slag: 18,
};

/** Slag: a failed fuse fills the bin; a full bin cools the furnace and ends the round. */
export const SLAG = {
  max: 5,
  /** Quenches per round; one quench drops the heat to this. */
  quenches: 3,
  quenchTo: 25,
};

/** The furnace: how hot it starts, and the heat that counts as overheating. */
export const FURNACE = { startHeat: 20 };

/** Layout of the forge floor, shared by the world (clicks) and the renderer (drawing). */
export const LAYOUT = {
  /** The two ore slots and the FUSE button between them. */
  slotA: { x: 280, y: 110, w: 240, h: 120 },
  slotB: { x: 760, y: 110, w: 240, h: 120 },
  fuseButton: { x: 540, y: 130, w: 200, h: 80 },
  quenchButton: { x: 1058, y: 414, w: 204, h: 44 },
  /** The ore bin: a grid of word tiles the player loads into the slots. */
  oreBin: { x: 260, y: 400, cols: 6, tileW: 118, tileH: 46, gapX: 10, gapY: 10 },
  /** The result strip under the slots, where the last forge is announced. */
  result: { x: 240, y: 260, w: 800, h: 110 },
};

export const PALETTE = {
  backdrop: '#171009',
  forgeTop: '#2b1c0e',
  forgeBottom: '#171009',
  ember: '#ff7a2e',
  emberSoft: 'rgba(255,122,46,0.18)',
  panel: '#241a10',
  panelEdge: '#4a3a22',
  text: '#f5ead6',
  muted: '#a89880',
  gold: '#f2c94c',
  goldDark: '#8a6d1d',
  ice: '#7fd4ff',
  slotEmpty: '#1d150c',
  slotFull: '#3a2a12',
  ore: '#e8d9b8',
  oreEdge: '#6b5326',
  oreUsed: '#5a4a30',
  word: '#8be28b',
  bad: '#ff7a6e',
  accent: '#ffb347',
  danger: '#e5534b',
  heatCool: '#7fb3d5',
  heatGood: '#8be28b',
  heatHot: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lexicon-forge.best';
/** Where the best forged word is kept between visits (this browser only). */
export const BEST_WORD_KEY = 'lexicon-forge.best-word';
/** Where the run count is kept between visits (this browser only). */
export const RUNS_KEY = 'lexicon-forge.runs';
