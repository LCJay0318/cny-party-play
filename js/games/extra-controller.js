import { getOrderedPlayers } from './undercover/engine.js';
import { BLUFF_PACKS } from './bluff_master/prompts.js';
import {
  BLUFF_DEFAULT_SETTINGS,
  buildNewBluffMatch,
  startBluffRound,
  buildBluffVotePhase,
  resolveBluffRound,
  buildBluffGameOver,
  pickBotBluffLie,
  pickBotBluffVote,
} from './bluff_master/engine.js';
import {
  WAVELENGTH_DEFAULT_SETTINGS,
  buildNewWavelengthMatch,
  startWavelengthRound,
  resolveWavelengthRound,
  buildWavelengthGameOver,
  getBotWavelengthClue,
  pickBotWavelengthGuess,
} from './wavelength/engine.js';
import { DRAW_GUESS_PACKS, buildBotDoodleStrokes } from './draw_guess/words.js';
import {
  DRAW_GUESS_DEFAULT_SETTINGS,
  buildNewDrawGuessMatch,
  startDrawGuessRound,
  beginDrawingPhase,
  evaluateDrawGuess,
  buildDrawGuessReveal,
  buildDrawGuessGameOver,
} from './draw_guess/engine.js';
import {
  WEREWOLF_DEFAULT_SETTINGS,
  wwRoleLabel,
  buildWerewolfSecrets,
  buildNewWerewolfMatch,
  resolveNightMain,
  finalizeDawn,
  tallyWerewolfVotes,
  resolveHunterShot,
  buildWerewolfGameOver,
} from './werewolf/engine.js';
import { CODENAMES_PACKS } from './codenames/words.js';
import {
  CODENAMES_DEFAULT_SETTINGS,
  autoAssignCodenamesTeams,
  buildNewCodenamesMatch,
  dealCodenamesBoard,
  resolveCodenamesPick,
  buildBotCodenamesClue,
  pickBotCodenamesTile,
} from './codenames/engine.js';

import { renderBluffView } from '../ui/render-bluff.js';
import { renderWavelengthView } from '../ui/render-wavelength.js';
import { renderDrawGuessView } from '../ui/render-drawguess.js';
import { renderWerewolfView } from '../ui/render-werewolf.js';
import { renderCodenamesView, renderCodenamesHistoryItems } from '../ui/render-codenames.js';
import { renderVoteHistoryCard } from '../ui/vote-history.js';

export const EXTRA_GAME_IDS = new Set([
  'bluff_master',
  'wavelength',
  'draw_guess',
  'werewolf',
  'codenames',
]);

export function attachExtraDefaultSettings(initialRoom) {
  initialRoom.bluffSettings = { ...BLUFF_DEFAULT_SETTINGS };
  initialRoom.wavelengthSettings = { ...WAVELENGTH_DEFAULT_SETTINGS };
  initialRoom.drawGuessSettings = { ...DRAW_GUESS_DEFAULT_SETTINGS };
  initialRoom.werewolfSettings = { ...WEREWOLF_DEFAULT_SETTINGS };
  initialRoom.codenamesSettings = { ...CODENAMES_DEFAULT_SETTINGS };
}

/**
 * 啟動 5 款新遊戲的全新對局
 */
export async function startExtraGameMatch({ gameId, state }) {
  if (!EXTRA_GAME_IDS.has(gameId)) return false;

  if (gameId === 'bluff_master') {
    const { nextPublicPatch, hostMeta } = buildNewBluffMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.writeHostMeta(state.roomCode, hostMeta);
    await state.transport.updatePublic(state.roomCode, nextPublicPatch);
    return true;
  }

  if (gameId === 'wavelength') {
    const { nextPublicPatch, secretsByUid, hostMeta } = buildNewWavelengthMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.writeHostMeta(state.roomCode, hostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, nextPublicPatch);
    return true;
  }

  if (gameId === 'draw_guess') {
    const { nextPublicPatch, secretsByUid, hostMeta } = buildNewDrawGuessMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.writeHostMeta(state.roomCode, hostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, nextPublicPatch);
    return true;
  }

  if (gameId === 'werewolf') {
    const { nextPublicPatch, secretsByUid, hostMeta } = buildNewWerewolfMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.writeHostMeta(state.roomCode, hostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, nextPublicPatch);
    return true;
  }

  if (gameId === 'codenames') {
    const { nextPublicPatch, secretsByUid, hostMeta } = buildNewCodenamesMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.writeHostMeta(state.roomCode, hostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, nextPublicPatch);
    return true;
  }

  return false;
}

/**
 * 大廳設定欄位 HTML
 */
export function renderExtraLobbySettings(gameId, pub, host) {
  if (gameId === 'bluff_master') {
    const s = { ...BLUFF_DEFAULT_SETTINGS, ...(pub.bluffSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field">
          <label class="field-label" for="bm-pack">冷知識題庫</label>
          <select id="bm-pack" class="select" ${host ? '' : 'disabled'}>
            <option value="all" ${s.pack === 'all' ? 'selected' : ''}>🎲 全部題庫混搭</option>
            <option value="cny" ${s.pack === 'cny' ? 'selected' : ''}>${BLUFF_PACKS.cny.label}</option>
            <option value="trivia" ${s.pack === 'trivia' ? 'selected' : ''}>${BLUFF_PACKS.trivia.label}</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="bm-rounds">本局總題數</label>
          <select id="bm-rounds" class="select" ${host ? '' : 'disabled'}>
            <option value="3" ${s.totalRounds === 3 ? 'selected' : ''}>3 題（快速場）</option>
            <option value="5" ${s.totalRounds === 5 ? 'selected' : ''}>5 題（標準場）</option>
            <option value="7" ${s.totalRounds === 7 ? 'selected' : ''}>7 題（爆笑馬拉松）</option>
          </select>
        </div>
      </div>
    `;
  }

  if (gameId === 'wavelength') {
    const s = { ...WAVELENGTH_DEFAULT_SETTINGS, ...(pub.wavelengthSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field" style="grid-column: 1 / -1;">
          <label class="field-label" for="wl-rounds">本局總題數</label>
          <select id="wl-rounds" class="select" ${host ? '' : 'disabled'}>
            <option value="3" ${s.totalRounds === 3 ? 'selected' : ''}>3 題（暖身場）</option>
            <option value="5" ${s.totalRounds === 5 ? 'selected' : ''}>5 題（標準場）</option>
            <option value="7" ${s.totalRounds === 7 ? 'selected' : ''}>7 題（讀心大賽）</option>
          </select>
        </div>
      </div>
    `;
  }

  if (gameId === 'draw_guess') {
    const s = { ...DRAW_GUESS_DEFAULT_SETTINGS, ...(pub.drawGuessSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field">
          <label class="field-label" for="dg-pack">畫題主題</label>
          <select id="dg-pack" class="select" ${host ? '' : 'disabled'}>
            <option value="all" ${s.wordPack === 'all' ? 'selected' : ''}>🎲 全題庫混搭</option>
            <option value="cny" ${s.wordPack === 'cny' ? 'selected' : ''}>${DRAW_GUESS_PACKS.cny.label}</option>
            <option value="food" ${s.wordPack === 'food' ? 'selected' : ''}>${DRAW_GUESS_PACKS.food.label}</option>
            <option value="life" ${s.wordPack === 'life' ? 'selected' : ''}>${DRAW_GUESS_PACKS.life.label}</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="dg-rounds">總作畫輪數</label>
          <select id="dg-rounds" class="select" ${host ? '' : 'disabled'}>
            <option value="3" ${s.totalRounds === 3 ? 'selected' : ''}>3 輪（快玩）</option>
            <option value="4" ${s.totalRounds === 4 ? 'selected' : ''}>4 輪（標準）</option>
            <option value="6" ${s.totalRounds === 6 ? 'selected' : ''}>6 輪（熱鬧場）</option>
          </select>
        </div>
        <div class="field" style="grid-column: 1 / -1;">
          <label class="field-label" for="dg-seconds">每輪限時</label>
          <select id="dg-seconds" class="select" ${host ? '' : 'disabled'}>
            <option value="45" ${s.roundSeconds === 45 ? 'selected' : ''}>45 秒（緊張刺激）</option>
            <option value="60" ${s.roundSeconds === 60 ? 'selected' : ''}>60 秒（標準）</option>
            <option value="90" ${s.roundSeconds === 90 ? 'selected' : ''}>90 秒（輕鬆作畫）</option>
          </select>
        </div>
      </div>
    `;
  }

  if (gameId === 'werewolf') {
    const s = { ...WEREWOLF_DEFAULT_SETTINGS, ...(pub.werewolfSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field">
          <label class="field-label" for="ww-witch">女巫角色（5人+）</label>
          <select id="ww-witch" class="select" ${host ? '' : 'disabled'}>
            <option value="1" ${s.enableWitch ? 'selected' : ''}>開啟（解藥＋毒藥）</option>
            <option value="0" ${!s.enableWitch ? 'selected' : ''}>關閉（精簡版）</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="ww-hunter">獵人角色（7人+）</label>
          <select id="ww-hunter" class="select" ${host ? '' : 'disabled'}>
            <option value="1" ${s.enableHunter ? 'selected' : ''}>開啟（出局可開槍）</option>
            <option value="0" ${!s.enableHunter ? 'selected' : ''}>關閉</option>
          </select>
        </div>
      </div>
    `;
  }

  if (gameId === 'codenames') {
    const s = { ...CODENAMES_DEFAULT_SETTINGS, ...(pub.codenamesSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field">
          <label class="field-label" for="cn-pack">特務詞庫</label>
          <select id="cn-pack" class="select" ${host ? '' : 'disabled'}>
            <option value="all" ${s.wordPack === 'all' ? 'selected' : ''}>🎲 全詞庫混搭</option>
            <option value="cny" ${s.wordPack === 'cny' ? 'selected' : ''}>${CODENAMES_PACKS.cny.label}</option>
            <option value="classic" ${s.wordPack === 'classic' ? 'selected' : ''}>${CODENAMES_PACKS.classic.label}</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="cn-size">盤面大小</label>
          <select id="cn-size" class="select" ${host ? '' : 'disabled'}>
            <option value="20" ${s.gridSize === 20 ? 'selected' : ''}>4×5（20 格・手機大字）</option>
            <option value="25" ${s.gridSize === 25 ? 'selected' : ''}>5×5（25 格・經典完整）</option>
          </select>
        </div>
      </div>
    `;
  }

  return null;
}

/**
 * 綁定大廳設定變更事件
 */
export function bindExtraLobbySettings(gameId, state) {
  if (gameId === 'bluff_master') {
    const update = async () => {
      await state.transport.updatePublic(state.roomCode, {
        bluffSettings: {
          pack: document.getElementById('bm-pack')?.value || 'all',
          totalRounds: Number(document.getElementById('bm-rounds')?.value || 5),
        },
      });
    };
    ['bm-pack', 'bm-rounds'].forEach((id) => document.getElementById(id)?.addEventListener('change', update));
    return true;
  }

  if (gameId === 'wavelength') {
    const update = async () => {
      await state.transport.updatePublic(state.roomCode, {
        wavelengthSettings: {
          totalRounds: Number(document.getElementById('wl-rounds')?.value || 5),
        },
      });
    };
    document.getElementById('wl-rounds')?.addEventListener('change', update);
    return true;
  }

  if (gameId === 'draw_guess') {
    const update = async () => {
      await state.transport.updatePublic(state.roomCode, {
        drawGuessSettings: {
          wordPack: document.getElementById('dg-pack')?.value || 'all',
          totalRounds: Number(document.getElementById('dg-rounds')?.value || 4),
          roundSeconds: Number(document.getElementById('dg-seconds')?.value || 60),
        },
      });
    };
    ['dg-pack', 'dg-rounds', 'dg-seconds'].forEach((id) =>
      document.getElementById(id)?.addEventListener('change', update)
    );
    return true;
  }

  if (gameId === 'werewolf') {
    const update = async () => {
      await state.transport.updatePublic(state.roomCode, {
        werewolfSettings: {
          enableWitch: document.getElementById('ww-witch')?.value === '1',
          enableHunter: document.getElementById('ww-hunter')?.value === '1',
        },
      });
    };
    ['ww-witch', 'ww-hunter'].forEach((id) => document.getElementById(id)?.addEventListener('change', update));
    return true;
  }

  if (gameId === 'codenames') {
    const update = async () => {
      await state.transport.updatePublic(state.roomCode, {
        codenamesSettings: {
          wordPack: document.getElementById('cn-pack')?.value || 'all',
          gridSize: Number(document.getElementById('cn-size')?.value || 20),
        },
      });
    };
    ['cn-pack', 'cn-size'].forEach((id) => document.getElementById(id)?.addEventListener('change', update));
    return true;
  }

  return false;
}

/**
 * 房主自動化狀態協調器（支援 5 款新遊戲 + AI 試玩機器人）
 */
export async function runExtraHostCoordination({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return false;
  const pub = state.publicState;
  const game = pub.game;
  const actions = state.actions || {};
  const phase = game?.phase || '';

  // ==================== 4. 唬爛王 ====================
  if (phase === 'bm_write') {
    const players = getOrderedPlayers(pub);
    const roundKey = `${game.matchId}_${game.round}`;
    const botsNeed = players.filter((p) => p.isBot && actions[p.id]?.bmLieKey !== roundKey);

    if (botsNeed.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'bm_write') return;
        const meta = await getOrLoadHostMeta();
        const usedTexts = [];
        for (const bot of botsNeed) {
          const lie = pickBotBluffLie(meta, usedTexts);
          usedTexts.push(lie);
          await state.transport.submitAction(state.roomCode, bot.id, {
            bmLieKey: roundKey,
            bmLieText: lie,
          });
        }
      }, 750);
    }

    const submittedIds = players
      .filter((p) => actions[p.id]?.bmLieKey === roundKey && actions[p.id]?.bmLieText)
      .map((p) => p.id);

    if (submittedIds.length >= players.length && players.length > 0) {
      await hostCollectBluffLies({ state, isHost, getOrLoadHostMeta });
      return true;
    }

    const prev = game.submittedIds || [];
    if (submittedIds.length !== prev.length || submittedIds.some((id) => !prev.includes(id))) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, { game: { ...game, submittedIds } });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return true;
  }

  if (phase === 'bm_vote') {
    const players = getOrderedPlayers(pub);
    const roundKey = `${game.matchId}_${game.round}`;
    const botsNeed = players.filter((p) => p.isBot && actions[p.id]?.bmVoteKey !== roundKey);

    if (botsNeed.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'bm_vote') return;
        const meta = await getOrLoadHostMeta();
        for (const bot of botsNeed) {
          const pick = pickBotBluffVote(meta?.optionMeta || [], bot.id);
          if (pick) {
            await state.transport.submitAction(state.roomCode, bot.id, {
              bmVoteKey: roundKey,
              bmVoteOptId: pick,
            });
          }
        }
      }, 750);
    }

    const votedIds = players
      .filter((p) => actions[p.id]?.bmVoteKey === roundKey && actions[p.id]?.bmVoteOptId)
      .map((p) => p.id);

    if (votedIds.length >= players.length && players.length > 0) {
      await hostResolveBluffVotes({ state, isHost, getOrLoadHostMeta });
      return true;
    }

    const prev = game.votedIds || [];
    if (votedIds.length !== prev.length || votedIds.some((id) => !prev.includes(id))) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, { game: { ...game, votedIds } });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return true;
  }

  // ==================== 5. 心靈感應 ====================
  if (phase === 'wl_clue') {
    const roundKey = `${game.matchId}_${game.round}`;
    const psychicId = game.psychicId;
    const pAct = actions[psychicId];

    if (pAct?.wlClueKey === roundKey && pAct.wlClueText) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: {
            ...game,
            phase: 'wl_guess',
            clueText: String(pAct.wlClueText).trim().slice(0, 12),
            guessedIds: [],
          },
        });
      } finally {
        state.hostTransitionLock = false;
      }
      return true;
    }

    if (pub.players?.[psychicId]?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'wl_clue') return;
        const meta = await getOrLoadHostMeta();
        await state.transport.submitAction(state.roomCode, psychicId, {
          wlClueKey: roundKey,
          wlClueText: getBotWavelengthClue(meta),
        });
      }, 1100);
    }
    return true;
  }

  if (phase === 'wl_guess') {
    const roundKey = `${game.matchId}_${game.round}`;
    const guesserIds = game.guesserIds || [];
    const botsNeed = guesserIds.filter((uid) => pub.players?.[uid]?.isBot && actions[uid]?.wlGuessKey !== roundKey);

    if (botsNeed.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'wl_guess') return;
        const meta = await getOrLoadHostMeta();
        for (const botId of botsNeed) {
          await state.transport.submitAction(state.roomCode, botId, {
            wlGuessKey: roundKey,
            wlGuessPos: pickBotWavelengthGuess(meta),
          });
        }
      }, 800);
    }

    const guessedIds = guesserIds.filter(
      (uid) => actions[uid]?.wlGuessKey === roundKey && typeof actions[uid]?.wlGuessPos === 'number'
    );

    if (guessedIds.length >= guesserIds.length && guesserIds.length > 0) {
      await hostResolveWavelength({ state, isHost, getOrLoadHostMeta });
      return true;
    }

    const prev = game.guessedIds || [];
    if (guessedIds.length !== prev.length || guessedIds.some((id) => !prev.includes(id))) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, { game: { ...game, guessedIds } });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return true;
  }

  // ==================== 6. 你畫我猜 ====================
  if (phase === 'dg_pick') {
    const roundKey = `${game.matchId}_${game.round}`;
    const drawerId = game.drawerId;
    const dAct = actions[drawerId];

    if (dAct?.dgPickKey === roundKey && dAct.dgWord) {
      await hostStartDrawing({ state, isHost, getOrLoadHostMeta, chosenWord: dAct.dgWord });
      return true;
    }

    if (pub.players?.[drawerId]?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'dg_pick') return;
        const meta = await getOrLoadHostMeta();
        const pick = meta?.candidates?.[0]?.word || '紅包';
        await hostStartDrawing({ state, isHost, getOrLoadHostMeta, chosenWord: pick });
      }, 950);
    }
    return true;
  }

  if (phase === 'dg_draw') {
    const roundKey = `${game.matchId}_${game.round}`;
    const drawerId = game.drawerId;
    const guesserIds = game.guesserIds || [];
    const meta = await getOrLoadHostMeta();

    // 1. 檢查時間是否到了
    const elapsed = (Date.now() - (game.drawStartedAt || Date.now())) / 1000;
    if (elapsed >= (game.roundSeconds || 60)) {
      await hostFinishDrawRound({ state, isHost, getOrLoadHostMeta });
      return true;
    }

    // 2. 同步非房主畫師的筆畫
    const dAct = actions[drawerId];
    if (dAct?.dgStrokeKey === roundKey && dAct.dgStrokeTs > (state.handledDgStrokeTs || 0)) {
      state.handledDgStrokeTs = dAct.dgStrokeTs;
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: { ...game, strokes: dAct.dgStrokes || [] },
        });
      } finally {
        state.hostTransitionLock = false;
      }
      return true;
    }

    // 3. 處理玩家送出的猜詞
    let newestGuess = null;
    guesserIds.forEach((uid) => {
      const act = actions[uid];
      if (act?.dgGuessKey === roundKey && act.dgGuessTs > (state.handledDgGuessTs?.[uid] || 0) && act.dgGuessText) {
        if (!newestGuess || act.dgGuessTs < newestGuess.ts) {
          newestGuess = { uid, ts: act.dgGuessTs, text: act.dgGuessText };
        }
      }
    });

    if (newestGuess) {
      if (!state.handledDgGuessTs) state.handledDgGuessTs = {};
      state.handledDgGuessTs[newestGuess.uid] = newestGuess.ts;
      const res = evaluateDrawGuess(pub, meta, newestGuess.uid, newestGuess.text);
      if (res) {
        state.hostTransitionLock = true;
        try {
          const allSolved = res.solvedIds.length >= guesserIds.length && guesserIds.length > 0;
          if (allSolved) {
            const tempPub = { ...pub, game: { ...game, ...res } };
            const revealPatch = buildDrawGuessReveal(tempPub, meta);
            await state.transport.updatePublic(state.roomCode, revealPatch);
          } else {
            await state.transport.updatePublic(state.roomCode, {
              game: { ...game, ...res },
            });
          }
        } finally {
          state.hostTransitionLock = false;
        }
        return true;
      }
    }

    // 4. 若畫師是 AI 機器人，自動畫出簡筆畫
    if (pub.players?.[drawerId]?.isBot && (!game.strokes || game.strokes.length === 0) && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'dg_draw') return;
        const m = await getOrLoadHostMeta();
        const botStrokes = buildBotDoodleStrokes(m?.secretWord || '');
        state.hostTransitionLock = true;
        try {
          await state.transport.updatePublic(state.roomCode, {
            game: { ...state.publicState.game, strokes: botStrokes },
          });
        } finally {
          state.hostTransitionLock = false;
        }
      }, 900);
    }

    // 5. 若有 AI 機器人猜題者還沒猜對，畫出筆畫後偶爾模擬猜詞
    const solvedSet = new Set(game.solvedIds || []);
    const unsolvedBots = guesserIds.filter((uid) => pub.players?.[uid]?.isBot && !solvedSet.has(uid));
    if (unsolvedBots.length > 0 && (game.strokes || []).length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'dg_draw') return;
        const m = await getOrLoadHostMeta();
        const botId = unsolvedBots[0];
        const guessWord = Math.random() < 0.72 ? m?.secretWord || '紅包' : '是不是湯圓？';
        await state.transport.submitAction(state.roomCode, botId, {
          dgGuessKey: roundKey,
          dgGuessText: guessWord,
          dgGuessTs: Date.now(),
        });
      }, 1700);
    }
    return true;
  }

  // ==================== 7. 迷你狼人殺 ====================
  if (phase === 'ww_role') {
    const players = getOrderedPlayers(pub);
    const readyIds = players
      .filter((p) => p.isBot || actions[p.id]?.wwReadyMatchId === game.matchId)
      .map((p) => p.id);

    if (readyIds.length >= players.length && players.length >= 4) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: { ...game, readyIds, phase: 'ww_night_main', nightActedIds: [] },
        });
      } finally {
        state.hostTransitionLock = false;
      }
      return true;
    }

    const prev = game.readyIds || [];
    if (readyIds.length !== prev.length || readyIds.some((id) => !prev.includes(id))) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, { game: { ...game, readyIds } });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return true;
  }

  if (phase === 'ww_night_main') {
    const meta = await getOrLoadHostMeta();
    const rolesByUid = meta?.rolesByUid || {};
    const deadSet = new Set(game.deadIds || []);
    const players = getOrderedPlayers(pub);
    const alive = players.filter((p) => !deadSet.has(p.id));
    const nightKey = `${game.matchId}_${game.round}`;

    const aliveWolves = alive.filter((p) => rolesByUid[p.id] === 'wolf');
    const aliveSeer = alive.find((p) => rolesByUid[p.id] === 'seer');

    // 1. 即時同步狼隊友瞄準標記與一鍵暗號（僅寫入狼人的 secrets/{uid}，好人絕不可見）
    const curBoard =
      meta?.wolfBoard && meta.wolfBoard.round === game.round
        ? meta.wolfBoard
        : { round: game.round, aims: {}, signals: [] };
    const nextAims = {};
    let boardChanged = !meta?.wolfBoard || meta.wolfBoard.round !== game.round;
    const nextSignals = Array.isArray(curBoard.signals) ? [...curBoard.signals] : [];
    if (!state.handledWwSigTs) state.handledWwSigTs = {};

    aliveWolves.forEach((w) => {
      const act = actions[w.id];
      const aimId =
        act?.wwKillKey === nightKey && act.wwKillTarget
          ? act.wwKillTarget
          : act?.wwAimKey === nightKey && act.wwAimTarget
            ? act.wwAimTarget
            : null;
      if (aimId) {
        nextAims[w.id] = aimId;
      }
      if ((curBoard.aims?.[w.id] || null) !== (aimId || null)) {
        boardChanged = true;
      }
      if (act?.wwSigKey === nightKey && act.wwSigLabel && act.wwSigTs > (state.handledWwSigTs[w.id] || 0)) {
        state.handledWwSigTs[w.id] = act.wwSigTs;
        nextSignals.push({
          wolfId: w.id,
          wolfName: `${w.avatar || ''}${w.name || '狼隊友'}`,
          label: String(act.wwSigLabel).slice(0, 20),
          ts: act.wwSigTs,
        });
        boardChanged = true;
      }
    });

    if (boardChanged && meta) {
      const trimmedSignals = nextSignals.slice(-8);
      const nextMeta = {
        ...meta,
        round: game.round,
        wolfBoard: { round: game.round, aims: nextAims, signals: trimmedSignals },
      };
      state.hostMetaCache = nextMeta;
      const allSecrets = buildWerewolfSecrets(game.matchId, players, nextMeta, null);
      const wolfOnlySecrets = {};
      aliveWolves.forEach((w) => {
        if (allSecrets[w.id]) wolfOnlySecrets[w.id] = allSecrets[w.id];
      });
      state.hostTransitionLock = true;
      try {
        await state.transport.writeHostMeta(state.roomCode, nextMeta);
        if (Object.keys(wolfOnlySecrets).length > 0) {
          await state.transport.writeSecrets(state.roomCode, wolfOnlySecrets);
        }
      } finally {
        state.hostTransitionLock = false;
      }
    }

    const botWolvesNeed = aliveWolves.filter((p) => p.isBot && actions[p.id]?.wwKillKey !== nightKey);
    const botSeerNeeds = aliveSeer && aliveSeer.isBot && actions[aliveSeer.id]?.wwSeerKey !== nightKey;

    if ((botWolvesNeed.length > 0 || botSeerNeeds) && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'ww_night_main') return;
        const nonWolves = alive.filter((p) => rolesByUid[p.id] !== 'wolf');
        for (const bw of botWolvesNeed) {
          const pool = nonWolves.length > 0 ? nonWolves : alive;
          const target = pool[Math.floor(Math.random() * pool.length)];
          await state.transport.submitAction(state.roomCode, bw.id, {
            wwAimKey: nightKey,
            wwAimTarget: target.id,
            wwKillKey: nightKey,
            wwKillTarget: target.id,
            wwSigKey: nightKey,
            wwSigLabel: '🎯 刀這個！',
            wwSigTs: Date.now(),
          });
        }
        if (botSeerNeeds) {
          const others = alive.filter((p) => p.id !== aliveSeer.id);
          const target = others[Math.floor(Math.random() * others.length)];
          if (target) {
            await state.transport.submitAction(state.roomCode, aliveSeer.id, {
              wwSeerKey: nightKey,
              wwSeerTarget: target.id,
            });
          }
        }
      }, 850);
    }

    const wolvesDone = aliveWolves.filter((w) => actions[w.id]?.wwKillKey === nightKey && actions[w.id]?.wwKillTarget);
    const seerDone = !aliveSeer || (actions[aliveSeer.id]?.wwSeerKey === nightKey && actions[aliveSeer.id]?.wwSeerTarget);

    const actedIds = [
      ...wolvesDone.map((w) => w.id),
      ...(aliveSeer && seerDone ? [aliveSeer.id] : []),
    ];

    if (wolvesDone.length >= aliveWolves.length && seerDone) {
      await hostResolveWerewolfNightMain({ state, isHost, getOrLoadHostMeta });
      return true;
    }

    const prev = game.nightActedIds || [];
    if (actedIds.length !== prev.length || actedIds.some((id) => !prev.includes(id))) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, { game: { ...game, nightActedIds: actedIds } });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return true;
  }

  if (phase === 'ww_night_witch') {
    const meta = await getOrLoadHostMeta();
    const rolesByUid = meta?.rolesByUid || {};
    const deadSet = new Set(game.deadIds || []);
    const players = getOrderedPlayers(pub);
    const witch = players.find((p) => !deadSet.has(p.id) && rolesByUid[p.id] === 'witch');
    const nightKey = `${game.matchId}_${game.round}`;

    if (!witch) {
      await hostResolveWerewolfWitch({ state, isHost, getOrLoadHostMeta, decision: { action: 'skip', poisonTarget: null } });
      return true;
    }

    const wAct = actions[witch.id];
    if (wAct?.wwWitchKey === nightKey && wAct.wwWitchAction) {
      await hostResolveWerewolfWitch({
        state,
        isHost,
        getOrLoadHostMeta,
        decision: { action: wAct.wwWitchAction, poisonTarget: wAct.wwPoisonTarget || null },
      });
      return true;
    }

    if (witch.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'ww_night_witch') return;
        const canHeal = Boolean(meta?.witchPotions?.heal && meta?.pendingKillId);
        const action = canHeal && Math.random() < 0.6 ? 'save' : 'skip';
        await state.transport.submitAction(state.roomCode, witch.id, {
          wwWitchKey: nightKey,
          wwWitchAction: action,
          wwPoisonTarget: null,
        });
      }, 1000);
    }
    return true;
  }

  if (phase === 'ww_hunter') {
    const hunterId = game.hunterPending?.hunterId;
    const hKey = `${game.matchId}_${game.round}_hunter`;
    const hAct = actions[hunterId];
    if (hAct?.wwHunterKey === hKey && hAct.wwHunterTarget) {
      await hostResolveHunter({ state, isHost, getOrLoadHostMeta, targetId: hAct.wwHunterTarget });
      return true;
    }
    if (pub.players?.[hunterId]?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'ww_hunter') return;
        const deadSet = new Set(game.deadIds || []);
        const alive = getOrderedPlayers(pub).filter((p) => !deadSet.has(p.id));
        const pick = alive[Math.floor(Math.random() * alive.length)]?.id || 'skip';
        await hostResolveHunter({ state, isHost, getOrLoadHostMeta, targetId: pick });
      }, 1000);
    }
    return true;
  }

  if (phase === 'ww_vote') {
    const meta = await getOrLoadHostMeta();
    const rolesByUid = meta?.rolesByUid || {};
    const deadSet = new Set(game.deadIds || []);
    const alive = getOrderedPlayers(pub).filter((p) => !deadSet.has(p.id));
    const voteKey = `${game.matchId}_${game.round}`;

    const botsNeed = alive.filter((p) => p.isBot && actions[p.id]?.wwVoteKey !== voteKey);
    if (botsNeed.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'ww_vote') return;
        for (const bot of botsNeed) {
          const isWolf = rolesByUid[bot.id] === 'wolf';
          const candidates = alive.filter((p) => p.id !== bot.id && (!isWolf || rolesByUid[p.id] !== 'wolf'));
          const target = candidates.length > 0 ? candidates[Math.floor(Math.random() * candidates.length)].id : 'skip';
          await state.transport.submitAction(state.roomCode, bot.id, {
            wwVoteKey: voteKey,
            wwVoteTarget: target,
          });
        }
      }, 800);
    }

    const votedIds = alive
      .filter((p) => actions[p.id]?.wwVoteKey === voteKey && actions[p.id]?.wwVoteTarget)
      .map((p) => p.id);

    if (votedIds.length >= alive.length && alive.length > 0) {
      await hostFinalizeWerewolfVotes({ state, isHost, getOrLoadHostMeta });
      return true;
    }

    const prev = game.votedIds || [];
    if (votedIds.length !== prev.length || votedIds.some((id) => !prev.includes(id))) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, { game: { ...game, votedIds } });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return true;
  }

  // ==================== 8. 機密代碼 ====================
  if (phase === 'cn_setup') {
    const setupKey = `${game.matchId}_setup`;
    let newestTeamAct = null;
    Object.entries(actions).forEach(([uid, act]) => {
      if (act?.cnSetupKey === setupKey && act.cnSetupTs > (state.handledCnSetupTs || 0)) {
        if (!newestTeamAct || act.cnSetupTs < newestTeamAct.ts) {
          newestTeamAct = { uid, ts: act.cnSetupTs, type: act.cnSetupType, team: act.cnTeam };
        }
      }
    });
    if (newestTeamAct) {
      state.handledCnSetupTs = newestTeamAct.ts;
      await hostApplyCodenamesSetupAction({ state, isHost, ...newestTeamAct });
    }
    return true;
  }

  if (phase === 'cn_clue') {
    const activeTeam = game.activeTeam;
    const spyId = game.spymasters?.[activeTeam];
    const clueKey = `${game.matchId}_${(game.clueLog || []).length}`;
    const sAct = actions[spyId];

    if (sAct?.cnClueKey === clueKey && sAct.cnClueWord) {
      await hostAcceptCodenamesClue({ state, isHost, word: sAct.cnClueWord, count: sAct.cnClueCount });
      return true;
    }

    if (pub.players?.[spyId]?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'cn_clue') return;
        const meta = await getOrLoadHostMeta();
        const botClue = buildBotCodenamesClue(state.publicState.game, meta);
        await hostAcceptCodenamesClue({ state, isHost, word: botClue.word, count: botClue.count });
      }, 1100);
    }
    return true;
  }

  if (phase === 'cn_guess') {
    const activeTeam = game.activeTeam;
    const teamIds = (game.teams?.[activeTeam] || []).filter((uid) => uid !== game.spymasters?.[activeTeam]);
    const turnKey = `${game.matchId}_${(game.clueLog || []).length}`;

    let newestPick = null;
    teamIds.forEach((uid) => {
      const act = actions[uid];
      if (act?.cnGuessKey === turnKey && act.cnGuessTs > (state.handledCnGuessTs || 0)) {
        if (!newestPick || act.cnGuessTs < newestPick.ts) {
          newestPick = { uid, ts: act.cnGuessTs, pass: Boolean(act.cnPass), idx: act.cnPickIdx };
        }
      }
    });

    if (newestPick) {
      state.handledCnGuessTs = newestPick.ts;
      if (newestPick.pass) {
        await hostPassCodenamesTurn({ state, isHost });
      } else if (typeof newestPick.idx === 'number') {
        await hostPickCodenamesTile({ state, isHost, getOrLoadHostMeta, tileIdx: newestPick.idx, pickerId: newestPick.uid });
      }
      return true;
    }

    // 若本隊特務全部是 AI 機器人，自動幫忙翻牌！
    const allBots = teamIds.length > 0 && teamIds.every((uid) => pub.players?.[uid]?.isBot);
    if (allBots && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'cn_guess') return;
        const meta = await getOrLoadHostMeta();
        const idx = pickBotCodenamesTile(state.publicState.game, meta);
        if (typeof idx === 'number') {
          await hostPickCodenamesTile({ state, isHost, getOrLoadHostMeta, tileIdx: idx, pickerId: teamIds[0] });
        }
      }, 1250);
    }
    return true;
  }

  return false;
}

/* ---------- Host Helper Transitions for the 5 Games ---------- */

async function hostCollectBluffLies({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const { nextGame, nextHostMeta, secretsByUid } = buildBluffVotePhase(pub, actions, meta);
    state.hostMetaCache = nextHostMeta;
    await state.transport.writeHostMeta(state.roomCode, nextHostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, { game: nextGame });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostResolveBluffVotes({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const patch = resolveBluffRound(pub, actions, meta);
    await state.transport.updatePublic(state.roomCode, patch);
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostNextBluffRound({ state, isHost }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const game = pub.game;
    if (game.round >= game.totalRounds) {
      await state.transport.updatePublic(state.roomCode, buildBluffGameOver(pub));
      return;
    }
    const settings = { ...BLUFF_DEFAULT_SETTINGS, ...(pub.bluffSettings || {}) };
    const next = startBluffRound({
      matchId: game.matchId,
      round: game.round + 1,
      totalRounds: game.totalRounds,
      pack: settings.pack,
      usedIds: pub.usedBluffIds || [],
      scores: game.scores || {},
      history: game.history || [],
    });
    state.hostMetaCache = next.hostMeta;
    await state.transport.clearActions(state.roomCode);
    await state.transport.writeHostMeta(state.roomCode, next.hostMeta);
    await state.transport.updatePublic(state.roomCode, {
      usedBluffIds: next.nextUsedIds,
      game: next.game,
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostResolveWavelength({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const patch = resolveWavelengthRound(pub, actions, meta);
    await state.transport.updatePublic(state.roomCode, patch);
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostNextWavelengthRound({ state, isHost }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const game = pub.game;
    if (game.round >= game.totalRounds) {
      await state.transport.updatePublic(state.roomCode, buildWavelengthGameOver(pub));
      return;
    }
    const next = startWavelengthRound({
      matchId: game.matchId,
      round: game.round + 1,
      totalRounds: game.totalRounds,
      psychicOrder: game.psychicOrder || getOrderedPlayers(pub).map((p) => p.id),
      players: getOrderedPlayers(pub),
      usedIds: pub.usedWavelengthIds || [],
      scores: game.scores || {},
      history: game.history || [],
    });
    state.hostMetaCache = next.hostMeta;
    await state.transport.clearActions(state.roomCode);
    await state.transport.writeHostMeta(state.roomCode, next.hostMeta);
    await state.transport.writeSecrets(state.roomCode, next.secretsByUid);
    await state.transport.updatePublic(state.roomCode, {
      usedWavelengthIds: next.nextUsedIds,
      game: next.game,
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostStartDrawing({ state, isHost, getOrLoadHostMeta, chosenWord }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const { nextGame, nextHostMeta, drawerSecret, nextUsedWords } = beginDrawingPhase(pub, meta, chosenWord);
    state.hostMetaCache = nextHostMeta;
    state.handledDgStrokeTs = 0;
    state.handledDgGuessTs = {};
    const secretsByUid = {};
    getOrderedPlayers(pub).forEach((p) => {
      secretsByUid[p.id] =
        p.id === nextGame.drawerId
          ? drawerSecret
          : { gameId: 'draw_guess', matchId: nextGame.matchId, round: nextGame.round, isDrawer: false };
    });
    await state.transport.writeHostMeta(state.roomCode, nextHostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, {
      usedDrawWords: nextUsedWords,
      game: nextGame,
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

export async function hostFinishDrawRound({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  if (state.publicState.game?.phase !== 'dg_draw') return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const patch = buildDrawGuessReveal(pub, meta);
    await state.transport.updatePublic(state.roomCode, patch);
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostNextDrawRound({ state, isHost }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const game = pub.game;
    if (game.round >= game.totalRounds) {
      await state.transport.updatePublic(state.roomCode, buildDrawGuessGameOver(pub));
      return;
    }
    const settings = { ...DRAW_GUESS_DEFAULT_SETTINGS, ...(pub.drawGuessSettings || {}) };
    const next = startDrawGuessRound({
      matchId: game.matchId,
      round: game.round + 1,
      totalRounds: game.totalRounds,
      wordPack: settings.wordPack,
      roundSeconds: settings.roundSeconds,
      drawerOrder: game.drawerOrder || getOrderedPlayers(pub).map((p) => p.id),
      players: getOrderedPlayers(pub),
      usedWords: pub.usedDrawWords || [],
      scores: game.scores || {},
      history: game.history || [],
    });
    state.hostMetaCache = next.hostMeta;
    await state.transport.clearActions(state.roomCode);
    await state.transport.writeHostMeta(state.roomCode, next.hostMeta);
    await state.transport.writeSecrets(state.roomCode, next.secretsByUid);
    await state.transport.updatePublic(state.roomCode, { game: next.game });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostResolveWerewolfNightMain({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const res = resolveNightMain(pub, actions, meta);
    state.hostMetaCache = res.nextHostMeta;
    await state.transport.writeHostMeta(state.roomCode, res.nextHostMeta);
    await state.transport.writeSecrets(state.roomCode, res.secretsByUid);
    if (!res.needsWitch && res.nextGame?.winInfo) {
      const over = buildWerewolfGameOver({ ...pub, game: res.nextGame }, res.nextHostMeta, res.nextGame.dawnText);
      await state.transport.updatePublic(state.roomCode, over);
    } else {
      await state.transport.updatePublic(state.roomCode, { game: res.nextGame });
    }
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostResolveWerewolfWitch({ state, isHost, getOrLoadHostMeta, decision }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const res = finalizeDawn(pub, meta, decision);
    state.hostMetaCache = res.nextHostMeta;
    await state.transport.writeHostMeta(state.roomCode, res.nextHostMeta);
    await state.transport.writeSecrets(state.roomCode, res.secretsByUid);
    if (res.nextGame?.winInfo) {
      const over = buildWerewolfGameOver({ ...pub, game: res.nextGame }, res.nextHostMeta, res.nextGame.dawnText);
      await state.transport.updatePublic(state.roomCode, over);
    } else {
      await state.transport.updatePublic(state.roomCode, { game: res.nextGame });
    }
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostFinalizeWerewolfVotes({ state, isHost, getOrLoadHostMeta }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const patch = tallyWerewolfVotes(pub, actions, meta);
    await state.transport.updatePublic(state.roomCode, patch);
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostResolveHunter({ state, isHost, getOrLoadHostMeta, targetId }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const patch = resolveHunterShot(pub, meta, targetId);
    if (patch.game?.winInfo) {
      const over = buildWerewolfGameOver({ ...pub, game: patch.game }, meta, patch.game.dawnText);
      await state.transport.updatePublic(state.roomCode, over);
    } else {
      await state.transport.updatePublic(state.roomCode, patch);
    }
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostApplyCodenamesSetupAction({ state, isHost, uid, type, team }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const game = state.publicState.game;
  if (game?.phase !== 'cn_setup') return;
  let red = [...(game.teams?.red || [])];
  let blue = [...(game.teams?.blue || [])];
  const spymasters = { ...(game.spymasters || {}) };

  if (type === 'join_team') {
    red = red.filter((id) => id !== uid);
    blue = blue.filter((id) => id !== uid);
    if (team === 'red') red.push(uid);
    else blue.push(uid);
    if (!red.includes(spymasters.red)) spymasters.red = red[0] || null;
    if (!blue.includes(spymasters.blue)) spymasters.blue = blue[0] || null;
  } else if (type === 'become_spy') {
    if (red.includes(uid)) spymasters.red = uid;
    else if (blue.includes(uid)) spymasters.blue = uid;
  }

  state.hostTransitionLock = true;
  try {
    await state.transport.updatePublic(state.roomCode, {
      game: { ...game, teams: { red, blue }, spymasters },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostAcceptCodenamesClue({ state, isHost, word, count }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const game = state.publicState.game;
  if (game?.phase !== 'cn_clue') return;
  const cleanWord = String(word || '').trim().slice(0, 8);
  const num = Number(count);
  const guessesLeft = num === 0 ? 9 : Math.max(1, num) + 1;
  const prevLog = Array.isArray(game.clueLog) ? game.clueLog : [];
  const spyId = game.spymasters?.[game.activeTeam];
  const spyName = state.publicState.players?.[spyId]?.name || '隊長';
  const clueObj = {
    turn: prevLog.length + 1,
    team: game.activeTeam,
    spymasterName: spyName,
    word: cleanWord,
    count: num,
    guessesLeft,
    picks: [],
    endedByPass: false,
  };
  state.hostTransitionLock = true;
  try {
    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...game,
        phase: 'cn_guess',
        currentClue: clueObj,
        clueLog: [...prevLog, clueObj],
        lastEvent: `${game.activeTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}隊長給出線索「${cleanWord}」× ${num === 0 ? '∞' : num}`,
      },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostPickCodenamesTile({ state, isHost, getOrLoadHostMeta, tileIdx, pickerId }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const patch = resolveCodenamesPick(pub, meta, tileIdx, pickerId);
    if (patch) {
      await state.transport.updatePublic(state.roomCode, patch);
    }
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostPassCodenamesTurn({ state, isHost }) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const game = state.publicState.game;
  if (game?.phase !== 'cn_guess') return;
  const other = game.activeTeam === 'red' ? 'blue' : 'red';
  const nextLog = Array.isArray(game.clueLog) ? game.clueLog.map((e) => ({ ...e })) : [];
  if (nextLog.length > 0) {
    nextLog[nextLog.length - 1].endedByPass = true;
  }
  state.hostTransitionLock = true;
  try {
    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...game,
        phase: 'cn_clue',
        activeTeam: other,
        clueLog: nextLog,
        currentClue: null,
        lastEvent: `${game.activeTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}見好就收結束回合，換${other === 'red' ? '🔴 紅隊' : '🔵 藍隊'}！`,
      },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

/**
 * 渲染 5 款新遊戲的各個階段畫面
 */
export function renderExtraGamePhase({
  phase,
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  showToast,
  soundFX,
  handleClaimHost,
  getOrLoadHostMeta,
  rerender,
}) {
  const g = state.publicState.game;

  // 4. 唬爛王
  if (phase === 'bm_write' || phase === 'bm_vote' || phase === 'bm_reveal') {
    const roundKey = `${g.matchId}_${g.round}`;
    renderBluffView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      showToast,
      realAnswerForValidation: isHost() ? state.hostMetaCache?.answer || '' : '',
      onClaimHost: handleClaimHost,
      onSubmitLie: async (text) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          bmLieKey: roundKey,
          bmLieText: text,
        });
      },
      onForceCollectLies: () => hostCollectBluffLies({ state, isHost, getOrLoadHostMeta }),
      onSubmitVote: async (optId) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          bmVoteKey: roundKey,
          bmVoteOptId: optId,
        });
      },
      onForceResolveVotes: () => hostResolveBluffVotes({ state, isHost, getOrLoadHostMeta }),
      onNextRound: () => {
        soundFX.tap();
        hostNextBluffRound({ state, isHost });
      },
    });
    return true;
  }

  // 5. 心靈感應
  if (phase === 'wl_clue' || phase === 'wl_guess' || phase === 'wl_reveal') {
    const roundKey = `${g.matchId}_${g.round}`;
    renderWavelengthView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      showToast,
      onClaimHost: handleClaimHost,
      onSubmitClue: async (clueText) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wlClueKey: roundKey,
          wlClueText: clueText,
        });
      },
      onSubmitGuess: async (pos) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wlGuessKey: roundKey,
          wlGuessPos: pos,
        });
      },
      onForceReveal: () => hostResolveWavelength({ state, isHost, getOrLoadHostMeta }),
      onNextRound: () => {
        soundFX.tap();
        hostNextWavelengthRound({ state, isHost });
      },
    });
    return true;
  }

  // 6. 你畫我猜
  if (phase === 'dg_pick' || phase === 'dg_draw' || phase === 'dg_reveal') {
    const roundKey = `${g.matchId}_${g.round}`;
    renderDrawGuessView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      showToast,
      onClaimHost: handleClaimHost,
      onPickWord: async (word) => {
        soundFX.tap();
        if (isHost()) {
          await hostStartDrawing({ state, isHost, getOrLoadHostMeta, chosenWord: word });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            dgPickKey: roundKey,
            dgWord: word,
          });
        }
      },
      onSyncStrokes: async (strokes) => {
        if (isHost()) {
          await state.transport.updatePublic(state.roomCode, {
            game: { ...state.publicState.game, strokes },
          });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            dgStrokeKey: roundKey,
            dgStrokes: strokes,
            dgStrokeTs: Date.now(),
          });
        }
      },
      onSubmitGuess: async (guessText) => {
        soundFX.tap();
        await state.transport.submitAction(state.roomCode, state.userId, {
          dgGuessKey: roundKey,
          dgGuessText: guessText,
          dgGuessTs: Date.now(),
        });
      },
      onForceReveal: () => hostFinishDrawRound({ state, isHost, getOrLoadHostMeta }),
      onNextRound: () => {
        soundFX.tap();
        hostNextDrawRound({ state, isHost });
      },
    });
    return true;
  }

  // 7. 迷你狼人殺
  if (
    phase === 'ww_role' ||
    phase === 'ww_night_main' ||
    phase === 'ww_night_witch' ||
    phase === 'ww_hunter' ||
    phase === 'ww_day' ||
    phase === 'ww_vote' ||
    phase === 'ww_vote_result'
  ) {
    const nightKey = `${g.matchId}_${g.round}`;
    renderWerewolfView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      soundFX,
      onClaimHost: handleClaimHost,
      onConfirmRole: async (flag) => {
        if (flag === '__rerender__') {
          rerender();
          return;
        }
        soundFX.tap();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwReadyMatchId: g.matchId,
        });
      },
      onSkipRoleReveal: async () => {
        soundFX.tap();
        await state.transport.updatePublic(state.roomCode, {
          game: { ...g, phase: 'ww_night_main', nightActedIds: [] },
        });
      },
      onWolfAim: async (targetId) => {
        soundFX.tap();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwAimKey: nightKey,
          wwAimTarget: targetId,
        });
      },
      onWolfSignal: async (label) => {
        soundFX.tap();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwSigKey: nightKey,
          wwSigLabel: label,
          wwSigTs: Date.now(),
        });
      },
      onWolfKill: async (targetId) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwAimKey: nightKey,
          wwAimTarget: targetId,
          wwKillKey: nightKey,
          wwKillTarget: targetId,
        });
      },
      onSeerInspect: async (targetId) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwSeerKey: nightKey,
          wwSeerTarget: targetId,
        });
      },
      onForceNightMain: () => hostResolveWerewolfNightMain({ state, isHost, getOrLoadHostMeta }),
      onWitchAction: async (action, poisonTarget) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwWitchKey: nightKey,
          wwWitchAction: action,
          wwPoisonTarget: poisonTarget,
        });
      },
      onForceWitch: () =>
        hostResolveWerewolfWitch({ state, isHost, getOrLoadHostMeta, decision: { action: 'skip', poisonTarget: null } }),
      onStartDayVote: async () => {
        soundFX.tap();
        await state.transport.updatePublic(state.roomCode, {
          game: { ...g, phase: 'ww_vote', votedIds: [] },
        });
      },
      onSubmitVote: async (targetId) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          wwVoteKey: nightKey,
          wwVoteTarget: targetId,
        });
      },
      onForceTally: () => hostFinalizeWerewolfVotes({ state, isHost, getOrLoadHostMeta }),
      onProceedVoteResult: async () => {
        soundFX.tap();
        if (g.winInfo) {
          const meta = await getOrLoadHostMeta();
          await state.transport.updatePublic(state.roomCode, buildWerewolfGameOver(state.publicState, meta));
          return;
        }
        if (g.voteResult?.exiledIsHunter) {
          await state.transport.updatePublic(state.roomCode, { game: { ...g, phase: 'ww_hunter' } });
          return;
        }
        const nextRound = (g.round || 1) + 1;
        const meta = await getOrLoadHostMeta();
        if (meta) {
          const nextMeta = { ...meta, round: nextRound, wolfBoard: { round: nextRound, aims: {}, signals: [] } };
          state.hostMetaCache = nextMeta;
          await state.transport.writeHostMeta(state.roomCode, nextMeta);
          const nextSecrets = buildWerewolfSecrets(g.matchId, getOrderedPlayers(state.publicState), nextMeta, null);
          await state.transport.writeSecrets(state.roomCode, nextSecrets);
        }
        await state.transport.clearActions(state.roomCode);
        await state.transport.updatePublic(state.roomCode, {
          game: {
            ...g,
            phase: 'ww_night_main',
            round: nextRound,
            nightActedIds: [],
            votedIds: [],
            voteResult: null,
          },
        });
      },
      onHunterShoot: async (targetId) => {
        soundFX.vote();
        if (isHost()) {
          await hostResolveHunter({ state, isHost, getOrLoadHostMeta, targetId });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            wwHunterKey: `${g.matchId}_${g.round}_hunter`,
            wwHunterTarget: targetId,
          });
        }
      },
      onFinishGame: async () => {
        soundFX.win();
        const meta = await getOrLoadHostMeta();
        await state.transport.updatePublic(state.roomCode, buildWerewolfGameOver(state.publicState, meta));
      },
    });
    return true;
  }

  // 8. 機密代碼
  if (phase === 'cn_setup' || phase === 'cn_clue' || phase === 'cn_guess') {
    const setupKey = `${g.matchId}_setup`;
    const clueKey = `${g.matchId}_${(g.clueLog || []).length}`;
    renderCodenamesView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      showToast,
      onClaimHost: handleClaimHost,
      onJoinTeam: async (team) => {
        soundFX.tap();
        if (isHost()) {
          await hostApplyCodenamesSetupAction({ state, isHost, uid: state.userId, type: 'join_team', team });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            cnSetupKey: setupKey,
            cnSetupType: 'join_team',
            cnTeam: team,
            cnSetupTs: Date.now(),
          });
        }
      },
      onBecomeSpymaster: async () => {
        soundFX.tap();
        if (isHost()) {
          await hostApplyCodenamesSetupAction({ state, isHost, uid: state.userId, type: 'become_spy', team: null });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            cnSetupKey: setupKey,
            cnSetupType: 'become_spy',
            cnSetupTs: Date.now(),
          });
        }
      },
      onShuffleTeams: async () => {
        soundFX.tap();
        const { teams, spymasters } = autoAssignCodenamesTeams(getOrderedPlayers(state.publicState));
        await state.transport.updatePublic(state.roomCode, {
          game: { ...g, teams, spymasters },
        });
      },
      onStartBoard: async () => {
        soundFX.flip();
        try {
          const { nextGame, secretsByUid, hostMeta } = dealCodenamesBoard(state.publicState);
          state.hostMetaCache = hostMeta;
          state.handledCnGuessTs = 0;
          await state.transport.clearActions(state.roomCode);
          await state.transport.writeHostMeta(state.roomCode, hostMeta);
          await state.transport.writeSecrets(state.roomCode, secretsByUid);
          await state.transport.updatePublic(state.roomCode, { game: nextGame });
        } catch (err) {
          showToast(err?.message || '無法開局');
        }
      },
      onSubmitClue: async (word, count) => {
        soundFX.vote();
        if (isHost()) {
          await hostAcceptCodenamesClue({ state, isHost, word, count });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            cnClueKey: clueKey,
            cnClueWord: word,
            cnClueCount: count,
          });
        }
      },
      onPickTile: async (idx) => {
        soundFX.flip();
        if (isHost()) {
          await hostPickCodenamesTile({ state, isHost, getOrLoadHostMeta, tileIdx: idx, pickerId: state.userId });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            cnGuessKey: clueKey,
            cnPickIdx: idx,
            cnPass: false,
            cnGuessTs: Date.now(),
          });
        }
      },
      onPassTurn: async () => {
        soundFX.tap();
        if (isHost()) {
          await hostPassCodenamesTurn({ state, isHost });
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            cnGuessKey: clueKey,
            cnPass: true,
            cnGuessTs: Date.now(),
          });
        }
      },
    });
    return true;
  }

  return false;
}

/**
 * 結算畫面補充區段（5 款新遊戲的題目回顧 / 完整盤面）
 */
export function renderExtraGameOverDetail(gId, summary, game, escapeHtml) {
  if (gId === 'bluff_master') {
    const history = summary.history || [];
    return `
      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">冷知識真相回顧</h3>
          <span class="badge badge-muted">共 ${history.length} 題</span>
        </div>
        <div class="clue-feed" style="max-height:200px;">
          ${history
            .map(
              (h) =>
                `<div class="clue-item"><strong>第 ${h.round} 題：</strong>答案「${escapeHtml(h.answer)}」（${h.guessedCount} 人答對）</div>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  if (gId === 'wavelength') {
    const history = summary.history || [];
    return `
      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">心靈光譜回顧</h3>
          <span class="badge badge-muted">共 ${history.length} 題</span>
        </div>
        <div class="clue-feed" style="max-height:200px;">
          ${history
            .map(
              (h) =>
                `<div class="clue-item"><strong>${escapeHtml(h.spectrum)}</strong> · 線索「${escapeHtml(h.clue)}」→ 刻度 ${h.targetPos}</div>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  if (gId === 'draw_guess') {
    const history = summary.history || [];
    return `
      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">本局畫題回顧</h3>
          <span class="badge badge-muted">共 ${history.length} 輪</span>
        </div>
        <div class="clue-feed" style="max-height:200px;">
          ${history
            .map(
              (h) =>
                `<div class="clue-item"><strong>第 ${h.round} 輪「${escapeHtml(h.word)}」</strong> · 畫師 ${escapeHtml(h.drawerName)}（${h.solvedCount} 人猜對）</div>`
            )
            .join('')}
        </div>
      </section>
    `;
  }

  if (gId === 'codenames' && Array.isArray(game?.board) && game.board.length > 0) {
    const isFive = game.board.length > 20;
    const clueLog = Array.isArray(summary.clueLog)
      ? summary.clueLog
      : Array.isArray(game.clueLog)
        ? game.clueLog
        : [];
    return `
      <section class="card" style="padding:10px;">
        <div class="card-title-row">
          <h3 class="card-title">完整機密色卡揭曉</h3>
          <span class="badge badge-muted">☠️ 殺手與全部特務</span>
        </div>
        <div class="cn-board ${isFive ? 'cols-5' : 'cols-4'}">
          ${game.board
            .map(
              (t) => `
            <div class="cn-tile revealed color-${t.color}">
              <span class="cn-tile-word">${escapeHtml(t.word)}</span>
            </div>`
            )
            .join('')}
        </div>
      </section>
      ${
        clueLog.length > 0
          ? `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">🗂️ 本局各隊每輪提示與翻牌回顧</h3>
                <span class="badge badge-muted">共 ${clueLog.length} 輪</span>
              </div>
              <div class="cn-log-list">
                ${renderCodenamesHistoryItems(clueLog, escapeHtml, 'all')}
              </div>
            </section>`
          : ''
      }
    `;
  }

  if (gId === 'werewolf') {
    const vh = Array.isArray(summary.voteHistory)
      ? summary.voteHistory
      : Array.isArray(game?.voteHistory)
        ? game.voteHistory
        : [];
    return renderVoteHistoryCard(vh, escapeHtml, { title: '🗳️ 本局歷輪投票回顧', defaultOpen: true });
  }

  return '';
}

/**
 * 結算排行榜每位玩家的專屬徽章
 */
export function renderExtraGameOverBadge(gId, summary, playerId) {
  if (gId === 'bluff_master') {
    const pts = summary.bluffScores?.[playerId];
    return pts !== undefined ? `<span class="badge badge-gold">🤥 ${pts} 分</span>` : '';
  }
  if (gId === 'wavelength') {
    const pts = summary.wlScores?.[playerId];
    return pts !== undefined ? `<span class="badge badge-jade">📡 ${pts} 分</span>` : '';
  }
  if (gId === 'draw_guess') {
    const pts = summary.dgScores?.[playerId];
    return pts !== undefined ? `<span class="badge badge-gold">🎨 ${pts} 分</span>` : '';
  }
  if (gId === 'werewolf') {
    const role = summary.rolesByUid?.[playerId];
    if (!role) return '';
    return `<span class="badge ${role === 'wolf' ? 'badge-red' : role === 'villager' ? 'badge-muted' : 'badge-jade'}">${wwRoleLabel(role)}</span>`;
  }
  if (gId === 'codenames') {
    const isRed = (summary.teams?.red || []).includes(playerId);
    const isSpy = summary.spymasters?.red === playerId || summary.spymasters?.blue === playerId;
    return `<span class="badge ${isRed ? 'badge-red' : 'badge-jade'}">${isRed ? '🔴 紅隊' : '🔵 藍隊'}${isSpy ? '隊長' : ''}</span>`;
  }
  return '';
}
