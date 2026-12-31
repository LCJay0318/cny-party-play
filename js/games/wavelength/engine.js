import { getOrderedPlayers } from '../undercover/engine.js';
import { pickSpectrum, pickBotWavelengthClue } from './prompts.js';

export const WAVELENGTH_DEFAULT_SETTINGS = {
  totalRounds: 5, // 3 | 5 | 7
};

/**
 * 依距離目標的誤差給分（滿分 4 分）
 */
export function scoreWavelengthGuess(guessPos, targetPos) {
  const diff = Math.abs(Number(guessPos) - Number(targetPos));
  if (diff <= 4) return { pts: 4, tier: 'bullseye', label: '🎯 命中紅心！' };
  if (diff <= 10) return { pts: 3, tier: 'gold', label: '✨ 黃金感應' };
  if (diff <= 17) return { pts: 2, tier: 'near', label: '👍 蠻接近的' };
  return { pts: 0, tier: 'miss', label: '😅 頻率跑偏' };
}

/**
 * 開啟全新一局《心靈感應》
 */
export function buildNewWavelengthMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 2) {
    throw new Error('《心靈感應》至少需要 2 位玩家（可加試玩機器人）！');
  }
  const settings = { ...WAVELENGTH_DEFAULT_SETTINGS, ...(publicState.wavelengthSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;
  const psychicOrder = players.map((p) => p.id);
  const scores = {};
  players.forEach((p) => {
    scores[p.id] = 0;
  });

  const roundData = startWavelengthRound({
    matchId,
    round: 1,
    totalRounds: settings.totalRounds,
    psychicOrder,
    players,
    usedIds: publicState.usedWavelengthIds || [],
    scores,
    history: [],
  });

  return {
    nextPublicPatch: {
      matchCount: matchId,
      usedWavelengthIds: roundData.nextUsedIds,
      game: roundData.game,
    },
    secretsByUid: roundData.secretsByUid,
    hostMeta: roundData.hostMeta,
  };
}

/**
 * 開啟第 N 題：指定本輪出題者，發送秘密目標刻度給出題者
 */
export function startWavelengthRound({
  matchId,
  round,
  totalRounds,
  psychicOrder,
  players,
  usedIds = [],
  scores = {},
  history = [],
}) {
  const spectrum = pickSpectrum(usedIds);
  const nextUsedIds = [...usedIds.slice(-24), spectrum.id];
  const psychicId = psychicOrder[(round - 1) % psychicOrder.length];
  const guesserIds = players.filter((p) => p.id !== psychicId).map((p) => p.id);
  // 目標刻度落在 10..90 之間，讓兩端都有紅心區間
  const targetPos = Math.floor(Math.random() * 81) + 10;

  const secretsByUid = {};
  players.forEach((p) => {
    const isPsychic = p.id === psychicId;
    secretsByUid[p.id] = {
      gameId: 'wavelength',
      matchId,
      round,
      isPsychic,
      targetPos: isPsychic ? targetPos : null,
    };
  });

  const game = {
    gameId: 'wavelength',
    phase: 'wl_clue',
    matchId,
    round,
    totalRounds,
    psychicOrder,
    psychicId,
    guesserIds,
    leftLabel: spectrum.left,
    rightLabel: spectrum.right,
    clueText: '',
    guessedIds: [],
    reveal: null,
    scores: { ...scores },
    history: [...history],
    revealedSummary: null,
  };

  const hostMeta = {
    gameId: 'wavelength',
    matchId,
    round,
    spectrum,
    targetPos,
  };

  return { game, secretsByUid, hostMeta, nextUsedIds };
}

/**
 * 結算本輪所有猜測並計算得分
 */
export function resolveWavelengthRound(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const players = publicState.players || {};
  const roundKey = `${game.matchId}_${game.round}`;
  const targetPos = hostMeta.targetPos;
  const guesserIds = game.guesserIds || [];

  const guesses = [];
  const roundDeltas = {};
  let totalGuesserPts = 0;

  guesserIds.forEach((uid) => {
    const act = actionsMap?.[uid];
    const pos = act?.wlGuessKey === roundKey && typeof act.wlGuessPos === 'number'
      ? Math.max(0, Math.min(100, Math.round(act.wlGuessPos)))
      : 50;
    const scored = scoreWavelengthGuess(pos, targetPos);
    roundDeltas[uid] = scored.pts;
    totalGuesserPts += scored.pts;
    guesses.push({
      playerId: uid,
      name: players[uid]?.name || '玩家',
      avatar: players[uid]?.avatar || '🧧',
      pos,
      diff: Math.abs(pos - targetPos),
      pts: scored.pts,
      tier: scored.tier,
      label: scored.label,
    });
  });

  guesses.sort((a, b) => a.diff - b.diff);

  // 出題者獲得大家的平均分（四捨五入，有人命中至少拿 1 分），激勵出好線索！
  const avgPts = guesserIds.length > 0 ? Math.round(totalGuesserPts / guesserIds.length) : 0;
  roundDeltas[game.psychicId] = avgPts;

  const nextScores = { ...(game.scores || {}) };
  Object.keys(roundDeltas).forEach((uid) => {
    nextScores[uid] = (nextScores[uid] || 0) + roundDeltas[uid];
  });

  const bestGuess = guesses[0];

  return {
    game: {
      ...game,
      phase: 'wl_reveal',
      scores: nextScores,
      reveal: {
        targetPos,
        guesses,
        roundDeltas,
        psychicBonus: avgPts,
        bestDiff: bestGuess ? bestGuess.diff : 99,
      },
      history: [
        ...(game.history || []),
        {
          round: game.round,
          spectrum: `${game.leftLabel} ↔ ${game.rightLabel}`,
          clue: game.clueText,
          targetPos,
          bestPts: bestGuess?.pts || 0,
        },
      ],
    },
  };
}

/**
 * 結算整局《心靈感應》與紅包積分
 */
export function buildWavelengthGameOver(publicState) {
  const game = publicState.game;
  const players = { ...(publicState.players || {}) };
  const scores = game.scores || {};
  const ordered = getOrderedPlayers(publicState).sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
  const champ = ordered[0];
  const topScore = scores[champ?.id] || 0;

  const scoreDeltas = {};
  ordered.forEach((p, idx) => {
    const pts = scores[p.id] || 0;
    const bonus = idx === 0 && pts > 0 ? 35 : 15;
    const delta = pts * 18 + bonus;
    scoreDeltas[p.id] = delta;
    players[p.id] = {
      ...players[p.id],
      score: (players[p.id].score || 0) + delta,
    };
  });

  return {
    players,
    game: {
      ...game,
      phase: 'gameover',
      revealedSummary: {
        gameId: 'wavelength',
        winner: 'civilians',
        title: `📡 ${champ?.name || '冠軍'} 是最強讀心大師！`,
        reason: `全場拿下 ${topScore} 點心靈感應分，簡直裝了腦波天線！`,
        wlScores: scores,
        history: game.history || [],
        scoreDeltas,
      },
    },
  };
}

export function getBotWavelengthClue(hostMeta) {
  return pickBotWavelengthClue(hostMeta?.spectrum, hostMeta?.targetPos ?? 50);
}

export function pickBotWavelengthGuess(hostMeta) {
  const target = hostMeta?.targetPos ?? 50;
  // 機器人有合理誤差（-18 ~ +18）
  const noise = Math.round((Math.random() - 0.5) * 34);
  return Math.max(2, Math.min(98, target + noise));
}
