import { validateBluffLie } from '../games/bluff_master/engine.js';

/**
 * 渲染《唬爛王》極簡現代畫面
 */
export function renderBluffView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  showToast,
  onClaimHost,
  onSubmitLie,
  onForceCollectLies,
  onSubmitVote,
  onForceResolveVotes,
  onNextRound,
  realAnswerForValidation,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const players = Object.values(pub.players || {}).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  // 階段 1：大家瞎掰假答案
  if (game.phase === 'bm_write') {
    const submittedSet = new Set(game.submittedIds || []);
    const haveSubmitted = submittedSet.has(state.userId);

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">唬爛王・第 ${game.round}/${game.totalRounds} 題</div>
          <h2 class="phase-title">編一個超像真的假答案</h2>
        </div>
        <span class="progress-pill">${submittedSet.size}/${players.length} 已送</span>
      </section>

      <section class="bluff-prompt-card">
        <span class="bluff-kicker">冷知識填空題</span>
        <p class="bluff-prompt-text">${escapeHtml(game.prompt)}</p>
      </section>

      ${
        haveSubmitted
          ? `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:15px;">✓ 你的假答案已偷偷送出！</strong>
              <p class="helper-note" style="margin-top:4px;">等其他人寫完後，真假答案會混在一起開投…</p>
            </section>`
          : `<section class="card">
              <div class="field">
                <label class="field-label" for="bm-lie-input">你的唬爛答案（最多 16 字）</label>
                <input
                  id="bm-lie-input"
                  class="input"
                  type="text"
                  maxlength="16"
                  placeholder="寫得越正經越容易騙到票！"
                  autocomplete="off"
                />
              </div>
              <button type="button" class="btn btn-accent btn-full" id="bm-submit-lie-btn">
                🤥 送出假答案
              </button>
            </section>`
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">作答進度</h3>
          ${
            isHost()
              ? `<button type="button" class="btn btn-sm btn-secondary" id="bm-force-collect-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">直接進入投票 →</button>`
              : ''
          }
        </div>
        <div class="turn-chips">
          ${players
            .map(
              (p) => `
            <span class="turn-chip ${submittedSet.has(p.id) ? 'done' : ''}">
              ${escapeHtml(p.avatar)} ${escapeHtml(p.name)} ${submittedSet.has(p.id) ? '✓' : '…'}
            </span>`
            )
            .join('')}
        </div>
      </section>
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    const submitHandler = () => {
      const val = (document.getElementById('bm-lie-input')?.value || '').trim();
      const err = validateBluffLie(val, realAnswerForValidation || '');
      if (err) {
        showToast(err);
        return;
      }
      onSubmitLie(val);
    };
    document.getElementById('bm-submit-lie-btn')?.addEventListener('click', submitHandler);
    document.getElementById('bm-lie-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitHandler();
    });
    document.getElementById('bm-force-collect-btn')?.addEventListener('click', onForceCollectLies);
    return;
  }

  // 階段 2：從真假混合選項中投票
  if (game.phase === 'bm_vote') {
    const votedSet = new Set(game.votedIds || []);
    const haveVoted = votedSet.has(state.userId);
    const secretMatchesRound =
      state.secret?.gameId === 'bluff_master' &&
      state.secret?.matchId === game.matchId &&
      state.secret?.round === game.round;
    const myOwnOptId = secretMatchesRound ? state.secret?.ownOptionId || null : null;
    const options = Array.isArray(game.options) ? game.options : [];

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">唬爛王・真假大混戰</div>
          <h2 class="phase-title">哪一個才是真正答案？</h2>
        </div>
        <span class="progress-pill">${votedSet.size}/${players.length} 已投</span>
      </section>

      <section class="bluff-prompt-card compact">
        <p class="bluff-prompt-text">${escapeHtml(game.prompt)}</p>
      </section>

      ${
        haveVoted
          ? `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:15px;">✓ 已鎖定你的選擇！</strong>
              <p class="helper-note" style="margin-top:4px;">等待其他玩家投完後揭曉真相與誰被騙…</p>
            </section>`
          : `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">點選你相信的答案（不能選自己寫的）</h3>
              </div>
              <div class="bluff-option-list" id="bm-options-list">
                ${options
                  .map((opt, idx) => {
                    const isMine = myOwnOptId && opt.id === myOwnOptId;
                    return `
                    <button
                      type="button"
                      class="bluff-option-btn ${isMine ? 'is-mine' : ''}"
                      data-bm-opt="${escapeHtml(opt.id)}"
                      ${isMine ? 'disabled' : ''}
                    >
                      <span class="bluff-opt-idx">${String.fromCharCode(65 + idx)}</span>
                      <span class="bluff-opt-text">${escapeHtml(opt.text)}</span>
                      ${isMine ? '<span class="badge badge-muted">你寫的</span>' : ''}
                    </button>`;
                  })
                  .join('')}
              </div>
            </section>`
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">投票進度</h3>
          ${
            isHost()
              ? `<button type="button" class="btn btn-sm btn-secondary" id="bm-force-reveal-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">立即揭曉</button>`
              : ''
          }
        </div>
        <div class="turn-chips">
          ${players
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
    document.getElementById('bm-options-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bm-opt]');
      if (!btn || btn.disabled) return;
      // 立即鎖定按鈕避免重複連點
      document.querySelectorAll('#bm-options-list [data-bm-opt]').forEach((el) => {
        el.disabled = true;
      });
      onSubmitVote(btn.dataset.bmOpt);
    });
    document.getElementById('bm-force-reveal-btn')?.addEventListener('click', onForceResolveVotes);
    return;
  }

  // 階段 3：揭曉真相與被騙名單
  if (game.phase === 'bm_reveal') {
    const rev = game.reveal || {};
    const breakdown = Array.isArray(rev.breakdown) ? rev.breakdown : [];
    const scores = game.scores || {};
    const deltas = rev.roundDeltas || {};

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner civilians">
        <div style="font-size:11.5px;opacity:0.88;margin-bottom:2px;">真正答案揭曉</div>
        <h2>「${escapeHtml(rev.answer || '')}」</h2>
        <p>${escapeHtml(rev.fact || '')}</p>
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">誰猜對、誰被騙？</h3>
          <span class="badge badge-jade">${rev.guessedCount || 0} 人答對</span>
        </div>
        <div class="bluff-reveal-list">
          ${breakdown
            .map((row) => {
              const authorIds = Array.isArray(row.authorIds) ? row.authorIds : [];
              const voterIds = Array.isArray(row.voterIds) ? row.voterIds : [];
              const authors = authorIds
                .map((uid) => `${pub.players?.[uid]?.avatar || ''}${pub.players?.[uid]?.name || ''}`)
                .join('、');
              const voters = voterIds
                .map((uid) => `${pub.players?.[uid]?.avatar || ''}${pub.players?.[uid]?.name || ''}`)
                .join('、');
              return `
              <div class="bluff-reveal-row ${row.isReal ? 'is-real' : voterIds.length > 0 ? 'fooled' : ''}">
                <div class="bluff-reveal-top">
                  <strong>${escapeHtml(row.text)}</strong>
                  ${
                    row.isReal
                      ? '<span class="badge badge-jade">✓ 真相 (+100)</span>'
                      : authorIds.length > 0
                        ? `<span class="badge ${voterIds.length > 0 ? 'badge-red' : 'badge-muted'}">${escapeHtml(authors)} 掰的${voterIds.length > 0 ? ` (+${voterIds.length * 50})` : ''}</span>`
                        : '<span class="badge badge-muted">系統干擾項</span>'
                  }
                </div>
                <div class="bluff-reveal-voters">
                  ${
                    voterIds.length > 0
                      ? `${row.isReal ? '答對：' : '被騙：'}${escapeHtml(voters)}`
                      : row.isReal
                        ? '無人猜中真相'
                        : '無人上當'
                  }
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">目前戰況</h3>
          <span class="badge badge-muted">第 ${game.round}/${game.totalRounds} 題</span>
        </div>
        <div class="player-grid-compact">
          ${[...players]
            .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
            .map(
              (p) => `
            <div class="player-chip-card ${p.id === state.userId ? 'me' : ''}">
              <div class="player-avatar-sm">${escapeHtml(p.avatar)}</div>
              <div class="player-chip-main">
                <div class="player-chip-name">${escapeHtml(p.name)}</div>
                <div class="player-chip-sub tabular">${scores[p.id] || 0} 分${deltas[p.id] ? ` (+${deltas[p.id]})` : ''}</div>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="bm-next-round-btn">
              ${game.round >= game.totalRounds ? '查看唬爛王總結與紅包榜' : `下一題（${game.round + 1}/${game.totalRounds}）→`}
            </button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">等待房主進入${game.round >= game.totalRounds ? '最終結算' : '下一題'}…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('bm-next-round-btn')?.addEventListener('click', onNextRound);
  }
}
