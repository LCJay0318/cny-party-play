import {
  getActiveFirebaseConfig,
  saveLocalFirebaseConfig,
  clearLocalFirebaseConfig,
  getPreferredMode,
  setPreferredMode,
  parseFirebaseConfigInput,
} from './config.js';
import { createTransport, generateRoomCode } from './transport/interface.js';
import { GAME_REGISTRY } from './games/registry.js';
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
import { createQrSvg } from './utils/qrcode.js';
import { soundFX } from './utils/sound.js';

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
  joinCodeInput: readRoomFromUrl(),
  wordRevealed: false,
  miniPeekOpen: false,
  selectedVoteTarget: null,
  busy: false,
  errorMsg: '',
  lastPhaseKey: '',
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
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return code;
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
      const prevRound = state.publicState?.game?.round;
      const prevMatch = state.publicState?.game?.matchId;

      state.publicState = pub;

      // 階段切換時重置本機 UI 暫存與播放提示音
      const nextPhase = pub.game?.phase;
      const phaseKey = `${pub.game?.matchId}_${nextPhase}_${pub.game?.round}_${pub.game?.tieRound}`;
      if (phaseKey !== state.lastPhaseKey) {
        state.lastPhaseKey = phaseKey;
        clearTimeout(state.botTimer);
        state.botTimer = null;
        state.miniPeekOpen = false;
        if (nextPhase === 'reveal' && prevMatch !== pub.game?.matchId) {
          state.wordRevealed = false;
          soundFX.flip();
        } else if (nextPhase === 'vote') {
          state.selectedVoteTarget = null;
          soundFX.tap();
        } else if (nextPhase === 'vote_result') {
          soundFX.reveal();
        } else if (nextPhase === 'gameover') {
          soundFX.win();
        } else if (nextPhase === 'describe' && prevPhase === 'reveal') {
          soundFX.join();
        }
      }

      // 若自己是房主，確保已訂閱 actions 並執行自動進程檢查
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
  const matchId = state.publicState?.game?.matchId;
  if (state.hostMetaCache && state.hostMetaCache.matchId === matchId) {
    return state.hostMetaCache;
  }
  const loaded = await state.transport.getHostMeta(state.roomCode);
  state.hostMetaCache = loaded;
  return loaded;
}

/**
 * 房主自動化狀態協調器：
 * 1. 統計「看詞已準備」人數，全員準備好自動進入發言階段
 * 2. 監聽目前發言者按下「講完了」，自動切換下一位或進入投票
 * 3. 統計「匿名投票」進度，全員投完自動開票
 * 4. 若房內有 AI 試玩機器人，自動替機器人完成操作方便測試
 */
function scheduleHostChecks() {
  if (!isHost() || !state.publicState) return;
  const pub = state.publicState;
  const game = pub.game;
  if (!game || game.phase === 'lobby' || game.phase === 'gameover') return;

  queueMicrotask(() => {
    if (!state.hostTransitionLock) {
      void runHostCoordination();
    }
  });
}

async function runHostCoordination() {
  if (!isHost() || !state.publicState || state.hostTransitionLock) return;
  const pub = state.publicState;
  const game = pub.game;
  const actions = state.actions || {};
  const alive = getAlivePlayers(pub);

  // 1. 看秘密詞階段
  if (game.phase === 'reveal') {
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

  // 2. 輪流描述階段
  if (game.phase === 'describe') {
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
      const clueText = (speakerAction.clueText || '').trim();
      await hostAdvanceSpeaker(clueText, speakerId);
      return;
    }

    // 若輪到 AI 試玩機器人，自動延遲模擬發言
    const speaker = pub.players?.[speakerId];
    if (speaker?.isBot && !state.botTimer) {
      state.botTimer = setTimeout(async () => {
        state.botTimer = null;
        if (!isHost() || state.publicState?.game?.phase !== 'describe') return;
        await hostAdvanceSpeaker(getRandomBotLine(), speakerId);
      }, 1500);
    }
    return;
  }

  // 3. 全員匿名投票階段
  if (game.phase === 'vote') {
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
      }, 850);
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
  }
}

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

    await state.transport.updatePublic(state.roomCode, {
      game: {
        ...pub.game,
        phase: 'vote_result',
        eliminatedIds: nextEliminatedIds,
        revealedRoles,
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
    // 遊戲分出勝負 → 結算紅包積分
    if (vr.winInfo) {
      const hostMeta = await getOrLoadHostMeta();
      const overUpdate = buildGameOverUpdate(pub, hostMeta, vr.winInfo);
      await state.transport.updatePublic(state.roomCode, overUpdate);
      return;
    }

    // 首次平票 → 進入 PK 投票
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

    // 繼續下一輪發言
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

    const initial = createInitialRoomState({ roomCode: code, hostPlayer });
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
  const code = (codeOverride || state.joinCodeInput || '').trim().toUpperCase();

  if (!name) {
    showToast('請先輸入你的過年暱稱');
    document.getElementById('nickname-input')?.focus();
    return;
  }
  if (code.length < 4) {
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
  try {
    const { nextPublicPatch, secretsByUid, hostMeta } = buildNewMatch(state.publicState);
    state.hostMetaCache = hostMeta;
    await state.transport.clearActions(state.roomCode);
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
      ...state.publicState.game,
      phase: 'lobby',
      voteResult: null,
      revealedSummary: null,
      eliminatedIds: [],
      revealedRoles: {},
      readyIds: [],
      votedIds: [],
      lastClueLog: [],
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
        // 若房主在大廳離開，先移交房主給下一位真人玩家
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
  const text = `🧧 過年來玩《誰是臥底》！點連結直接進房（房號 ${state.roomCode}）：`;
  if (navigator.share) {
    try {
      await navigator.share({ title: '團圓派對・誰是臥底', text, url });
      return;
    } catch {
      // user cancelled or unsupported -> fallback to copy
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

function showSettingsModal() {
  const { config, source } = getActiveFirebaseConfig();
  const isCloud = state.syncMode === 'firebase' && Boolean(config);
  const body = document.getElementById('settings-modal-body');

  body.innerHTML = `
    <div class="card card-gold" style="margin-bottom:14px;">
      <div class="card-title-row" style="margin-bottom:6px;">
        <strong style="font-size:14px;">目前模式：${isCloud ? '☁️ Firebase Spark 免費雲端同步' : '🧪 本機多視窗試玩模式'}</strong>
      </div>
      <p class="helper-note">
        ${
          isCloud
            ? `已連線至專案 <strong>${escapeHtml(config.projectId)}</strong>（來源：${source === 'file' ? 'firebase-config.js' : '瀏覽器本機儲存'}），親友用各自手機 4G/5G 掃碼即可即時互動！`
            : '目前尚未設定 Firebase，適合單機開多個分頁或加 AI 機器人試玩。貼上免費 Firebase Spark 設定後，即可跨手機即時連線！'
        }
      </p>
    </div>

    <div class="btn-row" style="margin-bottom:14px;">
      <button type="button" class="btn btn-sm ${!isCloud ? 'btn-primary' : 'btn-secondary'}" id="switch-local-btn">
        🧪 本機試玩模式
      </button>
      <button type="button" class="btn btn-sm ${isCloud ? 'btn-jade' : 'btn-secondary'}" id="switch-cloud-btn" ${config ? '' : 'disabled'}>
        ☁️ 雲端連線模式
      </button>
    </div>

    <div class="divider-label">免費申請 Firebase Spark（免綁信用卡）</div>
    <ol class="setup-steps">
      <li>前往 <a href="https://console.firebase.google.com/?utm_source=antigravity" target="_blank" rel="noopener noreferrer">Firebase Console</a> 建立免費專案（預設即免費 Spark 方案）。</li>
      <li>左側 <strong>Authentication</strong> → 啟用「<strong>匿名（Anonymous）</strong>」登入。</li>
      <li>左側 <strong>Realtime Database</strong> → 建立資料庫（選新加坡），並在 <strong>Rules</strong> 貼上專案內的 <code>database.rules.json</code>。</li>
      <li>專案設定新增 Web App，複製 <code>firebaseConfig</code> 貼到下方（或寫入 <code>firebase-config.js</code> 部署到 GitHub Pages）。</li>
    </ol>

    <div class="field">
      <label class="field-label" for="fb-config-textarea">貼上 firebaseConfig（支援 JS 物件或 JSON）</label>
      <textarea id="fb-config-textarea" class="textarea" placeholder='const firebaseConfig = {\n  apiKey: "...",\n  databaseURL: "https://xxx.asia-southeast1.firebasedatabase.app",\n  projectId: "..."\n};'>${config && source === 'localStorage' ? escapeHtml(JSON.stringify(config, null, 2)) : ''}</textarea>
    </div>

    <div class="btn-row">
      <button type="button" class="btn btn-primary" id="save-fb-config-btn">儲存並啟用雲端同步</button>
      ${
        source === 'localStorage'
          ? '<button type="button" class="btn btn-secondary" id="clear-fb-config-btn">清除暫存</button>'
          : ''
      }
    </div>
  `;

  document.getElementById('switch-local-btn')?.addEventListener('click', async () => {
    setPreferredMode('local');
    state.syncMode = 'local';
    if (state.roomCode) leaveRoomLocally();
    await ensureTransport(true);
    closeModal('settings-modal');
    showToast('已切換為「本機多視窗試玩模式」');
    render();
  });

  document.getElementById('switch-cloud-btn')?.addEventListener('click', async () => {
    setPreferredMode('firebase');
    state.syncMode = 'firebase';
    if (state.roomCode) leaveRoomLocally();
    try {
      await ensureTransport(true);
      closeModal('settings-modal');
      showToast('已切換為「Firebase Spark 雲端同步」');
    } catch (err) {
      showToast(err?.message || 'Firebase 連線失敗');
    }
    render();
  });

  document.getElementById('save-fb-config-btn')?.addEventListener('click', async () => {
    const raw = document.getElementById('fb-config-textarea')?.value || '';
    try {
      const parsed = parseFirebaseConfigInput(raw);
      saveLocalFirebaseConfig(parsed);
      state.syncMode = 'firebase';
      if (state.roomCode) leaveRoomLocally();
      await ensureTransport(true);
      closeModal('settings-modal');
      showToast('🎉 Firebase Spark 設定成功！現在可以開房讓親友掃碼了');
      render();
    } catch (err) {
      showToast(err?.message || '設定格式有誤');
    }
  });

  document.getElementById('clear-fb-config-btn')?.addEventListener('click', async () => {
    clearLocalFirebaseConfig();
    state.syncMode = getPreferredMode();
    if (state.roomCode) leaveRoomLocally();
    await ensureTransport(true);
    closeModal('settings-modal');
    showToast('已清除本機暫存的 Firebase 設定');
    render();
  });

  openModal('settings-modal');
}

function syncCountdownTicker() {
  clearInterval(state.countdownTimer);
  state.countdownTimer = null;

  const game = state.publicState?.game;
  const limit = state.publicState?.settings?.turnSeconds || 0;
  if (!game || game.phase !== 'describe' || limit <= 0) return;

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
  const isCloud = state.syncMode === 'firebase';
  topBarEl.innerHTML = `
    <div class="brand-mini">
      <span class="seal-mark">春</span>
      <span>團圓派對</span>
    </div>
    <div class="top-actions">
      ${
        state.roomCode
          ? `<button type="button" class="room-chip" id="top-room-chip" title="顯示房間 QR Code">房號 <strong>${escapeHtml(state.roomCode)}</strong></button>`
          : `<button type="button" class="mode-tag ${isCloud ? 'cloud' : ''}" id="top-mode-btn">
              <span class="mode-dot"></span>${isCloud ? '雲端同步' : '本機試玩'}
            </button>`
      }
      <button type="button" class="icon-btn" id="top-rules-btn" title="遊戲規則" aria-label="遊戲規則">?</button>
      <button type="button" class="icon-btn" id="top-sound-btn" title="切換音效" aria-label="切換音效">${soundFX.muted ? '🔇' : '🔊'}</button>
      ${
        state.roomCode
          ? `<button type="button" class="icon-btn" id="top-leave-btn" title="離開房間" aria-label="離開房間">🚪</button>`
          : `<button type="button" class="icon-btn" id="top-settings-btn" title="雲端設定" aria-label="雲端設定">⚙️</button>`
      }
    </div>
  `;

  document.getElementById('top-room-chip')?.addEventListener('click', showQrModal);
  document.getElementById('top-mode-btn')?.addEventListener('click', showSettingsModal);
  document.getElementById('top-settings-btn')?.addEventListener('click', showSettingsModal);
  document.getElementById('top-rules-btn')?.addEventListener('click', () => openModal('rules-modal'));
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
  const { config } = getActiveFirebaseConfig();
  const isCloud = state.syncMode === 'firebase' && Boolean(config);

  mainEl.innerHTML = `
    <section class="hero-card">
      <div class="hero-kicker">LUNAR NEW YEAR PARTY</div>
      <h1>過年手機桌遊・誰是臥底</h1>
      <p>免下載 App、免共用電腦！房主開房給大家掃 QR Code 或點 LINE 連結，每支手機即時同步秘密看詞與匿名投票。</p>
    </section>

    ${
      state.errorMsg
        ? `<div class="alert-banner error" role="alert"><span>${escapeHtml(state.errorMsg)}</span></div>`
        : ''
    }

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">1. 設定你的玩家資料</h2>
      </div>

      <div class="field">
        <label class="field-label" for="nickname-input">你的暱稱（長輩叫得出的名字最讚）</label>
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
        <span class="field-label">選擇過年頭像</span>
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
        <h2 class="card-title">2. 開房或加入親友房間</h2>
      </div>

      <button type="button" class="btn btn-primary btn-full" id="create-room-btn" ${state.busy ? 'disabled' : ''}>
        ${state.busy ? '連線準備中…' : '🏮 我當房主・建立新房間'}
      </button>

      <div class="divider-label">或輸入房號加入</div>

      <div class="btn-row">
        <input
          id="room-code-input"
          class="input input-code"
          type="text"
          maxlength="6"
          placeholder="4碼房號"
          value="${escapeHtml(state.joinCodeInput)}"
          aria-label="輸入 4 碼房號"
        />
        <button type="button" class="btn btn-gold" id="join-room-btn" ${state.busy ? 'disabled' : ''}>
          加入房間
        </button>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">派對遊戲合輯</h2>
        <span class="badge badge-gold">可持續擴充</span>
      </div>
      <div class="game-strip">
        ${GAME_REGISTRY.map(
          (g) => `
          <div class="game-item ${g.status === 'ready' ? 'active' : 'soon'}">
            <div class="game-icon">${g.icon}</div>
            <div class="game-meta">
              <div class="game-meta-top">
                <strong>${escapeHtml(g.name)}</strong>
                <span class="badge ${g.status === 'ready' ? 'badge-red' : 'badge-muted'}">${escapeHtml(g.subtitle)}</span>
              </div>
              <p>${escapeHtml(g.description)}</p>
            </div>
          </div>`
        ).join('')}
      </div>
    </section>

    <section class="card card-gold">
      <div class="card-title-row" style="margin-bottom:6px;">
        <strong style="font-size:14px;">${isCloud ? '☁️ 已啟用免費雲端即時同步' : '🧪 目前為本機試玩模式'}</strong>
        <button type="button" class="btn btn-sm btn-secondary" id="open-cloud-setup-btn">
          ${isCloud ? '管理連線' : '設定跨手機連線'}
        </button>
      </div>
      <p class="helper-note">
        ${
          isCloud
            ? '所有親友直接用各自手機掃 QR Code 或點 LINE 連結即可加入同房，切換 App 也不會斷線。'
            : '開房後可按「＋ 加入試玩機器人」單人完整測試，或設定免費 Firebase Spark 讓全家手機連線！'
        }
      </p>
    </section>
  `;

  document.getElementById('nickname-input')?.addEventListener('input', (e) => {
    state.profile.name = e.target.value;
    saveProfile();
  });

  document.getElementById('room-code-input')?.addEventListener('input', (e) => {
    const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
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

  document.getElementById('create-room-btn')?.addEventListener('click', handleCreateRoom);
  document.getElementById('join-room-btn')?.addEventListener('click', () => handleJoinRoom());
  document.getElementById('open-cloud-setup-btn')?.addEventListener('click', showSettingsModal);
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

function renderLobby() {
  const pub = state.publicState;
  const players = getOrderedPlayers(pub);
  const host = isHost();
  const settings = { ...DEFAULT_SETTINGS, ...(pub.settings || {}) };
  const inviteUrl = buildInviteUrl(state.roomCode);
  const qrSvg = createQrSvg(inviteUrl, { margin: 2 });
  const recUnd = computeRecommendedUndercovers(Math.max(3, players.length));

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="invite-card">
      <div class="qr-thumb" id="lobby-qr-thumb" title="點擊放大 QR Code">${qrSvg}</div>
      <div class="invite-info">
        <span class="invite-code-label">房號（點擊 QR Code 放大）</span>
        <div class="invite-code">${escapeHtml(state.roomCode)}</div>
        <span class="invite-hint">掃碼或傳連結到 LINE 即可進房</span>
        <div class="btn-row" style="margin-top:4px;">
          <button type="button" class="btn btn-sm btn-primary" id="lobby-share-btn">📤 傳到 LINE / 複製</button>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">房間玩家（${players.length} / 12 人）</h2>
        ${
          host && players.length < 10
            ? `<button type="button" class="btn btn-sm btn-secondary" id="add-bot-btn">＋ 試玩機器人</button>`
            : `<span class="badge badge-jade">3 人以上可開局</span>`
        }
      </div>

      <div class="player-list">
        ${players
          .map((p) => {
            const isP = p.id === state.userId;
            const isH = p.id === pub.hostId;
            return `
            <div class="player-row ${isP ? 'me' : ''}">
              <div class="player-avatar">
                ${escapeHtml(p.avatar)}
                <span class="presence-dot ${p.online === false ? 'offline' : ''}" title="${p.online === false ? '離線' : '在線'}"></span>
              </div>
              <div class="player-main">
                <div class="player-name">
                  <span>${escapeHtml(p.name)}</span>
                  ${isH ? '<span class="badge badge-red">房主</span>' : ''}
                  ${isP ? '<span class="badge badge-gold">你</span>' : ''}
                  ${p.isBot ? '<span class="badge badge-muted">試玩 AI</span>' : ''}
                </div>
                <div class="player-sub">${p.online === false ? '暫時離開畫面' : '已就緒，等待開局'}</div>
              </div>
              <span class="score-pill">🧧 ${p.score || 0}</span>
              ${
                host && !isP
                  ? `<button type="button" class="icon-btn" data-kick-id="${escapeHtml(p.id)}" title="移除玩家" aria-label="移除 ${escapeHtml(p.name)}">✕</button>`
                  : ''
              }
            </div>`;
          })
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h2 class="card-title">本局設定</h2>
        <span class="badge badge-muted">${host ? '房主可調整' : '由房主設定'}</span>
      </div>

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
    </section>

    ${
      host
        ? `<button type="button" class="btn btn-primary btn-full" id="start-game-btn" ${players.length < 3 ? 'disabled' : ''}>
            ${players.length < 3 ? `還差 ${3 - players.length} 人即可開始（或按上方加試玩機器人）` : '🧨 開始發詞・開局！'}
          </button>`
        : `<div class="card card-gold" style="text-align:center;">
            <strong>等待房主「${escapeHtml(pub.players?.[pub.hostId]?.name || '')}」開始遊戲…</strong>
            <p class="helper-note" style="margin-top:4px;">人齊後房主按開始，每支手機會同步收到自己的秘密詞！</p>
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
    const updateSettings = async () => {
      const next = {
        ...settings,
        wordPack: document.getElementById('set-pack')?.value || 'cny',
        undercoverCount: Number(document.getElementById('set-und')?.value || 0),
        hasWhiteCard: document.getElementById('set-white')?.value === '1',
        turnSeconds: Number(document.getElementById('set-timer')?.value || 45),
      };
      await state.transport.updatePublic(state.roomCode, { settings: next });
    };
    ['set-pack', 'set-und', 'set-white', 'set-timer'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', updateSettings);
    });
    document.getElementById('start-game-btn')?.addEventListener('click', handleStartGame);
  }
}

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
        <div class="phase-label">第 ${game.matchId} 局・秘密配詞</div>
        <h2 class="phase-title">查看你的專屬紅包詞卡</h2>
      </div>
      <span class="progress-pill">${readySet.size} / ${alive.length} 已確認</span>
    </section>

    <section class="envelope-stage">
      <div class="red-envelope ${state.wordRevealed ? 'revealed' : ''}" id="secret-envelope-card" role="button" tabindex="0">
        <div class="envelope-flap"></div>
        ${
          !state.wordRevealed
            ? `
            <div class="wax-seal">密</div>
            <strong style="font-size:20px;margin-bottom:6px;">點擊拆開秘密詞卡</strong>
            <span class="envelope-tip">小心別讓坐旁邊的親戚偷瞄到喔！</span>
          `
            : `
            <div class="secret-word-label">本局你的詞彙是（再點一下蓋起）</div>
            <div class="secret-word-text ${secret?.isWhite ? 'white-card' : ''}">
              ${escapeHtml(secret?.word || '載入秘密詞中…')}
            </div>
            <span class="envelope-tip">
              ${
                secret?.isWhite
                  ? '你是白板！先聽別人描述，假裝自己有詞並猜出平民詞！'
                  : '你不會知道自己是平民還是臥底，仔細聽大家怎麼形容！'
              }
            </span>
          `
        }
      </div>

      <button
        type="button"
        class="btn ${myReady ? 'btn-jade' : 'btn-primary'} btn-full"
        id="confirm-word-btn"
        ${!state.wordRevealed || myReady ? 'disabled' : ''}
      >
        ${myReady ? '✓ 已確認，等待其他人看詞…' : state.wordRevealed ? '👌 我記住了，準備開始！' : '請先點擊上方紅包查看你的詞'}
      </button>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">本局角色配置與確認進度</h3>
        <span class="badge badge-gold">${game.undercoverCount} 臥底${game.whiteCount ? ' + 1 白板' : ''}</span>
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
      ${
        isHost()
          ? `<div style="margin-top:12px;">
              <button type="button" class="btn btn-sm btn-secondary btn-full" id="host-skip-reveal-btn">房主直接進入發言階段 →</button>
            </div>`
          : ''
      }
    </section>
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);
  const toggleCard = () => {
    state.wordRevealed = !state.wordRevealed;
    soundFX.flip();
    render();
  };
  document.getElementById('secret-envelope-card')?.addEventListener('click', toggleCard);
  document.getElementById('secret-envelope-card')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleCard();
    }
  });

  document.getElementById('confirm-word-btn')?.addEventListener('click', async () => {
    soundFX.tap();
    state.wordRevealed = false; // 確認完自動蓋起防偷看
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
  const candidates = isPk
    ? alive.filter((p) => game.tieCandidates.includes(p.id))
    : alive;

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
                  class="btn btn-primary btn-full"
                  id="submit-vote-btn"
                  ${state.selectedVoteTarget ? '' : 'disabled'}
                >
                  🗳️ 確認秘密投票
                </button>
              </div>
            </section>`
    }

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
      <div class="outcome-banner ${isUnd ? 'civilians' : ''}">
        <h2>${escapeHtml(elimPlayer.avatar)} ${escapeHtml(elimPlayer.name)} 出局！</h2>
        <p>揭曉真實身分：<strong>${roleLabel(vr.eliminatedRole)}</strong></p>
      </div>
    `;
    if (vr.winInfo) {
      nextBtnText = '🏆 查看最終結算與紅包積分榜';
    }
  }

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}
    ${bannerHtml}

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">本輪開票明細</h3>
        <span class="badge badge-muted">第 ${game.round} 輪</span>
      </div>
      ${
        tallyEntries.length === 0
          ? '<p class="card-sub">本輪沒有有效票數。</p>'
          : `<div class="tally-list">
              ${tallyEntries
                .map(([targetId, voterIds]) => {
                  const target = pub.players?.[targetId];
                  const isTop = voterIds.length === maxVotes;
                  const pct = Math.round((voterIds.length / maxVotes) * 100);
                  const voterNames = voterIds
                    .map((vid) => `${pub.players?.[vid]?.avatar || ''}${pub.players?.[vid]?.name || ''}`)
                    .join('、');
                  return `
                  <div class="tally-row ${isTop ? 'top' : ''}">
                    <div class="tally-head">
                      <span>${escapeHtml(target?.avatar || '')} ${escapeHtml(target?.name || '玩家')}</span>
                      <span>${voterIds.length} 票</span>
                    </div>
                    <div class="tally-bar-bg">
                      <div class="tally-bar-fill" style="width:${pct}%"></div>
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
        ? `<button type="button" class="btn btn-primary btn-full" id="host-proceed-result-btn">${nextBtnText}</button>`
        : `<div class="card card-gold" style="text-align:center;">
            <strong>等待房主繼續下一步…</strong>
          </div>`
    }
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', handleClaimHost);
  document.getElementById('host-proceed-result-btn')?.addEventListener('click', () => {
    soundFX.tap();
    hostProceedAfterVoteResult();
  });
}

function renderGameOverPhase() {
  const pub = state.publicState;
  const summary = pub.game?.revealedSummary;
  const playersSorted = getOrderedPlayers(pub).sort((a, b) => (b.score || 0) - (a.score || 0));
  const roles = summary?.rolesByUid || {};
  const deltas = summary?.scoreDeltas || {};

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="outcome-banner ${summary?.winner === 'civilians' ? 'civilians' : ''}">
      <h2>${escapeHtml(summary?.title || '遊戲結束')}</h2>
      <p>${escapeHtml(summary?.reason || '')}</p>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">本局謎底揭曉</h3>
        <span class="badge badge-gold">第 ${pub.game?.matchId || 1} 局</span>
      </div>
      <div class="word-reveal-grid">
        <div class="word-box civilian">
          <div class="word-box-label">🧧 平民詞</div>
          <div class="word-box-value">${escapeHtml(summary?.civilianWord || '—')}</div>
        </div>
        <div class="word-box undercover">
          <div class="word-box-label">🕵️ 臥底詞</div>
          <div class="word-box-value">${escapeHtml(summary?.undercoverWord || '—')}</div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">🧧 過年紅包累計積分榜</h3>
        <span class="badge badge-muted">同房持續累計</span>
      </div>
      <div class="player-list">
        ${playersSorted
          .map((p, idx) => {
            const role = roles[p.id];
            const delta = deltas[p.id] || 0;
            const rankMedal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
            return `
            <div class="player-row ${p.id === state.userId ? 'me' : ''}">
              <div class="player-avatar">${escapeHtml(p.avatar)}</div>
              <div class="player-main">
                <div class="player-name">
                  <span>${rankMedal} ${escapeHtml(p.name)}</span>
                  <span class="badge ${role === 'undercover' ? 'badge-red' : role === 'white' ? 'badge-gold' : 'badge-jade'}">
                    ${roleLabel(role)}
                  </span>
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
            <button type="button" class="btn btn-secondary" id="back-lobby-btn">回大廳改設定</button>
            <button type="button" class="btn btn-primary" id="play-again-btn">🧨 再來一局（免重掃）</button>
          </div>`
        : `<div class="card card-gold" style="text-align:center;">
            <strong>不用離開房間！等待房主按「再來一局」即可立刻開新局</strong>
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

  if (!state.roomCode || !state.publicState) {
    renderHome();
    return;
  }

  const phase = state.publicState.game?.phase || 'lobby';
  if (phase === 'lobby') renderLobby();
  else if (phase === 'reveal') renderRevealPhase();
  else if (phase === 'describe') renderDescribePhase();
  else if (phase === 'vote') renderVotePhase();
  else if (phase === 'vote_result') renderVoteResultPhase();
  else if (phase === 'gameover') renderGameOverPhase();
  else renderLobby();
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

  // 若同一分頁重新整理，嘗試自動重連回原房間（避免切換 LINE 回來迷路）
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
