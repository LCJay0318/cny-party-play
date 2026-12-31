/**
 * 共用：將當輪開票 tally 整理成可持久儲存於 Firebase 的精簡紀錄物件
 */
export function buildVoteHistoryEntry({ label, outcome, tally, skipVoters = [], playersMap = {} }) {
  const formatPlayer = (uid) => {
    const p = playersMap?.[uid];
    return p ? `${p.avatar || ''}${p.name || '玩家'}` : '玩家';
  };

  const votes = Object.entries(tally || {})
    .sort((a, b) => (b[1]?.length || 0) - (a[1]?.length || 0))
    .map(([targetId, voterIds]) => {
      const list = Array.isArray(voterIds) ? voterIds : [];
      return {
        targetName: formatPlayer(targetId),
        count: list.length,
        voters: list.map(formatPlayer),
      };
    });

  const skips = Array.isArray(skipVoters) ? skipVoters.map(formatPlayer) : [];

  return {
    label,
    outcome,
    votes,
    skipVoters: skips,
  };
}

/**
 * 共用：渲染「歷輪投票紀錄」卡片（最新輪在最上方，完整顯示誰投給誰）
 */
export function renderVoteHistoryCard(voteHistory, escapeHtml, { title = '🗳️ 歷輪投票紀錄', defaultOpen = true } = {}) {
  const list = Array.isArray(voteHistory) ? voteHistory : [];
  if (list.length === 0) return '';

  return `
    <details class="card vote-history-card" ${defaultOpen ? 'open' : ''}>
      <summary class="vh-summary">
        <span class="card-title">${title}</span>
        <span class="badge badge-muted">共 ${list.length} 輪</span>
      </summary>
      <div class="vh-list">
        ${list
          .slice()
          .reverse()
          .map((round) => {
            const votes = Array.isArray(round.votes) ? round.votes : [];
            const skips = Array.isArray(round.skipVoters) ? round.skipVoters : [];
            return `
            <div class="vh-round">
              <div class="vh-round-head">
                <span class="vh-round-label">${escapeHtml(round.label || '投票')}</span>
                <span class="vh-round-outcome">${escapeHtml(round.outcome || '')}</span>
              </div>
              <div class="vh-lines">
                ${
                  votes.length > 0
                    ? votes
                        .map((v) => {
                          const voterNames = Array.isArray(v.voters) ? v.voters.join('、') : '';
                          return `
                          <div class="vh-line">
                            <span class="vh-target">${escapeHtml(v.targetName)} <small class="tabular">(${v.count}票)</small></span>
                            <span class="vh-arrow">←</span>
                            <span class="vh-voters">${escapeHtml(voterNames)}</span>
                          </div>`;
                        })
                        .join('')
                    : '<div class="vh-line muted">無人得票</div>'
                }
                ${
                  skips.length > 0
                    ? `<div class="vh-line skip"><span>🕊️ 棄票：</span><span>${escapeHtml(skips.join('、'))}</span></div>`
                    : ''
                }
              </div>
            </div>`;
          })
          .join('')}
      </div>
    </details>
  `;
}
