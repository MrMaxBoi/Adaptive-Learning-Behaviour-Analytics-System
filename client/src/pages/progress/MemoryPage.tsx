import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EngineStepper, HowItWorksButton, ItemGroups, ItemSheet, MemoryTable } from '../../components/memory.js';
import { RaceCard, RaceStepper } from '../../components/race.js';
import { useMemory } from './queries.js';

/**
 * Memory pillar, top to bottom, with nothing collapsed:
 *  - Title, with "⚙️ How it works" on the right: the engine's five rules
 *    worked through with one of your items (step 3 also compares the memory
 *    estimate with your real answers).
 *  - Your items: every seen item grouped by what it needs. Tap opens a pop-up
 *    with that item's numbers, a memory-over-time graph and its history.
 *  - This app vs a fixed course: your items run 30 days forward under both
 *    plans; ⚖️ opens the step-by-step race.
 *  - Every item: the full table.
 */
export function MemoryPage() {
  const navigate = useNavigate();
  const memory = useMemory();
  const [openId, setOpenId] = useState<string | null>(null);
  const [engineStep, setEngineStep] = useState<number | null>(null);
  const [raceOpen, setRaceOpen] = useState(false);
  const open = useCallback((id: string) => setOpenId(id), []);
  const close = useCallback(() => setOpenId(null), []);
  const closeEngine = useCallback(() => setEngineStep(null), []);
  const closeRace = useCallback(() => setRaceOpen(false), []);

  if (memory.isLoading) return <p className="muted">Loading…</p>;
  if (!memory.data) return <p className="error">Could not load your memory page.</p>;
  const data = memory.data;
  const selected = data.items.find((i) => i.conceptId === openId) ?? null;

  return (
    <div className="dash pillar memory-page">
      <Link to="/" className="back-link">
        ← Dashboard
      </Link>
      <header className="dash-head dash-head-row">
        <h1>Memory</h1>
        <HowItWorksButton onClick={() => setEngineStep(0)} />
      </header>

      {data.items.length === 0 ? (
        <section className="metric">
          <h3>Nothing here yet</h3>
          <p>Finish your first practice session and every item you meet will show up here, with what it needs from you.</p>
          <button className="primary" onClick={() => navigate('/practice')}>
            Start practising →
          </button>
        </section>
      ) : (
        <section className="pillar-grid">
          <ItemGroups items={data.items} onOpen={open} />
          {data.race && <RaceCard race={data.race} onOpen={() => setRaceOpen(true)} />}
          <MemoryTable items={data.items} onOpen={open} />
        </section>
      )}

      {selected && (
        <ItemSheet
          item={selected}
          onClose={close}
          onExplain={() => {
            // Open the walkthrough at step 2 (the gap rule), which is what "why it's here" describes.
            setOpenId(null);
            setEngineStep(1);
          }}
        />
      )}
      {engineStep !== null && <EngineStepper data={data} start={engineStep} onClose={closeEngine} />}
      {raceOpen && data.race && <RaceStepper race={data.race} onClose={closeRace} />}
    </div>
  );
}
