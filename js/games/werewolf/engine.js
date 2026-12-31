import { getOrderedPlayers, shuffle } from '../undercover/engine.js';
import { buildVoteHistoryEntry } from '../../ui/vote-history.js';

export const WEREWOLF_DEFAULT_SETTINGS = {
  enableWitch: true,
  enableHunter: true,
};

export const WW_ROLE_INFO = {
  wolf: {
    name: '狼人',
    icon: '🐺',
    camp: 'wolf',
    desc: '每天夜晚與狼同伴討論襲擊一名好人，白天假裝好人混淆視聽！',
  },
  seer: {
    name: '預言家',
    icon: '🔮',
    camp: 'good',
    desc: '每天夜晚可查驗一名玩家的真實陣營（好人或狼人），帶領好人找出狼！',
  },
  witch: {
    name: '女巫',
    icon: '🧪',
    camp: 'good',
    desc: '擁有一瓶解藥與一瓶毒藥（各限用 1 次），夜晚可救回被害者或毒殺嫌疑人。',
  },
  hunter: {
    name: '獵人',
    icon: '🔫',
    camp: 'good',
    desc: '被狼人襲擊或白天被放逐出局時（被毒殺除外），可開槍帶走一名玩家！',
  },
  villager: {
    name: '平民',
    icon: '🧑‍🌾',
    camp: 'good',
    desc: '沒有特殊技能，白天仔細傾聽發言、用推理投出所有狼人！',
  },
};

export const WW_WOLF_SIGNALS = [
  { id: 'kill_this', label: '🎯 刀這個！' },
  { id: 'kill_seer', label: '🔮 先刀預言家' },
  { id: 'watch_witch', label: '🧪 怕女巫救' },
  { id: 'agree', label: '👍 我同意' },
  { id: 'switch', label: '🔄 換一個目標' },
  { id: 'bluff_god', label: '🤫 明天我跳神' },
];

export function wwRoleLabel(role) {
  const info = WW_ROLE_INFO[role];
  return info ? `${info.icon} ${info.name}` : '未知';
}

/**
 * 依人數自動配置平衡角色清單
 */
export function buildWerewolfRoleList(count, settings = WEREWOLF_DEFAULT_SETTINGS) {
  const wolves = count >= 9 ? 3 : count >= 6 ? 2 : 1;
  const roles = [];
  for (let i = 0; i < wolves; i += 1) roles.push('wolf');
  roles.push('seer');
  if (settings.enableWitch && count >= 5) roles.push('witch');
  if (settings.enableHunter && count >= 7) roles.push('hunter');
  while (roles.length < count) roles.push('villager');
  return shuffle(roles);
}

/**
 * 檢查是否達成狼人殺勝負條件
 */
export function checkWerewolfWin(rolesByUid, deadIds = []) {
  const deadSet = new Set(deadIds);
  let aliveWolves = 0;
  let aliveGood = 0;
  Object.entries(rolesByUid || {}).forEach(([uid, role]) => {
    if (deadSet.has(uid)) return;
    if (role === 'wolf') aliveWolves += 1;
    else aliveGood += 1;
  });

  if (aliveWolves === 0) {
    return {
      winner: 'good',
      title: '🌅 好人陣營大獲全勝！',
      reason: '所有狼人皆已被放逐出局，村莊迎來平安！',
    };
  }
  if (aliveWolves >= aliveGood) {
    return {
      winner: 'wolf',
      title: '🐺 狼人陣營逆轉勝！',
      reason: `存活狼人（${aliveWolves}）已追平或超越好人（${aliveGood}），黑夜降臨！`,
    };
  }
  return null;
}

/**
 * 建立每位玩家的最新秘密資料（只在各自 secrets/{uid} 可見，狼隊暗號絕不外洩給好人）
 */
export function buildWerewolfSecrets(matchId, players, hostMeta, nightVictimId = null) {
  const rolesByUid = hostMeta.rolesByUid || {};
  const wolfIds = Object.entries(rolesByUid)
    .filter(([, r]) => r === 'wolf')
    .map(([uid]) => uid);
  const nameMap = {};
  players.forEach((p) => {
    nameMap[p.id] = `${p.avatar} ${p.name}`;
  });
  const wolfTeam = wolfIds.map((uid) => ({ id: uid, label: nameMap[uid] || '狼同伴' }));
  const wolfBoard = hostMeta.wolfBoard || { round: hostMeta.round || 1, aims: {}, signals: [] };

  const secretsByUid = {};
  players.forEach((p) => {
    const role = rolesByUid[p.id] || 'villager';
    secretsByUid[p.id] = {
      gameId: 'werewolf',
      matchId,
      role,
      wolfTeam: role === 'wolf' ? wolfTeam : [],
      wolfBoard: role === 'wolf' ? wolfBoard : null,
      seerLog: role === 'seer' ? [...(hostMeta.seerLog || [])] : [],
      witchPotions: role === 'witch' ? { ...(hostMeta.witchPotions || { heal: true, poison: true }) } : null,
      nightVictimId: role === 'witch' ? nightVictimId : null,
      nightVictimLabel: role === 'witch' && nightVictimId ? nameMap[nightVictimId] || '' : '',
    };
  });
  return secretsByUid;
}

/**
 * 開啟全新一局《迷你狼人殺》
 */
export function buildNewWerewolfMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 4) {
    throw new Error('《迷你狼人殺》至少需要 4 位玩家（可加試玩機器人）！');
  }
  const settings = { ...WEREWOLF_DEFAULT_SETTINGS, ...(publicState.werewolfSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;
  const roleList = buildWerewolfRoleList(players.length, settings);

  const rolesByUid = {};
  const roleCounts = { wolf: 0, seer: 0, witch: 0, hunter: 0, villager: 0 };
  players.forEach((p, idx) => {
    rolesByUid[p.id] = roleList[idx];
    roleCounts[roleList[idx]] = (roleCounts[roleList[idx]] || 0) + 1;
  });

  const hostMeta = {
    gameId: 'werewolf',
    matchId,
    round: 1,
    rolesByUid,
    seerLog: [],
    witchPotions: { heal: roleCounts.witch > 0, poison: roleCounts.witch > 0 },
    pendingKillId: null,
    wolfBoard: { round: 1, aims: {}, signals: [] },
  };

  const secretsByUid = buildWerewolfSecrets(matchId, players, hostMeta, null);

  const game = {
    gameId: 'werewolf',
    phase: 'ww_role',
    matchId,
    round: 1,
    roleCounts,
    readyIds: [],
    deadIds: [],
    nightActedRoles: [],
    dawnDeaths: [], // [{ id, name, avatar, cause }]
    dawnText: '',
    votedIds: [],
    voteResult: null,
    hunterPending: null, // { hunterId, nextAfterShot: 'ww_day' | 'ww_night_main' }
    winInfo: null,
    revealedSummary: null,
  };

  return {
    nextPublicPatch: {
      matchCount: matchId,
      game,
    },
    secretsByUid,
    hostMeta,
  };
}

/**
 * 處理夜晚第一階段（狼人襲擊 + 預言家查驗）
 */
export function resolveNightMain(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const players = getOrderedPlayers(publicState);
  const deadSet = new Set(game.deadIds || []);
  const rolesByUid = hostMeta.rolesByUid || {};
  const nightKey = `${game.matchId}_${game.round}`;

  // 1. 統計狼人目標（採多數決，平票取最後一票）
  const aliveWolves = players.filter((p) => !deadSet.has(p.id) && rolesByUid[p.id] === 'wolf');
  const killCounts = {};
  let lastPick = null;
  aliveWolves.forEach((w) => {
    const act = actionsMap?.[w.id];
    if (act?.wwKillKey === nightKey && act.wwKillTarget && !deadSet.has(act.wwKillTarget)) {
      killCounts[act.wwKillTarget] = (killCounts[act.wwKillTarget] || 0) + 1;
      lastPick = act.wwKillTarget;
    }
  });
  let victimId = lastPick;
  let maxK = 0;
  Object.entries(killCounts).forEach(([tid, cnt]) => {
    if (cnt > maxK) {
      maxK = cnt;
      victimId = tid;
    }
  });

  // 2. 預言家查驗
  const nextSeerLog = [...(hostMeta.seerLog || [])];
  const aliveSeer = players.find((p) => !deadSet.has(p.id) && rolesByUid[p.id] === 'seer');
  if (aliveSeer) {
    const act = actionsMap?.[aliveSeer.id];
    if (act?.wwSeerKey === nightKey && act.wwSeerTarget) {
      const target = publicState.players?.[act.wwSeerTarget];
      if (target) {
        nextSeerLog.push({
          night: game.round,
          targetId: target.id,
          targetName: `${target.avatar} ${target.name}`,
          isWolf: rolesByUid[target.id] === 'wolf',
        });
      }
    }
  }

  const nextHostMeta = {
    ...hostMeta,
    round: game.round,
    seerLog: nextSeerLog,
    pendingKillId: victimId,
  };

  // 3. 檢查是否有存活女巫且還有藥水
  const aliveWitch = players.find((p) => !deadSet.has(p.id) && rolesByUid[p.id] === 'witch');
  const hasPotion = Boolean(nextHostMeta.witchPotions?.heal || nextHostMeta.witchPotions?.poison);

  if (aliveWitch && hasPotion) {
    const secretsByUid = buildWerewolfSecrets(game.matchId, players, nextHostMeta, victimId);
    return {
      needsWitch: true,
      nextHostMeta,
      secretsByUid,
      nextGame: {
        ...game,
        phase: 'ww_night_witch',
      },
    };
  }

  // 無女巫或沒藥水 -> 直接進入天亮結算
  return finalizeDawn(publicState, nextHostMeta, { action: 'skip', poisonTarget: null });
}

/**
 * 處理女巫行動並進入天亮結算
 */
export function finalizeDawn(publicState, hostMeta, witchDecision = { action: 'skip', poisonTarget: null }) {
  const game = publicState.game;
  const players = getOrderedPlayers(publicState);
  const rolesByUid = hostMeta.rolesByUid || {};
  const nextPotions = { ...(hostMeta.witchPotions || { heal: false, poison: false }) };

  let killedId = hostMeta.pendingKillId || null;
  let poisonedId = null;

  if (witchDecision.action === 'save' && nextPotions.heal && killedId) {
    nextPotions.heal = false;
    killedId = null;
  } else if (witchDecision.action === 'poison' && nextPotions.poison && witchDecision.poisonTarget) {
    nextPotions.poison = false;
    poisonedId = witchDecision.poisonTarget;
  }

  const deadSet = new Set(game.deadIds || []);
  const dawnDeaths = [];
  if (killedId && !deadSet.has(killedId)) {
    deadSet.add(killedId);
    const p = publicState.players?.[killedId];
    dawnDeaths.push({ id: killedId, name: p?.name || '玩家', avatar: p?.avatar || '🧧', cause: 'wolf' });
  }
  if (poisonedId && !deadSet.has(poisonedId)) {
    deadSet.add(poisonedId);
    const p = publicState.players?.[poisonedId];
    dawnDeaths.push({ id: poisonedId, name: p?.name || '玩家', avatar: p?.avatar || '🧧', cause: 'poison' });
  }

  const nextDeadIds = Array.from(deadSet);
  const nextHostMeta = {
    ...hostMeta,
    witchPotions: nextPotions,
    pendingKillId: null,
  };
  const secretsByUid = buildWerewolfSecrets(game.matchId, players, nextHostMeta, null);
  const winInfo = checkWerewolfWin(rolesByUid, nextDeadIds);

  // 檢查獵人是否被狼咬死（被毒死不能開槍）且勝負未定
  const deadHunter = !winInfo ? dawnDeaths.find((d) => d.cause === 'wolf' && rolesByUid[d.id] === 'hunter') : null;

  const dawnText =
    dawnDeaths.length === 0
      ? '昨晚是個平安夜，沒有任何人倒下！'
      : `昨晚倒下的是：${dawnDeaths.map((d) => `${d.avatar} ${d.name}`).join('、')}`;

  return {
    needsWitch: false,
    nextHostMeta,
    secretsByUid,
    nextGame: {
      ...game,
      phase: deadHunter ? 'ww_hunter' : 'ww_day',
      deadIds: nextDeadIds,
      dawnDeaths,
      dawnText,
      votedIds: [],
      voteResult: null,
      hunterPending: deadHunter ? { hunterId: deadHunter.id, nextAfterShot: 'ww_day' } : null,
      winInfo,
    },
  };
}

/**
 * 統計白天放逐投票
 */
export function tallyWerewolfVotes(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const players = getOrderedPlayers(publicState);
  const deadSet = new Set(game.deadIds || []);
  const alive = players.filter((p) => !deadSet.has(p.id));
  const voteKey = `${game.matchId}_${game.round}`;

  const tally = {};
  const skipVoters = [];
  alive.forEach((p) => {
    const act = actionsMap?.[p.id];
    if (act?.wwVoteKey !== voteKey || !act.wwVoteTarget) return;
    if (act.wwVoteTarget === 'skip') {
      skipVoters.push(p.id);
    } else if (act.wwVoteTarget !== p.id && !deadSet.has(act.wwVoteTarget)) {
      if (!tally[act.wwVoteTarget]) tally[act.wwVoteTarget] = [];
      tally[act.wwVoteTarget].push(p.id);
    }
  });

  const entries = Object.entries(tally).sort((a, b) => b[1].length - a[1].length);
  const topVotes = entries[0]?.[1]?.length || 0;
  const topIds = entries.filter(([, arr]) => arr.length === topVotes).map(([id]) => id);

  let exiledId = null;
  let isTie = false;
  if (topVotes === 0 || skipVoters.length >= topVotes) {
    exiledId = null;
  } else if (topIds.length > 1) {
    isTie = true;
    exiledId = null;
  } else {
    exiledId = topIds[0];
  }

  const nextDeadIds = exiledId ? [...(game.deadIds || []), exiledId] : [...(game.deadIds || [])];
  const winInfo = checkWerewolfWin(hostMeta.rolesByUid, nextDeadIds);
  const exiledIsHunter = Boolean(exiledId && !winInfo && hostMeta.rolesByUid?.[exiledId] === 'hunter');

  const exiledPlayer = exiledId ? publicState.players?.[exiledId] : null;
  const outcomeLabel = exiledPlayer
    ? `${exiledPlayer.avatar || ''}${exiledPlayer.name} 出局`
    : isTie
      ? '⚖️ 平票無人出局'
      : '🕊️ 無人出局';

  const prevHistory = Array.isArray(game.voteHistory) ? game.voteHistory : [];
  const nextHistory = [
    ...prevHistory,
    buildVoteHistoryEntry({
      label: `第 ${game.round} 天放逐投票`,
      outcome: outcomeLabel,
      tally,
      skipVoters,
      playersMap: publicState.players || {},
    }),
  ];

  return {
    game: {
      ...game,
      phase: 'ww_vote_result',
      deadIds: nextDeadIds,
      voteHistory: nextHistory,
      voteResult: {
        tally,
        skipVoters,
        exiledId,
        isTie,
        exiledIsHunter,
      },
      hunterPending: exiledIsHunter ? { hunterId: exiledId, nextAfterShot: 'ww_night_main' } : null,
      winInfo,
    },
  };
}

/**
 * 處理獵人開槍帶走一人
 */
export function resolveHunterShot(publicState, hostMeta, targetId) {
  const game = publicState.game;
  const deadSet = new Set(game.deadIds || []);
  let shotInfo = null;
  if (targetId && targetId !== 'skip' && !deadSet.has(targetId)) {
    deadSet.add(targetId);
    const p = publicState.players?.[targetId];
    shotInfo = { id: targetId, name: p?.name || '玩家', avatar: p?.avatar || '🧧' };
  }
  const nextDeadIds = Array.from(deadSet);
  const winInfo = checkWerewolfWin(hostMeta.rolesByUid, nextDeadIds);
  const nextPhase = game.hunterPending?.nextAfterShot || 'ww_day';

  return {
    game: {
      ...game,
      phase: winInfo ? 'ww_day' : nextPhase,
      round: !winInfo && nextPhase === 'ww_night_main' ? (game.round || 1) + 1 : game.round,
      deadIds: nextDeadIds,
      dawnText: shotInfo
        ? `${game.dawnText ? `${game.dawnText} · ` : ''}🔫 獵人開槍帶走了 ${shotInfo.avatar} ${shotInfo.name}！`
        : `${game.dawnText ? `${game.dawnText} · ` : ''}🔫 獵人選擇不開槍。`,
      hunterPending: null,
      votedIds: [],
      voteResult: null,
      winInfo,
    },
  };
}

/**
 * 結算整局《迷你狼人殺》與紅包獎勵
 */
export function buildWerewolfGameOver(publicState, hostMeta, eventPrefix = '') {
  const game = publicState.game;
  const players = { ...(publicState.players || {}) };
  const rolesByUid = hostMeta?.rolesByUid || {};
  const winInfo = game.winInfo || checkWerewolfWin(rolesByUid, game.deadIds) || {
    winner: 'good',
    title: '遊戲結束',
    reason: '',
  };
  const deadSet = new Set(game.deadIds || []);
  const scoreDeltas = {};

  Object.keys(players).forEach((uid) => {
    const role = rolesByUid[uid] || 'villager';
    const isWinSide = (winInfo.winner === 'wolf' && role === 'wolf') || (winInfo.winner === 'good' && role !== 'wolf');
    const aliveBonus = !deadSet.has(uid) ? 20 : 0;
    const delta = (isWinSide ? 100 : 25) + aliveBonus;
    scoreDeltas[uid] = delta;
    players[uid] = {
      ...players[uid],
      score: (players[uid].score || 0) + delta,
    };
  });

  const combinedReason = eventPrefix ? `${eventPrefix} · ${winInfo.reason}` : winInfo.reason;
  const voteHistory = Array.isArray(game.voteHistory) ? game.voteHistory : [];

  return {
    players,
    game: {
      ...game,
      phase: 'gameover',
      revealedSummary: {
        gameId: 'werewolf',
        winner: winInfo.winner === 'good' ? 'civilians' : 'undercover',
        title: winInfo.title,
        reason: combinedReason,
        rolesByUid,
        voteHistory,
        scoreDeltas,
      },
    },
  };
}
