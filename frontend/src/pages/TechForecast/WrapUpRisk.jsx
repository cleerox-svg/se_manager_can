import { fmtMoney } from './dealHelpers.jsx';

function pctBar(pct, opts = {}) {
  const { modifier = '', countLabel = '' } = opts;
  const p = Math.round((pct || 0) * 100);
  return (
    <div className="goal-bar-wrap">
      <div className="goal-bar">
        <div className={`goal-bar-fill ${modifier}`} style={{ width: `${p}%` }} />
      </div>
      <div className="goal-bar-label">
        <span>{countLabel}</span>
        <span className="pct">{p}%</span>
      </div>
    </div>
  );
}

function WinRateRepRow({ r }) {
  return (
    <div className="winrate-rep-row">
      <div className="winrate-rep-name">{r.rep_name}</div>
      <div className="winrate-rep-bars">
        <div className="winrate-rep-bar">
          <span className="winrate-rep-bar-label">Closed Won</span>
          {pctBar(r.closed_won_pct, { countLabel: `${r.closed_won}/${r.total}` })}
        </div>
        <div className="winrate-rep-bar">
          <span className="winrate-rep-bar-label">Tech Win</span>
          {pctBar(r.tech_win_pct, { modifier: 'accent', countLabel: `${r.tech_win}/${r.total}` })}
        </div>
      </div>
    </div>
  );
}

function WinRateSummary({ summary }) {
  const team = summary.team;
  const teamCurrentQuarter = summary.team_current_quarter;
  return (
    <>
      <div className="winrate-team">
        <div className="winrate-team-metric">
          <div className="winrate-team-metric-label">Closed Won — All Time</div>
          {pctBar(team.closed_won_pct, { countLabel: `${team.closed_won}/${team.total}` })}
        </div>
        <div className="winrate-team-metric">
          <div className="winrate-team-metric-label">Tech Win — All Time</div>
          {pctBar(team.tech_win_pct, { modifier: 'accent', countLabel: `${team.tech_win}/${team.total}` })}
        </div>
        {teamCurrentQuarter && (
          <>
            <div className="winrate-team-metric">
              <div className="winrate-team-metric-label">
                Closed Won — This Quarter — {teamCurrentQuarter.fiscal_quarter}
              </div>
              {pctBar(teamCurrentQuarter.closed_won_pct, {
                countLabel: `${teamCurrentQuarter.closed_won}/${teamCurrentQuarter.total}`,
              })}
            </div>
            <div className="winrate-team-metric">
              <div className="winrate-team-metric-label">
                Tech Win — This Quarter — {teamCurrentQuarter.fiscal_quarter}
              </div>
              {pctBar(teamCurrentQuarter.tech_win_pct, {
                modifier: 'accent',
                countLabel: `${teamCurrentQuarter.tech_win}/${teamCurrentQuarter.total}`,
              })}
            </div>
          </>
        )}
      </div>
      <div className="winrate-reps">
        {summary.reps.map((r) => (
          <WinRateRepRow key={r.rep_id} r={r} />
        ))}
      </div>
    </>
  );
}

export function WinRateClosedDeals({ winRateSummary, directReportOnly, onToggleDirectReport }) {
  return (
    <div className="card">
      <div className="card-title-row">
        <div className="card-title">Win Rate — Closed Deals</div>
        <button type="button" className="btn" onClick={onToggleDirectReport}>
          {directReportOnly ? 'My team' : 'All reps'}
        </button>
      </div>
      {winRateSummary ? <WinRateSummary summary={winRateSummary} /> : <div className="empty-state">Loading...</div>}
    </div>
  );
}
