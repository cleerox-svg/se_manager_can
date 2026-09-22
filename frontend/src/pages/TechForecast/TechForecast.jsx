import { useCallback, useEffect, useRef, useState } from 'react';
import { getClosedDealsSummary, getReps, getTechForecast } from '../../api.js';
import { toast } from '../../toast.js';
import { enterPresentMode, exitPresentMode } from '../../theme.js';
import LookBack from './LookBack.jsx';
import LookForwardInspect from './LookForwardInspect.jsx';
import MacroView from './MacroView.jsx';
import POCTracker from './POCTracker.jsx';
import WrapUpRisk, { WinRateClosedDeals } from './WrapUpRisk.jsx';

export default function TechForecast() {
  const [data, setData] = useState(null);
  const [reps, setReps] = useState([]);
  const [winRateSummary, setWinRateSummary] = useState(null);
  const [directReportOnly, setDirectReportOnly] = useState(true);
  const pageRef = useRef(null);

  function setAllSections(open) {
    pageRef.current?.querySelectorAll('details.flyout').forEach((el) => {
      el.open = open;
    });
  }

  const refresh = useCallback(() => {
    return getTechForecast(directReportOnly).then((res) => setData(res));
  }, [directReportOnly]);

  useEffect(() => {
    let active = true;
    getReps().then((res) => {
      if (active) setReps(res);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getTechForecast(directReportOnly).then((res) => {
      if (active) setData(res);
    });
    getClosedDealsSummary(directReportOnly).then((res) => {
      if (active) setWinRateSummary(res);
    });
    return () => {
      active = false;
    };
  }, [directReportOnly]);

  if (!data) {
    return (
      <>
        <div className="empty-state">Loading...</div>
      </>
    );
  }

  async function handleSyncNow() {
    await navigator.clipboard.writeText('Sync the tech forecast sheet.');
    toast('Copied — paste into a Claude Code chat to pull the latest sheet data', 'success');
  }

  return (
    <>
      <button className="present-exit-btn" onClick={exitPresentMode}>&#10005; Exit present mode</button>

      <div className="section-header">
        <div>
          {/* Page name comes from the topbar; this line keeps the sync status,
              which is the part that actually changes. */}
          <div className="sub" style={{ color: 'var(--text-secondary)', fontSize: '.78rem' }}>
            Last synced: {data.last_synced_at ? new Date(data.last_synced_at).toLocaleString() : 'never'} — Presales Technical Win Process
          </div>
        </div>
        <div className="filter-row">
          <button className="btn" onClick={() => setAllSections(true)}>&#128200; Expand all</button>
          <button className="btn" onClick={() => setAllSections(false)}>&#128201; Collapse all</button>
          <button className="btn" onClick={handleSyncNow}>&#128260; Sync now</button>
          <button className="btn btn-primary" onClick={enterPresentMode}>&#128225; Present mode</button>
        </div>
      </div>

      <div ref={pageRef}>
        <MacroView deals={data.deals} data={data} />

        <WinRateClosedDeals
          winRateSummary={winRateSummary}
          directReportOnly={directReportOnly}
          onToggleDirectReport={() => setDirectReportOnly((v) => !v)}
        />

        <LookBack wins={data.recent_wins} />

        <LookForwardInspect deals={data.deals} reps={reps} onAssigned={refresh} />

        <POCTracker deals={data.deals} />

        <WrapUpRisk deals={data.deals} reps={reps} onAssigned={refresh} />
      </div>
    </>
  );
}
