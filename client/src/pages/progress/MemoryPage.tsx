import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../components/Modal.js';
import { PillarLayout } from '../../components/PillarLayout.js';
import { PillarSkeleton } from '../../components/ui/Skeletons.js';
import {
  EngineStepper,
  HowItWorksButton,
  ItemGroups,
  ItemSheet,
  MemoryHealth,
  MemoryTable,
} from '../../components/memory.js';
import { ProjectionCard } from '../../components/projection.js';
import { RaceCard, RaceStepper } from '../../components/race.js';
import { useMemory, useProjection, useSummary, useVerdicts } from './queries.js';

/**
 * Memory pillar, recomposed around the forgetting timeline:
 *  - the verdict card with a health readout (kept / seen, strong / fading / at risk);
 *  - the items board, grouped by what they need now, soon, or never;
 *  - the retention projection for the weakest items (FR-53);
 *  - the app-vs-fixed-course comparison while it exists;
 *  - the full table in Details, where the page can stay short.
 */
export function MemoryPage() {
  const navigate = useNavigate();
  const memory = useMemory();
  const verdicts = useVerdicts();
  const summary = useSummary();
  // Secondary card: loads alongside, never blocks the page.
  const projection = useProjection();
  const [openId, setOpenId] = useState<string | null>(null);
  const [tableOpen, setTableOpen] = useState(false);
  const [engineStep, setEngineStep] = useState<number | null>(null);
  const [raceOpen, setRaceOpen] = useState(false);
  const open = useCallback((id: string) => setOpenId(id), []);
  const close = useCallback(() => setOpenId(null), []);
  const closeEngine = useCallback(() => setEngineStep(null), []);
  const closeRace = useCallback(() => setRaceOpen(false), []);

  if (memory.isLoading || verdicts.isLoading) return <PillarSkeleton />;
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
        showComparison={false}
        verdictVisual={
          hasItems ? (
            <MemoryHealth
              verdict={verdict}
              trend={
                summary.data?.retentionTrend
                  ? {
                      values: summary.data.retentionTrend.data.map((d) => d.value),
                      sentence: summary.data.retentionTrend.sentence,
                    }
                  : undefined
              }
            />
          ) : undefined
        }
        explain={
          <p>
            Memory is about what is still there. Every item you have met is grouped by what it needs
            from you next, and each one opens its own history and estimate.
          </p>
        }
      >
        {hasItems ? (
          <>
            <ItemGroups items={data.items} onOpen={open} onAll={() => setTableOpen(true)} />
            {projection.data && (
              <ProjectionCard
                projection={projection.data}
                onOpen={(id) => {
                  if (data.items.some((i) => i.conceptId === id)) open(id);
                }}
              />
            )}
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

      {tableOpen && (
        <Modal onClose={() => setTableOpen(false)} labelledBy="mem-all-title" className="mem-all-modal">
          <h3 id="mem-all-title" className="mem-all-title">
            All {data.items.length} items
          </h3>
          <MemoryTable
            items={data.items}
            headless
            onOpen={(id) => {
              setTableOpen(false);
              setOpenId(id);
            }}
          />
        </Modal>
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
    </>
  );
}
