import { getActiveFirebaseConfig, getPreferredMode } from './config.js';
import { createTransport, generateRoomCode } from './transport/interface.js';
import { GAME_REGISTRY, getGameMeta } from './games/registry.js';
import { WORD_PACKS } from './games/undercover/words.js';
import {
  AVATAR_LIST,
  DEFAULT_SETTINGS,
  getOrderedPlayers,
  getAlivePlayers,
  computeRecommendedUndercovers,
  createInitialRoomState,
  createBotPlayer,
  buildNewMatch,
  tallyVotes,
  buildGameOverUpdate,
  getRandomBotLine,
  roleLabel,
} from './games/undercover/engine.js';
import {
  INCAN_DEFAULT_SETTINGS,
  buildNewIncanMatch,
  startExpeditionRound,
  resolveIncanStep,
  buildIncanGameOver,
  decideBotIncanChoice,
} from './games/incan_gold/engine.js';
import { JUST_ONE_PACKS } from './games/just_one/words.js';
import {
  JUST_ONE_DEFAULT_SETTINGS,
  buildNewJustOneMatch,
  startJustOneRound,
  collectAndDedupeClues,
  isGuessExactMatch,
  buildJustOneRoundEnd,
  buildJustOneGameOver,
  pickBotClueWord,
  simulateBotGuess,
} from './games/just_one/engine.js';
import { renderIncanView } from './ui/render-incan.js';
import { renderJustOneView } from './ui/render-justone.js';
import {
  attachExtraDefaultSettings,
  startExtraGameMatch,
  renderExtraLobbySettings,
  bindExtraLobbySettings,
  runExtraHostCoordination,
  hostFinishDrawRound,
  renderExtraGamePhase,
  renderExtraGameOverDetail,
  renderExtraGameOverBadge,
} from './games/extra-controller.js';
import { getGameOverRoleBackdrop } from './ui/role-art.js';
import { buildVoteHistoryEntry, renderVoteHistoryCard } from './ui/vote-history.js';
import { createQrSvg } from './utils/qrcode.js';
import { soundFX } from './utils/sound.js';
import { launchConfetti } from './utils/confetti.js';

const PROFILE_KEY = 'cny_party_profile_v1';
const LAST_ROOM_KEY = 'cny_party_last_room_v1';

const state = {
  transport: null,
  syncMode: getPreferredMode(),
  userId: null,
  roomCode: null,
  publicState: null,
  secret: null,
  actions: {},
  hostMetaCache: null,

  // Local UI state
  profile: loadProfile(),
  selectedGameId: 'undercover',
  joinCodeInput: readRoomFromUrl(),
  wordRevealed: false,
  miniPeekOpen: false,
  selectedVoteTarget: null,
  wlSliderVal: 50,
  dgLocal: null,
  busy: false,
  errorMsg: '',
  lastPhaseKey: '',
  handledJoToggleTs: 0,
  handledDgStrokeTs: 0,
  handledDgGuessTs: {},
  handledCnSetupTs: 0,
  handledCnGuessTs: 0,
  unsubs: [],
  botTimer: null,
  countdownTimer: null,
  hostTransitionLock: false,
};

const topBarEl = document.getElementById('top-bar');
const mainEl = document.getElementById('app-main');
const toastEl = document.getElementById('toast-container');

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        name: typeof p.name === 'string' ? p.name : '',
        avatar: AVATAR_LIST.includes(p.avatar) ? p.avatar : AVATAR_LIST[0],
      };
    }
  } catch {
    // ignore
  }
  return { name: '', avatar: AVATAR_LIST[0] };
}

function saveProfile() {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile));
}

function readRoomFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

function buildInviteUrl(roomCode) {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = message;
  toastEl.appendChild(div);
  setTimeout(() => {
    div.remove();
  }, 2600);
}

function openModal(id) {
  document.getElementById(id)?.classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
}

function openRulesModal(activeGameId = null) {
  const initialId = activeGameId || state.publicState?.gameId || state.selectedGameId || 'undercover';
  renderRulesModalContent(initialId);
  openModal('rules-modal');
}

function renderRulesModalContent(gameId) {
  const meta = getGameMeta(gameId);
  const body = document.getElementById('rules-modal-body');
  if (!body) return;
  body.innerHTML = `
    <div class="rules-tabs" id="rules-tabs">
      ${GAME_REGISTRY.map(
        (g) => `
        <button type="button" class="game-tab-btn ${g.id === meta.id ? 'active' : ''}" data-rule-game="${g.id}">
          <span class="tab-icon">${g.icon}</span>
          <span>${escapeHtml(g.shortName || g.name)}</span>
        </button>`
      ).join('')}
    </div>
    <ol class="rules-list">
      ${meta.rules.map((r) => `<li>${r}</li>`).join('')}
    </ol>
    <button type="button" class="btn btn-primary btn-full" data-close-modal="rules-modal">了解，開玩！</button>
  `;
  document.getElementById('rules-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rule-game]');
    if (!btn) return;
    soundFX.tap();
    renderRulesModalContent(btn.dataset.ruleGame);
  });
}

async function ensureTransport(forceReinit = false) {
  if (state.transport && !forceReinit) return state.transport;
  const { config } = getActiveFirebaseConfig();
  const mode = state.syncMode === 'firebase' && config ? 'firebase' : 'local';
  state.syncMode = mode;
  state.transport = await createTransport(mode, config);
  state.userId = state.transport.getUserId();
  return state.transport;
}

function cleanupSubscriptions() {
  state.unsubs.forEach((fn) => {
    try {
      fn?.();
    } catch {
      // ignore
    }
  });
  state.unsubs = [];
  clearTimeout(state.botTimer);
  state.botTimer = null;
  clearInterval(state.countdownTimer);
  state.countdownTimer = null;
}

function isHost() {
  return Boolean(state.publicState && state.userId && state.publicState.hostId === state.userId);
}

async function subscribeToRoom(roomCode) {
  cleanupSubscriptions();
  state.roomCode = roomCode;
  sessionStorage.setItem(LAST_ROOM_KEY, JSON.stringify({ roomCode, mode: state.syncMode }));

  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  window.history.replaceState({}, '', url.toString());

  const unsubPub = state.transport.subscribePublic(
    roomCode,
    (pub) => {
      if (!pub) {
        showToast('房間已關閉或不存在');
        leaveRoomLocally();
        return;
      }
      const prevPhase = state.publicState?.game?.phase;
      const prevMatch = state.publicState?.game?.matchId;

      state.publicState = pub;

      const g = pub.game || {};
      const nextPhase = g.phase;
      const phaseKey = `${pub.gameId}_${g.matchId}_${nextPhase}_${g.round || 0}_${g.tieRound || 0}_${g.expedition || 0}_${g.step || 0}_${g.activeTeam || ''}`;
      if (phaseKey !== state.lastPhaseKey) {
        state.lastPhaseKey = phaseKey;
        state.pendingPhaseEnter = true;
        clearTimeout(state.botTimer);
        state.botTimer = null;
        state.miniPeekOpen = false;
        if ((nextPhase === 'reveal' || nextPhase === 'ww_role') && prevMatch !== g.matchId) {
          state.wordRevealed = false;
          soundFX.flip();
        } else if (nextPhase === 'wl_guess') {
          state.wlSliderVal = 50;
          soundFX.flip();
        } else if (nextPhase === 'vote' || nextPhase === 'jo_clue' || nextPhase === 'bm_vote' || nextPhase === 'ww_vote') {
          state.selectedVoteTarget = null;
          soundFX.tap();
        } else if (
          nextPhase === 'incan_decide' ||
          nextPhase === 'jo_review' ||
          nextPhase === 'jo_guess' ||
          nextPhase === 'dg_draw' ||
          nextPhase === 'cn_clue' ||
          nextPhase === 'cn_guess'
        ) {
          soundFX.flip();
        } else if (
          nextPhase === 'vote_result' ||
          nextPhase === 'incan_round_end' ||
          nextPhase === 'jo_round_end' ||
          nextPhase === 'bm_reveal' ||
          nextPhase === 'wl_reveal' ||
          nextPhase === 'dg_reveal' ||
          nextPhase === 'ww_day' ||
          nextPhase === 'ww_vote_result'
        ) {
          soundFX.reveal();
          if (nextPhase === 'jo_round_end' && g.roundOutcome === 'correct') {
            launchConfetti({ count: 44, duration: 2000 });
          }
        } else if (nextPhase === 'gameover') {
          soundFX.win();
          launchConfetti({ count: 80, duration: 3000 });
        } else if (nextPhase === 'describe' && prevPhase === 'reveal') {
          soundFX.join();
        }
      }

      ensureHostSubscriptions();
      render();
      scheduleHostChecks();
      syncCountdownTicker();
    },
    (err) => {
      state.errorMsg = `同步發生錯誤：${err?.message || err}`;
      render();
    }
  );

  const unsubSec = state.transport.subscribeSecret(roomCode, state.userId, (sec) => {
    state.secret = sec;
    render();
  });

  state.unsubs.push(unsubPub, unsubSec);
}

let hostActionsUnsub = null;
function ensureHostSubscriptions() {
  if (isHost() && state.roomCode && !hostActionsUnsub) {
    hostActionsUnsub = state.transport.subscribeActions(state.roomCode, (actions) => {
      state.actions = actions || {};
      scheduleHostChecks();
    });
    state.unsubs.push(() => {
      hostActionsUnsub?.();
      hostActionsUnsub = null;
    });
  } else if (!isHost() && hostActionsUnsub) {
    hostActionsUnsub();
    hostActionsUnsub = null;
  }
}

async function getOrLoadHostMeta() {
  const g = state.publicState?.game;
  const matchId = g?.matchId;
  const round = g?.round || 0;
  const exp = g?.expedition || 0;
  if (
    state.hostMetaCache &&
    state.hostMetaCache.matchId === matchId &&
    (state.hostMetaCache.round || 0) === round &&
    (state.hostMetaCache.expedition || 0) === exp
  ) {
    return state.hostMetaCache;
  }
  const loaded = await state.transport.getHostMeta(state.roomCode);
  state.hostMetaCache = loaded;
  return loaded;
}

/**
 * 房主自動化狀態協調器（支援全部八款派對遊戲）
 */
let hostCheckTimer = null;
function scheduleHostChecks() {
  if (!isHost() || !state.publicState) return;
  const game = state.publicState.game;
  if (!game || game.phase === 'lobby' || game.phase === 'gameover') return;

  clearTimeout(hostCheckTimer);
  hostCheckTimer = setTimeout(() => {
    hostCheckTimer = null;
    if (state.hostTransitionLock) {
      scheduleHostChecks();
      return;
    }
    void runHostCoordination();
  }, 25);
}

async function runHostCoordination() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const pub = state.publicState;
  const game = pub.game;
  const actions = state.actions || {};

  // 先交給 5 款新遊戲的協調器處理
  if (await runExtraHostCoordination({ state, isHost, getOrLoadHostMeta })) {
    return;
  }

  // ==================== 遊戲 1：《誰是臥底》 ====================
  if (game.phase === 'reveal') {
    const alive = getAlivePlayers(pub);
    const readyIds = alive
      .filter((p) => p.isBot || actions[p.id]?.readyMatchId === game.matchId)
      .map((p) => p.id);

    const prevReady = game.readyIds || [];
    const changed = readyIds.length !== prevReady.length || readyIds.some((id) => !prevReady.includes(id));

    if (readyIds.length >= alive.length && alive.length >= 3) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: {
            ...game,
            readyIds,
            phase: 'describe',
            currentSpeakerIndex: 0,
            turnStartedAt: Date.now(),
          },
        });
      } finally {
        state.hostTransitionLock = false;
      }
      return;
    }

    if (changed) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: { ...game, readyIds },
        });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return;
  }

  if (game.phase === 'describe') {
    const alive = getAlivePlayers(pub);
    const aliveSet = new Set(alive.map((p) => p.id));
    const activeOrder = (game.turnOrder || []).filter((id) => aliveSet.has(id));
    const currentIdx = game.currentSpeakerIndex || 0;
    const speakerId = activeOrder[currentIdx];

    if (!speakerId) {
      await hostStartVotePhase();
      return;
    }

    const speakKey = `${game.matchId}_${game.round}_${speakerId}`;
    const speakerAction = actions[speakerId];
    if (speakerAction?.doneSpeakKey === speakKey) {
      await hostAdvanceSpeaker((speakerAction.clueText || '').trim(), speakerId);
      return;
    }

    const speaker = pub.players?.[speakerId];
    if (speaker?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'describe') return;
        await hostAdvanceSpeaker(getRandomBotLine(), speakerId);
      }, 1400);
    }
    return;
  }

  if (game.phase === 'vote') {
    const alive = getAlivePlayers(pub);
    const voteKey = `${game.matchId}_${game.round}_${game.tieRound}`;
    const botsNeedVote = alive.filter((p) => p.isBot && actions[p.id]?.voteKey !== voteKey);
    if (botsNeedVote.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'vote') return;
        const candidates =
          game.tieCandidates && game.tieCandidates.length > 0
            ? game.tieCandidates
            : alive.map((p) => p.id);
        for (const bot of botsNeedVote) {
          const valid = candidates.filter((id) => id !== bot.id);
          if (valid.length > 0) {
            const pick = valid[Math.floor(Math.random() * valid.length)];
            await state.transport.submitAction(state.roomCode, bot.id, {
              voteKey,
              voteTarget: pick,
            });
          }
        }
      }, 800);
    }

    const votedIds = alive
      .filter((p) => actions[p.id]?.voteKey === voteKey && actions[p.id]?.voteTarget)
      .map((p) => p.id);

    const prevVoted = game.votedIds || [];
    const changed = votedIds.length !== prevVoted.length || votedIds.some((id) => !prevVoted.includes(id));

    if (votedIds.length >= alive.length && alive.length > 0) {
      await hostFinalizeVotes();
      return;
    }

    if (changed) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: { ...game, votedIds },
        });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return;
  }

  // ==================== 遊戲 2：《印加寶藏》 ====================
  if (game.phase === 'incan_decide') {
    const inCaveIds = game.inCaveIds || [];
    const stepKey = `${game.matchId}_${game.expedition}_${game.step}`;

    const botsNeedDecide = inCaveIds.filter((uid) => {
      const p = pub.players?.[uid];
      return p?.isBot && actions[uid]?.incanKey !== stepKey;
    });

    if (botsNeedDecide.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'incan_decide') return;
        for (const botId of botsNeedDecide) {
          await state.transport.submitAction(state.roomCode, botId, {
            incanKey: stepKey,
            incanChoice: decideBotIncanChoice(state.publicState.game, botId),
          });
        }
      }, 750);
    }

    const decidedIds = inCaveIds.filter((uid) => actions[uid]?.incanKey === stepKey && actions[uid]?.incanChoice);
    const prevDecided = game.decidedIds || [];
    const changed = decidedIds.length !== prevDecided.length || decidedIds.some((id) => !prevDecided.includes(id));

    if (decidedIds.length >= inCaveIds.length && inCaveIds.length > 0) {
      await hostResolveIncanStep();
      return;
    }

    if (changed) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: { ...game, decidedIds },
        });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return;
  }

  // ==================== 遊戲 3：《語破天機》 ====================
  if (game.phase === 'jo_clue') {
    const givers = game.clueGiverIds || [];
    const clueKey = `${game.matchId}_${game.round}`;

    const botsNeedClue = givers.filter((uid) => {
      const p = pub.players?.[uid];
      return p?.isBot && actions[uid]?.joClueKey !== clueKey;
    });

    if (botsNeedClue.length > 0 && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'jo_clue') return;
        const meta = await getOrLoadHostMeta();
        for (const botId of botsNeedClue) {
          await state.transport.submitAction(state.roomCode, botId, {
            joClueKey: clueKey,
            joClueText: pickBotClueWord(meta),
          });
        }
      }, 800);
    }

    const submittedIds = givers.filter((uid) => actions[uid]?.joClueKey === clueKey && actions[uid]?.joClueText);
    const prevSub = game.submittedClueIds || [];
    const changed = submittedIds.length !== prevSub.length || submittedIds.some((id) => !prevSub.includes(id));

    if (submittedIds.length >= givers.length && givers.length > 0) {
      await hostCollectJustOneClues();
      return;
    }

    if (changed) {
      state.hostTransitionLock = true;
      try {
        await state.transport.updatePublic(state.roomCode, {
          game: { ...game, submittedClueIds: submittedIds },
        });
      } finally {
        state.hostTransitionLock = false;
      }
    }
    return;
  }

  if (game.phase === 'jo_review') {
    const roundKey = `${game.matchId}_${game.round}`;
    const givers = game.clueGiverIds || [];

    // 1. 檢查非房主的提示者是否有手動點選切換消除狀態
    let newestToggle = null;
    givers.forEach((uid) => {
      const act = actions[uid];
      if (act?.joToggleKey === roundKey && act.joToggleTs > state.handledJoToggleTs) {
        if (!newestToggle || act.joToggleTs > newestToggle.ts) {
          newestToggle = { ts: act.joToggleTs, idx: act.joToggleIdx };
        }
      }
    });
    if (newestToggle) {
      state.handledJoToggleTs = newestToggle.ts;
      await hostToggleJustOneClue(newestToggle.idx);
      return;
    }

    // 2. 檢查任一提示者按下「亮出提示給猜題者」
    const approved = givers.some((uid) => actions[uid]?.joApproveKey === roundKey);
    if (approved) {
      await hostMoveJustOneToGuess();
      return;
    }

    // 3. 若所有提示者都是 AI 機器人（單人當猜題者試玩時），1.2 秒後自動亮出提示
    const allGiversAreBots = givers.length > 0 && givers.every((uid) => pub.players?.[uid]?.isBot);
    if (allGiversAreBots && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'jo_review') return;
        await hostMoveJustOneToGuess();
      }, 1200);
    }
    return;
  }

  if (game.phase === 'jo_guess') {
    const roundKey = `${game.matchId}_${game.round}`;
    const guesserId = game.guesserId;
    const givers = game.clueGiverIds || [];

    // 1. 猜題者送出文字答案或跳過
    const gAct = actions[guesserId];
    if (gAct?.joGuessKey === roundKey) {
      const meta = await getOrLoadHostMeta();
      if (gAct.joSkip) {
        await hostFinishJustOneRound('skip', '');
      } else {
        const answer = String(gAct.joGuessWord || '').trim();
        const outcome = isGuessExactMatch(answer, meta?.secretWord) ? 'correct' : 'wrong';
        await hostFinishJustOneRound(outcome, answer);
      }
      return;
    }

    // 2. 現場口頭猜題：任一提示者按下「猜對了 / 猜錯了」
    for (const uid of givers) {
      const act = actions[uid];
      if (act?.joJudgeKey === roundKey && (act.joJudge === 'correct' || act.joJudge === 'wrong')) {
        await hostFinishJustOneRound(act.joJudge, act.joJudge === 'correct' ? '（口頭答對）' : '（口頭答錯）');
        return;
      }
    }

    // 3. 若本輪猜題者是 AI 試玩機器人，1.8 秒後模擬猜題
    if (pub.players?.[guesserId]?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'jo_guess') return;
        const meta = await getOrLoadHostMeta();
        const sim = simulateBotGuess(state.publicState.game, meta);
        await hostFinishJustOneRound(sim.outcome, sim.answer);
      }, 1800);
    }
  }
}

/* ---------- 誰是臥底 Host Actions ---------- */

async function hostAdvanceSpeaker(clueText = '', speakerId = null) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const pub = state.publicState;
  const game = pub.game;
  const aliveSet = new Set(getAlivePlayers(pub).map((p) => p.id));
  const activeOrder = (game.turnOrder || []).filter((id) => aliveSet.has(id));
  const nextIdx = (game.currentSpeakerIndex || 0) + 1;

  const log = [...(game.lastClueLog || [])];
  if (clueText && speakerId) {
    const sp = pub.players?.[speakerId];
    log.push({
      round: game.round,
      playerId: speakerId,
      name: sp?.name || '玩家',
      avatar: sp?.avatar || '🧧',
      text: clueText.slice(0, 60),
    });
  }

  state.hostTransitionLock = true;
  try {
    if (nextIdx >= activeOrder.length) {
      await state.transport.updatePublic(state.roomCode, {
        game: {
          ...game,
          phase: 'vote',
          votedIds: [],
          tieRound: 0,
          tieCandidates: [],
          lastClueLog: log.slice(-20),
        },
      });
    } else {
      await state.transport.updatePublic(state.roomCode, {
        game: {
          ...game,
          currentSpeakerIndex: nextIdx,
          turnStartedAt: Date.now(),
          lastClueLog: log.slice(-20),
        },
      });
    }
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostStartVotePhase() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const game = state.publicState.game;
    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...game,
        phase: 'vote',
        votedIds: [],
        tieRound: 0,
        tieCandidates: [],
      },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostFinalizeVotes() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const hostMeta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const result = tallyVotes(pub, actions, hostMeta);

    const nextEliminatedIds = result.eliminatedId
      ? [...(pub.game.eliminatedIds || []), result.eliminatedId]
      : [...(pub.game.eliminatedIds || [])];

    const revealedRoles = { ...(pub.game.revealedRoles || {}) };
    if (result.eliminatedId && result.eliminatedRole) {
      revealedRoles[result.eliminatedId] = result.eliminatedRole;
    }

    const elimP = result.eliminatedId ? pub.players?.[result.eliminatedId] : null;
    const outcomeText = elimP
      ? `${elimP.avatar || ''}${elimP.name} 出局（${roleLabel(result.eliminatedRole)}）`
      : result.isTie && !result.isFinalTie
        ? '⚡ 平票進 PK'
        : '🕊️ 無人出局';
    const roundLabel =
      (pub.game.tieRound || 0) > 0
        ? `第 ${pub.game.round || 1} 輪 PK 投票`
        : `第 ${pub.game.round || 1} 輪投票`;
    const prevHistory = Array.isArray(pub.game.voteHistory) ? pub.game.voteHistory : [];
    const nextHistory = [
      ...prevHistory,
      buildVoteHistoryEntry({
        label: roundLabel,
        outcome: outcomeText,
        tally: result.tally || {},
        playersMap: pub.players || {},
      }),
    ];

    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...pub.game,
        phase: 'vote_result',
        eliminatedIds: nextEliminatedIds,
        revealedRoles,
        voteHistory: nextHistory,
        voteResult: result,
      },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostProceedAfterVoteResult() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const pub = state.publicState;
  const vr = pub.game?.voteResult;
  if (!vr) return;

  state.hostTransitionLock = true;
  try {
    if (vr.winInfo) {
      const hostMeta = await getOrLoadHostMeta();
      const overUpdate = buildGameOverUpdate(pub, hostMeta, vr.winInfo);
      await state.transport.updatePublic(state.roomCode, overUpdate);
      return;
    }

    if (vr.isTie && !vr.isFinalTie && vr.tiedIds?.length > 1) {
      await state.transport.updatePublic(state.roomCode, {
        game: {
          ...pub.game,
          phase: 'vote',
          tieRound: (pub.game.tieRound || 0) + 1,
          tieCandidates: vr.tiedIds,
          votedIds: [],
          voteResult: null,
        },
      });
      return;
    }

    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...pub.game,
        phase: 'describe',
        round: (pub.game.round || 1) + 1,
        currentSpeakerIndex: 0,
        turnStartedAt: Date.now(),
        tieRound: 0,
        tieCandidates: [],
        votedIds: [],
        voteResult: null,
      },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

/* ---------- 印加寶藏 Host Actions ---------- */

async function hostResolveIncanStep() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const hostMeta = await getOrLoadHostMeta();
    const actions = await state.transport.getActions(state.roomCode);
    const { nextGame, nextHostMeta } = resolveIncanStep(pub, actions, hostMeta);
    state.hostMetaCache = nextHostMeta;
    await state.transport.writeHostMeta(state.roomCode, nextHostMeta);
    await state.transport.updatePublic(state.roomCode, { game: nextGame });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostNextIncanExpedition() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const game = pub.game;
    if (game.expedition >= game.totalExpeditions) {
      const over = buildIncanGameOver(pub);
      await state.transport.updatePublic(state.roomCode, over);
      return;
    }

    const meta = await getOrLoadHostMeta();
    const next = startExpeditionRound({
      matchId: game.matchId,
      expedition: game.expedition + 1,
      totalExpeditions: game.totalExpeditions,
      enableArtifacts: meta?.enableArtifacts ?? true,
      players: getOrderedPlayers(pub),
      banked: game.bankedGems || {},
      removedTraps: meta?.removedTraps || [],
      usedArtifacts: meta?.usedArtifacts || [],
    });
    state.hostMetaCache = next.hostMeta;
    await state.transport.clearActions(state.roomCode);
    await state.transport.writeHostMeta(state.roomCode, next.hostMeta);
    await state.transport.updatePublic(state.roomCode, { game: next.game });
  } finally {
    state.hostTransitionLock = false;
  }
}

/* ---------- 語破天機 Host Actions ---------- */

async function hostCollectJustOneClues() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const actions = await state.transport.getActions(state.roomCode);
    const clues = collectAndDedupeClues(pub, actions);
    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...pub.game,
        phase: 'jo_review',
        clues,
      },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostToggleJustOneClue(clueIdx) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const clues = [...(state.publicState.game?.clues || [])];
  if (!clues[clueIdx]) return;
  clues[clueIdx] = { ...clues[clueIdx], eliminated: !clues[clueIdx].eliminated };
  state.hostTransitionLock = true;
  try {
    await state.transport.updatePublic(state.roomCode, {
      game: { ...state.publicState.game, clues },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostMoveJustOneToGuess() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    await state.transport.updatePublic(state.roomCode, {
      game: { ...state.publicState.game, phase: 'jo_guess' },
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostFinishJustOneRound(outcome, guesserAnswer) {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const meta = await getOrLoadHostMeta();
    const patch = buildJustOneRoundEnd(pub, meta, outcome, guesserAnswer);
    await state.transport.updatePublic(state.roomCode, patch);
  } finally {
    state.hostTransitionLock = false;
  }
}

async function hostNextJustOneRound() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  state.hostTransitionLock = true;
  try {
    const pub = state.publicState;
    const game = pub.game;
    if (game.round >= game.totalRounds) {
      const over = buildJustOneGameOver(pub);
      await state.transport.updatePublic(state.roomCode, over);
      return;
    }

    const settings = { ...JUST_ONE_DEFAULT_SETTINGS, ...(pub.justOneSettings || {}) };
    const next = startJustOneRound({
      matchId: game.matchId,
      round: game.round + 1,
      totalRounds: game.totalRounds,
      wordPack: settings.wordPack,
      guesserOrder: game.guesserOrder || getOrderedPlayers(pub).map((p) => p.id),
      players: getOrderedPlayers(pub),
      usedWords: pub.usedJustOneWords || [],
      teamCorrect: game.teamCorrect || 0,
      history: game.history || [],
    });

    state.hostMetaCache = next.hostMeta;
    await state.transport.clearActions(state.roomCode);
    await state.transport.writeHostMeta(state.roomCode, next.hostMeta);
    await state.transport.writeSecrets(state.roomCode, next.secretsByUid);
    await state.transport.updatePublic(state.roomCode, {
      usedJustOneWords: next.nextUsedWords,
      game: next.game,
    });
  } finally {
    state.hostTransitionLock = false;
  }
}

/* ---------- Room Lifecycle Handlers ---------- */

async function handleCreateRoom() {
  const name = state.profile.name.trim();
  if (!name) {
    showToast('請先輸入你的過年暱稱');
    document.getElementById('nickname-input')?.focus();
    return;
  }
  saveProfile();
  state.busy = true;
  state.errorMsg = '';
  render();

  try {
    await ensureTransport();
    let code = generateRoomCode();
    for (let i = 0; i < 5; i += 1) {
      const exists = await state.transport.roomExists(code);
      if (!exists) break;
      code = generateRoomCode();
    }

    const hostPlayer = {
      id: state.userId,
      name: name.slice(0, 12),
      avatar: state.profile.avatar,
      score: 0,
      online: true,
      isBot: false,
      joinedAt: Date.now(),
    };

    const initial = createInitialRoomState({
      roomCode: code,
      hostPlayer,
      gameId: state.selectedGameId,
    });
    initial.incanSettings = { ...INCAN_DEFAULT_SETTINGS };
    initial.justOneSettings = { ...JUST_ONE_DEFAULT_SETTINGS };
    attachExtraDefaultSettings(initial);

    await state.transport.createRoom(code, initial);
    soundFX.join();
    await subscribeToRoom(code);
  } catch (err) {
    state.errorMsg = err?.message || '建立房間失敗，請稍後再試';
  } finally {
    state.busy = false;
    render();
  }
}

async function handleJoinRoom(codeOverride = null) {
  const name = state.profile.name.trim();
  const code = (codeOverride || state.joinCodeInput || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

  if (!name) {
    showToast('請先輸入你的暱稱');
    document.getElementById('nickname-input')?.focus();
    return;
  }
  if (code.length !== 4) {
    showToast('請輸入 4 碼房號');
    document.getElementById('room-code-input')?.focus();
    return;
  }

  saveProfile();
  state.busy = true;
  state.errorMsg = '';
  render();

  try {
    await ensureTransport();
    const pub = await state.transport.getPublicState(code);
    if (!pub) {
      throw new Error(`找不到房間「${code}」，請確認房號或房主是否已開房`);
    }

    const existing = pub.players?.[state.userId];
    if (!existing && pub.game?.phase !== 'lobby') {
      throw new Error('該房間正在進行中，請等本局結束再加入！');
    }

    const playerCount = Object.keys(pub.players || {}).length;
    if (!existing && playerCount >= 12) {
      throw new Error('房間人數已達上限（12 人）');
    }

    const playerData = {
      id: state.userId,
      name: name.slice(0, 12),
      avatar: state.profile.avatar,
      score: existing?.score || 0,
      online: true,
      isBot: false,
      joinedAt: existing?.joinedAt || Date.now(),
    };

    await state.transport.upsertPlayer(code, state.userId, playerData);
    soundFX.join();
    await subscribeToRoom(code);
  } catch (err) {
    state.errorMsg = err?.message || '加入房間失敗';
  } finally {
    state.busy = false;
    render();
  }
}

async function handleStartGame() {
  if (!isHost() || !state.publicState) return;
  const gameId = state.publicState.gameId || 'undercover';
  try {
    await state.transport.clearActions(state.roomCode);

    if (await startExtraGameMatch({ gameId, state })) {
      return;
    }

    if (gameId === 'incan_gold') {
      const { nextPublicPatch, hostMeta } = buildNewIncanMatch(state.publicState);
      state.hostMetaCache = hostMeta;
      await state.transport.writeHostMeta(state.roomCode, hostMeta);
      await state.transport.updatePublic(state.roomCode, nextPublicPatch);
      return;
    }

    if (gameId === 'just_one') {
      const { nextPublicPatch, secretsByUid, hostMeta } = buildNewJustOneMatch(state.publicState);
      state.hostMetaCache = hostMeta;
      await state.transport.writeHostMeta(state.roomCode, hostMeta);
      await state.transport.writeSecrets(state.roomCode, secretsByUid);
      await state.transport.updatePublic(state.roomCode, nextPublicPatch);
      return;
    }

    const { nextPublicPatch, secretsByUid, hostMeta } = buildNewMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.writeHostMeta(state.roomCode, hostMeta);
    await state.transport.writeSecrets(state.roomCode, secretsByUid);
    await state.transport.updatePublic(state.roomCode, nextPublicPatch);
  } catch (err) {
    showToast(err?.message || '無法開始遊戲');
  }
}

async function handleReturnToLobby() {
  if (!isHost() || !state.publicState) return;
  await state.transport.clearActions(state.roomCode);
  await state.transport.updatePublic(state.roomCode, {
    game: {
      phase: 'lobby',
      matchId: state.publicState.matchCount || 0,
      round: 0,
      eliminatedIds: [],
      revealedRoles: {},
      readyIds: [],
      votedIds: [],
      lastClueLog: [],
      voteResult: null,
      revealedSummary: null,
    },
  });
}

async function handleClaimHost() {
  if (!state.publicState || !state.roomCode) return;
  try {
    await state.transport.updatePublic(state.roomCode, { hostId: state.userId });
    showToast('已接管房主權限！');
  } catch {
    showToast('目前無法接管房主，請確認原房主是否已離線');
  }
}

async function handleLeaveRoom() {
  const code = state.roomCode;
  const uid = state.userId;
  const pub = state.publicState;
  try {
    if (code && uid && state.transport) {
      if (pub?.game?.phase === 'lobby') {
        if (pub.hostId === uid) {
          const nextHost = getOrderedPlayers(pub).find((p) => p.id !== uid && !p.isBot && p.online);
          if (nextHost) {
            await state.transport.updatePublic(code, { hostId: nextHost.id });
          }
        }
        await state.transport.removePlayer(code, uid);
      } else {
        await state.transport.clearPresence(code, uid);
      }
    }
  } catch {
    // ignore cleanup error
  }
  leaveRoomLocally();
}

function leaveRoomLocally() {
  cleanupSubscriptions();
  state.roomCode = null;
  state.publicState = null;
  state.secret = null;
  state.actions = {};
  state.hostMetaCache = null;
  state.lastPhaseKey = '';
  sessionStorage.removeItem(LAST_ROOM_KEY);

  const url = new URL(window.location.href);
  url.searchParams.delete('room');
  window.history.replaceState({}, '', url.toString());
  render();
}

async function shareInviteLink() {
  if (!state.roomCode) return;
  const url = buildInviteUrl(state.roomCode);
  const gameMeta = getGameMeta(state.publicState?.gameId);
  const text = `🎉 一起來玩《${gameMeta.name}》！點連結直接進房（房號 ${state.roomCode}）：`;
  if (navigator.share) {
    try {
      await navigator.share({ title: `派對遊戲・${gameMeta.name}`, text, url });
      return;
    } catch {
      // fallback to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    showToast('已複製邀請連結，快貼到 LINE 群組！');
  } catch {
    showToast(`房號：${state.roomCode}（請手動複製網址列）`);
  }
}

function showQrModal() {
  if (!state.roomCode) return;
  const url = buildInviteUrl(state.roomCode);
  const svg = createQrSvg(url, { margin: 2 });
  const body = document.getElementById('qr-modal-body');
  body.innerHTML = `
    <div class="qr-large">${svg}</div>
    <div class="invite-code">${escapeHtml(state.roomCode)}</div>
    <p class="helper-note">請親友打開手機相機掃描上方 QR Code，免下載 App 立即進房！</p>
    <button type="button" class="btn btn-primary btn-full" id="qr-modal-share-btn">📤 分享到 LINE / 複製連結</button>
  `;
  document.getElementById('qr-modal-share-btn')?.addEventListener('click', shareInviteLink);
  openModal('qr-modal');
}

function syncCountdownTicker() {
  clearInterval(state.countdownTimer);
  state.countdownTimer = null;

  const game = state.publicState?.game;
  if (!game) return;

  // 你畫我猜限時倒數
  if (game.phase === 'dg_draw') {
    const limit = game.roundSeconds || 60;
    const updateDg = () => {
      const pill = document.getElementById('dg-timer-pill');
      const elapsed = Math.floor((Date.now() - (game.drawStartedAt || Date.now())) / 1000);
      const left = Math.max(0, limit - elapsed);
      if (pill) {
        pill.textContent = `${left}s`;
        pill.style.color = left <= 10 ? 'var(--coral)' : '';
      }
      if (left <= 0 && isHost()) {
        clearInterval(state.countdownTimer);
        state.countdownTimer = null;
        void hostFinishDrawRound({ state, isHost, getOrLoadHostMeta });
      }
    };
    updateDg();
    state.countdownTimer = setInterval(updateDg, 400);
    return;
  }

  const limit = state.publicState?.settings?.turnSeconds || 0;
  if (game.phase !== 'describe' || limit <= 0) return;

  const updateBar = () => {
    const fill = document.getElementById('speaker-timer-fill');
    const txt = document.getElementById('speaker-timer-text');
    if (!fill || !txt) return;
    const elapsed = Math.floor((Date.now() - (game.turnStartedAt || Date.now())) / 1000);
    const left = Math.max(0, limit - elapsed);
    const pct = Math.max(0, Math.min(100, (left / limit) * 100));
    fill.style.width = `${pct}%`;
    fill.classList.toggle('low', left <= 10);
    txt.textContent = left > 0 ? `剩餘 ${left} 秒` : '⏰ 時間到！請完成發言';
  };

  updateBar();
  state.countdownTimer = setInterval(updateBar, 250);
}

/* ==========================================================================
   Renderers
   ========================================================================== */

function renderTopBar() {
  topBarEl.innerHTML = `
    <div class="brand-mini">
      <span class="seal-mark">派對</span>
      <span>派對遊戲</span>
    </div>
    <div class="top-actions">
      ${
        state.roomCode
          ? `<button type="button" class="room-chip" id="top-room-chip" title="顯示房間 QR Code">房號 <strong>${escapeHtml(state.roomCode)}</strong></button>`
          : ''
      }
      <button type="button" class="icon-btn" id="top-rules-btn" title="遊戲規則" aria-label="遊戲規則">?</button>
      <button type="button" class="icon-btn" id="top-sound-btn" title="切換音效" aria-label="切換音效">${soundFX.muted ? '🔇' : '🔊'}</button>
      ${
        state.roomCode
          ? `<button type="button" class="icon-btn" id="top-leave-btn" title="離開房間" aria-label="離開房間">🚪</button>`
          : ''
      }
    </div>
  `;

  document.getElementById('top-room-chip')?.addEventListener('click', showQrModal);
  document.getElementById('top-rules-btn')?.addEventListener('click', () => openRulesModal());
  document.getElementById('top-sound-btn')?.addEventListener('click', () => {
    soundFX.toggleMute();
    renderTopBar();
  });
  document.getElementById('top-leave-btn')?.addEventListener('click', () => {
    if (window.confirm('確定要離開目前房間嗎？')) {
      handleLeaveRoom();
    }
  });
}

function renderHome() {
  const chosenMeta = getGameMeta(state.selectedGameId);

  mainEl.innerHTML = `
    <section class="home-hero">
      <h1>派對遊戲・手機桌遊</h1>
      <p>8 款聚會桌遊・免下載免電視，掃 QR Code 即刻開局。</p>
    </section>

    ${
      state.errorMsg
        ? `<div class="alert-banner error" role="alert"><span>${escapeHtml(state.errorMsg)}</span></div>`
        : ''
    }

    <section class="card">
      <div class="field">
        <label class="field-label" for="nickname-input">玩家暱稱</label>
        <input
          id="nickname-input"
          class="input"
          type="text"
          maxlength="12"
          placeholder="例如：二表哥、阿嬤、小明"
          value="${escapeHtml(state.profile.name)}"
          autocomplete="nickname"
        />
      </div>

      <div class="field">
        <span class="field-label">頭像</span>
        <div class="avatar-grid" id="avatar-grid">
          ${AVATAR_LIST.map(
            (av) => `
            <button
              type="button"
              class="avatar-option ${state.profile.avatar === av ? 'selected' : ''}"
              data-avatar="${av}"
              aria-label="頭像 ${av}"
            >${av}</button>`
          ).join('')}
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">選擇遊戲（共 ${GAME_REGISTRY.length} 款）</h2>
        <span class="badge badge-muted">房內可隨時切換</span>
      </div>
      <div class="game-strip" id="home-game-picker">
        ${GAME_REGISTRY.map(
          (g) => `
          <button
            type="button"
            class="game-item selectable ${state.selectedGameId === g.id ? 'active' : ''}"
            data-pick-game="${g.id}"
          >
            <div class="game-icon">${g.icon}</div>
            <div class="game-meta">
              <div class="game-meta-top">
                <strong>${escapeHtml(g.shortName || g.name)}</strong>
                <span class="badge ${state.selectedGameId === g.id ? 'badge-red' : 'badge-muted'}">${g.minPlayers}–${g.maxPlayers} 人</span>
              </div>
            </div>
          </button>`
        ).join('')}
      </div>
      <p class="selected-game-desc">
        <strong>${chosenMeta.icon} ${escapeHtml(chosenMeta.name)}：</strong>${escapeHtml(chosenMeta.description)}
      </p>
    </section>

    <section class="card">
      <button type="button" class="btn btn-accent btn-full" id="create-room-btn" ${state.busy ? 'disabled' : ''}>
        ${state.busy ? '連線中…' : `開房・玩《${escapeHtml(chosenMeta.name)}》`}
      </button>

      <div class="divider-label">或輸入房號加入</div>

      <div class="btn-row">
        <input
          id="room-code-input"
          class="input input-code"
          type="text"
          maxlength="4"
          placeholder="4碼房號"
          value="${escapeHtml(state.joinCodeInput)}"
          aria-label="輸入 4 碼房號"
        />
        <button type="button" class="btn btn-primary" id="join-room-btn" ${state.busy ? 'disabled' : ''}>
          加入房間
        </button>
      </div>
    </section>
  `;

  document.getElementById('nickname-input')?.addEventListener('input', (e) => {
    state.profile.name = e.target.value;
    saveProfile();
  });

  document.getElementById('room-code-input')?.addEventListener('input', (e) => {
    const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    e.target.value = clean;
    state.joinCodeInput = clean;
  });

  document.getElementById('avatar-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-avatar]');
    if (!btn) return;
    state.profile.avatar = btn.dataset.avatar;
    saveProfile();
    soundFX.tap();
    document.querySelectorAll('.avatar-option').forEach((el) => {
      el.classList.toggle('selected', el.dataset.avatar === state.profile.avatar);
    });
  });

  document.getElementById('home-game-picker')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-game]');
    if (!btn) return;
    state.selectedGameId = btn.dataset.pickGame;
    soundFX.tap();
    renderHome();
  });

  document.getElementById('create-room-btn')?.addEventListener('click', handleCreateRoom);
  document.getElementById('join-room-btn')?.addEventListener('click', () => handleJoinRoom());
}

function renderHostOfflineBanner() {
  const pub = state.publicState;
  if (!pub || isHost()) return '';
  const host = pub.players?.[pub.hostId];
  if (!host || host.online !== false) return '';
  return `
    <div class="alert-banner" role="alert">
      <span>房主「${escapeHtml(host.name)}」暫時離線，你可以接管繼續遊戲</span>
      <button type="button" class="btn btn-sm btn-primary" id="claim-host-btn">接管房主</button>
    </div>
  `;
}

function renderLobbySettingsFields(pub, host, players) {
  const gameId = pub.gameId || 'undercover';

  const extraHtml = renderExtraLobbySettings(gameId, pub, host);
  if (extraHtml !== null) return extraHtml;

  if (gameId === 'incan_gold') {
    const s = { ...INCAN_DEFAULT_SETTINGS, ...(pub.incanSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field">
          <label class="field-label" for="incan-rounds">探險總輪數</label>
          <select id="incan-rounds" class="select" ${host ? '' : 'disabled'}>
            <option value="3" ${s.totalExpeditions === 3 ? 'selected' : ''}>3 輪（快節奏）</option>
            <option value="5" ${s.totalExpeditions === 5 ? 'selected' : ''}>5 輪（經典完整）</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="incan-artifacts">傳家古董神器</label>
          <select id="incan-artifacts" class="select" ${host ? '' : 'disabled'}>
            <option value="1" ${s.enableArtifacts ? 'selected' : ''}>開啟（獨吞大加分）</option>
            <option value="0" ${!s.enableArtifacts ? 'selected' : ''}>關閉（純寶石）</option>
          </select>
        </div>
      </div>
    `;
  }

  if (gameId === 'just_one') {
    const s = { ...JUST_ONE_DEFAULT_SETTINGS, ...(pub.justOneSettings || {}) };
    return `
      <div class="settings-grid">
        <div class="field">
          <label class="field-label" for="jo-pack">主題題庫</label>
          <select id="jo-pack" class="select" ${host ? '' : 'disabled'}>
            <option value="cny" ${s.wordPack === 'cny' ? 'selected' : ''}>${JUST_ONE_PACKS.cny.label}</option>
            <option value="food" ${s.wordPack === 'food' ? 'selected' : ''}>${JUST_ONE_PACKS.food.label}</option>
            <option value="life" ${s.wordPack === 'life' ? 'selected' : ''}>${JUST_ONE_PACKS.life.label}</option>
            <option value="all" ${s.wordPack === 'all' ? 'selected' : ''}>🎲 全題庫混搭</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="jo-rounds">本局總題數</label>
          <select id="jo-rounds" class="select" ${host ? '' : 'disabled'}>
            <option value="4" ${s.totalRounds === 4 ? 'selected' : ''}>4 題（快速場）</option>
            <option value="6" ${s.totalRounds === 6 ? 'selected' : ''}>6 題（標準場）</option>
            <option value="8" ${s.totalRounds === 8 ? 'selected' : ''}>8 題（過年熱鬧場）</option>
          </select>
        </div>
      </div>
    `;
  }

  const settings = { ...DEFAULT_SETTINGS, ...(pub.settings || {}) };
  const recUnd = computeRecommendedUndercovers(Math.max(3, players.length));
  return `
    <div class="settings-grid">
      <div class="field">
        <label class="field-label" for="set-pack">主題詞庫</label>
        <select id="set-pack" class="select" ${host ? '' : 'disabled'}>
          <option value="cny" ${settings.wordPack === 'cny' ? 'selected' : ''}>${WORD_PACKS.cny.label}</option>
          <option value="food" ${settings.wordPack === 'food' ? 'selected' : ''}>${WORD_PACKS.food.label}</option>
          <option value="life" ${settings.wordPack === 'life' ? 'selected' : ''}>${WORD_PACKS.life.label}</option>
          <option value="all" ${settings.wordPack === 'all' ? 'selected' : ''}>🎲 全題庫混搭</option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="set-und">臥底人數</label>
        <select id="set-und" class="select" ${host ? '' : 'disabled'}>
          <option value="0" ${settings.undercoverCount === 0 ? 'selected' : ''}>自動（建議 ${recUnd} 位）</option>
          <option value="1" ${settings.undercoverCount === 1 ? 'selected' : ''}>1 位臥底</option>
          <option value="2" ${settings.undercoverCount === 2 ? 'selected' : ''}>2 位臥底</option>
          <option value="3" ${settings.undercoverCount === 3 ? 'selected' : ''}>3 位臥底</option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="set-white">白板角色（無詞）</label>
        <select id="set-white" class="select" ${host ? '' : 'disabled'}>
          <option value="0" ${!settings.hasWhiteCard ? 'selected' : ''}>關閉（經典版）</option>
          <option value="1" ${settings.hasWhiteCard ? 'selected' : ''}>開啟 1 位白板（4人+）</option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="set-timer">每人發言計時</label>
        <select id="set-timer" class="select" ${host ? '' : 'disabled'}>
          <option value="0" ${settings.turnSeconds === 0 ? 'selected' : ''}>不限時</option>
          <option value="30" ${settings.turnSeconds === 30 ? 'selected' : ''}>30 秒</option>
          <option value="45" ${settings.turnSeconds === 45 ? 'selected' : ''}>45 秒</option>
          <option value="60" ${settings.turnSeconds === 60 ? 'selected' : ''}>60 秒</option>
        </select>
      </div>
    </div>
  `;
}

function renderLobby() {
  const pub = state.publicState;
  const players = getOrderedPlayers(pub);
  const host = isHost();
  const gameId = pub.gameId || 'undercover';
  const gameMeta = getGameMeta(gameId);
  const inviteUrl = buildInviteUrl(state.roomCode);
  const qrSvg = createQrSvg(inviteUrl, { margin: 2 });
  const needMore = Math.max(0, gameMeta.minPlayers - players.length);

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="invite-card">
      <div class="qr-thumb" id="lobby-qr-thumb" title="點擊放大 QR Code">${qrSvg}</div>
      <div class="invite-info">
        <div class="invite-top">
          <span class="invite-code-label">房號（點圖放大）</span>
          <span class="invite-hint">${players.length}/12 人</span>
        </div>
        <div class="invite-code">${escapeHtml(state.roomCode)}</div>
        <button type="button" class="btn btn-sm btn-primary btn-full" id="lobby-share-btn">分享連結 / 複製房號</button>
      </div>
    </section>

    <section class="card">
      <div class="game-tabs" id="lobby-game-tabs">
        ${GAME_REGISTRY.map(
          (g) => `
          <button
            type="button"
            class="game-tab-btn ${g.id === gameId ? 'active' : ''}"
            data-switch-game="${g.id}"
            ${host ? '' : 'disabled'}
          >
            <span class="tab-icon">${g.icon}</span>
            <span>${escapeHtml(g.shortName || g.name)}</span>
          </button>`
        ).join('')}
      </div>
      <p class="helper-note" style="margin-top:8px;">${escapeHtml(gameMeta.description)}</p>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">玩家名單</h2>
        ${
          host && players.length < 10
            ? `<button type="button" class="btn btn-sm btn-secondary" id="add-bot-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">＋ 試玩機器人</button>`
            : `<span class="badge badge-muted">${gameMeta.minPlayers} 人可開局</span>`
        }
      </div>

      <div class="player-grid-compact">
        ${players
          .map((p) => {
            const isP = p.id === state.userId;
            const isH = p.id === pub.hostId;
            const tags = [isH ? '房主' : '', isP ? '你' : '', p.isBot ? 'AI' : ''].filter(Boolean).join('·');
            return `
            <div class="player-chip-card ${isP ? 'me' : ''}">
              <div class="player-avatar-sm">
                ${escapeHtml(p.avatar)}
                <span class="presence-dot ${p.online === false ? 'offline' : ''}" title="${p.online === false ? '離線' : '在線'}"></span>
              </div>
              <div class="player-chip-main">
                <div class="player-chip-name">${escapeHtml(p.name)}</div>
                <div class="player-chip-sub tabular">${tags ? `${tags} · ` : ''}${p.score || 0} 分</div>
              </div>
              ${
                host && !isP
                  ? `<button type="button" class="icon-btn icon-btn-sm" data-kick-id="${escapeHtml(p.id)}" title="移除玩家" aria-label="移除 ${escapeHtml(p.name)}">✕</button>`
                  : ''
              }
            </div>`;
          })
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">《${escapeHtml(gameMeta.name)}》設定</h2>
        <span class="badge badge-muted">${host ? '房主可調' : '房主設定'}</span>
      </div>
      ${renderLobbySettingsFields(pub, host, players)}
    </section>

    ${
      host
        ? `<button type="button" class="btn btn-accent btn-full" id="start-game-btn" ${needMore > 0 ? 'disabled' : ''}>
            ${
              needMore > 0
                ? `還差 ${needMore} 人開始（可加試玩機器人）`
                : `開始玩《${escapeHtml(gameMeta.name)}》`
            }
          </button>`
        : `<div class="card card-subtle" style="text-align:center;">
            <strong style="font-size:13.5px;">等待房主「${escapeHtml(pub.players?.[pub.hostId]?.name || '')}」開始遊戲…</strong>
          </div>`
    }
  `;

  document.getElementById('lobby-qr-thumb')?.addEventListener('click', showQrModal);
  document.getElementById('lobby-share-btn')?.addEventListener('click', shareInviteLink);
  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);

  document.getElementById('add-bot-btn')?.addEventListener('click', async () => {
    const bot = createBotPlayer(players);
    await state.transport.upsertPlayer(state.roomCode, bot.id, bot);
    soundFX.join();
  });

  mainEl.querySelectorAll('[data-kick-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await state.transport.removePlayer(state.roomCode, btn.dataset.kickId);
      soundFX.tap();
    });
  });

  if (host) {
    document.getElementById('lobby-game-tabs')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-switch-game]');
      if (!btn || btn.dataset.switchGame === gameId) return;
      soundFX.tap();
      await state.transport.updatePublic(state.roomCode, { gameId: btn.dataset.switchGame });
    });

    if (bindExtraLobbySettings(gameId, state)) {
      // handled by extra-controller
    } else if (gameId === 'incan_gold') {
      const updateIncan = async () => {
        await state.transport.updatePublic(state.roomCode, {
          incanSettings: {
            totalExpeditions: Number(document.getElementById('incan-rounds')?.value || 5),
            enableArtifacts: document.getElementById('incan-artifacts')?.value === '1',
          },
        });
      };
      ['incan-rounds', 'incan-artifacts'].forEach((id) =>
        document.getElementById(id)?.addEventListener('change', updateIncan)
      );
    } else if (gameId === 'just_one') {
      const updateJo = async () => {
        await state.transport.updatePublic(state.roomCode, {
          justOneSettings: {
            wordPack: document.getElementById('jo-pack')?.value || 'cny',
            totalRounds: Number(document.getElementById('jo-rounds')?.value || 6),
          },
        });
      };
      ['jo-pack', 'jo-rounds'].forEach((id) =>
        document.getElementById(id)?.addEventListener('change', updateJo)
      );
    } else {
      const settings = { ...DEFAULT_SETTINGS, ...(pub.settings || {}) };
      const updateUndercover = async () => {
        await state.transport.updatePublic(state.roomCode, {
          settings: {
            ...settings,
            wordPack: document.getElementById('set-pack')?.value || 'cny',
            undercoverCount: Number(document.getElementById('set-und')?.value || 0),
            hasWhiteCard: document.getElementById('set-white')?.value === '1',
            turnSeconds: Number(document.getElementById('set-timer')?.value || 45),
          },
        });
      };
      ['set-pack', 'set-und', 'set-white', 'set-timer'].forEach((id) =>
        document.getElementById(id)?.addEventListener('change', updateUndercover)
      );
    }

    document.getElementById('start-game-btn')?.addEventListener('click', handleStartGame);
  }
}

/* ---------- 誰是臥底 Phase Renderers ---------- */

function renderRevealPhase() {
  const pub = state.publicState;
  const game = pub.game;
  const alive = getAlivePlayers(pub);
  const readySet = new Set(game.readyIds || []);
  const myReady = readySet.has(state.userId);
  const secret = state.secret;

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="phase-banner">
      <div>
        <div class="phase-label">誰是臥底・第 ${game.matchId} 局</div>
        <h2 class="phase-title">翻開你的秘密詞卡</h2>
      </div>
      <span class="progress-pill">${readySet.size}/${alive.length} 已確認</span>
    </section>

    <div
      class="flip-scene ${state.wordRevealed ? 'flipped' : ''}"
      id="secret-envelope-card"
      role="button"
      tabindex="0"
      aria-label="翻開或蓋起秘密詞卡"
    >
      <div class="flip-card">
        <div class="flip-face flip-front">
          <div class="flip-seal">密</div>
          <strong>點擊翻開秘密詞</strong>
          <span class="envelope-tip">小心別讓旁邊的人看到</span>
        </div>
        <div class="flip-face flip-back">
          <div class="secret-word-label">本局詞彙（再點一下蓋起）</div>
          <div class="secret-word-text ${secret?.isWhite ? 'white-card' : ''}">
            ${escapeHtml(secret?.word || '載入中…')}
          </div>
          <span class="envelope-tip">
            ${
              secret?.isWhite
                ? '你是白板，先聽別人描述並猜出平民詞'
                : '仔細聽大家描述，找出詞彙不同的人'
            }
          </span>
        </div>
      </div>
    </div>

    <button
      type="button"
      class="btn ${myReady ? 'btn-jade' : 'btn-accent'} btn-full"
      id="confirm-word-btn"
      ${!state.wordRevealed || myReady ? 'disabled' : ''}
    >
      ${myReady ? '✓ 已確認，等待其他人…' : state.wordRevealed ? '我記住了，準備開始' : '請先翻開上方詞卡'}
    </button>

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">確認進度（${game.undercoverCount} 臥底${game.whiteCount ? ' + 1 白板' : ''}）</h3>
        ${
          isHost()
            ? `<button type="button" class="btn btn-sm btn-secondary" id="host-skip-reveal-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">直接發言 →</button>`
            : ''
        }
      </div>
      <div class="turn-chips">
        ${alive
          .map(
            (p) => `
          <span class="turn-chip ${readySet.has(p.id) ? 'done' : ''}">
            ${escapeHtml(p.avatar)} ${escapeHtml(p.name)} ${readySet.has(p.id) ? '✓' : '…'}
          </span>`
          )
          .join('')}
      </div>
    </section>
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);

  const flipEl = document.getElementById('secret-envelope-card');
  const confirmBtn = document.getElementById('confirm-word-btn');
  const toggleCard = () => {
    state.wordRevealed = !state.wordRevealed;
    soundFX.flip();
    flipEl?.classList.toggle('flipped', state.wordRevealed);
    if (confirmBtn && !myReady) {
      confirmBtn.disabled = !state.wordRevealed;
      confirmBtn.textContent = state.wordRevealed ? '我記住了，準備開始' : '請先翻開上方詞卡';
    }
  };
  flipEl?.addEventListener('click', toggleCard);
  flipEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleCard();
    }
  });

  confirmBtn?.addEventListener('click', async () => {
    soundFX.tap();
    state.wordRevealed = false;
    await state.transport.submitAction(state.roomCode, state.userId, {
      readyMatchId: game.matchId,
    });
  });

  document.getElementById('host-skip-reveal-btn')?.addEventListener('click', async () => {
    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...game,
        phase: 'describe',
        currentSpeakerIndex: 0,
        turnStartedAt: Date.now(),
      },
    });
  });
}

function renderMiniPeekBar() {
  const elimSet = new Set(state.publicState?.game?.eliminatedIds || []);
  const isElim = elimSet.has(state.userId);
  const word = state.secret?.word || '—';

  return `
    <div class="peek-bar">
      <div>
        ${
          state.miniPeekOpen
            ? `<span class="peek-word-shown">${escapeHtml(word)}</span>`
            : `<span class="peek-word-hidden">${isElim ? '👻 你已出局（觀戰中）' : '🧧 忘記自己的詞了嗎？'}</span>`
        }
      </div>
      <button type="button" class="btn btn-sm btn-secondary" id="toggle-mini-peek-btn">
        ${state.miniPeekOpen ? '🙈 藏起來' : '👁️ 偷看我的詞'}
      </button>
    </div>
  `;
}

function renderDescribePhase() {
  const pub = state.publicState;
  const game = pub.game;
  const alive = getAlivePlayers(pub);
  const aliveSet = new Set(alive.map((p) => p.id));
  const activeOrder = (game.turnOrder || []).filter((id) => aliveSet.has(id));
  const speakerIdx = Math.min(game.currentSpeakerIndex || 0, Math.max(0, activeOrder.length - 1));
  const speakerId = activeOrder[speakerIdx];
  const speaker = pub.players?.[speakerId];
  const isMyTurn = speakerId === state.userId;
  const hasTimer = (pub.settings?.turnSeconds || 0) > 0;
  const clues = (game.lastClueLog || []).filter((c) => c.round === game.round);

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="phase-banner">
      <div>
        <div class="phase-label">第 ${game.round} 輪・輪流描述</div>
        <h2 class="phase-title">用一句話形容你的詞</h2>
      </div>
      <span class="progress-pill">存活 ${alive.length} 人</span>
    </section>

    ${renderMiniPeekBar()}

    <section class="speaker-spotlight ${isMyTurn ? 'my-turn' : ''}">
      <div class="speaker-avatar-lg">${escapeHtml(speaker?.avatar || '🧧')}</div>
      <h3 class="speaker-name-lg">
        ${isMyTurn ? '輪到你發言啦！' : `現在換「${escapeHtml(speaker?.name || '玩家')}」發言`}
      </h3>
      <p class="card-sub">
        ${
          isMyTurn
            ? '請直接口頭形容（或在下方選填文字線索），不能講出詞裡任何字！'
            : speaker?.isBot
              ? '試玩機器人正在思考形容詞…'
              : '仔細聽對方的描述，看看誰的詞跟你不一樣！'
        }
      </p>

      ${
        hasTimer
          ? `<div class="timer-track"><div id="speaker-timer-fill" class="timer-fill" style="width:100%;"></div></div>
             <div id="speaker-timer-text" class="timer-text">計時中…</div>`
          : ''
      }

      ${
        isMyTurn
          ? `
          <div style="margin-top:14px;display:flex;flex-direction:column;gap:10px;">
            <input
              id="clue-text-input"
              class="input"
              type="text"
              maxlength="50"
              placeholder="選填：輸入一句話線索（直接口頭講也可以）"
            />
            <button type="button" class="btn btn-primary btn-full" id="done-speaking-btn">
              🗣️ 我講完了，換下一位
            </button>
          </div>`
          : ''
      }
    </section>

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">本輪發言順序</h3>
        <span class="badge badge-muted">${speakerIdx + 1} / ${activeOrder.length}</span>
      </div>
      <div class="turn-chips">
        ${activeOrder
          .map((uid, idx) => {
            const p = pub.players?.[uid];
            const cls = idx < speakerIdx ? 'done' : idx === speakerIdx ? 'current' : '';
            return `<span class="turn-chip ${cls}">${idx + 1}. ${escapeHtml(p?.avatar || '')} ${escapeHtml(p?.name || '')}</span>`;
          })
          .join('')}
      </div>

      ${
        clues.length > 0
          ? `
          <div class="divider-label" style="margin-top:12px;">本輪文字線索紀錄</div>
          <div class="clue-feed">
            ${clues
              .map(
                (c) =>
                  `<div class="clue-item"><strong>${escapeHtml(c.avatar)} ${escapeHtml(c.name)}：</strong>${escapeHtml(c.text)}</div>`
              )
              .join('')}
          </div>`
          : ''
      }
    </section>

    ${renderVoteHistoryCard(game.voteHistory, escapeHtml, { title: '🗳️ 歷輪投票紀錄' })}

    ${
      isHost()
        ? `<div class="btn-row">
            <button type="button" class="btn btn-sm btn-secondary" id="host-next-speaker-btn">換下一位 →</button>
            <button type="button" class="btn btn-sm btn-gold" id="host-jump-vote-btn">跳過，直接投票 🗳️</button>
          </div>`
        : ''
    }
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);
  document.getElementById('toggle-mini-peek-btn')?.addEventListener('click', () => {
    state.miniPeekOpen = !state.miniPeekOpen;
    soundFX.tap();
    render();
  });

  document.getElementById('done-speaking-btn')?.addEventListener('click', async () => {
    const clueText = (document.getElementById('clue-text-input')?.value || '').trim();
    soundFX.tap();
    const speakKey = `${game.matchId}_${game.round}_${state.userId}`;
    await state.transport.submitAction(state.roomCode, state.userId, {
      doneSpeakKey: speakKey,
      clueText,
    });
  });

  document.getElementById('host-next-speaker-btn')?.addEventListener('click', () => {
    soundFX.tap();
    hostAdvanceSpeaker();
  });

  document.getElementById('host-jump-vote-btn')?.addEventListener('click', () => {
    soundFX.tap();
    hostStartVotePhase();
  });
}

function renderVotePhase() {
  const pub = state.publicState;
  const game = pub.game;
  const alive = getAlivePlayers(pub);
  const elimSet = new Set(game.eliminatedIds || []);
  const amAlive = !elimSet.has(state.userId);
  const votedSet = new Set(game.votedIds || []);
  const haveIVoted = votedSet.has(state.userId);

  const isPk = game.tieCandidates && game.tieCandidates.length > 0;
  const candidates = isPk ? alive.filter((p) => game.tieCandidates.includes(p.id)) : alive;

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="phase-banner">
      <div>
        <div class="phase-label">${isPk ? '⚡ 平票 PK 再投票' : `第 ${game.round} 輪・匿名投票`}</div>
        <h2 class="phase-title">誰最像臥底？秘密投他一票！</h2>
      </div>
      <span class="progress-pill">${votedSet.size} / ${alive.length} 已投票</span>
    </section>

    ${renderMiniPeekBar()}

    ${
      !amAlive
        ? `<section class="card card-gold" style="text-align:center;">
            <strong>👻 你已出局，正在觀戰中</strong>
            <p class="helper-note" style="margin-top:4px;">等待存活玩家完成投票後，畫面將同步開票！</p>
          </section>`
        : haveIVoted
          ? `<section class="card card-gold" style="text-align:center;">
              <strong style="font-size:17px;">✓ 你已完成匿名投票！</strong>
              <p class="helper-note" style="margin-top:6px;">等待其他玩家投完後，全員手機會同步揭曉票數…</p>
            </section>`
          : `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">${isPk ? '從平票候選人中選出一位' : '點選你懷疑的玩家（不能投自己）'}</h3>
              </div>
              <div class="vote-grid" id="vote-grid">
                ${candidates
                  .map((p) => {
                    const isSelf = p.id === state.userId;
                    const selected = state.selectedVoteTarget === p.id;
                    return `
                    <button
                      type="button"
                      class="vote-card ${selected ? 'selected' : ''}"
                      data-vote-id="${escapeHtml(p.id)}"
                      ${isSelf ? 'disabled' : ''}
                    >
                      <span class="vote-avatar">${escapeHtml(p.avatar)}</span>
                      <span class="vote-name">${escapeHtml(p.name)}${isSelf ? '（你）' : ''}</span>
                    </button>`;
                  })
                  .join('')}
              </div>
              <div style="margin-top:14px;">
                <button
                  type="button"
                  class="btn btn-accent btn-full"
                  id="submit-vote-btn"
                  ${state.selectedVoteTarget ? '' : 'disabled'}
                >
                  確認秘密投票
                </button>
              </div>
            </section>`
    }

    ${renderVoteHistoryCard(game.voteHistory, escapeHtml, { title: '🗳️ 歷輪投票紀錄', defaultOpen: false })}

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">投票進度（開票前全程保密）</h3>
      </div>
      <div class="turn-chips">
        ${alive
          .map(
            (p) => `
          <span class="turn-chip ${votedSet.has(p.id) ? 'done' : ''}">
            ${escapeHtml(p.avatar)} ${escapeHtml(p.name)} ${votedSet.has(p.id) ? '已投 ✓' : '思考中…'}
          </span>`
          )
          .join('')}
      </div>
      ${
        isHost()
          ? `<div style="margin-top:12px;">
              <button type="button" class="btn btn-sm btn-secondary btn-full" id="host-force-tally-btn">不等了，房主立即開票</button>
            </div>`
          : ''
      }
    </section>
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);
  document.getElementById('toggle-mini-peek-btn')?.addEventListener('click', () => {
    state.miniPeekOpen = !state.miniPeekOpen;
    soundFX.tap();
    render();
  });

  document.getElementById('vote-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-vote-id]');
    if (!card || card.disabled) return;
    state.selectedVoteTarget = card.dataset.voteId;
    soundFX.tap();
    render();
  });

  document.getElementById('submit-vote-btn')?.addEventListener('click', async () => {
    if (!state.selectedVoteTarget) return;
    soundFX.vote();
    const voteKey = `${game.matchId}_${game.round}_${game.tieRound}`;
    await state.transport.submitAction(state.roomCode, state.userId, {
      voteKey,
      voteTarget: state.selectedVoteTarget,
    });
  });

  document.getElementById('host-force-tally-btn')?.addEventListener('click', hostFinalizeVotes);
}

function renderVoteResultPhase() {
  const pub = state.publicState;
  const game = pub.game;
  const vr = game.voteResult || {};
  const tallyEntries = Object.entries(vr.tally || {}).sort((a, b) => b[1].length - a[1].length);
  const maxVotes = tallyEntries[0]?.[1]?.length || 1;
  const elimPlayer = vr.eliminatedId ? pub.players?.[vr.eliminatedId] : null;

  let bannerHtml = '';
  let nextBtnText = '進入下一輪發言 →';

  if (vr.isTie && !vr.isFinalTie) {
    const tiedNames = (vr.tiedIds || []).map((id) => pub.players?.[id]?.name || '').join('、');
    bannerHtml = `
      <div class="outcome-banner">
        <h2>⚡ 平票！進入 PK 再投票</h2>
        <p>${escapeHtml(tiedNames)} 票數相同，請兩人補充一句話後再投一次！</p>
      </div>
    `;
    nextBtnText = '⚡ 開始平票 PK 投票';
  } else if (vr.isTie && vr.isFinalTie) {
    bannerHtml = `
      <div class="outcome-banner civilians">
        <h2>🕊️ 再次平票・本輪無人出局</h2>
        <p>大家意見僵持不下，直接進入下一輪描述！</p>
      </div>
    `;
  } else if (elimPlayer) {
    const isUnd = vr.eliminatedRole === 'undercover';
    bannerHtml = `
      <div class="outcome-banner ${isUnd ? 'civilians' : 'bust'}">
        <h2>${escapeHtml(elimPlayer.avatar)} ${escapeHtml(elimPlayer.name)} 出局！</h2>
        <p>真實身分：<strong>${roleLabel(vr.eliminatedRole)}</strong></p>
      </div>
    `;
    if (vr.winInfo) {
      nextBtnText = '查看最終結算與紅包榜';
    }
  }

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}
    ${bannerHtml}

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">開票結果</h3>
        <span class="badge badge-muted">第 ${game.round} 輪</span>
      </div>
      ${
        tallyEntries.length === 0
          ? '<p class="card-sub">本輪沒有有效票數。</p>'
          : `<div class="tally-list">
              ${tallyEntries
                .map(([targetId, voterIds], rowIdx) => {
                  const target = pub.players?.[targetId];
                  const isTop = voterIds.length === maxVotes;
                  const pct = Math.round((voterIds.length / maxVotes) * 100);
                  const voterNames = voterIds
                    .map((vid) => `${pub.players?.[vid]?.avatar || ''}${pub.players?.[vid]?.name || ''}`)
                    .join('、');
                  return `
                  <div class="tally-row ${isTop ? 'top' : ''}" style="--row-idx:${rowIdx}">
                    <div class="tally-head">
                      <span>${escapeHtml(target?.avatar || '')} ${escapeHtml(target?.name || '玩家')}</span>
                      <span class="tabular">${voterIds.length} 票</span>
                    </div>
                    <div class="tally-bar-bg">
                      <div class="tally-bar-fill" style="--bar-pct:${pct}%"></div>
                    </div>
                    <div class="tally-voters">投票者：${escapeHtml(voterNames)}</div>
                  </div>`;
                })
                .join('')}
            </div>`
      }
    </section>

    ${
      isHost()
        ? `<button type="button" class="btn btn-accent btn-full" id="host-proceed-result-btn">${nextBtnText}</button>`
        : `<div class="card card-subtle" style="text-align:center;">
            <strong style="font-size:13.5px;">等待房主繼續…</strong>
          </div>`
    }
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);
  document.getElementById('host-proceed-result-btn')?.addEventListener('click', () => {
    soundFX.tap();
    hostProceedAfterVoteResult();
  });
}

/* ---------- 共用結算與紅包累計積分榜（支援全部八款遊戲） ---------- */

function renderGameOverPhase() {
  const pub = state.publicState;
  const summary = pub.game?.revealedSummary || {};
  const gId = summary.gameId || pub.gameId || 'undercover';
  const playersSorted = getOrderedPlayers(pub).sort((a, b) => (b.score || 0) - (a.score || 0));
  const roles = summary.rolesByUid || {};
  const deltas = summary.scoreDeltas || {};

  let detailSection = '';
  if (gId === 'undercover') {
    detailSection = `
      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">本局謎底揭曉</h3>
          <span class="badge badge-gold">第 ${pub.game?.matchId || 1} 局</span>
        </div>
        <div class="word-reveal-grid">
          <div class="word-box civilian">
            <div class="word-box-label">🧧 平民詞</div>
            <div class="word-box-value">${escapeHtml(summary.civilianWord || '—')}</div>
          </div>
          <div class="word-box undercover">
            <div class="word-box-label">🕵️ 臥底詞</div>
            <div class="word-box-value">${escapeHtml(summary.undercoverWord || '—')}</div>
          </div>
        </div>
      </section>
      ${renderVoteHistoryCard(pub.game?.voteHistory, escapeHtml, { title: '🗳️ 本局歷輪投票回顧' })}
    `;
  } else if (gId === 'just_one') {
    const history = summary.history || [];
    detailSection = `
      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">本局題目回顧</h3>
          <span class="badge badge-jade">答對 ${summary.teamCorrect || 0} / ${summary.totalRounds || history.length} 題</span>
        </div>
        <div class="clue-feed" style="max-height:220px;">
          ${history
            .map(
              (h) => `
            <div class="clue-item">
              <strong>第 ${h.round} 題「${escapeHtml(h.word)}」</strong>
              ${h.outcome === 'correct' ? '✅ 答對' : h.outcome === 'skip' ? '⏭️ 跳過' : '❌ 答錯'}
              （猜題：${escapeHtml(h.guesserName)}${h.collidedCount > 0 ? `・撞掉 ${h.collidedCount} 詞` : ''}）
            </div>`
            )
            .join('')}
        </div>
      </section>
    `;
  } else {
    detailSection = renderExtraGameOverDetail(gId, summary, pub.game, escapeHtml);
  }

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="outcome-banner ${summary.winner === 'civilians' || gId === 'incan_gold' ? 'civilians' : ''}">
      <h2>${escapeHtml(summary.title || '遊戲結束')}</h2>
      <p>${escapeHtml(summary.reason || '')}</p>
    </section>

    ${detailSection}

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">🧧 過年紅包累計積分榜</h3>
        <span class="badge badge-muted">跨遊戲持續累計</span>
      </div>
      <div class="player-list">
        ${playersSorted
          .map((p, idx) => {
            const role = roles[p.id];
            const delta = deltas[p.id] || 0;
            const gems = summary.bankedGems?.[p.id];
            const rankMedal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
            const extraBadge = renderExtraGameOverBadge(gId, summary, p.id);
            const backdrop = getGameOverRoleBackdrop(gId, summary, p.id);
            return `
            <div class="player-row ${backdrop.className} ${p.id === state.userId ? 'me' : ''}">
              ${backdrop.html}
              <div class="player-avatar">${escapeHtml(p.avatar)}</div>
              <div class="player-main">
                <div class="player-name">
                  <span>${rankMedal} ${escapeHtml(p.name)}</span>
                  ${
                    gId === 'undercover' && role
                      ? `<span class="badge ${role === 'undercover' ? 'badge-red' : role === 'white' ? 'badge-gold' : 'badge-jade'}">${roleLabel(role)}</span>`
                      : gId === 'incan_gold' && gems !== undefined
                        ? `<span class="badge badge-gold">💎 ${gems} 寶石</span>`
                        : extraBadge
                  }
                </div>
                <div class="player-sub">本局紅包 +${delta}</div>
              </div>
              <span class="score-pill">🧧 ${p.score || 0}</span>
            </div>`;
          })
          .join('')}
      </div>
    </section>

    ${
      isHost()
        ? `<div class="btn-row">
            <button type="button" class="btn btn-secondary" id="back-lobby-btn">回大廳換遊戲</button>
            <button type="button" class="btn btn-accent" id="play-again-btn">再來一局</button>
          </div>`
        : `<div class="card card-subtle" style="text-align:center;">
            <strong style="font-size:13.5px;">不用離開房間，等待房主開新局…</strong>
          </div>`
    }
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);
  document.getElementById('back-lobby-btn')?.addEventListener('click', () => {
    soundFX.tap();
    handleReturnToLobby();
  });
  document.getElementById('play-again-btn')?.addEventListener('click', () => {
    soundFX.tap();
    handleStartGame();
  });
}

function render() {
  renderTopBar();

  if (state.pendingPhaseEnter) {
    state.pendingPhaseEnter = false;
    mainEl.classList.remove('phase-enter');
    void mainEl.offsetWidth;
    mainEl.classList.add('phase-enter');
  }

  if (!state.roomCode || !state.publicState) {
    renderHome();
    return;
  }

  const phase = state.publicState.game?.phase || 'lobby';
  if (phase === 'lobby') {
    renderLobby();
  } else if (phase === 'reveal') {
    renderRevealPhase();
  } else if (phase === 'describe') {
    renderDescribePhase();
  } else if (phase === 'vote') {
    renderVotePhase();
  } else if (phase === 'vote_result') {
    renderVoteResultPhase();
  } else if (phase === 'incan_decide' || phase === 'incan_round_end') {
    const g = state.publicState.game;
    const stepKey = `${g.matchId}_${g.expedition}_${g.step}`;
    renderIncanView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      onClaimHost: handleClaimHost,
      onChoose: async (choice) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          incanKey: stepKey,
          incanChoice: choice,
        });
      },
      onForceResolve: hostResolveIncanStep,
      onNextExpedition: () => {
        soundFX.tap();
        hostNextIncanExpedition();
      },
    });
  } else if (phase === 'jo_clue' || phase === 'jo_review' || phase === 'jo_guess' || phase === 'jo_round_end') {
    const g = state.publicState.game;
    const roundKey = `${g.matchId}_${g.round}`;
    renderJustOneView({
      mainEl,
      state,
      isHost,
      escapeHtml,
      renderHostOfflineBanner,
      showToast,
      onClaimHost: handleClaimHost,
      onSubmitClue: async (text) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          joClueKey: roundKey,
          joClueText: text,
        });
      },
      onToggleEliminateClue: async (idx) => {
        soundFX.tap();
        if (isHost()) {
          await hostToggleJustOneClue(idx);
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            joToggleKey: roundKey,
            joToggleIdx: idx,
            joToggleTs: Date.now(),
          });
        }
      },
      onConfirmReview: async () => {
        soundFX.tap();
        if (isHost()) {
          await hostMoveJustOneToGuess();
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            joApproveKey: roundKey,
          });
        }
      },
      onSubmitGuess: async (guessWord) => {
        soundFX.vote();
        await state.transport.submitAction(state.roomCode, state.userId, {
          joGuessKey: roundKey,
          joGuessWord: guessWord,
          joSkip: false,
        });
      },
      onSkipRound: async () => {
        soundFX.tap();
        await state.transport.submitAction(state.roomCode, state.userId, {
          joGuessKey: roundKey,
          joGuessWord: '',
          joSkip: true,
        });
      },
      onJudgeGuess: async (result) => {
        soundFX.vote();
        if (isHost()) {
          await hostFinishJustOneRound(result, result === 'correct' ? '（口頭答對）' : '（口頭答錯）');
        } else {
          await state.transport.submitAction(state.roomCode, state.userId, {
            joJudgeKey: roundKey,
            joJudge: result,
          });
        }
      },
      onForceRevealClues: hostCollectJustOneClues,
      onNextRound: () => {
        soundFX.tap();
        hostNextJustOneRound();
      },
    });
  } else if (
    renderExtraGamePhase({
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
      rerender: render,
    })
  ) {
    // rendered by extra-controller
  } else if (phase === 'gameover') {
    renderGameOverPhase();
  } else {
    renderLobby();
  }
}

/* ==========================================================================
   Bootstrap & Global Modal Listeners
   ========================================================================== */

document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('[data-close-modal]');
  if (closeBtn) {
    closeModal(closeBtn.dataset.closeModal);
    return;
  }
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.add('hidden');
  }
});

async function bootstrap() {
  render();

  try {
    const savedRaw = sessionStorage.getItem(LAST_ROOM_KEY);
    const urlCode = readRoomFromUrl();
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      if (saved?.roomCode && (!urlCode || urlCode === saved.roomCode)) {
        if (saved.mode) state.syncMode = saved.mode;
        await ensureTransport();
        const pub = await state.transport.getPublicState(saved.roomCode);
        if (pub && pub.players?.[state.userId]) {
          await state.transport.setupPresence(saved.roomCode, state.userId);
          await subscribeToRoom(saved.roomCode);
          showToast(`已自動重連回房間 ${saved.roomCode}`);
          return;
        }
      }
    }
  } catch {
    // fallback to home
  }

  render();
}

bootstrap();
