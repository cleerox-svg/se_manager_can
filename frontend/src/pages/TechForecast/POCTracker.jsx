import DealsTable from './DealsTable.jsx';
import { fmtMoney, oppLink, presalesStageBadge } from './dealHelpers.jsx';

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
    { key: 'poc', header: 'POC', render: (d) => (d.poc ? 'Yes' : 'No') },
    { key: 'lead_se', header: 'Lead SE', render: (d) => d.lead_se_name || '-' },
    { key: 'presales_stage', header: 'Presales Stage', render: (d) => presalesStageBadge(d.presales_stage) },
    { key: 'amount', header: 'Amount', numeric: true, render: (d) => fmtMoney(d.amount) },
  ];
}

export default function POCTracker({ deals }) {
  const pocDeals = deals
    .filter((d) => d.poc !== null && d.poc !== undefined && d.poc !== '' && d.poc !== false)
    .filter((d) => d.presales_stage !== '6 - Technical Win' && d.sales_stage !== '11- Closed/Lost')
    .sort((a, b) => (b.amount || 0) - (a.amount || 0));

  const pocColumns = buildPocColumns();

  return (
    <div className="card">
      <div className="card-title">POC ({pocDeals.length})</div>
      {pocDeals.length ? (
        <div className="table-scroll">
          <DealsTable deals={pocDeals} columns={pocColumns} />
        </div>
      ) : (
        <div className="empty-state">No proof-of-concept deals in the open pipeline right now</div>
      )}
    </div>
  );
}
