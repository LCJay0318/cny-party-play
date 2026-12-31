import { validateClueWord } from '../games/just_one/engine.js';

/**
 * 渲染《語破天機》極簡一屏版畫面
 */
export function renderJustOneView({
  mainEl,
  state,
  isHost,
  escapeHtml,
  renderHostOfflineBanner,
  showToast,
  onClaimHost,
  onSubmitClue,
  onToggleEliminateClue,
  onConfirmReview,
  onSubmitGuess,
  onJudgeGuess,
  onSkipRound,
  onForceRevealClues,
  onNextRound,
}) {
  const pub = state.publicState;
  const game = pub.game;
  const guesser = pub.players?.[game.guesserId];
  const amGuesser = game.guesserId === state.userId;
  const givers = (game.clueGiverIds || []).map((id) => pub.players?.[id]).filter(Boolean);
  const submittedSet = new Set(game.submittedClueIds || []);
  const haveSubmitted = submittedSet.has(state.userId);
  const secretWord = state.secret?.secretWord || '';

  // 階段 1：秘密寫提示詞
  if (game.phase === 'jo_clue') {
    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">語破天機・第 ${game.round}/${game.totalRounds} 題</div>
          <h2 class="phase-title">${amGuesser ? '本題由你猜詞' : '寫一個獨特提示詞'}</h2>
        </div>
        <span class="progress-pill">${submittedSet.size}/${givers.length} 已送</span>
      </section>

      ${
        amGuesser
          ? `<section class="jo-guesser-wait">
              <div class="speaker-avatar-lg">${escapeHtml(guesser?.avatar || '🧧')}</div>
              <h3>你是本輪猜題者</h3>
              <p>隊友正在偷看謎底寫提示，撞詞消掉後會自動亮給你看。</p>
            </section>`
          : `<section class="jo-secret-banner">
              <span class="jo-secret-kicker">本題謎底（別唸出來）</span>
              <div class="jo-secret-word">${escapeHtml(secretWord || '載入中…')}</div>
              <p class="helper-note">幫 <strong>${escapeHtml(guesser?.avatar || '')} ${escapeHtml(guesser?.name || '猜題者')}</strong> 想一個不撞詞的提示</p>
            </section>

            ${
              haveSubmitted
                ? `<section class="card card-subtle" style="text-align:center;">
                    <strong style="font-size:14.5px;">✓ 提示詞已送出</strong>
                    <p class="helper-note" style="margin-top:2px;">等待其他隊友完成後自動比對撞詞</p>
                  </section>`
                : `<section class="card">
                    <div class="field">
                      <label class="field-label" for="jo-clue-input">提示詞（1～8 字，不可含謎底字）</label>
                      <input
                        id="jo-clue-input"
                        class="input"
                        type="text"
                        maxlength="8"
                        placeholder="輸入一個好懂又不重複的詞"
                        autocomplete="off"
                      />
                    </div>
                    <button type="button" class="btn btn-primary btn-full" id="jo-submit-clue-btn">
                      秘密送出提示
                    </button>
                  </section>`
            }`
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">提示進度（答對 ${game.teamCorrect || 0} 題）</h3>
          ${
            isHost() && !amGuesser
              ? `<button type="button" class="btn btn-sm btn-secondary" id="jo-force-collect-btn" style="min-height:28px;padding:0 9px;font-size:11.5px;">直接檢查</button>`
              : ''
          }
        </div>
        <div class="turn-chips">
          ${givers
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
      const val = document.getElementById('jo-clue-input')?.value || '';
      const err = validateClueWord(val, secretWord);
      if (err) {
        showToast(err);
        return;
      }
      onSubmitClue(val.trim());
    };
    document.getElementById('jo-submit-clue-btn')?.addEventListener('click', submitHandler);
    document.getElementById('jo-clue-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitHandler();
    });
    document.getElementById('jo-force-collect-btn')?.addEventListener('click', onForceRevealClues);
    return;
  }

  // 階段 2：提示者撞詞檢查
  if (game.phase === 'jo_review') {
    const clues = game.clues || [];
    const survivingCount = clues.filter((c) => !c.eliminated).length;
    const dupCount = clues.filter((c) => c.eliminated).length;

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">語破天機・撞詞檢查</div>
          <h2 class="phase-title">${amGuesser ? '隊友正在比對撞詞…' : `謎底：${escapeHtml(secretWord)}`}</h2>
        </div>
        <span class="progress-pill">倖存 ${survivingCount} 詞</span>
      </section>

      ${
        amGuesser
          ? `<section class="jo-guesser-wait">
              <div class="speaker-avatar-lg">🫣</div>
              <h3>先別偷看螢幕喔</h3>
              <p>隊友正在消除重複或太像的提示詞，馬上就會亮出來。</p>
            </section>`
          : `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">點選可手動消除同義詞</h3>
                ${dupCount > 0 ? `<span class="badge badge-red">已消 ${dupCount} 詞</span>` : `<span class="badge badge-jade">全部過關</span>`}
              </div>
              <div class="clue-tile-grid" id="jo-review-grid">
                ${clues
                  .map(
                    (c, idx) => `
                  <button
                    type="button"
                    class="clue-tile ${c.eliminated ? 'eliminated' : ''}"
                    style="--tile-idx:${idx}"
                    data-clue-idx="${idx}"
                  >
                    <span class="clue-tile-author">${escapeHtml(c.avatar)} ${escapeHtml(c.name)}</span>
                    <strong class="clue-tile-word">${escapeHtml(c.text)}</strong>
                    <span class="clue-tile-status">${c.eliminated ? (c.autoDup ? '撞詞消除' : '手動消除') : '有效 ✓'}</span>
                  </button>`
                  )
                  .join('')}
              </div>
              <div style="margin-top:12px;">
                <button type="button" class="btn btn-accent btn-full" id="jo-approve-review-btn">
                  亮出 ${survivingCount} 個提示給 ${escapeHtml(guesser?.name || '猜題者')}
                </button>
              </div>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('jo-review-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-clue-idx]');
      if (!btn) return;
      onToggleEliminateClue(Number(btn.dataset.clueIdx));
    });
    document.getElementById('jo-approve-review-btn')?.addEventListener('click', onConfirmReview);
    return;
  }

  // 階段 3：猜題時刻
  if (game.phase === 'jo_guess') {
    const clues = game.clues || [];
    const surviving = clues.filter((c) => !c.eliminated);

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">語破天機・第 ${game.round}/${game.totalRounds} 題</div>
          <h2 class="phase-title">${amGuesser ? '猜猜看謎底是什麼？' : `等 ${escapeHtml(guesser?.name || '')} 作答`}</h2>
        </div>
        <span class="progress-pill">倖存 ${surviving.length} 詞</span>
      </section>

      ${
        !amGuesser
          ? `<section class="jo-secret-banner compact">
              <span class="jo-secret-kicker">本題謎底</span>
              <div class="jo-secret-word">${escapeHtml(secretWord)}</div>
            </section>`
          : ''
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">提示板</h3>
          <span class="badge badge-muted">共 ${clues.length} 位出詞</span>
        </div>
        ${
          surviving.length === 0
            ? `<div class="alert-banner error" style="margin-bottom:8px;"><span>全部撞詞消光光！只能憑直覺盲猜或跳過。</span></div>`
            : ''
        }
        <div class="clue-tile-grid">
          ${clues
            .map(
              (c, idx) => `
            <div class="clue-tile static ${c.eliminated ? 'eliminated' : ''}" style="--tile-idx:${idx}">
              <span class="clue-tile-author">${escapeHtml(c.avatar)} ${escapeHtml(c.name)}</span>
              <strong class="clue-tile-word">${c.eliminated ? '已消除' : escapeHtml(c.text)}</strong>
              <span class="clue-tile-status">${c.eliminated ? '撞詞' : '線索'}</span>
            </div>`
            )
            .join('')}
        </div>
      </section>

      ${
        amGuesser
          ? `<section class="card">
              <div class="field">
                <label class="field-label" for="jo-guess-input">輸入答案（或直接口頭喊）</label>
                <input
                  id="jo-guess-input"
                  class="input"
                  type="text"
                  maxlength="20"
                  placeholder="輸入你猜的詞…"
                  autocomplete="off"
                />
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-secondary" id="jo-skip-btn">跳過</button>
                <button type="button" class="btn btn-accent" id="jo-submit-guess-btn">送出答案</button>
              </div>
            </section>`
          : `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">口頭判定</h3>
              </div>
              <p class="helper-note" style="margin-bottom:8px;">
                ${guesser?.isBot ? '試玩機器人思考中…' : `若 ${escapeHtml(guesser?.name || '猜題者')} 已口頭答題，請直接點選：`}
              </p>
              <div class="btn-row">
                <button type="button" class="btn btn-jade" id="jo-judge-correct-btn">猜對了 ✓</button>
                <button type="button" class="btn btn-secondary" id="jo-judge-wrong-btn">猜錯了</button>
              </div>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    const submitGuess = () => {
      const val = (document.getElementById('jo-guess-input')?.value || '').trim();
      if (!val) {
        showToast('請輸入答案，或點「跳過」');
        return;
      }
      onSubmitGuess(val);
    };
    document.getElementById('jo-submit-guess-btn')?.addEventListener('click', submitGuess);
    document.getElementById('jo-guess-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitGuess();
    });
    document.getElementById('jo-skip-btn')?.addEventListener('click', onSkipRound);
    document.getElementById('jo-judge-correct-btn')?.addEventListener('click', () => onJudgeGuess('correct'));
    document.getElementById('jo-judge-wrong-btn')?.addEventListener('click', () => onJudgeGuess('wrong'));
    return;
  }

  // 階段 4：本題揭曉
  if (game.phase === 'jo_round_end') {
    const outcome = game.roundOutcome;
    const clues = game.clues || [];
    const isCorrect = outcome === 'correct';
    const isSkip = outcome === 'skip';

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner ${isCorrect ? 'civilians' : isSkip ? '' : 'bust'}">
        <h2>${isCorrect ? '猜對了！' : isSkip ? '本題跳過' : '差一點點！'}</h2>
        <p>
          謎底：<strong>${escapeHtml(game.revealedWord || '')}</strong>
          ${game.guesserAnswer ? ` · 猜：${escapeHtml(game.guesserAnswer)}` : ''}
        </p>
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">全部提示揭曉</h3>
          <span class="badge badge-jade">答對 ${game.teamCorrect || 0}/${game.round}</span>
        </div>
        <div class="clue-tile-grid">
          ${clues
            .map(
              (c, idx) => `
            <div class="clue-tile static ${c.eliminated ? 'eliminated' : ''}" style="--tile-idx:${idx}">
              <span class="clue-tile-author">${escapeHtml(c.avatar)} ${escapeHtml(c.name)}</span>
              <strong class="clue-tile-word">${escapeHtml(c.text)}</strong>
              <span class="clue-tile-status">${c.eliminated ? '撞詞消除' : '有效 ✓'}</span>
            </div>`
            )
            .join('')}
        </div>
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-accent btn-full" id="jo-next-round-btn">
              ${game.round >= game.totalRounds ? '查看團隊成績與紅包榜' : `下一題（${game.round + 1}/${game.totalRounds}）→`}
            </button>`
          : `<section class="card card-subtle" style="text-align:center;">
              <strong style="font-size:13.5px;">等待房主進入${game.round >= game.totalRounds ? '最終結算' : '下一題'}…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('jo-next-round-btn')?.addEventListener('click', onNextRound);
  }
}
