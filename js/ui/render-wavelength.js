/**
 * 建立半圓光譜轉盤 SVG（0 = 最左, 50 = 正上, 100 = 最右）
 */
const DIAL_CX = 150;
const DIAL_CY = 148;
const DIAL_R = 112;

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

/**
 * 計算顯眼錐形指針的多邊形頂點
 */
function buildNeedlePolygonPoints(pos) {
  const clamped = Math.max(0, Math.min(100, pos));
  const angle = Math.PI * (1 - clamped / 100);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // 垂直於指針方向的單位向量
  const px = -sin;
  const py = -cos;
  const tip = { x: DIAL_CX + (DIAL_R - 4) * cos, y: DIAL_CY - (DIAL_R - 4) * sin };
  const baseHalf = 6.5;
  const tipHalf = 2.2;
  const b1 = { x: DIAL_CX + px * baseHalf, y: DIAL_CY + py * baseHalf };
  const b2 = { x: DIAL_CX - px * baseHalf, y: DIAL_CY - py * baseHalf };
  const t1 = { x: tip.x + px * tipHalf, y: tip.y + py * tipHalf };
  const t2 = { x: tip.x - px * tipHalf, y: tip.y - py * tipHalf };
  return `${b1.x.toFixed(1)},${b1.y.toFixed(1)} ${t1.x.toFixed(1)},${t1.y.toFixed(1)} ${t2.x.toFixed(1)},${t2.y.toFixed(1)} ${b2.x.toFixed(1)},${b2.y.toFixed(1)}`;
}

function buildDialSvg({ targetPos = null, needlePos = null, interactive = false, markers = [] }) {
  const baseArc = bandArcPath(DIAL_CX, DIAL_CY, DIAL_R, 0, 100);
  const innerRim = bandArcPath(DIAL_CX, DIAL_CY, DIAL_R - 15, 0, 100);

  // 刻度線（每 10 格一條，0 / 25 / 50 / 75 / 100 較明顯）
  const ticks = [];
  for (let p = 0; p <= 100; p += 10) {
    const major = p % 50 === 0;
    const pIn = posToXY(DIAL_CX, DIAL_CY, DIAL_R - (major ? 14 : 10), p);
    const pOut = posToXY(DIAL_CX, DIAL_CY, DIAL_R + (major ? 14 : 10), p);
    ticks.push(
      `<line x1="${pIn.x.toFixed(1)}" y1="${pIn.y.toFixed(1)}" x2="${pOut.x.toFixed(1)}" y2="${pOut.y.toFixed(1)}" stroke="${major ? '#94a3b8' : '#cbd5e1'}" stroke-width="${major ? '2' : '1.2'}" />`
    );
  }

  let targetBands = '';
  if (typeof targetPos === 'number') {
    const outer = bandArcPath(DIAL_CX, DIAL_CY, DIAL_R, targetPos - 17, targetPos + 17);
    const mid = bandArcPath(DIAL_CX, DIAL_CY, DIAL_R, targetPos - 10, targetPos + 10);
    const bull = bandArcPath(DIAL_CX, DIAL_CY, DIAL_R, targetPos - 4, targetPos + 4);
    const tPt = posToXY(DIAL_CX, DIAL_CY, DIAL_R, targetPos);
    targetBands = `
      ${outer ? `<path d="${outer}" fill="none" stroke="#F7DC9C" stroke-width="28" stroke-linecap="butt" />` : ''}
      ${mid ? `<path d="${mid}" fill="none" stroke="#F0A23A" stroke-width="28" stroke-linecap="butt" />` : ''}
      ${bull ? `<path d="${bull}" fill="none" stroke="#E06356" stroke-width="28" stroke-linecap="butt" />` : ''}
      <circle cx="${tPt.x.toFixed(1)}" cy="${tPt.y.toFixed(1)}" r="5.5" fill="#F9F9FF" stroke="#E06356" stroke-width="2.5" />
    `;
  }

  let needleSvg = '';
  if (typeof needlePos === 'number') {
    const handlePt = posToXY(DIAL_CX, DIAL_CY, DIAL_R, needlePos);
    const polyPts = buildNeedlePolygonPoints(needlePos);
    needleSvg = `
      <g id="wl-needle-group" filter="url(#wl-drop-shadow)">
        <polygon id="wl-needle-poly" points="${polyPts}" fill="#5B5BD6" stroke="#F9F9FF" stroke-width="2.2" stroke-linejoin="round" />
        <circle cx="${DIAL_CX}" cy="${DIAL_CY}" r="12" fill="#3B3E78" stroke="#F9F9FF" stroke-width="2.5" />
        <circle cx="${DIAL_CX}" cy="${DIAL_CY}" r="4.5" fill="#ECEBFF" />
        <g id="wl-handle-group" transform="translate(${handlePt.x.toFixed(1)}, ${handlePt.y.toFixed(1)})">
          ${interactive ? '<circle r="19" fill="rgba(91, 91, 214, 0.2)" class="wl-handle-pulse" />' : ''}
          <circle r="12.5" fill="#F9F9FF" stroke="#5B5BD6" stroke-width="3.2" />
          <circle r="4.8" fill="#5B5BD6" />
        </g>
      </g>
    `;
  } else {
    needleSvg = `
      <circle cx="${DIAL_CX}" cy="${DIAL_CY}" r="9" fill="#4A5070" stroke="#F9F9FF" stroke-width="2" />
      <circle cx="${DIAL_CX}" cy="${DIAL_CY}" r="3.5" fill="#F9F9FF" />
    `;
  }

  const markerSvg = markers
    .map((m) => {
      const pt = posToXY(DIAL_CX, DIAL_CY, DIAL_R - 25, m.pos);
      const outerPt = posToXY(DIAL_CX, DIAL_CY, DIAL_R, m.pos);
      return `
        <line x1="${DIAL_CX}" y1="${DIAL_CY}" x2="${outerPt.x.toFixed(1)}" y2="${outerPt.y.toFixed(1)}" stroke="${m.isMe ? '#5B5BD6' : '#94a3b8'}" stroke-width="${m.isMe ? '2.6' : '1.6'}" stroke-dasharray="${m.isMe ? '' : '3 3'}" opacity="0.9" />
        <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="12.5" fill="${m.isMe ? '#5B5BD6' : '#F9F9FF'}" stroke="${m.isMe ? '#3B3E78' : '#C2C8E6'}" stroke-width="2" />
        <text x="${pt.x.toFixed(1)}" y="${(pt.y + 4).toFixed(1)}" text-anchor="middle" font-size="12">${m.avatar}</text>
      `;
    })
    .join('');

  return `
    <svg
      id="wl-dial-svg"
      class="wl-dial-svg ${interactive ? 'interactive' : ''}"
      viewBox="0 0 300 172"
      role="${interactive ? 'slider' : 'img'}"
      aria-label="心靈感應光譜轉盤"
      ${interactive ? `aria-valuemin="0" aria-valuemax="100" aria-valuenow="${needlePos ?? 50}"` : ''}
    >
      <defs>
        <filter id="wl-drop-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#0f172a" flood-opacity="0.22" />
        </filter>
      </defs>
      <path d="${baseArc}" fill="none" stroke="#E2E8F0" stroke-width="28" stroke-linecap="butt" />
      <path d="${innerRim}" fill="none" stroke="#F1F5F9" stroke-width="2" />
      ${ticks.join('')}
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

  // 階段 2：大家滑動指針猜目標位置（支援直接拖拉轉盤指針！）
  if (game.phase === 'wl_guess') {
    const guessedSet = new Set(game.guessedIds || []);
    const haveGuessed = guessedSet.has(state.userId);
    const initVal = typeof state.wlSliderVal === 'number' ? state.wlSliderVal : 50;
    const canDrag = !amPsychic && !haveGuessed;

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">心靈感應・第 ${game.round}/${game.totalRounds} 題</div>
          <h2 class="phase-title">${amPsychic ? '看大家怎麼解讀你的線索' : '直接拖拉指針猜出刻度'}</h2>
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
          interactive: canDrag,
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
                    <span>👆 可直接拖拉轉盤指針</span>
                    <strong id="wl-slider-readout" class="tabular">刻度 ${initVal}</strong>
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
    const dialSvg = document.getElementById('wl-dial-svg');
    const slider = document.getElementById('wl-range-input');
    const readout = document.getElementById('wl-slider-readout');
    const needlePoly = document.getElementById('wl-needle-poly');
    const handleGroup = document.getElementById('wl-handle-group');

    const applyNeedleValue = (rawVal) => {
      const val = Math.max(0, Math.min(100, Math.round(rawVal)));
      state.wlSliderVal = val;
      if (slider && Number(slider.value) !== val) slider.value = String(val);
      if (readout) readout.textContent = `刻度 ${val}`;
      if (dialSvg) dialSvg.setAttribute('aria-valuenow', String(val));
      needlePoly?.setAttribute('points', buildNeedlePolygonPoints(val));
      const pt = posToXY(DIAL_CX, DIAL_CY, DIAL_R, val);
      handleGroup?.setAttribute('transform', `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
    };

    slider?.addEventListener('input', (e) => {
      applyNeedleValue(Number(e.target.value));
    });

    if (canDrag && dialSvg) {
      let dragging = false;

      const updateFromPointer = (e) => {
        const rect = dialSvg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const svgX = ((e.clientX - rect.left) / rect.width) * 300;
        const svgY = ((e.clientY - rect.top) / rect.height) * 172;
        const dx = svgX - DIAL_CX;
        const dy = DIAL_CY - svgY;
        let angle;
        if (dy < 0) {
          angle = dx < 0 ? Math.PI : 0;
        } else {
          angle = Math.atan2(dy, dx);
        }
        const pos = (1 - angle / Math.PI) * 100;
        applyNeedleValue(pos);
      };

      dialSvg.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragging = true;
        dialSvg.classList.add('dragging');
        dialSvg.setPointerCapture?.(e.pointerId);
        updateFromPointer(e);
      });

      dialSvg.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        e.preventDefault();
        updateFromPointer(e);
      });

      const stopDrag = () => {
        if (!dragging) return;
        dragging = false;
        dialSvg.classList.remove('dragging');
      };
      dialSvg.addEventListener('pointerup', stopDrag);
      dialSvg.addEventListener('pointercancel', stopDrag);
    }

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
