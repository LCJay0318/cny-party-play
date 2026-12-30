import { getOrderedPlayers } from '../games/undercover/engine.js';

/**
 * 渲染《印加寶藏》進行中與本輪結束畫面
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
        <div class="phase-label">💎 印加寶藏・第 ${game.expedition} / ${game.totalExpeditions} 輪</div>
        <h2 class="phase-title">${isRoundEnd ? '本輪探險結算' : `第 ${game.step} 步・洞穴深處`}</h2>
      </div>
      <span class="progress-pill">${isRoundEnd ? '本輪結束' : `${decidedSet.size} / ${inCaveSet.size} 已決定`}</span>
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
                  🏃 ${escapeHtml(r.avatar)} ${escapeHtml(r.name)} 帶走 <strong>+${r.gained}</strong> 寶石${
                    r.artifacts?.length ? `（獨吞 ${escapeHtml(r.artifacts.join(' '))}！）` : ''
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
        <span class="stat-label">🎒 我手上（未存）</span>
        <strong class="stat-value ${myPocket > 0 ? 'accent' : ''}">${myPocket}</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">🧧 我的保險箱</span>
        <strong class="stat-value jade">${myBanked}</strong>
      </div>
      <div class="stat-box">
        <span class="stat-label">🪙 路邊散落寶石</span>
        <strong class="stat-value gold">${game.leftoverGems || 0}</strong>
      </div>
    </section>

    ${
      !isRoundEnd
        ? amInCave
          ? haveDecided
            ? `<section class="card card-gold" style="text-align:center;">
                <strong style="font-size:17px;">✓ 已送出秘密決定！</strong>
                <p class="helper-note" style="margin-top:6px;">等待洞內其他探險家決定後，全員手機同步揭曉！</p>
              </section>`
            : `<section class="card">
                <div class="card-title-row">
                  <h3 class="card-title">做出你的秘密決定（其他人看不到）</h3>
                </div>
                <div class="incan-choice-grid">
                  <button type="button" class="choice-btn explore" id="incan-continue-btn">
                    <span class="choice-icon">⛏️</span>
                    <strong>繼續往裡走</strong>
                    <small>翻下一張牌，拼更多寶石</small>
                  </button>
                  <button type="button" class="choice-btn retreat" id="incan-return-btn">
                    <span class="choice-icon">🏃</span>
                    <strong>見好就收</strong>
                    <small>把 ${myPocket} 顆存起來＋分路邊 ${game.leftoverGems || 0} 顆${
                      artifactsOnPath.length > 0 ? `＋搶古董` : ''
                    }</small>
                  </button>
                </div>
              </section>`
          : `<section class="card card-gold" style="text-align:center;">
              <strong>🏕️ 你已平安回到帳篷（本輪已存 ${myBanked} 寶石）</strong>
              <p class="helper-note" style="margin-top:4px;">看好戲！看看洞裡還留著的人會不會踩到重複陷阱！</p>
            </section>`
        : isHost()
          ? `<button type="button" class="btn btn-primary btn-full" id="incan-next-exp-btn">
              ${
                game.expedition >= game.totalExpeditions
                  ? '🏆 查看最終淘金榜與紅包結算'
                  : `🔦 進入第 ${game.expedition + 1} / ${game.totalExpeditions} 輪洞穴 →`
              }
            </button>`
          : `<section class="card card-gold" style="text-align:center;">
              <strong>等待房主開啟${game.expedition >= game.totalExpeditions ? '最終結算' : '下一輪洞穴'}…</strong>
            </section>`
    }

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">本輪已翻開路徑（共 ${pathCards.length} 張）</h3>
        ${
          artifactsOnPath.length > 0
            ? `<span class="badge badge-gold">路上古董 ${artifactsOnPath.length} 件</span>`
            : `<span class="badge badge-muted">已遇陷阱 ${(game.trapsSeen || []).length} 張</span>`
        }
      </div>
      <div class="trail-cards">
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
        <h3 class="card-title">探險隊即時狀態</h3>
        <span class="badge badge-jade">洞內 ${inCaveSet.size} 人</span>
      </div>
      <div class="player-list">
        ${players
          .map((p) => {
            const inCave = inCaveSet.has(p.id);
            const pocket = game.pocketGems?.[p.id] || 0;
            const safe = game.bankedGems?.[p.id] || 0;
            const decided = decidedSet.has(p.id);
            let statusText = inCave
              ? isRoundEnd && isBust
                ? '💥 被陷阱炸空'
                : decided
                  ? '已做決定 ✓'
                  : '思考中…'
              : '🏕️ 已安全撤退';
            return `
            <div class="player-row ${p.id === state.userId ? 'me' : ''} ${!inCave ? 'eliminated' : ''}">
              <div class="player-avatar">${escapeHtml(p.avatar)}</div>
              <div class="player-main">
                <div class="player-name">
                  <span>${escapeHtml(p.name)}</span>
                  ${inCave && !isRoundEnd ? `<span class="badge ${decided ? 'badge-jade' : 'badge-red'}">${statusText}</span>` : `<span class="badge badge-muted">${statusText}</span>`}
                </div>
                <div class="player-sub">手上 ${pocket} 顆｜保險箱 ${safe} 顆</div>
              </div>
              <span class="score-pill">💎 ${safe}</span>
            </div>`;
          })
          .join('')}
      </div>
      ${
        !isRoundEnd && isHost()
          ? `<div style="margin-top:12px;">
              <button type="button" class="btn btn-sm btn-secondary btn-full" id="incan-force-resolve-btn">不等了，房主立即揭曉本回合</button>
            </div>`
          : ''
      }
    </section>
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
  document.getElementById('incan-continue-btn')?.addEventListener('click', () => onChoose('continue'));
  document.getElementById('incan-return-btn')?.addEventListener('click', () => onChoose('return'));
  document.getElementById('incan-force-resolve-btn')?.addEventListener('click', onForceResolve);
  document.getElementById('incan-next-exp-btn')?.addEventListener('click', onNextExpedition);
}
