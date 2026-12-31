/**
 * 建立半圓光譜轉盤 SVG（0 = 最左, 50 = 正上, 100 = 最右）
 */
function posToXY(cx, cy, r, pos) {
  const clamped = Math.max(0, Math.min(100, pos));
  const angle = Math.PI * (1 - clamped / 100);
  return {
    x: cx + r * Math.cos(angle),
    y: cy - r * Math.sin(angle),
  };
}

function bandArcPath(cx, cy, r, pStart, pEnd) {
  const s = Math.max(0, Math.min(100, pStart));
  const e = Math.max(0, Math.min(100, pEnd));
  if (e <= s) return '';
  const p1 = posToXY(cx, cy, r, s);
  const p2 = posToXY(cx, cy, r, e);
  const largeArc = e - s > 50 ? 1 : 0;
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}

function buildDialSvg({ targetPos = null, needlePos = null, markers = [] }) {
  const cx = 150;
  const cy = 148;
  const r = 112;

  const baseArc = bandArcPath(cx, cy, r, 0, 100);
  let targetBands = '';
  if (typeof targetPos === 'number') {
    const outer = bandArcPath(cx, cy, r, targetPos - 17, targetPos + 17);
    const mid = bandArcPath(cx, cy, r, targetPos - 10, targetPos + 10);
    const bull = bandArcPath(cx, cy, r, targetPos - 4, targetPos + 4);
    const tPt = posToXY(cx, cy, r, targetPos);
    targetBands = `
      ${outer ? `<path d="${outer}" fill="none" stroke="#FDE68A" stroke-width="26" stroke-linecap="butt" />` : ''}
      ${mid ? `<path d="${mid}" fill="none" stroke="#F59E0B" stroke-width="26" stroke-linecap="butt" />` : ''}
      ${bull ? `<path d="${bull}" fill="none" stroke="#DC2626" stroke-width="26" stroke-linecap="butt" />` : ''}
      <circle cx="${tPt.x.toFixed(1)}" cy="${tPt.y.toFixed(1)}" r="5" fill="#ffffff" stroke="#DC2626" stroke-width="2.5" />
    `;
  }

  let needleSvg = '';
  if (typeof needlePos === 'number') {
    const tip = posToXY(cx, cy, r - 6, needlePos);
    needleSvg = `
      <line id="wl-needle-line" x1="${cx}" y1="${cy}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}" stroke="#18181B" stroke-width="4" stroke-linecap="round" />
      <circle id="wl-needle-tip" cx="${tip.x.toFixed(1)}" cy="${tip.y.toFixed(1)}" r="6" fill="#DC2626" stroke="#ffffff" stroke-width="2" />
      <circle cx="${cx}" cy="${cy}" r="10" fill="#18181B" />
      <circle cx="${cx}" cy="${cy}" r="4" fill="#ffffff" />
    `;
  } else {
    needleSvg = `<circle cx="${cx}" cy="${cy}" r="8" fill="#18181B" />`;
  }

  const markerSvg = markers
    .map((m) => {
      const pt = posToXY(cx, cy, r - 24, m.pos);
      const outerPt = posToXY(cx, cy, r, m.pos);
      return `
        <line x1="${cx}" y1="${cy}" x2="${outerPt.x.toFixed(1)}" y2="${outerPt.y.toFixed(1)}" stroke="${m.isMe ? '#18181B' : '#71717A'}" stroke-width="${m.isMe ? '2.5' : '1.5'}" stroke-dasharray="${m.isMe ? '' : '3 3'}" opacity="0.85" />
        <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="12" fill="${m.isMe ? '#18181B' : '#ffffff'}" stroke="${m.isMe ? '#DC2626' : '#D4D4D8'}" stroke-width="2" />
        <text x="${pt.x.toFixed(1)}" y="${(pt.y + 4).toFixed(1)}" text-anchor="middle" font-size="12">${m.avatar}</text>
      `;
    })
    .join('');

  return `
    <svg class="wl-dial-svg" viewBox="0 0 300 164" aria-hidden="true">
      <path d="${baseArc}" fill="none" stroke="#E4E4E7" stroke-width="26" stroke-linecap="butt" />
      ${targetBands}
      ${markerSvg}
      ${needleSvg}
    </svg>
  `;
}

/**
 * 渲染《心靈感應》畫面
 */
export function renderWavelengthView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  showToast,
  onClaimHost,
  onSubmitClue,
  onSubmitGuess,
  onForceReveal,
  onNextRound,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const psychic = pub.players?.[game.psychicId];
  const amPsychic = game.psychicId === state.userId;
  const guessers = (game.guesserIds || []).map((id) => pub.players?.[id]).filter(Boolean);

  const spectrumLabelsHtml = `
    <div class="wl-ends">
      <div class="wl-end left"><span>◀</span><strong>${escapeHtml(game.leftLabel)}</strong></div>
      <div class="wl-end right"><strong>${escapeHtml(game.rightLabel)}</strong><span>▶</span></div>
    </div>
  `;

  // 階段 1：出題者看秘密目標並給線索
  if (game.phase === 'wl_clue') {
    const targetPos = state.secret?.targetPos;

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">心靈感應・第 ${game.round}/${game.totalRounds} 題</div>
          <h2 class="phase-title">${amPsychic ? '輪到你當心靈出題者' : `等 ${escapeHtml(psychic?.name || '')} 給線索`}</h2>
        </div>
        <span class="progress-pill">讀心階段</span>
      </section>

      <section class="card wl-dial-card">
        ${buildDialSvg({ targetPos: amPsychic && typeof targetPos === 'number' ? targetPos : null })}
        ${spectrumLabelsHtml}
        ${
          amPsychic
            ? `<div class="wl-target-badge">你的秘密目標刻度：<strong>${typeof targetPos === 'number' ? targetPos : '…'}</strong> / 100（別讓別人看到！）</div>`
            : `<p class="helper-note" style="text-align:center;margin-top:8px;">
                ${psychic?.isBot ? '🤖 試玩機器人正在感應目標並想線索…' : `${escapeHtml(psychic?.avatar || '')} ${escapeHtml(psychic?.name || '')} 正在看目標刻度並發想線索…`}
              </p>`
        }
      </section>

      ${
        amPsychic
          ? `<section class="card">
              <div class="field">
                <label class="field-label" for="wl-clue-input">輸入你的心靈線索（1～12 字）</label>
                <input
                  id="wl-clue-input"
                  class="input"
                  type="text"
                  maxlength="12"
                  placeholder="例如：香菜、烏魚子、刮刮樂…"
                  autocomplete="off"
                />
              </div>
              <button type="button" class="btn btn-accent btn-full" id="wl-submit-clue-btn">
                📡 送出線索，讓大家猜！
              </button>
            </section>`
          : ''
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    const submitClue = () => {
      const val = (document.getElementById('wl-clue-input')?.value || '').trim();
      if (!val) {
        showToast('請輸入一個線索詞！');
        return;
      }
      onSubmitClue(val);
    };
    document.getElementById('wl-submit-clue-btn')?.addEventListener('click', submitClue);
    document.getElementById('wl-clue-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitClue();
    });
    return;
  }

  // 階段 2：大家滑動指針猜目標位置
  if (game.phase === 'wl_guess') {
    const guessedSet = new Set(game.guessedIds || []);
    const haveGuessed = guessedSet.has(state.userId);
    const initVal = typeof state.wlSliderVal === 'number' ? state.wlSliderVal : 50;

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">心靈感應・第 ${game.round}/${game.totalRounds} 題</div>
          <h2 class="phase-title">${amPsychic ? '看大家怎麼解讀你的線索' : '滑動指針猜出目標刻度'}</h2>
        </div>
        <span class="progress-pill">${guessedSet.size}/${guessers.length} 已鎖定</span>
      </section>

      <section class="wl-clue-hero">
        <span class="wl-clue-from">${escapeHtml(psychic?.avatar || '')} ${escapeHtml(psychic?.name || '')} 的線索</span>
        <div class="wl-clue-word">「${escapeHtml(game.clueText)}」</div>
      </section>

      <section class="card wl-dial-card">
        ${buildDialSvg({
          targetPos: amPsychic && typeof state.secret?.targetPos === 'number' ? state.secret.targetPos : null,
          needlePos: !amPsychic ? initVal : null,
        })}
        ${spectrumLabelsHtml}

        ${
          amPsychic
            ? `<p class="helper-note" style="text-align:center;margin-top:8px;">你已經知道答案囉，靜靜聽大家討論別破梗！</p>`
            : haveGuessed
              ? `<div class="alert-banner" style="margin-top:10px;justify-content:center;">
                  <span>✓ 你已鎖定刻度 <strong>${initVal}</strong>，等待其他人完成…</span>
                </div>`
              : `<div class="wl-slider-wrap">
                  <div class="wl-slider-head">
                    <span>向左偏</span>
                    <strong id="wl-slider-readout" class="tabular">刻度 ${initVal}</strong>
                    <span>向右偏</span>
                  </div>
                  <input id="wl-range-input" class="wl-range" type="range" min="0" max="100" value="${initVal}" />
                  <button type="button" class="btn btn-accent btn-full" id="wl-lock-guess-btn" style="margin-top:10px;">
                    🎯 鎖定這個刻度
                  </button>
                </div>`
        }
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">調頻進度</h3>
          ${
            isHost()
              ? `<button type="button" class="btn btn-sm btn-secondary" id="wl-force-reveal-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">立即揭曉</button>`
              : ''
          }
        </div>
        <div class="turn-chips">
          ${guessers
            .map(
              (p) => `
            <span class="turn-chip ${guessedSet.has(p.id) ? 'done' : ''}">
              ${escapeHtml(p.avatar)} ${escapeHtml(p.name)} ${guessedSet.has(p.id) ? '✓' : '…'}
            </span>`
            )
            .join('')}
        </div>
      </section>
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    const slider = document.getElementById('wl-range-input');
    const readout = document.getElementById('wl-slider-readout');
    const needleLine = document.getElementById('wl-needle-line');
    const needleTip = document.getElementById('wl-needle-tip');

    slider?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.wlSliderVal = val;
      if (readout) readout.textContent = `刻度 ${val}`;
      const pt = posToXY(150, 148, 106, val);
      needleLine?.setAttribute('x2', pt.x.toFixed(1));
      needleLine?.setAttribute('y2', pt.y.toFixed(1));
      needleTip?.setAttribute('cx', pt.x.toFixed(1));
      needleTip?.setAttribute('cy', pt.y.toFixed(1));
    });

    document.getElementById('wl-lock-guess-btn')?.addEventListener('click', () => {
      const val = Number(slider?.value ?? state.wlSliderVal ?? 50);
      state.wlSliderVal = val;
      onSubmitGuess(val);
    });
    document.getElementById('wl-force-reveal-btn')?.addEventListener('click', onForceReveal);
    return;
  }

  // 階段 3：轉盤揭曉
  if (game.phase === 'wl_reveal') {
    const rev = game.reveal || {};
    const guesses = rev.guesses || [];
    const markers = guesses.map((g) => ({
      pos: g.pos,
      avatar: g.avatar,
      isMe: g.playerId === state.userId,
    }));

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner ${rev.bestDiff <= 10 ? 'civilians' : ''}">
        <h2>目標刻度：${rev.targetPos} / 100</h2>
        <p>線索「${escapeHtml(game.clueText)}」· 出題者 ${escapeHtml(psychic?.name || '')} 獲得 +${rev.psychicBonus || 0} 分</p>
      </section>

      <section class="card wl-dial-card">
        ${buildDialSvg({ targetPos: rev.targetPos, markers })}
        ${spectrumLabelsHtml}
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">本題準度排行</h3>
          <span class="badge badge-muted">第 ${game.round}/${game.totalRounds} 題</span>
        </div>
        <div class="player-list">
          ${guesses
            .map(
              (g) => `
            <div class="player-row ${g.playerId === state.userId ? 'me' : ''}">
              <div class="player-avatar">${escapeHtml(g.avatar)}</div>
              <div class="player-main">
                <div class="player-name">
                  <span>${escapeHtml(g.name)}</span>
                  <span class="badge ${g.pts >= 4 ? 'badge-red' : g.pts >= 3 ? 'badge-gold' : g.pts >= 2 ? 'badge-jade' : 'badge-muted'}">${g.label}</span>
                </div>
                <div class="player-sub tabular">猜刻度 ${g.pos}（誤差 ${g.diff}）</div>
              </div>
              <span class="score-pill">+${g.pts} 分</span>
            </div>`
            )
            .join('')}
        </div>
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="wl-next-round-btn">
              ${game.round >= game.totalRounds ? '查看心靈感應總結與紅包榜' : `下一題（${game.round + 1}/${game.totalRounds}）→`}
            </button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">等待房主進入${game.round >= game.totalRounds ? '最終結算' : '下一題'}…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('wl-next-round-btn')?.addEventListener('click', onNextRound);
  }
}
