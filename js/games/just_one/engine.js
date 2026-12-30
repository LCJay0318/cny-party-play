import { getOrderedPlayers } from '../undercover/engine.js';
import { pickJustOneWord } from './words.js';

export const JUST_ONE_DEFAULT_SETTINGS = {
  wordPack: 'cny', // 'cny' | 'food' | 'life' | 'all'
  totalRounds: 6, // 4 | 6 | 8
};

/**
 * 文字正規化（去空白、標點、統一小寫與全半形）用於精準比對撞詞與答案
 */
export function normalizeTerm(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\s\-_.,!?;:'"「」『』（）()【】\[\]、，。！？~～]+/g, '');
}

/**
 * 檢查提示詞是否合法（不可空白、不可過長、不可直接包含謎底）
 */
export function validateClueWord(clueRaw, secretWord) {
  const clue = String(clueRaw || '').trim();
  const normClue = normalizeTerm(clue);
  const normSecret = normalizeTerm(secretWord);

  if (!normClue) return '請輸入一個提示詞！';
  if (clue.length > 8) return '提示詞最多 8 個字，越精簡越好玩喔！';
  if (normSecret && (normClue === normSecret || normClue.includes(normSecret) || normSecret.includes(normClue))) {
    return '提示詞不能直接包含謎底或謎底的一部分！';
  }
  return null;
}

/**
 * 開始全新一局《語破天機》
 */
export function buildNewJustOneMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 3) {
    throw new Error('《語破天機》至少需要 3 位玩家（1 位猜題者 + 2 位以上提示者）！');
  }

  const settings = { ...JUST_ONE_DEFAULT_SETTINGS, ...(publicState.justOneSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;
  const guesserOrder = players.map((p) => p.id);

  const firstRound = startJustOneRound({
    matchId,
    round: 1,
    totalRounds: settings.totalRounds,
    wordPack: settings.wordPack,
    guesserOrder,
    players,
    usedWords: publicState.usedJustOneWords || [],
    teamCorrect: 0,
    history: [],
  });

  return {
    nextPublicPatch: {
      matchCount: matchId,
      usedJustOneWords: firstRound.nextUsedWords,
      game: firstRound.game,
    },
    secretsByUid: firstRound.secretsByUid,
    hostMeta: firstRound.hostMeta,
  };
}

/**
 * 開啟第 N 題，發送謎底給所有提示者、遮蔽猜題者
 */
export function startJustOneRound({
  matchId,
  round,
  totalRounds,
  wordPack,
  guesserOrder,
  players,
  usedWords = [],
  teamCorrect = 0,
  history = [],
}) {
  const picked = pickJustOneWord(wordPack, usedWords);
  const guesserId = guesserOrder[(round - 1) % guesserOrder.length];
  const clueGiverIds = players.filter((p) => p.id !== guesserId).map((p) => p.id);

  const secretsByUid = {};
  players.forEach((p) => {
    const isGuesser = p.id === guesserId;
    secretsByUid[p.id] = {
      gameId: 'just_one',
      matchId,
      round,
      isGuesser,
      secretWord: isGuesser ? null : picked.word,
    };
  });

  const nextUsedWords = [...usedWords.slice(-40), picked.word];

  const game = {
    gameId: 'just_one',
    phase: 'jo_clue',
    matchId,
    round,
    totalRounds,
    guesserOrder,
    guesserId,
    clueGiverIds,
    submittedClueIds: [],
    clues: [], // [{ playerId, name, avatar, text, norm, autoDup, eliminated }]
    guesserAnswer: '',
    roundOutcome: null, // 'correct' | 'wrong' | 'skip'
    revealedWord: null,
    teamCorrect,
    history,
    revealedSummary: null,
  };

  const hostMeta = {
    gameId: 'just_one',
    matchId,
    round,
    secretWord: picked.word,
    botHints: picked.hints || [],
    wordPack,
  };

  return { game, secretsByUid, hostMeta, nextUsedWords };
}

/**
 * 收集所有提示詞並自動偵測撞詞消除
 */
export function collectAndDedupeClues(publicState, actionsMap) {
  const game = publicState.game;
  const players = publicState.players || {};
  const clueKey = `${game.matchId}_${game.round}`;
  const giverIds = game.clueGiverIds || [];

  const rawClues = [];
  giverIds.forEach((uid) => {
    const act = actionsMap?.[uid];
    const text = act?.joClueKey === clueKey ? String(act.joClueText || '').trim() : '';
    if (text) {
      rawClues.push({
        playerId: uid,
        name: players[uid]?.name || '玩家',
        avatar: players[uid]?.avatar || '🧧',
        text: text.slice(0, 8),
        norm: normalizeTerm(text),
        autoDup: false,
        eliminated: false,
      });
    }
  });

  // 統計重複詞（相同正規化文字即判定撞詞消除！）
  const freq = {};
  rawClues.forEach((c) => {
    if (!c.norm) return;
    freq[c.norm] = (freq[c.norm] || 0) + 1;
  });

  return rawClues.map((c) => {
    const isDup = Boolean(c.norm && freq[c.norm] > 1);
    return {
      ...c,
      autoDup: isDup,
      eliminated: isDup,
    };
  });
}

/**
 * 判定猜題者輸入是否命中謎底
 */
export function isGuessExactMatch(guessRaw, secretWord) {
  const g = normalizeTerm(guessRaw);
  const s = normalizeTerm(secretWord);
  if (!g || !s) return false;
  return g === s;
}

/**
 * 結算單題結果並更新本題紀錄
 */
export function buildJustOneRoundEnd(publicState, hostMeta, outcome, guesserAnswer = '') {
  const game = publicState.game;
  const secretWord = hostMeta?.secretWord || '';
  const nextCorrect = (game.teamCorrect || 0) + (outcome === 'correct' ? 1 : 0);
  const collidedCount = (game.clues || []).filter((c) => c.eliminated).length;

  const entry = {
    round: game.round,
    word: secretWord,
    guesserId: game.guesserId,
    guesserName: publicState.players?.[game.guesserId]?.name || '玩家',
    outcome,
    guesserAnswer,
    collidedCount,
  };

  return {
    game: {
      ...game,
      phase: 'jo_round_end',
      roundOutcome: outcome,
      guesserAnswer,
      revealedWord: secretWord,
      teamCorrect: nextCorrect,
      history: [...(game.history || []), entry],
    },
  };
}

/**
 * 結算整局《語破天機》團隊默契稱號與個人紅包積分
 */
export function buildJustOneGameOver(publicState) {
  const game = publicState.game;
  const players = { ...(publicState.players || {}) };
  const total = game.totalRounds || 6;
  const correct = game.teamCorrect || 0;
  const ratio = total > 0 ? correct / total : 0;

  let title = '🧧 過年歡樂練習生';
  let reason = `全隊攜手答對 ${correct} / ${total} 題，笑聲比分數更珍貴！`;
  if (ratio >= 0.85) {
    title = '🏆 家族心電感應神隊友！';
    reason = `驚人的 ${correct} / ${total} 題答對，這家人的默契無敵啦！`;
  } else if (ratio >= 0.6) {
    title = '✨ 默契十足拜年王！';
    reason = `全隊答對 ${correct} / ${total} 題，默契超棒！`;
  } else if (ratio >= 0.35) {
    title = '😂 撞詞笑料製造機！';
    reason = `答對 ${correct} / ${total} 題，雖然常撞詞但氣氛滿分！`;
  }

  // 每答對 1 題全員發 30 元合作紅包 + 猜對當輪猜題者額外 +25
  const scoreDeltas = {};
  const history = game.history || [];
  Object.keys(players).forEach((uid) => {
    const guesserBonus = history.filter((h) => h.guesserId === uid && h.outcome === 'correct').length * 25;
    const delta = correct * 30 + guesserBonus + 20;
    scoreDeltas[uid] = delta;
    players[uid] = {
      ...players[uid],
      score: (players[uid].score || 0) + delta,
    };
  });

  return {
    players,
    game: {
      ...game,
      phase: 'gameover',
      revealedSummary: {
        gameId: 'just_one',
        winner: ratio >= 0.6 ? 'civilians' : 'just_one',
        title,
        reason,
        teamCorrect: correct,
        totalRounds: total,
        history,
        scoreDeltas,
      },
    },
  };
}

/**
 * AI 試玩機器人選擇一個提示詞（自然有機率跟其他人撞詞！）
 */
export function pickBotClueWord(hostMeta) {
  const hints = hostMeta?.botHints || [];
  if (hints.length === 0) return '過年';
  return hints[Math.floor(Math.random() * hints.length)];
}

/**
 * AI 試玩機器人當猜題者時，依倖存提示數量模擬答對機率
 */
export function simulateBotGuess(game, hostMeta) {
  const surviving = (game.clues || []).filter((c) => !c.eliminated);
  const prob = surviving.length === 0 ? 0.15 : Math.min(0.88, 0.35 + surviving.length * 0.22);
  if (Math.random() < prob) {
    return { answer: hostMeta?.secretWord || '', outcome: 'correct' };
  }
  return { answer: '猜不出來啦', outcome: 'wrong' };
}
