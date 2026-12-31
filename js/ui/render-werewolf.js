import { WW_ROLE_INFO, wwRoleLabel } from '../games/werewolf/engine.js';
import { getRoleCardArt } from './role-art.js';
import { renderVoteHistoryCard } from './vote-history.js';

/**
 * 渲染《迷你狼人殺》自動上帝畫面
 */
export function renderWerewolfView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  onClaimHost,
  onConfirmRole,
  onSkipRoleReveal,
  onWolfKill,
  onSeerInspect,
  onForceNightMain,
  onWitchAction,
  onForceWitch,
  onStartDayVote,
  onSubmitVote,
  onForceTally,
  onProceedVoteResult,
  onHunterShoot,
  onFinishGame,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const players = Object.values(pub.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  const deadSet = new Set(game.deadIds || []);
  const alive = players.filter((p) => !deadSet.has(p.id));
  const amAlive = !deadSet.has(state.userId);
  const myRole = state.secret?.role || 'villager';
  const roleMeta = WW_ROLE_INFO[myRole] || WW_ROLE_INFO.villager;

  const renderRolePeek = () => `
    <div class="peek-bar">
      <div>
        ${
          state.miniPeekOpen
            ? `<span class="peek-word-shown">${roleMeta.icon} ${roleMeta.name}</span>`
            : `<span class="peek-word-hidden">${amAlive ? '🐺 忘記自己的身分了嗎？' : '👻 你已出局（觀戰中）'}</span>`
        }
      </div>
      <button type="button" class="btn btn-sm btn-secondary" id="ww-peek-btn">
        ${state.miniPeekOpen ? '🙈 藏起來' : '👁️ 偷看身分'}
      </button>
    </div>
  `;

  const bindPeek = () => {
    document.getElementById('ww-peek-btn')?.addEventListener('click', () => {
      state.miniPeekOpen = !state.miniPeekOpen;
      renderWerewolfView(arguments[0]);
    });
  };

  // 階段 1：翻牌看身分
  if (game.phase === 'ww_role') {
    const readySet = new Set(game.readyIds || []);
    const myReady = readySet.has(state.userId);
    const wolfTeam = state.secret?.wolfTeam || [];
    const rc = game.roleCounts || {};
    const configSummary = [
      rc.wolf ? `${rc.wolf}狼` : '',
      rc.seer ? `${rc.seer}預` : '',
      rc.witch ? `${rc.witch}女巫` : '',
      rc.hunter ? `${rc.hunter}獵人` : '',
      rc.villager ? `${rc.villager}民` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">迷你狼人殺・身分發放</div>
          <h2 class="phase-title">翻牌確認你的角色</h2>
        </div>
        <span class="progress-pill">${readySet.size}/${players.length} 已確認</span>
      </section>

      <div
        class="flip-scene ${state.wordRevealed ? 'flipped' : ''}"
        id="ww-role-flip"
        role="button"
        tabindex="0"
      >
        <div class="flip-card">
          <div class="flip-face flip-front ww-card-front">
            <div class="flip-seal ww-seal">🌙</div>
            <strong>點擊翻開你的秘密身分</strong>
            <span class="envelope-tip">別讓旁邊的玩家看到喔！</span>
          </div>
          <div class="flip-face flip-back role-card-back role-bg-${myRole}">
            ${getRoleCardArt(myRole)}
            <div class="role-card-content">
              <div class="secret-word-label">本局身分（再點蓋起）</div>
              <div class="secret-word-text" style="font-size:32px;">${roleMeta.icon} ${roleMeta.name}</div>
              <span class="envelope-tip">${escapeHtml(roleMeta.desc)}</span>
              ${
                myRole === 'wolf' && wolfTeam.length > 1
                  ? `<div class="badge badge-red" style="margin-top:8px;">狼隊友：${escapeHtml(wolfTeam.map((w) => w.label).join('、'))}</div>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        class="btn ${myReady ? 'btn-jade' : 'btn-accent'} btn-full"
        id="ww-confirm-role-btn"
        ${!state.wordRevealed || myReady ? 'disabled' : ''}
      >
        ${myReady ? '✓ 已記住身分，等待天黑…' : state.wordRevealed ? '我記住了，天黑請閉眼 🌙' : '請先翻開上方身分卡'}
      </button>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">本局配置：${escapeHtml(configSummary)}</h3>
          ${
            isHost()
              ? `<button type="button" class="btn btn-sm btn-secondary" id="ww-skip-role-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">直接天黑 →</button>`
              : ''
          }
        </div>
        <div class="turn-chips">
          ${players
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

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    const flipEl = document.getElementById('ww-role-flip');
    const confirmBtn = document.getElementById('ww-confirm-role-btn');
    flipEl?.addEventListener('click', () => {
      state.wordRevealed = !state.wordRevealed;
      flipEl.classList.toggle('flipped', state.wordRevealed);
      if (confirmBtn && !myReady) {
        confirmBtn.disabled = !state.wordRevealed;
        confirmBtn.textContent = state.wordRevealed ? '我記住了，天黑請閉眼 🌙' : '請先翻開上方身分卡';
      }
    });
    confirmBtn?.addEventListener('click', () => {
      state.wordRevealed = false;
      onConfirmRole();
    });
    document.getElementById('ww-skip-role-btn')?.addEventListener('click', onSkipRoleReveal);
    return;
  }

  // 階段 2：天黑行動（狼人 + 預言家）
  if (game.phase === 'ww_night_main') {
    const canWolfAct = amAlive && myRole === 'wolf';
    const canSeerAct = amAlive && myRole === 'seer';
    const acted = new Set(game.nightActedIds || []);
    const haveActed = acted.has(state.userId);
    const seerLog = state.secret?.seerLog || [];

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="ww-night-banner">
        <div class="ww-night-moon">🌙</div>
        <h2>第 ${game.round} 夜・天黑請閉眼</h2>
        <p>${canWolfAct ? '狼人請選擇今晚襲擊的對象' : canSeerAct ? '預言家請選擇今晚查驗的對象' : '狼人與預言家正在悄悄行動，請假裝低頭滑手機保持自然…'}</p>
      </section>

      ${renderRolePeek()}

      ${
        canWolfAct
          ? haveActed
            ? `<section class="card card-subtle" style="text-align:center;">
                <strong>✓ 已選定襲擊目標，等待其他夜晚角色完成…</strong>
              </section>`
            : `<section class="card">
                <div class="card-title-row">
                  <h3 class="card-title">🐺 選擇今晚襲擊目標</h3>
                  <span class="badge badge-red">狼人行動</span>
                </div>
                <div class="vote-grid" id="ww-night-grid">
                  ${alive
                    .map(
                      (p) => `
                    <button type="button" class="vote-card" data-ww-target="${escapeHtml(p.id)}">
                      <span class="vote-avatar">${escapeHtml(p.avatar)}</span>
                      <span class="vote-name">${escapeHtml(p.name)}${p.id === state.userId ? '（你）' : ''}</span>
                    </button>`
                    )
                    .join('')}
                </div>
              </section>`
          : canSeerAct
            ? haveActed
              ? `<section class="card card-subtle" style="text-align:center;">
                  <strong>✓ 已送出查驗目標，天亮後立刻顯示結果！</strong>
                </section>`
              : `<section class="card">
                  <div class="card-title-row">
                    <h3 class="card-title">🔮 選擇今晚要查驗的玩家</h3>
                    <span class="badge badge-jade">預言家行動</span>
                  </div>
                  <div class="vote-grid" id="ww-night-grid">
                    ${alive
                      .filter((p) => p.id !== state.userId)
                      .map(
                        (p) => `
                      <button type="button" class="vote-card" data-ww-target="${escapeHtml(p.id)}">
                        <span class="vote-avatar">${escapeHtml(p.avatar)}</span>
                        <span class="vote-name">${escapeHtml(p.name)}</span>
                      </button>`
                      )
                      .join('')}
                  </div>
                </section>`
            : `<section class="card card-subtle" style="text-align:center;padding:18px 14px;">
                <strong style="font-size:15px;">😴 你今晚不需要行動</strong>
                <p class="helper-note" style="margin-top:4px;">為了不洩漏身分，大家可以一起假裝看手機螢幕喔！</p>
              </section>`
      }

      ${
        myRole === 'seer' && seerLog.length > 0
          ? `<section class="card">
              <h3 class="card-title" style="margin-bottom:6px;">🔮 你的歷史查驗筆記</h3>
              <div class="clue-feed">
                ${seerLog
                  .map(
                    (l) =>
                      `<div class="clue-item">第 ${l.night} 夜查驗 <strong>${escapeHtml(l.targetName)}</strong> → ${l.isWolf ? '<span style="color:var(--accent);font-weight:800;">🐺 狼人！</span>' : '<span style="color:var(--teal-ink);font-weight:800;">✨ 好人</span>'}</div>`
                  )
                  .join('')}
              </div>
            </section>`
          : ''
      }

      ${
        isHost()
          ? `<button type="button" class="btn btn-sm btn-secondary btn-full" id="ww-force-night-btn">房主強制推進夜晚 →</button>`
          : ''
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('ww-peek-btn')?.addEventListener('click', () => {
      state.miniPeekOpen = !state.miniPeekOpen;
      onConfirmRole?.('__rerender__');
    });
    document.getElementById('ww-night-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ww-target]');
      if (!btn) return;
      if (canWolfAct) onWolfKill(btn.dataset.wwTarget);
      else if (canSeerAct) onSeerInspect(btn.dataset.wwTarget);
    });
    document.getElementById('ww-force-night-btn')?.addEventListener('click', onForceNightMain);
    return;
  }

  // 階段 2B：女巫回合
  if (game.phase === 'ww_night_witch') {
    const amWitch = amAlive && myRole === 'witch';
    const potions = state.secret?.witchPotions || { heal: false, poison: false };
    const victimId = state.secret?.nightVictimId || null;
    const victimLabel = state.secret?.nightVictimLabel || '';

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="ww-night-banner">
        <div class="ww-night-moon">🧪</div>
        <h2>第 ${game.round} 夜・女巫時刻</h2>
        <p>${amWitch ? '請決定今晚是否使用解藥或毒藥' : '女巫正在斟酌藥水…其他人保持自然別偷看旁邊喔！'}</p>
      </section>

      ${
        amWitch
          ? `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">🧪 女巫秘密情報</h3>
                <span class="badge badge-gold">解藥 ${potions.heal ? '1' : '0'} · 毒藥 ${potions.poison ? '1' : '0'}</span>
              </div>
              <p class="card-sub" style="margin-bottom:10px;">
                ${victimId ? `今晚被狼人襲擊的是：<strong>${escapeHtml(victimLabel)}</strong>` : '今晚沒有人被狼人襲擊。'}
              </p>

              <div style="display:flex;flex-direction:column;gap:8px;">
                ${
                  potions.heal && victimId
                    ? `<button type="button" class="btn btn-jade btn-full" id="ww-witch-save-btn">💊 使用解藥救回 ${escapeHtml(victimLabel)}</button>`
                    : ''
                }
                <button type="button" class="btn btn-secondary btn-full" id="ww-witch-skip-btn">⏭️ 今晚不使用藥水</button>
              </div>

              ${
                potions.poison
                  ? `<div class="divider-label">或使用毒藥毒殺 1 人</div>
                     <div class="vote-grid" id="ww-witch-poison-grid">
                       ${alive
                         .filter((p) => p.id !== state.userId)
                         .map(
                           (p) => `
                         <button type="button" class="vote-card" data-poison-id="${escapeHtml(p.id)}">
                           <span class="vote-avatar">${escapeHtml(p.avatar)}</span>
                           <span class="vote-name">☠️ 毒殺 ${escapeHtml(p.name)}</span>
                         </button>`
                         )
                         .join('')}
                     </div>`
                  : ''
              }
            </section>`
          : `<section class="card card-subtle" style="text-align:center;padding:18px 14px;">
              <strong style="font-size:15px;">🌙 靜候天亮…</strong>
              <p class="helper-note" style="margin-top:4px;">女巫完成決定後，大家手機就會同步天亮！</p>
            </section>`
      }

      ${
        isHost()
          ? `<button type="button" class="btn btn-sm btn-secondary btn-full" id="ww-force-witch-btn">房主直接跳過女巫 →</button>`
          : ''
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('ww-witch-save-btn')?.addEventListener('click', () => onWitchAction('save', null));
    document.getElementById('ww-witch-skip-btn')?.addEventListener('click', () => onWitchAction('skip', null));
    document.getElementById('ww-witch-poison-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-poison-id]');
      if (!btn) return;
      onWitchAction('poison', btn.dataset.poisonId);
    });
    document.getElementById('ww-force-witch-btn')?.addEventListener('click', onForceWitch);
    return;
  }

  // 階段 3：獵人開槍
  if (game.phase === 'ww_hunter') {
    const hunterId = game.hunterPending?.hunterId;
    const hunter = pub.players?.[hunterId];
    const amHunter = hunterId === state.userId;

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner bust">
        <h2>🔫 獵人發動技能！</h2>
        <p>${escapeHtml(hunter?.avatar || '')} ${escapeHtml(hunter?.name || '獵人')} 出局前可開槍帶走一名玩家！</p>
      </section>

      ${
        amHunter
          ? `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">選擇你要帶走的目標</h3>
              </div>
              <div class="vote-grid" id="ww-hunter-grid">
                ${alive
                  .map(
                    (p) => `
                  <button type="button" class="vote-card" data-hunter-target="${escapeHtml(p.id)}">
                    <span class="vote-avatar">${escapeHtml(p.avatar)}</span>
                    <span class="vote-name">🎯 ${escapeHtml(p.name)}</span>
                  </button>`
                  )
                  .join('')}
              </div>
              <button type="button" class="btn btn-secondary btn-full" id="ww-hunter-skip-btn" style="margin-top:10px;">不開槍，和平退場</button>
            </section>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong>等待獵人扣下扳機…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('ww-hunter-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hunter-target]');
      if (!btn) return;
      onHunterShoot(btn.dataset.hunterTarget);
    });
    document.getElementById('ww-hunter-skip-btn')?.addEventListener('click', () => onHunterShoot('skip'));
    return;
  }

  // 階段 4：天亮討論
  if (game.phase === 'ww_day') {
    const seerLog = myRole === 'seer' ? state.secret?.seerLog || [] : [];
    const latestSeer = seerLog[seerLog.length - 1];

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner ${game.winInfo ? (game.winInfo.winner === 'good' ? 'civilians' : 'bust') : game.dawnDeaths?.length ? 'bust' : 'civilians'}">
        <h2>${game.winInfo ? escapeHtml(game.winInfo.title) : `🌅 第 ${game.round} 天・天亮了！`}</h2>
        <p>${escapeHtml(game.winInfo ? game.winInfo.reason : game.dawnText || '昨晚是個平安夜！')}</p>
      </section>

      ${renderRolePeek()}

      ${
        latestSeer
          ? `<div class="alert-banner" style="background:var(--teal-soft);border-color:var(--teal-border);color:var(--teal-ink);">
              <span>🔮 預言家密報（第 ${latestSeer.night} 夜）：<strong>${escapeHtml(latestSeer.targetName)}</strong> 是 <strong>${latestSeer.isWolf ? '🐺 狼人！' : '✨ 好人'}</strong></span>
            </div>`
          : ''
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">目前存活狀態（${alive.length}/${players.length} 人存活）</h3>
          <span class="badge badge-muted">自由發言討論</span>
        </div>
        <div class="player-grid-compact">
          ${players
            .map((p) => {
              const dead = deadSet.has(p.id);
              return `
              <div class="player-chip-card ${p.id === state.userId ? 'me' : ''} ${dead ? 'eliminated' : ''}">
                <div class="player-avatar-sm">${escapeHtml(p.avatar)}</div>
                <div class="player-chip-main">
                  <div class="player-chip-name">${escapeHtml(p.name)}</div>
                  <div class="player-chip-sub">${dead ? '💀 已出局' : '🟢 存活中'}</div>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </section>

      ${renderVoteHistoryCard(game.voteHistory, escapeHtml, { title: '🗳️ 歷輪放逐投票紀錄' })}

      ${
        isHost()
          ? game.winInfo
            ? `<button type="button" class="btn btn-accent btn-full" id="ww-finish-game-btn">查看全員身分與紅包榜</button>`
            : `<button type="button" class="btn btn-accent btn-full" id="ww-start-vote-btn">討論完畢，開始放逐投票 🗳️</button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">${game.winInfo ? '勝負已分，等待房主開啟結算…' : '自由發言討論中，等待房主開啟放逐投票…'}</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('ww-peek-btn')?.addEventListener('click', () => {
      state.miniPeekOpen = !state.miniPeekOpen;
      onConfirmRole?.('__rerender__');
    });
    document.getElementById('ww-start-vote-btn')?.addEventListener('click', onStartDayVote);
    document.getElementById('ww-finish-game-btn')?.addEventListener('click', onFinishGame);
    return;
  }

  // 階段 5：白天匿名放逐投票
  if (game.phase === 'ww_vote') {
    const votedSet = new Set(game.votedIds || []);
    const haveVoted = votedSet.has(state.userId);

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">迷你狼人殺・第 ${game.round} 天放逐投票</div>
          <h2 class="phase-title">投出你覺得最可疑的人</h2>
        </div>
        <span class="progress-pill">${votedSet.size}/${alive.length} 已投</span>
      </section>

      ${
        !amAlive
          ? `<section class="card card-subtle" style="text-align:center;">
              <strong>👻 你已出局，正在觀戰投票…</strong>
            </section>`
          : haveVoted
            ? `<section class="card card-subtle" style="text-align:center;">
                <strong style="font-size:15px;">✓ 你已完成匿名投票！</strong>
                <p class="helper-note" style="margin-top:4px;">等待其他存活玩家投完後同步開票…</p>
              </section>`
            : `<section class="card">
                <div class="card-title-row">
                  <h3 class="card-title">點選你懷疑的玩家（不能投自己）</h3>
                </div>
                <div class="vote-grid" id="ww-vote-grid">
                  ${alive
                    .map((p) => {
                      const isSelf = p.id === state.userId;
                      return `
                    <button type="button" class="vote-card" data-ww-vote="${escapeHtml(p.id)}" ${isSelf ? 'disabled' : ''}>
                      <span class="vote-avatar">${escapeHtml(p.avatar)}</span>
                      <span class="vote-name">${escapeHtml(p.name)}${isSelf ? '（你）' : ''}</span>
                    </button>`;
                    })
                    .join('')}
                </div>
                <button type="button" class="btn btn-secondary btn-full" id="ww-vote-skip-btn" style="margin-top:10px;">
                  🕊️ 棄票（不投任何人）
                </button>
              </section>`
      }

      ${renderVoteHistoryCard(game.voteHistory, escapeHtml, { title: '🗳️ 歷輪放逐投票紀錄', defaultOpen: false })}

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">投票進度</h3>
          ${
            isHost()
              ? `<button type="button" class="btn btn-sm btn-secondary" id="ww-force-tally-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">立即開票</button>`
              : ''
          }
        </div>
        <div class="turn-chips">
          ${alive
            .map(
              (p) => `
            <span class="turn-chip ${votedSet.has(p.id) ? 'done' : ''}">
              ${escapeHtml(p.avatar)} ${escapeHtml(p.name)} ${votedSet.has(p.id) ? '✓' : '…'}
            </span>`
            )
            .join('')}
        </div>
      </section>
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('ww-vote-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ww-vote]');
      if (!btn || btn.disabled) return;
      onSubmitVote(btn.dataset.wwVote);
    });
    document.getElementById('ww-vote-skip-btn')?.addEventListener('click', () => onSubmitVote('skip'));
    document.getElementById('ww-force-tally-btn')?.addEventListener('click', onForceTally);
    return;
  }

  // 階段 6：放逐開票結果
  if (game.phase === 'ww_vote_result') {
    const vr = game.voteResult || {};
    const tallyEntries = Object.entries(vr.tally || {}).sort((a, b) => b[1].length - a[1].length);
    const maxV = tallyEntries[0]?.[1]?.length || 1;
    const exiled = vr.exiledId ? pub.players?.[vr.exiledId] : null;

    let nextLabel = '天黑請閉眼，進入下一夜 🌙';
    if (game.winInfo) nextLabel = '查看全員身分與紅包榜';
    else if (vr.exiledIsHunter) nextLabel = '🔫 獵人發動技能開槍！';

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner ${exiled ? 'bust' : 'civilians'}">
        <h2>${exiled ? `${escapeHtml(exiled.avatar)} ${escapeHtml(exiled.name)} 被放逐出局！` : vr.isTie ? '⚖️ 平票！今日無人出局' : '🕊️ 棄票過多・今日無人出局'}</h2>
        <p>${game.winInfo ? escapeHtml(game.winInfo.title) : exiled ? '請留下一句遺言，準備迎接下一個夜晚…' : '今晚大家都要小心了！'}</p>
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">放逐開票統計</h3>
          ${vr.skipVoters?.length ? `<span class="badge badge-muted">棄票 ${vr.skipVoters.length} 人</span>` : ''}
        </div>
        ${
          tallyEntries.length === 0
            ? '<p class="card-sub">本輪全部玩家都選擇棄票。</p>'
            : `<div class="tally-list">
                ${tallyEntries
                  .map(([tid, voters], rowIdx) => {
                    const tp = pub.players?.[tid];
                    const pct = Math.round((voters.length / maxV) * 100);
                    const names = voters.map((vid) => `${pub.players?.[vid]?.avatar || ''}${pub.players?.[vid]?.name || ''}`).join('、');
                    return `
                    <div class="tally-row ${voters.length === maxV ? 'top' : ''}" style="--row-idx:${rowIdx}">
                      <div class="tally-head">
                        <span>${escapeHtml(tp?.avatar || '')} ${escapeHtml(tp?.name || '玩家')}</span>
                        <span class="tabular">${voters.length} 票</span>
                      </div>
                      <div class="tally-bar-bg"><div class="tally-bar-fill" style="--bar-pct:${pct}%"></div></div>
                      <div class="tally-voters">投票者：${escapeHtml(names)}</div>
                    </div>`;
                  })
                  .join('')}
              </div>`
        }
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="ww-proceed-btn">${nextLabel}</button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">等待房主繼續…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('ww-proceed-btn')?.addEventListener('click', onProceedVoteResult);
  }
}
