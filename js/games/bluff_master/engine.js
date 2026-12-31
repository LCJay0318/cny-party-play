import { getOrderedPlayers, shuffle } from '../undercover/engine.js';
import { normalizeTerm } from '../just_one/engine.js';
import { pickBluffQuestion } from './prompts.js';

export const BLUFF_DEFAULT_SETTINGS = {
  pack: 'all', // 'all' | 'trivia' | 'cny'
  totalRounds: 5, // 3 | 5 | 7
};

/**
 * 檢查假答案是否合法（不可空白、不可直接打中真實答案）
 */
export function validateBluffLie(lieRaw, realAnswer) {
  const lie = String(lieRaw || '').trim();
  const normLie = normalizeTerm(lie);
  const normReal = normalizeTerm(realAnswer);
  if (!normLie) return '請輸入一個看起來像真的假答案！';
  if (lie.length > 16) return '假答案最多 16 個字，簡短更有說服力！';
  if (normReal && normLie === normReal) {
    return '哇！你直接猜中真實答案了！請改編一個假答案來騙別人～';
  }
  return null;
}

/**
 * 開啟全新一局《唬爛王》
 */
export function buildNewBluffMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 2) {
    throw new Error('《唬爛王》至少需要 2 位玩家（可加試玩機器人）！');
  }
  const settings = { ...BLUFF_DEFAULT_SETTINGS, ...(publicState.bluffSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;
  const scores = {};
  players.forEach((p) => {
    scores[p.id] = 0;
  });

  const roundData = startBluffRound({
    matchId,
    round: 1,
    totalRounds: settings.totalRounds,
    pack: settings.pack,
    usedIds: publicState.usedBluffIds || [],
    scores,
    history: [],
  });

  return {
    nextPublicPatch: {
      matchCount: matchId,
      usedBluffIds: roundData.nextUsedIds,
      game: roundData.game,
    },
    hostMeta: roundData.hostMeta,
  };
}

/**
 * 開啟第 N 題
 */
export function startBluffRound({
  matchId,
  round,
  totalRounds,
  pack,
  usedIds = [],
  scores = {},
  history = [],
}) {
  const q = pickBluffQuestion(pack, usedIds);
  const nextUsedIds = [...usedIds.slice(-30), q.id];

  const game = {
    gameId: 'bluff_master',
    phase: 'bm_write',
    matchId,
    round,
    totalRounds,
    prompt: q.prompt,
    submittedIds: [],
    options: [], // [{ id, text }]
    votedIds: [],
    reveal: null,
    scores: { ...scores },
    history: [...history],
    revealedSummary: null,
  };

  const hostMeta = {
    gameId: 'bluff_master',
    matchId,
    round,
    questionId: q.id,
    answer: q.answer,
    fact: q.fact,
    botLies: q.botLies || [],
    optionMeta: [], // populated when moving to bm_vote: [{ id, text, isReal, authorIds }]
  };

  return { game, hostMeta, nextUsedIds };
}

/**
 * 收集全部假答案 + 真實答案，去重打亂產生選項
 */
export function buildBluffVotePhase(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const players = getOrderedPlayers(publicState);
  const roundKey = `${game.matchId}_${game.round}`;
  const realAnswer = hostMeta.answer;
  const normReal = normalizeTerm(realAnswer);

  const buckets = new Map();
  buckets.set(normReal, {
    id: 'opt_real',
    text: realAnswer,
    isReal: true,
    authorIds: [],
  });

  let idx = 1;
  players.forEach((p) => {
    const act = actionsMap?.[p.id];
    if (act?.bmLieKey !== roundKey) return;
    const rawText = String(act.bmLieText || '').trim().slice(0, 16);
    const norm = normalizeTerm(rawText);
    if (!norm || norm === normReal) return;

    if (buckets.has(norm)) {
      buckets.get(norm).authorIds.push(p.id);
    } else {
      buckets.set(norm, {
        id: `opt_${idx++}`,
        text: rawText,
        isReal: false,
        authorIds: [p.id],
      });
    }
  });

  // 如果人數少導致假答案不到 2 個，自動補 1 個系統干擾假答案讓投票更好玩
  if (buckets.size < 3) {
    for (const lie of shuffle(hostMeta.botLies || [])) {
      const norm = normalizeTerm(lie);
      if (!buckets.has(norm)) {
        buckets.set(norm, {
          id: `opt_sys_${idx++}`,
          text: lie,
          isReal: false,
          authorIds: [],
        });
      }
      if (buckets.size >= 3) break;
    }
  }

  const fullList = shuffle(Array.from(buckets.values()));
  const publicOptions = fullList.map((o) => ({
    id: o.id,
    text: o.text,
    authorIds: o.isReal ? [] : o.authorIds, // 用於禁止投自己（只檢查自己的 uid）
  }));

  // 不暴露哪個是真答案：前端只拿到自己的 ownOptionId 或只把 authorIds 藏在 ownOptionByUid 嗎？
  // 若把 authorIds 放在 public，聰明玩家可能看出 authorIds 空的是真答案！
  // 所以我們在 publicOptions 只放 { id, text }，另存 myLieOptionId 在 secrets/{uid}？
  // 更簡單：把 playerOwnOptMap 放在 game.ownOptByUid，系統干擾項也無作者，或直接用比對文本/秘密！
  // 最乾淨又零外洩：只放 { id, text } 到 public，並給每位玩家寫 secrets/{uid} = { ownOptionId }！
  const secretsByUid = {};
  players.forEach((p) => {
    const owned = fullList.find((o) => o.authorIds.includes(p.id));
    secretsByUid[p.id] = {
      gameId: 'bluff_master',
      matchId: game.matchId,
      round: game.round,
      ownOptionId: owned ? owned.id : null,
    };
  });

  const nextHostMeta = {
    ...hostMeta,
    optionMeta: fullList,
  };

  const nextGame = {
    ...game,
    phase: 'bm_vote',
    options: fullList.map((o) => ({ id: o.id, text: o.text })),
    votedIds: [],
  };

  return { nextGame, nextHostMeta, secretsByUid };
}

/**
 * 結算本題投票與得分
 */
export function resolveBluffRound(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const players = getOrderedPlayers(publicState);
  const roundKey = `${game.matchId}_${game.round}`;
  const optionMeta = hostMeta.optionMeta || [];

  const votesByOpt = {};
  optionMeta.forEach((o) => {
    votesByOpt[o.id] = [];
  });

  players.forEach((p) => {
    const act = actionsMap?.[p.id];
    if (act?.bmVoteKey === roundKey && act.bmVoteOptId && votesByOpt[act.bmVoteOptId]) {
      // 防止投到自己的假答案
      const opt = optionMeta.find((o) => o.id === act.bmVoteOptId);
      const optAuthors = Array.isArray(opt?.authorIds) ? opt.authorIds : [];
      if (opt && !optAuthors.includes(p.id)) {
        votesByOpt[act.bmVoteOptId].push(p.id);
      }
    }
  });

  const roundDeltas = {};
  players.forEach((p) => {
    roundDeltas[p.id] = 0;
  });

  const breakdown = optionMeta.map((o) => {
    const voters = votesByOpt[o.id] || [];
    const authors = Array.isArray(o.authorIds) ? o.authorIds : [];
    if (o.isReal) {
      voters.forEach((vid) => {
        roundDeltas[vid] = (roundDeltas[vid] || 0) + 100;
      });
    } else {
      authors.forEach((aid) => {
        roundDeltas[aid] = (roundDeltas[aid] || 0) + voters.length * 50;
      });
    }
    return {
      id: o.id,
      text: o.text,
      isReal: Boolean(o.isReal),
      authorIds: authors,
      voterIds: voters,
    };
  });

  // 排序：真實答案排第一，其餘按騙到票數高低排
  breakdown.sort((a, b) => {
    if (a.isReal !== b.isReal) return a.isReal ? -1 : 1;
    return (b.voterIds?.length || 0) - (a.voterIds?.length || 0);
  });

  const nextScores = { ...(game.scores || {}) };
  Object.keys(roundDeltas).forEach((uid) => {
    nextScores[uid] = (nextScores[uid] || 0) + roundDeltas[uid];
  });

  const realRow = breakdown.find((r) => r.isReal);
  const topBluffer = breakdown.find(
    (r) => !r.isReal && (r.authorIds?.length || 0) > 0 && (r.voterIds?.length || 0) > 0
  );

  return {
    game: {
      ...game,
      phase: 'bm_reveal',
      scores: nextScores,
      reveal: {
        answer: hostMeta.answer,
        fact: hostMeta.fact,
        breakdown,
        roundDeltas,
        guessedCount: realRow?.voterIds?.length || 0,
        topBlufferText: topBluffer?.text || '',
      },
      history: [
        ...(game.history || []),
        {
          round: game.round,
          prompt: game.prompt,
          answer: hostMeta.answer,
          guessedCount: realRow?.voterIds?.length || 0,
        },
      ],
    },
  };
}

/**
 * 結算整局《唬爛王》與紅包榜
 */
export function buildBluffGameOver(publicState) {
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
    const delta = Math.round(pts * 0.4) + bonus;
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
        gameId: 'bluff_master',
        winner: 'civilians',
        title: `🤥 ${champ?.name || '冠軍'} 榮登過年唬爛王！`,
        reason: `全場狂掃 ${topScore} 分，真真假假全被你玩弄於股掌之間！`,
        bluffScores: scores,
        history: game.history || [],
        scoreDeltas,
      },
    },
  };
}

/**
 * AI 試玩機器人選一個假答案
 */
export function pickBotBluffLie(hostMeta, usedTexts = []) {
  const used = new Set(usedTexts.map((t) => normalizeTerm(t)));
  const pool = (hostMeta?.botLies || []).filter((l) => !used.has(normalizeTerm(l)));
  if (pool.length > 0) {
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const fallbacks = ['發財樹', '黃金龍', '九轉大腸', '千年烏龜', '神秘紅包'];
  return fallbacks[Math.floor(Math.random() * fallbacks.length)];
}

/**
 * AI 試玩機器人投票
 */
export function pickBotBluffVote(optionMeta, botId) {
  const valid = (optionMeta || []).filter((o) => !(Array.isArray(o.authorIds) ? o.authorIds : []).includes(botId));
  if (valid.length === 0) return null;
  return valid[Math.floor(Math.random() * valid.length)].id;
}
