import DealsTable from './DealsTable.jsx';
import { fmtMoney, isPocCompleted, oppLink, presalesStageBadge } from './dealHelpers.jsx';

function opportunityCell(d) {
  return (
    <>
      {oppLink(d.opportunity_name, d.opportunity_url)}
      {d.opportunity_owner && (
        <div style={{ color: 'var(--text-muted)', fontSize: '.72rem' }}>AE: {d.opportunity_owner}</div>
      )}
    </>
  );
}

function buildPocColumns() {
  return [
    { key: 'opportunity', header: 'Opportunity', render: opportunityCell },
    { key: 'lead_se', header: 'Lead SE', render: (d) => d.lead_se_name || '-' },
    { key: 'presales_stage', header: 'Presales Stage', render: (d) => presalesStageBadge(d.presales_stage) },
    { key: 'amount', header: 'Amount', numeric: true, render: (d) => fmtMoney(d.amount) },
  ];
}

export default function POCTracker({ deals }) {
  const pocDeals = deals.filter((d) => d.poc === 1);
  const activeDeals = pocDeals.filter((d) => !isPocCompleted(d)).sort((a, b) => (b.amount || 0) - (a.amount || 0));
  const completedDeals = pocDeals.filter(isPocCompleted).sort((a, b) => (b.amount || 0) - (a.amount || 0));

  const pocColumns = buildPocColumns();

  const activeTotal = activeDeals.reduce((s, d) => s + (d.amount || 0), 0);
  const completedTotal = completedDeals.reduce((s, d) => s + (d.amount || 0), 0);

  return (
    <div className="card">
      <div className="card-title">POC ({activeDeals.length} active · {completedDeals.length} completed)</div>
      {pocDeals.length ? (
        <>
          <details id="poc-active-section" className="flyout wins-quarter is-first">
            <summary>
              Active · {activeDeals.length} deal{activeDeals.length === 1 ? '' : 's'} · {fmtMoney(activeTotal)}
            </summary>
            {activeDeals.length ? (
              <div className="table-scroll">
                <DealsTable deals={activeDeals} columns={pocColumns} />
              </div>
            ) : (
              <div className="empty-state">No active proof-of-concept deals right now</div>
            )}
          </details>
          <details className="flyout wins-quarter">
            <summary>
              Completed · {completedDeals.length} deal{completedDeals.length === 1 ? '' : 's'} · {fmtMoney(completedTotal)}
            </summary>
            {completedDeals.length ? (
              <div className="table-scroll">
                <DealsTable deals={completedDeals} columns={pocColumns} />
              </div>
            ) : (
              <div className="empty-state">No completed proof-of-concept deals yet</div>
            )}
          </details>
        </>
      ) : (
        <div className="empty-state">No proof-of-concept deals in the open pipeline right now</div>
      )}
    </div>
  );
}
