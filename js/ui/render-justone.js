import { getOrderedPlayers } from '../games/undercover/engine.js';
import { validateClueWord } from '../games/just_one/engine.js';

/**
 * 渲染《語破天機》各階段畫面（秘密寫提示 → 撞詞消除 → 猜題 → 本題揭曉）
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
  const players = getOrderedPlayers(pub);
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
          <div class="phase-label">✍️ 語破天機・第 ${game.round} / ${game.totalRounds} 題</div>
          <h2 class="phase-title">${amGuesser ? '本題由你來猜！' : '秘密寫一個提示詞'}</h2>
        </div>
        <span class="progress-pill">${submittedSet.size} / ${givers.length} 已送出</span>
      </section>

      ${
        amGuesser
          ? `<section class="jo-guesser-wait">
              <div class="speaker-avatar-lg">${escapeHtml(guesser?.avatar || '🧧')}</div>
              <h3>你是本輪猜題者！</h3>
              <p>其他人正在偷看謎底並各自寫提示詞，等系統把「撞詞」通通消掉後，倖存的提示就會出現在你的手機上！</p>
            </section>`
          : `<section class="jo-secret-banner">
              <span class="jo-secret-kicker">本題謎底（只有提示者看得到，別唸出來！）</span>
              <div class="jo-secret-word">${escapeHtml(secretWord || '載入謎底中…')}</div>
              <p class="helper-note">幫 <strong>${escapeHtml(guesser?.avatar || '')} ${escapeHtml(guesser?.name || '猜題者')}</strong> 寫一個獨特的提示詞，小心別跟別人寫一樣而被消掉！</p>
            </section>

            ${
              haveSubmitted
                ? `<section class="card card-gold" style="text-align:center;">
                    <strong style="font-size:17px;">✓ 提示詞已送出！</strong>
                    <p class="helper-note" style="margin-top:6px;">等待其他隊友寫完，馬上比對有沒有人撞詞…</p>
                  </section>`
                : `<section class="card">
                    <div class="field">
                      <label class="field-label" for="jo-clue-input">輸入你的提示詞（1～8 字，不能包含謎底字）</label>
                      <input
                        id="jo-clue-input"
                        class="input"
                        type="text"
                        maxlength="8"
                        placeholder="寫個既好懂又不會跟別人撞的詞！"
                        autocomplete="off"
                      />
                    </div>
                    <button type="button" class="btn btn-primary btn-full" id="jo-submit-clue-btn">
                      ✍️ 秘密送出提示詞
                    </button>
                  </section>`
            }`
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">提示者進度</h3>
          <span class="badge badge-gold">目前累計答對 ${game.teamCorrect || 0} 題</span>
        </div>
        <div class="turn-chips">
          ${givers
            .map(
              (p) => `
            <span class="turn-chip ${submittedSet.has(p.id) ? 'done' : ''}">
              ${escapeHtml(p.avatar)} ${escapeHtml(p.name)} ${submittedSet.has(p.id) ? '已寫好 ✓' : '想詞中…'}
            </span>`
            )
            .join('')}
        </div>
        ${
          isHost() && !amGuesser
            ? `<div style="margin-top:12px;">
                <button type="button" class="btn btn-sm btn-secondary btn-full" id="jo-force-collect-btn">不等了，直接進入撞詞檢查</button>
              </div>`
            : ''
        }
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

  // 階段 2：提示者撞詞檢查（猜題者仍看不到內容）
  if (game.phase === 'jo_review') {
    const clues = game.clues || [];
    const survivingCount = clues.filter((c) => !c.eliminated).length;
    const dupCount = clues.filter((c) => c.eliminated).length;

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">✍️ 語破天機・撞詞大檢查</div>
          <h2 class="phase-title">${amGuesser ? '隊友正在比對撞詞中…' : `謎底：${escapeHtml(secretWord)}`}</h2>
        </div>
        <span class="progress-pill">倖存 ${survivingCount} 個提示</span>
      </section>

      ${
        amGuesser
          ? `<section class="jo-guesser-wait">
              <div class="speaker-avatar-lg">🫣</div>
              <h3>先別偷看別人螢幕喔！</h3>
              <p>提示者正在確認有沒有重複或太相似的提示詞，馬上就會把有效提示亮給你看！</p>
            </section>`
          : `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">點選卡片可手動消除「同義／太像」的詞</h3>
                ${dupCount > 0 ? `<span class="badge badge-red">已撞掉 ${dupCount} 個</span>` : `<span class="badge badge-jade">全部沒撞詞！</span>`}
              </div>
              <div class="clue-tile-grid" id="jo-review-grid">
                ${clues
                  .map(
                    (c, idx) => `
                  <button
                    type="button"
                    class="clue-tile ${c.eliminated ? 'eliminated' : ''}"
                    data-clue-idx="${idx}"
                  >
                    <span class="clue-tile-author">${escapeHtml(c.avatar)} ${escapeHtml(c.name)}</span>
                    <strong class="clue-tile-word">${escapeHtml(c.text)}</strong>
                    <span class="clue-tile-status">${c.eliminated ? (c.autoDup ? '💥 自動撞詞消除' : '❌ 已手動消除') : '✓ 有效提示'}</span>
                  </button>`
                  )
                  .join('')}
              </div>
              <div style="margin-top:14px;">
                <button type="button" class="btn btn-primary btn-full" id="jo-approve-review-btn">
                  ✨ 確認無誤，亮出 ${survivingCount} 個提示給 ${escapeHtml(guesser?.name || '猜題者')}！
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

  // 階段 3：猜題時刻！
  if (game.phase === 'jo_guess') {
    const clues = game.clues || [];
    const surviving = clues.filter((c) => !c.eliminated);

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="phase-banner">
        <div>
          <div class="phase-label">✍️ 語破天機・第 ${game.round} / ${game.totalRounds} 題</div>
          <h2 class="phase-title">${amGuesser ? '根據提示猜出謎底！' : `等待 ${escapeHtml(guesser?.name || '')} 猜題`}</h2>
        </div>
        <span class="progress-pill">倖存 ${surviving.length} 詞</span>
      </section>

      ${
        !amGuesser
          ? `<section class="jo-secret-banner compact">
              <span class="jo-secret-kicker">本題謎底（噓！別說漏嘴）</span>
              <div class="jo-secret-word">${escapeHtml(secretWord)}</div>
            </section>`
          : ''
      }

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">亮給猜題者的提示板</h3>
          <span class="badge badge-muted">共 ${clues.length} 位出提示</span>
        </div>
        ${
          surviving.length === 0
            ? `<div class="alert-banner error"><span>😱 慘了！所有人的提示全部撞詞消光光！猜題者只能靠第六感盲猜或跳過！</span></div>`
            : ''
        }
        <div class="clue-tile-grid" style="margin-top:8px;">
          ${clues
            .map(
              (c) => `
            <div class="clue-tile static ${c.eliminated ? 'eliminated' : ''}">
              <span class="clue-tile-author">${escapeHtml(c.avatar)} ${escapeHtml(c.name)}</span>
              <strong class="clue-tile-word">${c.eliminated ? '💥 已消除' : escapeHtml(c.text)}</strong>
              <span class="clue-tile-status">${c.eliminated ? '撞詞陣亡' : '線索'}</span>
            </div>`
            )
            .join('')}
        </div>
      </section>

      ${
        amGuesser
          ? `<section class="card">
              <div class="field">
                <label class="field-label" for="jo-guess-input">輸入你的答案（也可以直接口頭講，讓隊友按判定）</label>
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
                <button type="button" class="btn btn-secondary" id="jo-skip-btn">⏭️ 跳過這題</button>
                <button type="button" class="btn btn-primary" id="jo-submit-guess-btn">🎯 送出答案</button>
              </div>
            </section>`
          : `<section class="card">
              <div class="card-title-row">
                <h3 class="card-title">現場口頭猜題判定</h3>
              </div>
              <p class="helper-note" style="margin-bottom:10px;">
                ${
                  guesser?.isBot
                    ? '試玩機器人正在根據線索苦思答案中…'
                    : `如果 ${escapeHtml(guesser?.name || '猜題者')} 直接口頭唸出答案，或輸入了同義詞，提示者可直接幫忙判定：`
                }
              </p>
              <div class="btn-row">
                <button type="button" class="btn btn-jade" id="jo-judge-correct-btn">🎉 猜對了！</button>
                <button type="button" class="btn btn-secondary" id="jo-judge-wrong-btn">😅 猜錯了</button>
              </div>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    const submitGuess = () => {
      const val = (document.getElementById('jo-guess-input')?.value || '').trim();
      if (!val) {
        showToast('請輸入答案，或點「跳過這題」');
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

  // 階段 4：本題揭曉（公開所有撞詞真相！）
  if (game.phase === 'jo_round_end') {
    const outcome = game.roundOutcome;
    const clues = game.clues || [];
    const isCorrect = outcome === 'correct';
    const isSkip = outcome === 'skip';

    mainEl.innerHTML = `
      ${renderHostOfflineBanner()}

      <section class="outcome-banner ${isCorrect ? 'civilians' : ''}">
        <h2>${isCorrect ? '🎉 太神啦！猜對了！' : isSkip ? '⏭️ 本題選擇跳過' : '😂 差一點點！猜錯啦'}</h2>
        <p>
          本題謎底：<strong>${escapeHtml(game.revealedWord || '')}</strong>
          ${game.guesserAnswer ? `（${escapeHtml(guesser?.name || '猜題者')} 猜：${escapeHtml(game.guesserAnswer)}）` : ''}
        </p>
      </section>

      <section class="card">
        <div class="card-title-row">
          <h3 class="card-title">本題全部提示大公開（含撞詞笑料）</h3>
          <span class="badge badge-gold">團隊答對 ${game.teamCorrect || 0} / ${game.round}</span>
        </div>
        <div class="clue-tile-grid">
          ${clues
            .map(
              (c) => `
            <div class="clue-tile static ${c.eliminated ? 'eliminated' : ''}">
              <span class="clue-tile-author">${escapeHtml(c.avatar)} ${escapeHtml(c.name)}</span>
              <strong class="clue-tile-word">${escapeHtml(c.text)}</strong>
              <span class="clue-tile-status">${c.eliminated ? '💥 撞詞消除' : '✓ 有效提示'}</span>
            </div>`
            )
            .join('')}
        </div>
      </section>

      ${
        isHost()
          ? `<button type="button" class="btn btn-primary btn-full" id="jo-next-round-btn">
              ${game.round >= game.totalRounds ? '🏆 查看團隊默契稱號與紅包榜' : `✍️ 下一題（第 ${game.round + 1} / ${game.totalRounds} 題）→`}
            </button>`
          : `<section class="card card-gold" style="text-align:center;">
              <strong>等待房主進入${game.round >= game.totalRounds ? '最終結算' : '下一題'}…</strong>
            </section>`
      }
    `;

    document.getElementById('claim-host-btn')?.addEventListener('click', onClaimHost);
    document.getElementById('jo-next-round-btn')?.addEventListener('click', onNextRound);
  }
}
