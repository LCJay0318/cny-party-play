import { DRAW_COLORS } from '../games/draw_guess/words.js';

const CANVAS_W = 320;
const CANVAS_H = 220;

/**
 * 將筆畫陣列繪製到 2D Canvas（支援白底 + 平滑圓角線段）
 */
export function paintStrokesToCanvas(canvas, strokes = []) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const st of strokes) {
    const pts = st?.p;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    ctx.strokeStyle = DRAW_COLORS[st.c] || DRAW_COLORS[0];
    ctx.lineWidth = st.w || 4;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    if (pts.length === 2) {
      ctx.lineTo(pts[0] + 0.1, pts[1] + 0.1);
    } else {
      for (let i = 2; i < pts.length; i += 2) {
        ctx.lineTo(pts[i], pts[i + 1]);
      }
    }
    ctx.stroke();
  }
}

/**
 * 渲染《你畫我猜》畫面（作畫中支援局部 DOM 更新，避免打斷畫筆與輸入框）
 */
export function renderDrawGuessView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  showToast,
  onClaimHost,
  onPickWord,
  onSyncStrokes,
  onSubmitGuess,
  onForceReveal,
  onNextRound,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const drawer = pub.players?.[game.drawerId];
  const amDrawer = game.drawerId === state.userId;

  // 階段 1：畫師挑選題目
  if (game.phase === 'dg_pick') {
    const candidates = state.secret?.candidates || [];

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">你畫我猜・第 ${game.round}/${game.totalRounds} 輪</div>
          <h2 class="phase-title">${amDrawer ? '挑一個你想畫的題目' : `等待 ${escapeHtml(drawer?.name || '')} 選題`}</h2>
        </div>
        <span class="progress-pill">選詞中</span>
      </section>

      ${
        amDrawer
          ? `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">只有你看得到這 3 個候選題</h3>
                <span class="badge badge-red">別唸出來</span>
              </div>
              <div class="dg-pick-grid" id="dg-pick-grid">
                ${candidates
                  .map(
                    (c) => `
                  <button type="button" class="dg-pick-btn" data-dg-word="${escapeHtml(c.word)}">
                    <strong>${escapeHtml(c.word)}</strong>
                    <span>${escapeHtml(c.cat)}</span>
                  </button>`
                  )
                  .join('')}
              </div>
            </section>`
          : `<section class="jo-guesser-wait">
              <div class="speaker-avatar-lg">🎨</div>
              <h3>${escapeHtml(drawer?.avatar || '')} ${escapeHtml(drawer?.name || '畫師')} 正在挑題目</h3>
              <p>${drawer?.isBot ? 'AI 靈魂畫師正在挑一個超有趣的題目…' : '準備好你的鷹眼與手速，等等看畫搶答！'}</p>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('dg-pick-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dg-word]');
      if (!btn) return;
      onPickWord(btn.dataset.dgWord);
    });
    return;
  }

  // 階段 2：作畫與即時搶答
  if (game.phase === 'dg_draw') {
    const mountKey = `${game.matchId}_${game.round}_${amDrawer ? 'd' : 'g'}`;
    const solvedSet = new Set(game.solvedIds || []);
    const haveSolved = solvedSet.has(state.userId);
    const guessers = (game.guesserIds || []).map((id) => pub.players?.[id]).filter(Boolean);
    const existingMount = mainEl.querySelector(`[data-dg-mount="${mountKey}"]`);

    // 局部增量更新：避免打斷正在畫畫的手指或正在打字的輸入框
    if (existingMount) {
      const canvas = document.getElementById('dg-canvas');
      if (!amDrawer) {
        paintStrokesToCanvas(canvas, game.strokes || []);
      }
      const progEl = document.getElementById('dg-solved-pill');
      if (progEl) progEl.textContent = `${solvedSet.size}/${guessers.length} 答對`;

      const feedEl = document.getElementById('dg-guess-feed');
      if (feedEl) {
        const feed = game.guessFeed || [];
        feedEl.innerHTML =
          feed.length === 0
            ? '<div class="helper-note" style="text-align:center;padding:6px 0;">還沒有人猜詞，搶頭香得分最高！</div>'
            : feed
                .slice()
                .reverse()
                .map(
                  (f) => `
                <div class="clue-item ${f.isCorrect ? 'dg-correct-item' : ''}">
                  <strong>${escapeHtml(f.avatar)} ${escapeHtml(f.name)}：</strong>${escapeHtml(f.text)}
                </div>`
                )
                .join('');
      }

      const formBox = document.getElementById('dg-guess-box');
      if (formBox && haveSolved && !formBox.dataset.solved) {
        formBox.dataset.solved = '1';
        formBox.innerHTML = `
          <div style="text-align:center;padding:4px 0;">
            <strong style="color:var(--teal-ink);font-size:15px;">🎉 你答對了！（+${game.solvedPts?.[state.userId] || 0} 分）</strong>
            <p class="helper-note" style="margin-top:2px;">先別劇透，看其他人猜不猜得出來～</p>
          </div>
        `;
      }
      return;
    }

    // 初次掛載本輪作畫介面
    if (!state.dgLocal || state.dgLocal.mountKey !== mountKey) {
      state.dgLocal = {
        mountKey,
        colorIdx: 0,
        brushSize: 4,
        strokes: Array.isArray(game.strokes) ? [...game.strokes] : [],
        drawing: false,
      };
    }

    const secretWord = state.secret?.chosenWord || '';

    mainEl.innerHTML = `
      <div data-dg-mount="${mountKey}" style="display:flex;flex-direction:column;gap:10px;">
        ${renderHostOfflineBanner()}

        <section class="phase-banner">
          <div>
            <div class="phase-label">你畫我猜・第 ${game.round}/${game.totalRounds} 輪</div>
            <h2 class="phase-title">
              ${
                amDrawer
                  ? `請畫出：${escapeHtml(secretWord || '…')}`
                  : `提示：${game.wordLength || '?'} 個字（${escapeHtml(game.wordCategory || '猜猜看')}）`
              }
            </h2>
          </div>
          <span class="progress-pill tabular" id="dg-timer-pill">--s</span>
        </section>

        <section class="card dg-canvas-card">
          <div class="card-title-row" style="margin-bottom:6px;">
            <span class="helper-note">畫師：${escapeHtml(drawer?.avatar || '')} ${escapeHtml(drawer?.name || '')}</span>
            <span class="badge badge-jade" id="dg-solved-pill">${solvedSet.size}/${guessers.length} 答對</span>
          </div>
          <canvas
            id="dg-canvas"
            class="dg-canvas ${amDrawer ? 'can-draw' : ''}"
            width="${CANVAS_W}"
            height="${CANVAS_H}"
          ></canvas>

          ${
            amDrawer
              ? `<div class="dg-toolbar">
                  <div class="dg-palette" id="dg-palette">
                    ${DRAW_COLORS.map(
                      (hex, idx) => `
                      <button
                        type="button"
                        class="dg-swatch ${idx === state.dgLocal.colorIdx ? 'active' : ''} ${idx === 5 ? 'eraser' : ''}"
                        data-color-idx="${idx}"
                        style="background:${hex};"
                        title="${idx === 5 ? '橡皮擦' : '畫筆顏色'}"
                        aria-label="${idx === 5 ? '橡皮擦' : '畫筆顏色'}"
                      >${idx === 5 ? '🧼' : ''}</button>`
                    ).join('')}
                  </div>
                  <div class="dg-tools-right">
                    <button type="button" class="btn btn-sm btn-secondary" id="dg-size-btn">粗細</button>
                    <button type="button" class="btn btn-sm btn-secondary" id="dg-undo-btn">復原</button>
                    <button type="button" class="btn btn-sm btn-secondary" id="dg-clear-btn">清空</button>
                  </div>
                </div>`
              : ''
          }
        </section>

        ${
          !amDrawer
            ? `<section class="card" id="dg-guess-box" ${haveSolved ? 'data-solved="1"' : ''}>
                ${
                  haveSolved
                    ? `<div style="text-align:center;padding:4px 0;">
                        <strong style="color:var(--teal-ink);font-size:15px;">🎉 你答對了！（+${game.solvedPts?.[state.userId] || 0} 分）</strong>
                        <p class="helper-note" style="margin-top:2px;">先別劇透，看其他人猜不猜得出來～</p>
                      </div>`
                    : `<div class="btn-row">
                        <input
                          id="dg-guess-input"
                          class="input"
                          type="text"
                          maxlength="16"
                          placeholder="輸入你猜的答案…"
                          autocomplete="off"
                          style="flex:2;"
                        />
                        <button type="button" class="btn btn-accent" id="dg-guess-btn" style="flex:1;">搶答</button>
                      </div>`
                }
              </section>`
            : ''
        }

        <section class="card">
          <div class="card-title-row">
            <h3 class="card-title">即時搶答區</h3>
            ${
              isHost()
                ? `<button type="button" class="btn btn-sm btn-secondary" id="dg-force-end-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">提前揭曉</button>`
                : ''
            }
          </div>
          <div class="clue-feed" id="dg-guess-feed">
            ${
              (game.guessFeed || []).length === 0
                ? '<div class="helper-note" style="text-align:center;padding:6px 0;">還沒有人猜詞，搶頭香得分最高！</div>'
                : (game.guessFeed || [])
                    .slice()
                    .reverse()
                    .map(
                      (f) => `
                    <div class="clue-item ${f.isCorrect ? 'dg-correct-item' : ''}">
                      <strong>${escapeHtml(f.avatar)} ${escapeHtml(f.name)}：</strong>${escapeHtml(f.text)}
                    </div>`
                    )
                    .join('')
            }
          </div>
        </section>
      </div>
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('dg-force-end-btn')?.addEventListener('click', onForceReveal);

    const canvas = document.getElementById('dg-canvas');
    paintStrokesToCanvas(canvas, amDrawer ? state.dgLocal.strokes : game.strokes || []);

    if (amDrawer && canvas) {
      let currentStroke = null;
      let syncThrottle = 0;

      const getCoords = (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = Math.round(((e.clientX - rect.left) / rect.width) * CANVAS_W);
        const y = Math.round(((e.clientY - rect.top) / rect.height) * CANVAS_H);
        return [Math.max(0, Math.min(CANVAS_W, x)), Math.max(0, Math.min(CANVAS_H, y))];
      };

      const flushStrokes = () => {
        // 限制最多保留 65 筆，維持 Firebase 極小體積
        if (state.dgLocal.strokes.length > 65) {
          state.dgLocal.strokes = state.dgLocal.strokes.slice(-65);
        }
        onSyncStrokes([...state.dgLocal.strokes]);
      };

      canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
        const [x, y] = getCoords(e);
        const w = state.dgLocal.colorIdx === 5 ? 14 : state.dgLocal.brushSize;
        currentStroke = { c: state.dgLocal.colorIdx, w, p: [x, y] };
        state.dgLocal.strokes.push(currentStroke);
        state.dgLocal.drawing = true;
        paintStrokesToCanvas(canvas, state.dgLocal.strokes);
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!state.dgLocal.drawing || !currentStroke) return;
        e.preventDefault();
        const [x, y] = getCoords(e);
        const p = currentStroke.p;
        const lx = p[p.length - 2];
        const ly = p[p.length - 1];
        if ((x - lx) * (x - lx) + (y - ly) * (y - ly) < 16) return;
        p.push(x, y);
        paintStrokesToCanvas(canvas, state.dgLocal.strokes);
        const now = Date.now();
        if (now - syncThrottle > 450) {
          syncThrottle = now;
          flushStrokes();
        }
      });

      const endDraw = () => {
        if (!state.dgLocal.drawing) return;
        state.dgLocal.drawing = false;
        currentStroke = null;
        flushStrokes();
      };
      canvas.addEventListener('pointerup', endDraw);
      canvas.addEventListener('pointercancel', endDraw);

      document.getElementById('dg-palette')?.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-color-idx]');
        if (!sw) return;
        state.dgLocal.colorIdx = Number(sw.dataset.colorIdx);
        document.querySelectorAll('#dg-palette .dg-swatch').forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.colorIdx) === state.dgLocal.colorIdx);
        });
      });

      const sizes = [3, 6, 10];
      document.getElementById('dg-size-btn')?.addEventListener('click', () => {
        const nextIdx = (sizes.indexOf(state.dgLocal.brushSize) + 1) % sizes.length;
        state.dgLocal.brushSize = sizes[nextIdx];
        showToast(`畫筆粗細：${['細', '中', '粗'][nextIdx]}`);
      });

      document.getElementById('dg-undo-btn')?.addEventListener('click', () => {
        if (state.dgLocal.strokes.length === 0) return;
        state.dgLocal.strokes.pop();
        paintStrokesToCanvas(canvas, state.dgLocal.strokes);
        flushStrokes();
      });

      document.getElementById('dg-clear-btn')?.addEventListener('click', () => {
        state.dgLocal.strokes = [];
        paintStrokesToCanvas(canvas, state.dgLocal.strokes);
        flushStrokes();
      });
    }

    if (!amDrawer && !haveSolved) {
      const submitGuess = () => {
        const input = document.getElementById('dg-guess-input');
        const val = (input?.value || '').trim();
        if (!val) return;
        input.value = '';
        onSubmitGuess(val);
      };
      document.getElementById('dg-guess-btn')?.addEventListener('click', submitGuess);
      document.getElementById('dg-guess-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitGuess();
      });
    }
    return;
  }

  // 階段 3：本輪畫作與答案揭曉
  if (game.phase === 'dg_reveal') {
    const rev = game.reveal || {};
    const solvedIds = rev.solvedIds || [];
    const players = Object.values(pub.players || {}).sort((a, b) => (game.scores?.[b.id] || 0) - (game.scores?.[a.id] || 0));

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner ${solvedIds.length > 0 ? 'civilians' : ''}">
        <h2>謎底：「${escapeHtml(rev.secretWord || '')}」</h2>
        <p>共有 ${solvedIds.length} 人猜對 · 畫師 ${escapeHtml(drawer?.name || '')} 獲得 +${rev.drawerPts || 0} 分</p>
      </section>

      <section class="card dg-canvas-card">
        <div class="card-title-row" style="margin-bottom:6px;">
          <h3 class="card-title">本輪大作鑑賞</h3>
          <span class="badge badge-muted">${escapeHtml(rev.wordCategory || '')}</span>
        </div>
        <canvas id="dg-reveal-canvas" class="dg-canvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">累計積分</h3>
          <span class="badge badge-muted">第 ${game.round}/${game.totalRounds} 輪</span>
        </div>
        <div class="player-grid-compact">
          ${players
            .map((p) => {
              const d = rev.roundDeltas?.[p.id] || 0;
              return `
              <div class="player-chip-card ${p.id === state.userId ? 'me' : ''}">
                <div class="player-avatar-sm">${escapeHtml(p.avatar)}</div>
                <div class="player-chip-main">
                  <div class="player-chip-name">${escapeHtml(p.name)}</div>
                  <div class="player-chip-sub tabular">${game.scores?.[p.id] || 0} 分${d > 0 ? ` (+${d})` : ''}</div>
                </div>
              </div>`;
            })
            .join('')}
        </div>
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="dg-next-round-btn">
              ${game.round >= game.totalRounds ? '查看靈魂畫師總結與紅包榜' : `換下一位畫師（${game.round + 1}/${game.totalRounds}）→`}
            </button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">等待房主進入${game.round >= game.totalRounds ? '最終結算' : '下一輪'}…</strong>
            </section>`
      }
    `;

    paintStrokesToCanvas(document.getElementById('dg-reveal-canvas'), game.strokes || []);
    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('dg-next-round-btn')?.addEventListener('click', onNextRound);
  }
}
