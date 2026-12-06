import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PillarLayout } from '../../components/PillarLayout.js';
import {
  EngineStepper,
  HowItWorksButton,
  ItemGroups,
  ItemSheet,
  MemoryHealth,
  MemoryTable,
} from '../../components/memory.js';
import { RaceCard, RaceStepper } from '../../components/race.js';
import { useMemory, useVerdicts } from './queries.js';

/**
 * Memory pillar, recomposed around the forgetting timeline:
 *  - the verdict card with a health readout (kept / seen, strong / fading / at risk);
 *  - the items board, grouped by what they need now, soon, or never;
 *  - the app-vs-fixed-course comparison while it exists;
 *  - the full table in Details, where the page can stay short.
 */
export function MemoryPage() {
  const navigate = useNavigate();
  const memory = useMemory();
  const verdicts = useVerdicts();
  const [openId, setOpenId] = useState<string | null>(null);
  const [engineStep, setEngineStep] = useState<number | null>(null);
  const [raceOpen, setRaceOpen] = useState(false);
  const open = useCallback((id: string) => setOpenId(id), []);
  const close = useCallback(() => setOpenId(null), []);
  const closeEngine = useCallback(() => setEngineStep(null), []);
  const closeRace = useCallback(() => setRaceOpen(false), []);

  if (memory.isLoading || verdicts.isLoading) return <p className="muted">Loading…</p>;
  if (!memory.data || !verdicts.data) return <p className="error">Could not load your memory page.</p>;

  const data = memory.data;
  const verdict = verdicts.data.memory;
  const selected = data.items.find((i) => i.conceptId === openId) ?? null;
  const hasItems = data.items.length > 0;

  return (
    <>
      <PillarLayout
        title="Memory"
        titleExtra={hasItems ? <HowItWorksButton onClick={() => setEngineStep(0)} /> : undefined}
        verdict={verdict}
        verdictVisual={hasItems ? <MemoryHealth verdict={verdict} /> : undefined}
        explain={
          <p>
            Memory is about what is still there. Every item you have met is grouped by what it needs
            from you next, and each one opens its own history and estimate.
          </p>
        }
        how={
          <>
            <p>
              <strong>Needs you now</strong> is due today, <strong>Coming up</strong> is due within
              a week, and <strong>Holding strong</strong> is safe for longer.
            </p>
            <p>
              The bar is the scheduler's memory estimate. Each answer sets the next review; the
              closer an item gets to that day without being reviewed, the further it moves toward
              "at risk".
            </p>
            <p>
              The walkthrough beside the title works through the same rule with one of your real
              items, including the estimate against your actual answers.
            </p>
          </>
        }
        details={hasItems ? <MemoryTable items={data.items} onOpen={open} /> : undefined}
      >
        {hasItems ? (
          <>
            <ItemGroups items={data.items} onOpen={open} />
            {data.race && <RaceCard race={data.race} onOpen={() => setRaceOpen(true)} />}
          </>
        ) : (
          <section className="mem-empty span-all">
            <h2>Nothing here yet</h2>
            <p>
              Finish your first practice session and every item you meet will show up here, with
              what it needs from you.
            </p>
            <button className="primary" onClick={() => navigate('/practice')}>
              Start practising →
            </button>
          </section>
        )}
      </PillarLayout>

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
    </>
  );
}
