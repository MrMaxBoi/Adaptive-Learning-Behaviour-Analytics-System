import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Projection } from '../../components/metrics.js';
import { EngineStepper, EngineTile, EstimateCheck, ItemGroups, ItemSheet, MemoryTable } from '../../components/memory.js';
import { DetailsDrawer } from '../../components/verdict.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useMemory, useProjection } from './queries.js';

/**
 * Memory pillar, top to bottom:
 *  1. Your items: every seen item grouped by what it needs (Needs you now,
 *     Coming up, Holding strong), with one badge set. Tap opens a pop-up with
 *     that item's numbers and full answer history.
 *  2. How the app decides: the engine's five rules with one of your items
 *     worked through, ending with the on-time vs late check from your answers.
 *  3. Details (collapsed): every item in a table, the forecast chart, and the
 *     estimate vs what happened.
 * Explanations live in each card's ⓘ, so there is no separate "how" section.
 */
export function MemoryPage() {
  const phone = useMediaQuery(PHONE);
  const navigate = useNavigate();
  const memory = useMemory();
  const projection = useProjection();
  const [openId, setOpenId] = useState<string | null>(null);
  const [engineStep, setEngineStep] = useState<number | null>(null);
  const open = useCallback((id: string) => setOpenId(id), []);
  const close = useCallback(() => setOpenId(null), []);
  const closeEngine = useCallback(() => setEngineStep(null), []);

  if (memory.isLoading) return <p className="muted">Loading…</p>;
  if (!memory.data) return <p className="error">Could not load your memory page.</p>;
  const data = memory.data;
  const selected = data.items.find((i) => i.conceptId === openId) ?? null;

  return (
    <div className="dash pillar memory-page">
      <Link to="/" className="back-link">
        ← Dashboard
      </Link>
      <header className="dash-head">
        <h1>Memory</h1>
        <p className="muted">What you're keeping, what needs you, and how the app decides.</p>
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
          <EngineTile data={data} onOpen={setEngineStep} />
        </section>
      )}

      {data.items.length > 0 && (
        <DetailsDrawer>
          <MemoryTable items={data.items} onOpen={open} />
          {projection.data && <Projection data={projection.data} height={phone ? 200 : 260} phone={phone} />}
          <EstimateCheck timing={data.timing} />
        </DetailsDrawer>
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
    </div>
  );
}
