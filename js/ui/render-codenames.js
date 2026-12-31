import { validateCodenamesClue } from '../games/codenames/engine.js';

/**
 * 渲染《機密代碼》畫面（分隊設定 + 隊長密圖/隊員翻牌 5x5 棋盤）
 */
/**
 * 共用：渲染《機密代碼》各隊每輪提示與翻開卡片紀錄（供對局中與結算頁使用）
 */
export function renderCodenamesHistoryItems(clueLog, escapeHtml, filterTeam = 'all') {
  const list = Array.isArray(clueLog) ? clueLog : [];
  const filtered = filterTeam === 'all' ? list : list.filter((e) => e.team === filterTeam);
  if (filtered.length === 0) {
    return '<div class="helper-note" style="text-align:center;padding:8px 0;">尚無回合紀錄</div>';
  }

  return filtered
    .slice()
    .reverse()
    .map((entry, revIdx) => {
      const turnNum = entry.turn || filtered.length - revIdx;
      const isRed = entry.team === 'red';
      const picks = Array.isArray(entry.picks) ? entry.picks : [];
      const countText = entry.count === 0 ? '∞' : entry.count;
      return `
        <div class="cn-log-row ${isRed ? 'red' : 'blue'}">
          <div class="cn-log-head">
            <span class="cn-log-team">${isRed ? '🔴 紅隊' : '🔵 藍隊'} · 第 ${turnNum} 輪</span>
            <strong class="cn-log-clue">「${escapeHtml(entry.word)}」× ${countText}</strong>
          </div>
          <div class="cn-log-picks">
            ${
              picks.length > 0
                ? picks
                    .map((pk) => {
                      const icon = pk.color === 'red' ? '🔴' : pk.color === 'blue' ? '🔵' : pk.color === 'assassin' ? '☠️' : '⬜';
                      return `<span class="cn-pick-chip color-${pk.color}">${escapeHtml(pk.word)} ${icon}</span>`;
                    })
                    .join('')
                : '<span class="cn-pick-empty">尚未翻牌</span>'
            }
            ${entry.endedByPass ? '<span class="cn-pick-chip pass">⏭️ 結束回合</span>' : ''}
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderCodenamesView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  showToast,
  onClaimHost,
  onJoinTeam,
  onBecomeSpymaster,
  onShuffleTeams,
  onStartBoard,
  onSubmitClue,
  onPickTile,
  onPassTurn,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const playersMap = pub.players || {};

  // 階段 1：紅藍分隊與選隊長
  if (game.phase === 'cn_setup') {
    const redIds = game.teams?.red || [];
    const blueIds = game.teams?.blue || [];
    const redSpy = game.spymasters?.red;
    const blueSpy = game.spymasters?.blue;
    const myTeam = redIds.includes(state.userId) ? 'red' : 'blue';
    const amSpy = state.userId === redSpy || state.userId === blueSpy;
    const canStart = redIds.length >= 2 && blueIds.length >= 2;

    const renderTeamList = (ids, spyId, teamKey) =>
      ids
        .map((uid) => {
          const p = playersMap[uid];
          if (!p) return '';
          const isSpy = uid === spyId;
          return `
          <div class="cn-member-row ${uid === state.userId ? 'me' : ''}">
            <span>${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
            ${isSpy ? `<span class="badge ${teamKey === 'red' ? 'badge-red' : 'badge-jade'}">隊長</span>` : '<span class="badge badge-muted">特務</span>'}
          </div>`;
        })
        .join('');

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">機密代碼・特務分隊</div>
          <h2 class="phase-title">紅藍分隊並推派隊長</h2>
        </div>
        <span class="progress-pill">${game.gridSize === 25 ? '5×5 盤面' : '4×5 盤面'}</span>
      </section>

      <div class="cn-teams-grid">
        <section class="card cn-team-card red">
          <div class="card-title-row">
            <h3 class="card-title">🔴 紅隊（${redIds.length} 人）</h3>
          </div>
          <div class="cn-member-list">${renderTeamList(redIds, redSpy, 'red')}</div>
          <button type="button" class="btn btn-sm ${myTeam === 'red' ? 'btn-secondary' : 'btn-accent'} btn-full" id="cn-join-red-btn" ${myTeam === 'red' ? 'disabled' : ''}>
            ${myTeam === 'red' ? '你在紅隊 ✓' : '加入紅隊'}
          </button>
        </section>

        <section class="card cn-team-card blue">
          <div class="card-title-row">
            <h3 class="card-title">🔵 藍隊（${blueIds.length} 人）</h3>
          </div>
          <div class="cn-member-list">${renderTeamList(blueIds, blueSpy, 'blue')}</div>
          <button type="button" class="btn btn-sm ${myTeam === 'blue' ? 'btn-secondary' : 'btn-primary'} btn-full" id="cn-join-blue-btn" ${myTeam === 'blue' ? 'disabled' : ''}>
            ${myTeam === 'blue' ? '你在藍隊 ✓' : '加入藍隊'}
          </button>
        </section>
      </div>

      <section class="card">
        <div class="btn-row">
          <button type="button" class="btn btn-sm btn-secondary" id="cn-spy-btn" ${amSpy ? 'disabled' : ''}>
            ${amSpy ? '你是本隊隊長 ✓' : '👁️ 我來當本隊隊長'}
          </button>
          ${
            isHost()
              ? `<button type="button" class="btn btn-sm btn-secondary" id="cn-shuffle-btn">🎲 隨機重分</button>`
              : ''
          }
        </div>
        <p class="helper-note" style="margin-top:8px;">只有雙方<strong>隊長</strong>手機看得到顏色密圖，請隊長記得保護好螢幕！</p>
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="cn-start-board-btn" ${canStart ? '' : 'disabled'}>
              ${canStart ? '發牌開始特務任務 🗂️' : '紅藍兩隊各需至少 2 人才能開局'}
            </button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">分隊完成後，等待房主發牌開局…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('cn-join-red-btn')?.addEventListener('click', () => onJoinTeam('red'));
    document.getElementById('cn-join-blue-btn')?.addEventListener('click', () => onJoinTeam('blue'));
    document.getElementById('cn-spy-btn')?.addEventListener('click', onBecomeSpymaster);
    document.getElementById('cn-shuffle-btn')?.addEventListener('click', onShuffleTeams);
    document.getElementById('cn-start-board-btn')?.addEventListener('click', onStartBoard);
    return;
  }

  // 階段 2 & 3：隊長出線索 (cn_clue) / 特務翻牌 (cn_guess)
  const myTeam = state.secret?.team || ((game.teams?.red || []).includes(state.userId) ? 'red' : 'blue');
  const amSpymaster = Boolean(state.secret?.isSpymaster);
  const keymap = amSpymaster ? state.secret?.keymap || [] : [];
  const activeTeam = game.activeTeam || 'red';
  const activeLabel = activeTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊';
  const isMyTeamTurn = myTeam === activeTeam;
  const canGiveClue = game.phase === 'cn_clue' && isMyTeamTurn && amSpymaster;
  const canGuess = game.phase === 'cn_guess' && isMyTeamTurn && !amSpymaster;
  const isFiveCols = (game.board || []).length > 20;
  const clueLog = Array.isArray(game.clueLog) ? game.clueLog : [];
  const logFilter = state.cnLogFilter || 'all';

  mainEl.innerHTML = `
    ${renderHostOfflineBanner()}

    <section class="cn-scorebar ${activeTeam}">
      <div class="cn-score-side red ${activeTeam === 'red' ? 'active' : ''}">
        <span>🔴 紅隊剩餘</span>
        <strong class="tabular">${game.remaining?.red ?? 0}</strong>
      </div>
      <div class="cn-turn-mid">
        <span class="badge ${myTeam === 'red' ? 'badge-red' : 'badge-jade'}">你是${myTeam === 'red' ? '紅' : '藍'}隊${amSpymaster ? '隊長' : '特務'}</span>
      </div>
      <div class="cn-score-side blue ${activeTeam === 'blue' ? 'active' : ''}">
        <span>🔵 藍隊剩餘</span>
        <strong class="tabular">${game.remaining?.blue ?? 0}</strong>
      </div>
    </section>

    ${
      game.currentClue
        ? `<section class="cn-clue-banner ${activeTeam}">
            <div class="cn-clue-main">
              <span>${activeLabel}線索：</span>
              <strong>「${escapeHtml(game.currentClue.word)}」× ${game.currentClue.count === 0 ? '∞' : game.currentClue.count}</strong>
            </div>
            <span class="progress-pill">剩 ${game.currentClue.guessesLeft} 次</span>
          </section>`
        : `<section class="phase-banner">
            <div>
              <div class="phase-label">${activeLabel}回合・${amSpymaster ? '隊長密圖模式' : '特務推理模式'}</div>
              <h2 class="phase-title">${canGiveClue ? '請送出你的聯想線索' : `等待${activeLabel}隊長出線索…`}</h2>
            </div>
          </section>`
    }

    ${
      game.lastEvent
        ? `<div class="cn-event-strip">${escapeHtml(game.lastEvent)}</div>`
        : ''
    }

    <section class="card" style="padding:10px;">
      <div class="cn-board ${isFiveCols ? 'cols-5' : 'cols-4'}" id="cn-board">
        ${(game.board || [])
          .map((tile, idx) => {
            const secretColor = amSpymaster ? keymap[idx] : null;
            const cls = tile.revealed
              ? `revealed color-${tile.color}`
              : amSpymaster && secretColor
                ? `spy-hint spy-${secretColor}`
                : '';
            const clickable = canGuess && !tile.revealed;
            return `
            <button
              type="button"
              class="cn-tile ${cls} ${clickable ? 'clickable' : ''}"
              data-cn-idx="${idx}"
              ${clickable ? '' : 'disabled'}
            >
              <span class="cn-tile-word">${escapeHtml(tile.word)}</span>
              ${
                tile.revealed
                  ? `<span class="cn-tile-mark">${tile.color === 'assassin' ? '☠️' : tile.color === 'red' ? '🔴' : tile.color === 'blue' ? '🔵' : '⬜'}</span>`
                  : amSpymaster && secretColor
                    ? `<span class="cn-spy-dot dot-${secretColor}"></span>`
                    : ''
              }
            </button>`;
          })
          .join('')}
      </div>
    </section>

    ${
      canGiveClue
        ? `<section class="card">
            <div class="card-title-row">
              <h3 class="card-title">👁️ 隊長出題（一個詞＋對應數量）</h3>
            </div>
            <div class="btn-row" style="margin-bottom:8px;">
              <input
                id="cn-clue-word"
                class="input"
                type="text"
                maxlength="8"
                placeholder="例如：美食、天空…"
                autocomplete="off"
                style="flex:2;"
              />
              <select id="cn-clue-count" class="select" style="flex:1;height:42px;">
                <option value="1">× 1</option>
                <option value="2" selected>× 2</option>
                <option value="3">× 3</option>
                <option value="4">× 4</option>
                <option value="5">× 5</option>
                <option value="0">× ∞</option>
              </select>
            </div>
            <button type="button" class="btn btn-accent btn-full" id="cn-send-clue-btn">送出機密線索</button>
          </section>`
        : canGuess
          ? `<section class="card">
              <div class="btn-row">
                <button type="button" class="btn btn-secondary btn-full" id="cn-pass-btn">⏭️ 見好就收，結束本回合</button>
              </div>
              <p class="helper-note" style="text-align:center;margin-top:6px;">直接點擊上方盤面詞卡翻開！小心別踩到黑衣殺手 ☠️</p>
            </section>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13px;">
                ${
                  game.phase === 'cn_clue'
                    ? `${activeLabel}隊長正在思考線索…`
                    : isMyTeamTurn && amSpymaster
                      ? '你是隊長，請保持撲克臉看隊員討論翻牌！'
                      : `輪到${activeLabel}特務討論並翻牌中…`
                }
              </strong>
            </section>`
    }

    <section class="card">
      <div class="card-title-row">
        <h3 class="card-title">🗂️ 各隊每輪提示與翻牌紀錄</h3>
        <div class="cn-log-filters" id="cn-log-filters">
          <button type="button" class="cn-filter-pill ${logFilter === 'all' ? 'active' : ''}" data-log-filter="all">全部 (${clueLog.length})</button>
          <button type="button" class="cn-filter-pill ${logFilter === 'red' ? 'active' : ''}" data-log-filter="red">🔴 紅</button>
          <button type="button" class="cn-filter-pill ${logFilter === 'blue' ? 'active' : ''}" data-log-filter="blue">🔵 藍</button>
        </div>
      </div>
      <div class="cn-log-list" id="cn-log-list">
        ${renderCodenamesHistoryItems(clueLog, escapeHtml, logFilter)}
      </div>
    </section>
  `;

  document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);

  document.getElementById('cn-log-filters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-log-filter]');
    if (!btn) return;
    state.cnLogFilter = btn.dataset.logFilter;
    document.querySelectorAll('#cn-log-filters [data-log-filter]').forEach((el) => {
      el.classList.toggle('active', el.dataset.logFilter === state.cnLogFilter);
    });
    const listEl = document.getElementById('cn-log-list');
    if (listEl) {
      listEl.innerHTML = renderCodenamesHistoryItems(clueLog, escapeHtml, state.cnLogFilter);
    }
  });

  const sendClue = () => {
    const word = (document.getElementById('cn-clue-word')?.value || '').trim();
    const count = Number(document.getElementById('cn-clue-count')?.value ?? 2);
    const err = validateCodenamesClue(word, game.board || []);
    if (err) {
      showToast(err);
      return;
    }
    onSubmitClue(word, count);
  };
  document.getElementById('cn-send-clue-btn')?.addEventListener('click', sendClue);
  document.getElementById('cn-clue-word')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendClue();
  });

  document.getElementById('cn-board')?.addEventListener('click', (e) => {
    const tile = e.target.closest('[data-cn-idx]');
    if (!tile || tile.disabled) return;
    onPickTile(Number(tile.dataset.cnIdx));
  });

  document.getElementById('cn-pass-btn')?.addEventListener('click', onPassTurn);
}
