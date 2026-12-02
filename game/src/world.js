// The world of LEXICON FORGE: two ore words are loaded into the slots and fused in the
// furnace. A fuse overlaps the words where the end of the left word is the start of the right
// word; when the fused word is one the recipe book asks for, it is forged and scored. Heat
// rises with every fuse, slag with every failed one. Pure state and rules here: no drawing,
// no input. A step only ticks the clock and fades the moment text; the game is driven by
// actions (load, fuse, quench).

import { FURNACE, HEAT, LAYOUT, ROUND_SECONDS, SCORE, SLAG, STEP } from './config.js';
import { ORE_BIN, RECIPES, WORD_SET, fuseWords, recipeFor } from './words.js';

export const EVENT_FORGE = 1;
export const EVENT_SLAG = 2;
export const EVENT_OVER = 4;
export const EVENT_QUENCH = 8;

/** The fused word of the last fuse, for the result strip. */
function emptyResult() {
  return { text: '', sub: '', tone: '' };
}

export function createWorld() {
  const state = {
    score: 0,
    best: 0,
    timeLeft: ROUND_SECONDS,
    elapsed: 0,
    /** The two ore slots: each holds an ore word or null. */
    slotA: null,
    slotB: null,
    /** The ore bin cursor (keyboard selection), an index into ORE_BIN. */
    cursor: 0,
    heat: FURNACE.startHeat,
    slag: 0,
    quenchesLeft: SLAG.quenches,
    quenchesUsed: 0,
    combo: 0,
    bestCombo: 0,
    /** Recipes forged this round, as recipe words in order. */
    forged: [],
    /** Scrap words forged this round, each { word, points }. */
    scraps: [],
    fuses: 0,
    slagFuses: 0,
    longestForge: '',
    peakHeat: FURNACE.startHeat,
    /** The big centre text: { text, sub, left, tone }. */
    moment: null,
    /** The last fuse's result, shown on the result strip. */
    lastResult: emptyResult(),
    over: false,
    overReason: '',
  };

  function showMoment(text, sub, tone) {
    state.moment = { text, sub, left: 2.4, tone: tone ?? 'good' };
  }

  function showResult(text, sub, tone) {
    state.lastResult = { text, sub, tone };
  }

  /** The FUSE button is armed when both slots hold words that overlap. */
  function fusePreview() {
    if (state.slotA === null || state.slotB === null) return null;
    return fuseWords(state.slotA, state.slotB);
  }

  function loadOre(ore) {
    if (state.over) return;
    if (state.slotA === ore || state.slotB === ore) {
      // Loading an ore that is already in a slot unloads that slot instead.
      if (state.slotA === ore) state.slotA = null;
      else state.slotB = null;
      return;
    }
    if (state.slotA === null) state.slotA = ore;
    else if (state.slotB === null) state.slotB = ore;
    else {
      // Both slots full: the new ore replaces the right slot.
      state.slotB = ore;
    }
  }

  function loadCursor() {
    loadOre(ORE_BIN[state.cursor]);
  }

  function unloadSlot(which) {
    if (which === 'A') state.slotA = null;
    else state.slotB = null;
  }

  function heatBonus() {
    return state.heat >= SCORE.perfectHeatLow && state.heat <= SCORE.perfectHeatHigh;
  }

  function addHeat(amount) {
    state.heat = Math.min(100, state.heat + amount);
    state.peakHeat = Math.max(state.peakHeat, state.heat);
  }

  /**
   * Fuse the two loaded ores. Returns the events raised. A fuse with no overlap does
   * nothing (the button is dim for a reason); a fused word that is no word at all is slag.
   */
  function fuse() {
    if (state.over || state.slotA === null || state.slotB === null) return 0;
    const fused = fuseWords(state.slotA, state.slotB);
    if (fused === null) return 0;
    state.fuses += 1;
    const recipe = recipeFor(fused.word);
    const overheated = state.heat >= SCORE.overheatAt;
    if (recipe !== null && !state.forged.includes(recipe.word)) {
      let points = recipe.word.length * recipe.word.length * SCORE.perLetterSquared;
      const multiplier = 1 + Math.min(state.combo, 3);
      points *= multiplier;
      const perfect = heatBonus();
      if (perfect) points = Math.round(points * SCORE.perfectHeatBonus);
      state.score += points;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.forged.push(recipe.word);
      if (recipe.word.length > state.longestForge.length) state.longestForge = recipe.word;
      addHeat(HEAT.recipe);
      showMoment(`FORGED! ${recipe.word}  +${points}`, `${recipe.left} + ${recipe.right} — overlap ${fused.overlap} letter${fused.overlap > 1 ? 's' : ''}${perfect ? ' · PERFECT HEAT ×1.5' : ''}${state.combo > 1 ? ` · COMBO x${state.combo}` : ''}`, 'good');
      showResult(`FORGED ${recipe.word}`, `+${points} points · ${state.forged.length}/${RECIPES.length} recipes done`, 'good');
      state.slotA = null;
      state.slotB = null;
      return EVENT_FORGE;
    }
    if (recipe !== null) {
      // The recipe is already forged: the furnace still takes the ore, but pays scrap.
      const points = recipe.word.length * SCORE.scrapPerLetter;
      state.score += points;
      addHeat(HEAT.scrap);
      showMoment(`${recipe.word} AGAIN  +${points}`, 'Already in the book — scrap pay only. Forge a new recipe!', 'gold');
      showResult(`${recipe.word} — already forged`, `+${points} scrap pay`, 'gold');
      state.slotA = null;
      state.slotB = null;
      return EVENT_FORGE;
    }
    if (WORD_SET.has(fused.word)) {
      let points = fused.word.length * SCORE.scrapPerLetter;
      points *= 1 + Math.min(state.combo, 3);
      state.score += points;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.scraps.push({ word: fused.word, points });
      addHeat(HEAT.scrap);
      showMoment(`SCRAP WORD ${fused.word}  +${points}`, `${state.slotA} + ${state.slotB} — a real word, but not in the recipe book`, 'gold');
      showResult(`SCRAP ${fused.word}`, `+${points} points · not a recipe`, 'gold');
      state.slotA = null;
      state.slotB = null;
      return EVENT_FORGE;
    }
    // No word at all: slag. The ore is lost, the combo breaks, the bin fills.
    state.slagFuses += 1;
    state.slag += 1 + (overheated ? SCORE.overheatSlag : 0);
    state.combo = 0;
    addHeat(HEAT.slag);
    showMoment(`SLAG! ${fused.word} IS NO WORD`, `${state.slotA} + ${state.slotB} melt into slag · bin ${Math.min(state.slag, SLAG.max)}/${SLAG.max}${overheated ? ' · OVERHEAT +1 slag' : ''}`, 'bad');
    showResult(`SLAG — ${fused.word}`, 'No word. The ore is lost and the slag bin fills.', 'bad');
    state.slotA = null;
    state.slotB = null;
    if (state.slag >= SLAG.max) {
      state.over = true;
      state.overReason = 'slag';
      return EVENT_SLAG | EVENT_OVER;
    }
    return EVENT_SLAG;
  }

  /** Quench the furnace: heat drops, one quench spent. */
  function quench() {
    if (state.over || state.quenchesLeft <= 0) return 0;
    state.quenchesLeft -= 1;
    state.quenchesUsed += 1;
    state.heat = SLAG.quenchTo;
    showMoment('QUENCHED!', `Heat down to ${SLAG.quenchTo}° · ${state.quenchesLeft} quench${state.quenchesLeft === 1 ? '' : 'es'} left`, 'ice');
    return EVENT_QUENCH;
  }

  function moveCursor(direction) {
    state.cursor = (state.cursor + direction + ORE_BIN.length) % ORE_BIN.length;
  }

  function reset() {
    state.score = 0;
    state.timeLeft = ROUND_SECONDS;
    state.elapsed = 0;
    state.slotA = null;
    state.slotB = null;
    state.cursor = 0;
    state.heat = FURNACE.startHeat;
    state.slag = 0;
    state.quenchesLeft = SLAG.quenches;
    state.quenchesUsed = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.forged = [];
    state.scraps = [];
    state.fuses = 0;
    state.slagFuses = 0;
    state.longestForge = '';
    state.peakHeat = FURNACE.startHeat;
    state.moment = null;
    state.lastResult = emptyResult();
    state.over = false;
    state.overReason = '';
  }

  /** Advance the clock one fixed step. Returns EVENT_OVER when the round ends. */
  function step(dt) {
    if (state.over) return EVENT_OVER;
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.moment !== null) {
      state.moment.left -= dt;
      if (state.moment.left <= 0) state.moment = null;
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      state.overReason = 'time';
      return EVENT_OVER;
    }
    return 0;
  }

  /**
   * A click at logical field coordinates (x, y): an ore tile loads, a slot unloads, the
   * FUSE button fuses, the QUENCH button quenches. Returns the events raised.
   */
  function clickAt(x, y) {
    if (state.over) return 0;
    const bin = LAYOUT.oreBin;
    const col = Math.floor((x - bin.x) / (bin.tileW + bin.gapX));
    const row = Math.floor((y - bin.y) / (bin.tileH + bin.gapY));
    if (col >= 0 && col < bin.cols && row >= 0) {
      const index = row * bin.cols + col;
      const tileX = bin.x + col * (bin.tileW + bin.gapX);
      const tileY = bin.y + row * (bin.tileH + bin.gapY);
      if (index < ORE_BIN.length && x >= tileX && x <= tileX + bin.tileW && y >= tileY && y <= tileY + bin.tileH) {
        state.cursor = index;
        loadOre(ORE_BIN[index]);
        return 0;
      }
    }
    const inRect = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (inRect(LAYOUT.slotA)) {
      unloadSlot('A');
      return 0;
    }
    if (inRect(LAYOUT.slotB)) {
      unloadSlot('B');
      return 0;
    }
    if (inRect(LAYOUT.fuseButton)) return fuse();
    if (inRect(LAYOUT.quenchButton)) return quench();
    return 0;
  }

  reset();
  return { state, step, reset, loadOre, loadCursor, unloadSlot, fuse, quench, moveCursor, clickAt, fusePreview, STEP };
}
