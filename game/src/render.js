// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// shapes and canvas text: a dense HUD on every side, so one frame explains the whole game.

import { FIELD, FONT, LAYOUT, PALETTE, ROUND_SECONDS, SCORE, SLAG } from './config.js';
import { ORE_BIN, RECIPES, fuseWords, recipeFor } from './words.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The forge floor between the two side panels. */
const PLAY = { left: 240, right: 1040, top: 64, bottom: 664 };
const LEFT_PANEL = { x: 8, y: 72, w: 224 };
const RIGHT_PANEL = { x: 1048, y: 72, w: 224 };

function gradeFor(score) {
  if (score >= 8000) return 'S';
  if (score >= 5500) return 'A';
  if (score >= 3500) return 'B';
  return 'C';
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h, title) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (title) {
      context.fillStyle = PALETTE.accent;
      context.fillRect(x, y, w, 3);
      text(title, x + 10, y + 22, 13, PALETTE.accent, 'left', '700');
    }
  }

  function bar(x, y, w, h, ratio, fill) {
    context.fillStyle = '#0f0a04';
    context.fillRect(x, y, w, h);
    context.fillStyle = fill;
    context.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function oreTile(x, y, w, h, word, opts) {
    const loaded = opts?.loaded ?? false;
    const cursor = opts?.cursor ?? false;
    context.beginPath();
    context.roundRect(x, y, w, h, 7);
    context.fillStyle = loaded ? PALETTE.oreUsed : PALETTE.ore;
    context.fill();
    context.strokeStyle = cursor ? PALETTE.gold : PALETTE.oreEdge;
    context.lineWidth = cursor ? 3 : 2;
    context.stroke();
    context.font = font(Math.min(20, Math.floor(h * 0.44)), '800');
    context.fillStyle = loaded ? '#8a7a58' : '#2a1f08';
    context.textAlign = 'center';
    context.fillText(word, x + w / 2, y + h * 0.66);
    if (loaded) {
      context.font = font(10, '800');
      context.fillStyle = PALETTE.gold;
      context.fillText('IN SLOT', x + w / 2, y + h - 6);
    }
  }

  function drawForgeFloor() {
    const g = context.createLinearGradient(0, PLAY.top, 0, PLAY.bottom);
    g.addColorStop(0, PALETTE.forgeTop);
    g.addColorStop(1, PALETTE.forgeBottom);
    context.fillStyle = g;
    context.fillRect(PLAY.left, PLAY.top, PLAY.right - PLAY.left, PLAY.bottom - PLAY.top);
    // The furnace glow behind the slots.
    const glow = context.createRadialGradient(640, 170, 20, 640, 170, 320);
    glow.addColorStop(0, PALETTE.emberSoft);
    glow.addColorStop(1, 'rgba(255,122,46,0)');
    context.fillStyle = glow;
    context.fillRect(PLAY.left, PLAY.top, PLAY.right - PLAY.left, 260);
    text('THE FURNACE — OLD MARA’S FORGE', PLAY.left + 8, PLAY.top + 20, 11, 'rgba(245,234,214,0.5)', 'left', '700');
  }

  function drawSlots(state, preview) {
    for (const [rect, ore, label] of [
      [LAYOUT.slotA, state.slotA, 'LEFT ORE'],
      [LAYOUT.slotB, state.slotB, 'RIGHT ORE'],
    ]) {
      context.fillStyle = ore === null ? PALETTE.slotEmpty : PALETTE.slotFull;
      context.fillRect(rect.x, rect.y, rect.w, rect.h);
      context.strokeStyle = ore === null ? PALETTE.panelEdge : PALETTE.accent;
      context.lineWidth = 2;
      context.setLineDash(ore === null ? [8, 6] : []);
      context.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
      context.setLineDash([]);
      text(label, rect.x + rect.w / 2, rect.y + 24, 12, PALETTE.muted, 'center', '700');
      if (ore !== null) {
        text(ore, rect.x + rect.w / 2, rect.y + 78, 40, PALETTE.text, 'center', '900');
        text('click to unload', rect.x + rect.w / 2, rect.y + 104, 11, PALETTE.muted, 'center');
      } else {
        text('click an ore below', rect.x + rect.w / 2, rect.y + 70, 14, PALETTE.muted, 'center');
      }
    }
    // The overlap preview: what the fuse would make, or why it cannot fire.
    const cx = (PLAY.left + PLAY.right) / 2;
    if (preview !== null) {
      const recipe = recipeFor(preview.word);
      text('SHARE ' + '◆'.repeat(preview.overlap), cx, 252, 13, PALETTE.accent, 'center', '800');
      text(`${state.slotA} + ${state.slotB} → ${preview.word}`, cx, 276, 16, recipe !== null ? PALETTE.word : PALETTE.text, 'center', '800');
      text(recipe !== null ? '★ A RECIPE — FORGE IT!' : 'A real word, but not in the book — scrap pay only', cx, 296, 12, PALETTE.muted, 'center');
    } else if (state.slotA !== null && state.slotB !== null) {
      text('NO OVERLAP', cx, 252, 13, PALETTE.bad, 'center', '800');
      text(`${state.slotA} + ${state.slotB} share no letters — they cannot fuse`, cx, 276, 14, PALETTE.text, 'center', '700');
      text('Swap one ore for a word that starts where the other ends.', cx, 296, 12, PALETTE.muted, 'center');
    } else {
      text('LOAD TWO ORES THAT SHARE A LETTER', cx, 252, 13, PALETTE.muted, 'center', '800');
      text('The end of the left word must be the start of the right word.', cx, 276, 13, PALETTE.muted, 'center');
    }
  }

  function drawFuseButton(state, preview) {
    const r = LAYOUT.fuseButton;
    const armed = preview !== null;
    context.beginPath();
    context.roundRect(r.x, r.y, r.w, r.h, 10);
    context.fillStyle = armed ? PALETTE.ember : '#3a2c18';
    context.fill();
    context.strokeStyle = armed ? PALETTE.gold : PALETTE.panelEdge;
    context.lineWidth = 3;
    context.stroke();
    text(armed ? 'FUSE!' : 'FUSE', r.x + r.w / 2, r.y + 38, 28, armed ? '#fff6e0' : PALETTE.muted, 'center', '900');
    text(armed ? `→ ${preview.word}` : 'SPACE', r.x + r.w / 2, r.y + 64, 14, armed ? '#ffe9b0' : PALETTE.muted, 'center', '700');
  }

  function drawResult(state) {
    const r = LAYOUT.result;
    panel(r.x, r.y, r.w, r.h, 'THE LAST FORGE');
    // While a moment is shouting, the strip stays quiet: the moment is the announcement.
    if (state.moment !== null) return;
    if (state.lastResult.text === '') {
      text('Nothing forged yet — load two ores and press FUSE.', r.x + 12, r.y + 62, 15, PALETTE.muted, 'left');
      text('Forge all 8 recipes before the clock runs out.', r.x + 12, r.y + 88, 13, PALETTE.muted, 'left');
      return;
    }
    const tone = state.lastResult.tone === 'bad' ? PALETTE.bad : state.lastResult.tone === 'gold' ? PALETTE.gold : state.lastResult.tone === 'ice' ? PALETTE.ice : PALETTE.word;
    text(state.lastResult.text, r.x + 12, r.y + 58, 22, tone, 'left', '900');
    text(state.lastResult.sub, r.x + 12, r.y + 86, 13, PALETTE.text, 'left');
  }

  function drawMoment(state) {
    const moment = state.moment;
    if (moment === null) return;
    const alpha = Math.min(1, moment.left / 0.6);
    context.save();
    context.globalAlpha = alpha;
    const color = moment.tone === 'bad' ? PALETTE.bad : moment.tone === 'ice' ? PALETTE.ice : moment.tone === 'gold' ? PALETTE.gold : PALETTE.word;
    context.font = font(40, '900');
    context.textAlign = 'center';
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillText(moment.text, 640 + 3, 328);
    context.fillStyle = color;
    context.fillText(moment.text, 640, 325);
    context.font = font(15, '700');
    context.fillStyle = PALETTE.text;
    context.fillText(moment.sub, 640, 351);
    context.restore();
  }

  function drawOreBin(state) {
    const bin = LAYOUT.oreBin;
    text('ORE BIN — CLICK TO LOAD · ← → SELECT · ENTER LOAD', bin.x, bin.y - 8, 12, PALETTE.muted, 'left', '700');
    for (let i = 0; i < ORE_BIN.length; i += 1) {
      const col = i % bin.cols;
      const row = Math.floor(i / bin.cols);
      const x = bin.x + col * (bin.tileW + bin.gapX);
      const y = bin.y + row * (bin.tileH + bin.gapY);
      const word = ORE_BIN[i];
      oreTile(x, y, bin.tileW, bin.tileH, word, {
        loaded: state.slotA === word || state.slotB === word,
        cursor: state.cursor === i,
      });
    }
  }

  function drawTopBar(state, best) {
    context.fillStyle = '#1d1206';
    context.fillRect(0, 0, FIELD.width, 60);
    context.fillStyle = PALETTE.accent;
    context.fillRect(0, 60, FIELD.width, 3);
    text('LEXICON FORGE', 14, 26, 24, PALETTE.text, 'left', '900');
    text('Fuse two ore words that share a letter — forge the recipe book', 14, 48, 13, PALETTE.muted, 'left');
    text('SCORE', 640, 22, 12, PALETTE.muted, 'center', '700');
    text(String(state.score), 640, 50, 26, PALETTE.text, 'center', '800');
    text('BEST', 760, 22, 12, PALETTE.muted, 'center', '700');
    text(String(Math.max(best, state.score)), 760, 50, 26, PALETTE.gold, 'center', '800');
    const mins = Math.floor(state.timeLeft / 60);
    const secs = Math.floor(state.timeLeft % 60);
    const timeColor = state.timeLeft <= 15 ? PALETTE.danger : PALETTE.text;
    text('TIME', 900, 22, 12, PALETTE.muted, 'center', '700');
    text(`${mins}:${String(secs).padStart(2, '0')}`, 900, 50, 26, timeColor, 'center', '800');
    const heatLabel = state.heat >= SCORE.overheatAt ? 'OVERHEAT!' : state.heat >= SCORE.perfectHeatLow && state.heat <= SCORE.perfectHeatHigh ? 'PERFECT HEAT' : 'HEAT RISING';
    const heatColor = state.heat >= SCORE.overheatAt ? PALETTE.danger : state.heat >= SCORE.perfectHeatLow && state.heat <= SCORE.perfectHeatHigh ? PALETTE.word : PALETTE.muted;
    text(`HEAT ${Math.round(state.heat)}°`, 1010, 26, 13, heatColor, 'left', '700');
    text(heatLabel, 1010, 48, 13, heatColor, 'left', '700');
  }

  function drawLeftPanel(state) {
    const x = LEFT_PANEL.x;
    panel(x, LEFT_PANEL.y, LEFT_PANEL.w, 330, 'RECIPE BOOK — FORGE THEM ALL');
    let y = LEFT_PANEL.y + 48;
    for (const recipe of RECIPES) {
      const done = state.forged.includes(recipe.word);
      text(done ? '✓' : '○', x + 10, y, 14, done ? PALETTE.word : PALETTE.muted, 'left', '800');
      text(recipe.word, x + 30, y, 15, done ? PALETTE.muted : PALETTE.text, 'left', '800');
      text(`+${recipe.points}`, x + LEFT_PANEL.w - 10, y, 13, PALETTE.gold, 'right', '700');
      text(`${recipe.left} + ${recipe.right}`, x + 30, y + 17, 11, PALETTE.muted, 'left');
      y += 34;
    }
    text(`${state.forged.length}/${RECIPES.length} forged`, x + 10, LEFT_PANEL.y + 322, 13, PALETTE.word, 'left', '700');
    const ruleY = LEFT_PANEL.y + 342;
    panel(x, ruleY, LEFT_PANEL.w, 200, 'THE FUSE RULE');
    const rules = [
      'The end of the LEFT ore must be',
      'the start of the RIGHT ore.',
      '',
      'STAR + ART share AR,',
      'so STAR + T = START.',
      '',
      'A fused word that is no word',
      'at all becomes SLAG.',
    ];
    let ry = ruleY + 46;
    for (const line of rules) {
      text(line, x + 10, ry, 12, line.startsWith('STAR') ? PALETTE.word : PALETTE.text, 'left');
      ry += 18;
    }
  }

  function drawRightPanel(state) {
    const x = RIGHT_PANEL.x;
    const w = RIGHT_PANEL.w;
    panel(x, RIGHT_PANEL.y, w, 240, 'THE FURNACE');
    text('HEAT', x + 10, RIGHT_PANEL.y + 46, 12, PALETTE.muted, 'left', '700');
    text(`${Math.round(state.heat)}°`, x + w - 10, RIGHT_PANEL.y + 46, 14, PALETTE.text, 'right', '800');
    // The heat bar, with the perfect zone (40–80) marked in green on the track.
    const barX = x + 10;
    const barY = RIGHT_PANEL.y + 54;
    const barW = w - 20;
    context.fillStyle = '#0f0a04';
    context.fillRect(barX, barY, barW, 22);
    context.fillStyle = 'rgba(139,226,139,0.25)';
    context.fillRect(barX + barW * (SCORE.perfectHeatLow / 100), barY, barW * ((SCORE.perfectHeatHigh - SCORE.perfectHeatLow) / 100), 22);
    const heatColor = state.heat >= SCORE.overheatAt ? PALETTE.heatHot : state.heat >= SCORE.perfectHeatLow ? PALETTE.heatGood : PALETTE.heatCool;
    context.fillStyle = heatColor;
    context.fillRect(barX, barY, Math.max(0, Math.min(1, state.heat / 100)) * barW, 22);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(barX + 0.5, barY + 0.5, barW - 1, 21);
    text('40–80° = PERFECT: forges pay ×1.5', x + 10, RIGHT_PANEL.y + 100, 11, PALETTE.muted, 'left');
    text('90°+ = OVERHEAT: +1 slag a fuse', x + 10, RIGHT_PANEL.y + 118, 11, PALETTE.muted, 'left');
    text('SLAG BIN', x + 10, RIGHT_PANEL.y + 148, 12, PALETTE.muted, 'left', '700');
    text(`${Math.min(state.slag, SLAG.max)}/${SLAG.max} — full cools the furnace`, x + w - 10, RIGHT_PANEL.y + 148, 11, state.slag >= 3 ? PALETTE.danger : PALETTE.text, 'right');
    for (let i = 0; i < SLAG.max; i += 1) {
      context.fillStyle = i < state.slag ? PALETTE.danger : '#2a2113';
      context.beginPath();
      context.roundRect(x + 10 + i * 40, RIGHT_PANEL.y + 158, 34, 22, 4);
      context.fill();
      context.strokeStyle = PALETTE.panelEdge;
      context.stroke();
    }
    text('COMBO', x + 10, RIGHT_PANEL.y + 206, 12, PALETTE.muted, 'left', '700');
    text(state.combo > 0 ? `x${state.combo}  (next forge ×${1 + Math.min(state.combo, 3)})` : '— forge in a row —', x + w - 10, RIGHT_PANEL.y + 206, 13, PALETTE.word, 'right', '700');
    const qY = LAYOUT.quenchButton.y;
    const qRect = LAYOUT.quenchButton;
    panel(x, RIGHT_PANEL.y + 252, w, 78, 'HOW HEAT MOVES');
    text('Recipe +12° · scrap +8° · slag +18°', x + 10, RIGHT_PANEL.y + 296, 12, PALETTE.text, 'left');
    text('A quench drops the heat to 25°.', x + 10, RIGHT_PANEL.y + 316, 12, PALETTE.text, 'left');
    context.beginPath();
    context.roundRect(qRect.x, qRect.y, qRect.w, qRect.h, 8);
    context.fillStyle = state.quenchesLeft > 0 ? PALETTE.ice : '#3a2c18';
    context.fill();
    context.strokeStyle = state.quenchesLeft > 0 ? '#dff4ff' : PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text(state.quenchesLeft > 0 ? `❄ QUENCH (Q) — ${state.quenchesLeft} left` : '❄ NO QUENCH LEFT', qRect.x + qRect.w / 2, qRect.y + 28, 14, state.quenchesLeft > 0 ? '#12202e' : PALETTE.muted, 'center', '800');
    const statsY = qY + 56;
    panel(x, statsY, w, 118, 'ROUND SO FAR');
    text(`Forged ${state.forged.length} · scrap ${state.scraps.length}`, x + 10, statsY + 46, 13, PALETTE.text);
    text(`Fuses ${state.fuses} · slag ${state.slagFuses}`, x + 10, statsY + 70, 13, PALETTE.text);
    text(`Best combo x${state.bestCombo} · peak heat ${Math.round(state.peakHeat)}°`, x + 10, statsY + 94, 13, PALETTE.text);
  }

  function drawBottomBar() {
    context.fillStyle = '#1d1206';
    context.fillRect(0, 664, FIELD.width, 56);
    context.fillStyle = PALETTE.accent;
    context.fillRect(0, 664, FIELD.width, 2);
    text('CLICK ore — load it · CLICK slot — unload it', 16, 692, 13, PALETTE.text, 'left', '700');
    text('← → ↑ ↓ + ENTER — pick from the bin', 330, 692, 13, PALETTE.text, 'left', '700');
    text('SPACE — fuse', 620, 692, 13, PALETTE.word, 'left', '700');
    text('Q — quench', 720, 692, 13, PALETTE.ice, 'left', '700');
    text('P — pause', 830, 692, 13, PALETTE.text, 'left', '700');
    text('Recipes pay length² × 10 · combo × up to 4', 16, 712, 12, PALETTE.muted, 'left');
    text('The overlap is the wordplay — shared letters fuse, the rest is slag.', 560, 712, 12, PALETTE.muted, 'left');
  }

  function drawField(state, preview) {
    drawForgeFloor();
    drawSlots(state, preview);
    drawFuseButton(state, preview);
    drawResult(state);
    drawOreBin(state);
    drawMoment(state);
  }

  function drawTitle(state, best, bestWord, runs) {
    const preview = null;
    drawForgeFloor();
    drawSlots(state, preview);
    drawFuseButton(state, preview);
    drawResult(state);
    drawOreBin(state);
    context.fillStyle = 'rgba(10,6,2,0.82)';
    context.fillRect(PLAY.left, PLAY.top, PLAY.right - PLAY.left, PLAY.bottom - PLAY.top);
    const cx = (PLAY.left + PLAY.right) / 2;
    text('LEXICON FORGE', cx, 170, 54, PALETTE.text, 'center', '900');
    text('Two ore words go in. One new word comes out — if they share a letter.', cx, 200, 16, PALETTE.accent, 'center', '700');
    panel(300, 228, 680, 240, 'HOW TO PLAY — READ THIS, THEN FORGE');
    const lines = [
      ['1  LOAD', 'Click an ore word (or ← → + ENTER) to load it into a slot.'],
      ['2  SHARE', 'The end of the LEFT ore must be the start of the RIGHT ore.'],
      ['3  FUSE', 'SPACE fuses them: STAR + ART share AR, so STAR + T = START.'],
      ['4  FORGE', 'A fused word in the recipe book is forged and scored.'],
      ['TWIST', 'Heat 40–80° is PERFECT: forges pay ×1.5. At 90°+ every fuse adds slag.'],
      ['TWIST', 'A fused word that is no word at all is SLAG. 5 slag cools the furnace.'],
    ];
    let y = 268;
    for (const [head, body] of lines) {
      text(head, 322, y, 14, PALETTE.word, 'left', '800');
      text(body, 420, y, 14, PALETTE.text, 'left');
      y += 32;
    }
    panel(300, 484, 330, 92, 'RECORDS');
    text(`Best score  ${Math.max(best, state.score)}`, 318, 522, 15, PALETTE.text, 'left', '700');
    text(`Best forge  ${bestWord || '—'}`, 318, 548, 15, PALETTE.text, 'left', '700');
    text(`Runs played  ${runs}`, 318, 570, 15, PALETTE.text, 'left', '700');
    panel(646, 484, 334, 92, 'THIS ROUND');
    text('120 seconds · 8 recipes · 18 ores', 664, 522, 14, PALETTE.text, 'left', '700');
    text('Perfect heat ×1.5 · 3 quenches', 664, 548, 14, PALETTE.text, 'left', '700');
    text('3 master smith boons for next run', 664, 570, 14, PALETTE.text, 'left', '700');
    text('PRESS SPACE OR CLICK TO START', cx, 622, 20, PALETTE.gold, 'center', '900');
  }

  function tallyLines(state) {
    const recipePoints = state.forged.reduce((sum, word) => {
      const recipe = RECIPES.find((r) => r.word === word);
      return sum + (recipe ? recipe.points : 0);
    }, 0);
    const scrapPoints = state.scraps.reduce((sum, s) => sum + s.points, 0);
    return [
      ['Recipes forged', `${state.forged.length}/8 · base +${recipePoints} (before combo & heat)`],
      ['Best forge', state.longestForge ? `${state.longestForge} (${state.longestForge.length} letters)` : '—'],
      ['Scrap words', state.scraps.length > 0 ? state.scraps.map((s) => s.word).join(', ') + ` · +${scrapPoints}` : '—'],
      ['Best combo', `x${state.bestCombo}`],
      ['Fuses · slag fuses', `${state.fuses} · ${state.slagFuses}`],
      ['Quenches used · peak heat', `${state.quenchesUsed} · ${Math.round(state.peakHeat)}°`],
    ];
  }

  function drawOver(state, best, isNewBest) {
    drawForgeFloor();
    drawSlots(state, null);
    drawFuseButton(state, null);
    drawResult(state);
    drawOreBin(state);
    context.fillStyle = 'rgba(10,6,2,0.9)';
    context.fillRect(PLAY.left, PLAY.top, PLAY.right - PLAY.left, PLAY.bottom - PLAY.top);
    const cx = (PLAY.left + PLAY.right) / 2;
    text(state.overReason === 'slag' ? 'THE FURNACE COOLS!' : 'TIME’S UP!', cx, 150, 40, state.overReason === 'slag' ? PALETTE.danger : PALETTE.text, 'center', '900');
    text(state.overReason === 'slag' ? 'Five slag and the fire dies — Mara banks the coals and tries again.' : 'The fire burns down. Mara counts what she forged.', cx, 178, 15, PALETTE.muted, 'center');
    text(`SCORE  ${state.score}`, cx, 232, 30, PALETTE.text, 'center', '800');
    text(`GRADE ${gradeFor(state.score)}`, cx, 266, 20, PALETTE.gold, 'center', '900');
    if (isNewBest) text('★ NEW BEST! ★', cx, 296, 18, PALETTE.gold, 'center', '900');
    panel(300, 312, 680, 190, 'THE TALLY — WHERE THE POINTS CAME FROM');
    let y = 350;
    for (const [label, value] of tallyLines(state)) {
      text(label, 322, y, 15, PALETTE.muted, 'left');
      text(value, 958, y, 15, PALETTE.text, 'right', '700');
      y += 26;
    }
    text('CHOOSE A BOON FOR YOUR NEXT RUN', cx, 540, 16, PALETTE.accent, 'center', '900');
    const cards = [
      ['COOL CORE', 'Fuses add 3 less heat'],
      ['DEEP BIN', '+2 quenches a round'],
      ['MASTER SMITH', 'Recipes pay +25%'],
    ];
    let cardX = 300;
    for (const [name, desc] of cards) {
      panel(cardX, 556, 216, 72, '');
      text(name, cardX + 108, 588, 15, PALETTE.text, 'center', '900');
      text(desc, cardX + 108, 612, 12, PALETTE.muted, 'center');
      cardX += 232;
    }
    text('PRESS SPACE OR CLICK FOR ANOTHER RUN', cx, 662, 16, PALETTE.gold, 'center', '900');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(10,6,2,0.7)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 350, 44, PALETTE.text, 'center', '900');
    text('Press P or SPACE to keep forging', FIELD.width / 2, 390, 16, PALETTE.muted, 'center');
  }

  /** Client (mouse) coordinates to logical field coordinates, for clicks. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    return {
      x: ((clientX - rect.left) * ratio - view.x) / view.scale,
      y: ((clientY - rect.top) * ratio - view.y) / view.scale,
    };
  }

  function draw(state, screen, best, extra) {
    resize();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) drawTitle(state, best, extra?.bestWord ?? '', extra?.runs ?? 0);
    else if (screen === SCREEN_OVER) drawOver(state, best, extra?.isNewBest ?? false);
    else {
      // The live fuse preview: what the two loaded ores would make, if anything.
      const preview = state.slotA !== null && state.slotB !== null ? fuseWords(state.slotA, state.slotB) : null;
      drawField(state, preview);
      drawLeftPanel(state);
      drawRightPanel(state);
      drawBottomBar();
      if (screen === SCREEN_PAUSED) drawPaused();
    }
    // The top bar paints last so nothing of the forge floor ever covers it.
    drawTopBar(state, best);
  }

  return { draw, toLogical };
}
