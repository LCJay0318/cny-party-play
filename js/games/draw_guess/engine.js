import { getOrderedPlayers } from '../undercover/engine.js';
import { normalizeTerm } from '../just_one/engine.js';
import { pickDrawCandidates } from './words.js';

export const DRAW_GUESS_DEFAULT_SETTINGS = {
  wordPack: 'all', // 'all' | 'cny' | 'food' | 'life'
  roundSeconds: 60, // 45 | 60 | 90
  totalRounds: 4, // 3 | 4 | 6
};

/**
 * 開啟全新一局《你畫我猜》
 */
export function buildNewDrawGuessMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 2) {
    throw new Error('《你畫我猜》至少需要 2 位玩家（可加試玩機器人）！');
  }
  const settings = { ...DRAW_GUESS_DEFAULT_SETTINGS, ...(publicState.drawGuessSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;
  const drawerOrder = players.map((p) => p.id);
  const scores = {};
  players.forEach((p) => {
    scores[p.id] = 0;
  });

  const roundData = startDrawGuessRound({
    matchId,
    round: 1,
    totalRounds: settings.totalRounds,
    wordPack: settings.wordPack,
    roundSeconds: settings.roundSeconds,
    drawerOrder,
    players,
    usedWords: publicState.usedDrawWords || [],
    scores,
    history: [],
  });

  return {
    nextPublicPatch: {
      matchCount: matchId,
      usedDrawWords: roundData.nextUsedWords,
      game: roundData.game,
    },
    secretsByUid: roundData.secretsByUid,
    hostMeta: roundData.hostMeta,
  };
}

/**
 * 開啟第 N 輪（進入選詞階段 dg_pick）
 */
export function startDrawGuessRound({
  matchId,
  round,
  totalRounds,
  wordPack,
  roundSeconds,
  drawerOrder,
  players,
  usedWords = [],
  scores = {},
  history = [],
}) {
  const drawerId = drawerOrder[(round - 1) % drawerOrder.length];
  const guesserIds = players.filter((p) => p.id !== drawerId).map((p) => p.id);
  const candidates = pickDrawCandidates(wordPack, usedWords, 3);

  const secretsByUid = {};
  players.forEach((p) => {
    const isDrawer = p.id === drawerId;
    secretsByUid[p.id] = {
      gameId: 'draw_guess',
      matchId,
      round,
      isDrawer,
      candidates: isDrawer ? candidates : [],
      chosenWord: null,
    };
  });

  const game = {
    gameId: 'draw_guess',
    phase: 'dg_pick',
    matchId,
    round,
    totalRounds,
    roundSeconds,
    drawerOrder,
    drawerId,
    guesserIds,
    wordLength: 0,
    wordCategory: '',
    drawStartedAt: 0,
    strokes: [],
    solvedIds: [],
    solvedPts: {},
    guessFeed: [], // [{ playerId, name, avatar, text, isCorrect, ts }]
    reveal: null,
    scores: { ...scores },
    history: [...history],
    revealedSummary: null,
  };

  const hostMeta = {
    gameId: 'draw_guess',
    matchId,
    round,
    candidates,
    secretWord: '',
    wordCategory: '',
    wordPack,
    roundSeconds,
  };

  return { game, secretsByUid, hostMeta, nextUsedWords: [...usedWords] };
}

/**
 * 畫師選好詞後，進入正式作畫與搶答階段 dg_draw
 */
export function beginDrawingPhase(publicState, hostMeta, chosenWord) {
  const picked = (hostMeta.candidates || []).find((c) => c.word === chosenWord) || hostMeta.candidates?.[0] || {
    word: '紅包',
    cat: '過年物品',
  };
  const nextUsedWords = [...(publicState.usedDrawWords || []).slice(-35), picked.word];

  const nextHostMeta = {
    ...hostMeta,
    secretWord: picked.word,
    wordCategory: picked.cat,
  };

  const drawerSecret = {
    gameId: 'draw_guess',
    matchId: publicState.game.matchId,
    round: publicState.game.round,
    isDrawer: true,
    candidates: [],
    chosenWord: picked.word,
    wordCategory: picked.cat,
  };

  const nextGame = {
    ...publicState.game,
    phase: 'dg_draw',
    wordLength: picked.word.length,
    wordCategory: picked.cat,
    drawStartedAt: Date.now(),
    strokes: [],
    solvedIds: [],
    solvedPts: {},
    guessFeed: [],
  };

  return { nextGame, nextHostMeta, drawerSecret, nextUsedWords };
}

/**
 * 處理一位玩家的猜詞提交
 */
export function evaluateDrawGuess(publicState, hostMeta, playerId, rawText) {
  const game = publicState.game;
  const text = String(rawText || '').trim().slice(0, 20);
  if (!text) return null;
  if (playerId === game.drawerId) return null;
  if ((game.solvedIds || []).includes(playerId)) return null;

  const p = publicState.players?.[playerId];
  const isCorrect = normalizeTerm(text) === normalizeTerm(hostMeta?.secretWord || '');
  const solvedIds = [...(game.solvedIds || [])];
  const solvedPts = { ...(game.solvedPts || {}) };
  const feed = [...(game.guessFeed || [])];

  if (isCorrect) {
    const orderIdx = solvedIds.length;
    const elapsedSec = Math.max(0, (Date.now() - (game.drawStartedAt || Date.now())) / 1000);
    const speedBonus = Math.max(0, Math.round(((game.roundSeconds || 60) - elapsedSec) * 0.8));
    const pts = Math.max(40, 100 - orderIdx * 15) + speedBonus;
    solvedIds.push(playerId);
    solvedPts[playerId] = pts;
    feed.push({
      playerId,
      name: p?.name || '玩家',
      avatar: p?.avatar || '🧧',
      text: '🎉 猜對了！',
      isCorrect: true,
      ts: Date.now(),
    });
  } else {
    feed.push({
      playerId,
      name: p?.name || '玩家',
      avatar: p?.avatar || '🧧',
      text,
      isCorrect: false,
      ts: Date.now(),
    });
  }

  return {
    isCorrect,
    solvedIds,
    solvedPts,
    guessFeed: feed.slice(-18),
  };
}

/**
 * 結算單輪作畫分數（畫師依答對人數加分）
 */
export function buildDrawGuessReveal(publicState, hostMeta) {
  const game = publicState.game;
  const solvedIds = game.solvedIds || [];
  const solvedPts = game.solvedPts || {};
  const guesserCount = Math.max(1, (game.guesserIds || []).length);
  const drawerPts = solvedIds.length > 0 ? Math.round(40 + (solvedIds.length / guesserCount) * 80) : 0;

  const roundDeltas = {};
  (game.guesserIds || []).forEach((uid) => {
    roundDeltas[uid] = solvedPts[uid] || 0;
  });
  roundDeltas[game.drawerId] = drawerPts;

  const nextScores = { ...(game.scores || {}) };
  Object.keys(roundDeltas).forEach((uid) => {
    nextScores[uid] = (nextScores[uid] || 0) + roundDeltas[uid];
  });

  return {
    game: {
      ...game,
      phase: 'dg_reveal',
      scores: nextScores,
      reveal: {
        secretWord: hostMeta?.secretWord || '',
        wordCategory: hostMeta?.wordCategory || '',
        drawerPts,
        solvedIds,
        roundDeltas,
      },
      history: [
        ...(game.history || []),
        {
          round: game.round,
          word: hostMeta?.secretWord || '',
          drawerName: publicState.players?.[game.drawerId]?.name || '畫師',
          solvedCount: solvedIds.length,
        },
      ],
    },
  };
}

/**
 * 結算整局《你畫我猜》與紅包積分
 */
export function buildDrawGuessGameOver(publicState) {
  const game = publicState.game;
  const players = { ...(publicState.players || {}) };
  const scores = game.scores || {};
  const ordered = getOrderedPlayers(publicState).sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
  const champ = ordered[0];
  const topScore = scores[champ?.id] || 0;

  const scoreDeltas = {};
  ordered.forEach((p, idx) => {
    const pts = scores[p.id] || 0;
    const bonus = idx === 0 && pts > 0 ? 40 : 15;
    const delta = Math.round(pts * 0.35) + bonus;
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
        gameId: 'draw_guess',
        winner: 'civilians',
        title: `🎨 ${champ?.name || '冠軍'} 是過年靈魂畫神！`,
        reason: `靠神級畫功與手速抱走 ${topScore} 分，全場笑翻！`,
        dgScores: scores,
        history: game.history || [],
        scoreDeltas,
      },
    },
  };
}
