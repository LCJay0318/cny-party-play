import { getOrderedPlayers } from '../games/undercover/engine.js';

/**
 * 渲染《印加寶藏》極簡一屏版畫面
 */
export function renderIncanView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  onClaimHost,
  onChoose,
  onForceResolve,
  onNextExpedition,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const players = getOrderedPlayers(pub);
  const inCaveSet = new Set(game.inCaveIds || []);
  const decidedSet = new Set(game.decidedIds || []);
  const amInCave = inCaveSet.has(state.userId);
  const haveDecided = decidedSet.has(state.userId);
  const myPocket = game.pocketGems?.[state.userId] || 0;
  const myBanked = game.bankedGems?.[state.userId] || 0;
  const pathCards = game.pathCards || [];
  const artifactsOnPath = game.artifactsOnPath || [];
  const lastEvent = game.lastEvent || {};
  const isRoundEnd = game.phase === 'incan_round_end';
  const isBust = lastEvent.kind === 'bust';

  const latestCard = pathCards[pathCards.length - 1];
  const trapsCount = {};
  (game.trapsSeen || []).forEach((tid) => {
    trapsCount[tid] = (trapsCount[tid] || 0) + 1;
  });

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="phase-banner">
      <div>
        <div class="phase-label">印加寶藏・第 ${game.expedition}/${game.totalExpeditions} 輪</div>
        <h2 class="phase-title">${isRoundEnd ? '本輪探險結算' : `第 ${game.step} 步・洞穴探索`}</h2>
      </div>
      <span class="progress-pill">${isRoundEnd ? '本輪結束' : `${decidedSet.size}/${inCaveSet.size} 已選`}</span>
    </section>

    <section class="incan-event-card ${isBust ? 'bust' : lastEvent.kind === 'trap' ? 'warn' : ''}">
      <div class="incan-event-head">
        <span class="incan-event-icon">${escapeHtml(latestCard?.icon || '🏮')}</span>
        <div>
          <h3>${escapeHtml(lastEvent.title || '準備出發')}</h3>
          <p>${escapeHtml(lastEvent.detail || '')}</p>
        </div>
      </div>

      ${
        lastEvent.returnedSummary && lastEvent.returnedSummary.length > 0
          ? `<div class="returned-strip">
              ${lastEvent.returnedSummary
                .map(
                  (r) => `
                <span class="returned-pill">
                  🏃 ${escapeHtml(r.avatar)} ${escapeHtml(r.name)} +${r.gained}${
                    r.artifacts?.length ? `（${escapeHtml(r.artifacts.join(' '))}）` : ''
                  }
                </span>`
                )
                .join('')}
            </div>`
          : ''
      }
    </section>

    <section class="incan-stats-grid">
      <div class="stat-box">
        <span class="stat-label">身上未存</span>
        <strong class="stat-value ${myPocket > 0 ? 'accent' : ''}">${myPocket}</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">已存保險箱</span>
        <strong class="stat-value jade">${myBanked}</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">路邊散落</span>
        <strong class="stat-value gold">${game.leftoverGems || 0}</strong>
      </div>
    </section>

    ${
      !isRoundEnd
        ? amInCave
          ? haveDecided
            ? `<section class="card card-subtle" style="text-align:center;">
                <strong style="font-size:14.5px;">✓ 已送出決定</strong>
                <p class="helper-note" style="margin-top:2px;">等待洞內其他玩家決定後同步揭曉</p>
              </section>`
            : `<section class="incan-choice-grid">
                <button type="button" class="choice-btn explore" id="incan-continue-btn">
                  <span class="choice-icon">⛏️</span>
                  <strong>繼續往裡走</strong>
                  <small>翻下一張拼寶石</small>
                </button>
                <button type="button" class="choice-btn retreat" id="incan-return-btn">
                  <span class="choice-icon">🏃</span>
                  <strong>見好就收</strong>
                  <small>存 ${myPocket} 顆＋分路邊 ${game.leftoverGems || 0} 顆${
                    artifactsOnPath.length > 0 ? '＋搶古董' : ''
                  }</small>
                </button>
              </section>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:14px;">🏕️ 已平安撤退（保險箱 ${myBanked} 顆）</strong>
              <p class="helper-note" style="margin-top:2px;">觀戰等待本輪洞穴探險結束</p>
            </section>`
        : isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="incan-next-exp-btn">
              ${
                game.expedition >= game.totalExpeditions
                  ? '查看最終淘金榜'
                  : `進入第 ${game.expedition + 1}/${game.totalExpeditions} 輪洞穴 →`
              }
            </button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">等待房主開啟${game.expedition >= game.totalExpeditions ? '最終結算' : '下一輪'}…</strong>
            </section>`
    }

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">路徑紀錄（${pathCards.length} 張）</h3>
        ${
          artifactsOnPath.length > 0
            ? `<span class="badge badge-gold">古董 ${artifactsOnPath.length} 件</span>`
            : `<span class="badge badge-muted">陷阱 ${(game.trapsSeen || []).length} 張</span>`
        }
      </div>
      <div class="trail-cards" id="incan-trail-strip">
        ${pathCards
          .map((c, idx) => {
            const isDupTrap = c.type === 'trap' && (trapsCount[c.trapId] || 0) >= 2;
            return `
            <div class="trail-card ${c.type} ${isDupTrap ? 'dup' : ''} ${idx === pathCards.length - 1 ? 'latest' : ''}">
              <span class="trail-icon">${escapeHtml(c.icon)}</span>
              <span class="trail-label">${escapeHtml(c.label)}</span>
            </div>`;
          })
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">探險隊（洞內 ${inCaveSet.size} 人）</h3>
        ${
          !isRoundEnd && isHost()
            ? `<button type="button" class="btn btn-sm btn-secondary" id="incan-force-resolve-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">立即揭曉</button>`
            : ''
        }
      </div>
      <div class="player-grid-compact">
        ${players
          .map((p) => {
            const inCave = inCaveSet.has(p.id);
            const pocket = game.pocketGems?.[p.id] || 0;
            const safe = game.bankedGems?.[p.id] || 0;
            const decided = decidedSet.has(p.id);
            const statusText = inCave
              ? isRoundEnd && isBust
                ? '炸空'
                : decided
                  ? '已選 ✓'
                  : '思考中'
              : '已撤退';
            return `
            <div class="player-chip-card ${p.id === state.userId ? 'me' : ''} ${!inCave ? 'eliminated' : ''}">
              <div class="player-avatar-sm">${escapeHtml(p.avatar)}</div>
              <div class="player-chip-main">
                <div class="player-chip-name">${escapeHtml(p.name)}</div>
                <div class="player-chip-sub tabular">手 ${pocket} · 存 ${safe} · ${statusText}</div>
              </div>
            </div>`;
          })
          .join('')}
      </div>
    </section>
  `;

  // 自動捲動路徑列到最新翻開的牌
  const trail = document.getElementById('incan-trail-strip');
  if (trail) trail.scrollLeft = trail.scrollWidth;

  document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
  document.getElementById('incan-continue-btn')?.addEventListener('click', () => onChoose('continue'));
  document.getElementById('incan-return-btn')?.addEventListener('click', () => onChoose('return'));
  document.getElementById('incan-force-resolve-btn')?.addEventListener('click', onForceResolve);
  document.getElementById('incan-next-exp-btn')?.addEventListener('click', onNextExpedition);
}
