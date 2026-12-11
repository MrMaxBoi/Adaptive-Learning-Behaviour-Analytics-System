import type { FinishSessionResponse, MemoryItem, PublicQuestion, QuestionContext, QuestionKind, SubmitAnswerResponse } from '@fyp/shared';
import { useState } from 'react';
import { DueBar, ItemMemoryGraph, WhyBlock, WhyPair } from './memory.js';
import { Modal } from './Modal.js';
import { Icon, type IconName } from './ui/Icon.js';

/**
 * The engine, visible during practice:
 *  - ReasonChip: top right of each question, says why the app picked it.
 *  - QuestionSheet: the Memory page's item pop-up in "question mode": the
 *    answer is never shown, "Because -> So the app" comes first, and the
 *    bottom tiles say what a right or wrong answer will change.
 *  - AdaptedLine: after answering, what the scheduler actually did.
 *  - EngineSummary: at the end, what the app did over the session.
 */

export const KIND: Record<QuestionKind, { icon: IconName; label: string }> = {
  missed: { icon: 'x', label: 'Missed twice' },
  due: { icon: 'clock', label: 'Due today' },
  weak_topic: { icon: 'target', label: 'Weak topic' },
  new: { icon: 'spark', label: 'New' },
  refresh: { icon: 'refresh', label: 'Refresher' },
  redo: { icon: 'undo', label: 'Second look' },
};

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const when = (n: number) => (n <= 1 ? 'Tomorrow' : `In ${days(n)}`);
const soon = (n: number) => (n <= 1 ? 'tomorrow' : `in ${days(n)}`);
const JP = /[\u3040-\u30ff\u4e00-\u9faf\u30fc]+/;

/**
 * What the question itself shows of the item, for the pop-up header before
 * answering. Only text already on screen, never the answer: the Japanese in
 * the prompt ("Which romaji matches き?"), else the quoted reading or meaning
 * ("Which kana is read "ki"?", "Build the word for "egg""), else "Listen".
 */
export function promptShown(q: PublicQuestion): string {
  if (q.type === 'listen') return 'Listen';
  return q.prompt.match(JP)?.[0] ?? q.prompt.match(/"([^"]+)"/)?.[1] ?? '?';
}

/** The item's name once answered (the reading is no longer a secret). */
export function itemName(q: PublicQuestion, result: SubmitAnswerResponse | null): string {
  return q.context?.item?.display ?? q.prompt.match(JP)?.[0] ?? result?.correctAnswer.match(JP)?.[0] ?? promptShown(q);
}

export function ReasonChip({ ctx, pulse, onOpen }: { ctx: QuestionContext; pulse: boolean; onOpen: () => void }) {
  const k = KIND[ctx.kind];
  return (
    <button
      type="button"
      className={`pill-btn reason-chip reason-${ctx.kind} ${pulse ? 'pulse' : ''}`}
      aria-haspopup="dialog"
      aria-label={`Why this question: ${k.label}. Tap for details.`}
      title={k.label}
      onClick={onOpen}
    >
      <Icon name={k.icon} size={15} />
      <span className="reason-text" aria-hidden="true">Why</span>
    </button>
  );
}

/** "Because -> So the app" for the practice-only reasons, and the memory badges otherwise. */
function QuestionWhy({ ctx }: { ctx: QuestionContext }) {
  const item = ctx.item;
  if (ctx.kind === 'new' || !item)
    return (
      <WhyPair
        label="You haven't met this item yet, so this is your first look."
        because={<><span className="why-big"><Icon name="spark" size={22} /></span><span className="why-sm">you haven't met it yet</span></>}
        so={<><span className="why-big">First look</span><span className="why-sm">{ctx.newIndex ?? 1} of {ctx.newCount} new today</span></>}
      />
    );
  if (ctx.kind === 'redo')
    return (
      <WhyPair
        label="You missed this a moment ago, so it is back for a second look."
        because={<><span className="why-big why-inline"><Icon name="undo" size={20} /> Missed</span><span className="why-sm">on your last answer</span></>}
        so={<><span className="why-big">Second look</span><span className="why-sm">before tomorrow&apos;s review</span></>}
      />
    );
  if (ctx.kind === 'weak_topic') {
    const pct = ctx.topic?.masteryPercent ?? 0;
    return (
      <WhyPair
        label={`This topic is ${pct}% mastered, so the app adds ${ctx.topic?.extra ?? 1} questions from it.`}
        because={<><span className="why-topic">This topic</span><DueBar recall={pct} colour="var(--warn)" /><span className="why-sm">{pct}% mastered · needs work</span></>}
        so={<><span className="why-big why-inline"><Icon name="target" size={20} /> +{ctx.topic?.extra ?? 1}</span><span className="why-sm">questions from it today</span></>}
      />
    );
  }
  if (ctx.kind === 'refresh')
    return (
      <WhyPair
        label={`Memory is at ${item.recall}%, so the app refreshes it before it fades.`}
        because={<><DueBar recall={item.recall} colour="var(--ok)" /><span className="why-sm">{item.recall}% · still holding</span></>}
        so={<><span className="why-big why-inline"><Icon name="refresh" size={20} /> Refresh</span><span className="why-sm">keeps it from fading</span></>}
      />
    );
  // Missed or due: the same picture as on the Memory page.
  const asBadge: MemoryItem = { ...item, badge: ctx.kind === 'missed' ? 'missed' : 'due' };
  return <WhyBlock item={asBadge} />;
}

export function QuestionSheet({ question, onClose }: { question: PublicQuestion; onClose: () => void }) {
  const ctx = question.context!;
  const item = ctx.item;
  const k = KIND[ctx.kind];
  return (
    <Modal onClose={onClose} labelledBy="q-sheet-title" className="mem-sheet q-sheet">
      <div className="mem-sheet-head">
        {question.type === 'listen' ? (
          <span id="q-sheet-title" className="q-sheet-listen">
            <Icon name="sound" size={20} />
            <span>Listen</span>
          </span>
        ) : (
          <span id="q-sheet-title" className="mem-sheet-jp">{promptShown(question)}</span>
        )}
      </div>
      <span className={`mem-badge reason-badge reason-${ctx.kind}`}>
        <Icon name={k.icon} size={13} /> {k.label}
      </span>
      <QuestionWhy ctx={ctx} />
      <div className="mem-stats q-stats">
        <div><span>Memory now</span><b>{item ? `${item.recall}%` : '—'}</b><small>{item ? 'estimate' : 'not seen yet'}</small></div>
        <div><span>Right</span><b>{item ? `${item.correct} of ${item.attempts}` : '—'}</b><small>{item ? 'all your answers' : 'first time'}</small></div>
        <div className="q-if-right"><span className="q-stat-label"><Icon name="check" size={12} /> If right</span><b>{when(ctx.ifRightDays)}</b><small>next time</small></div>
        <div className="q-if-wrong"><span className="q-stat-label"><Icon name="x" size={12} /> If wrong</span><b>{when(ctx.ifWrongDays)}</b><small>to catch it early</small></div>
      </div>
      {item && item.history.length > 0 && (
        <>
          <h4 className="mem-sheet-h">Memory over time</h4>
          <ItemMemoryGraph item={item} compact />
        </>
      )}
      <p className="muted q-paused"><Icon name="pause" size={12} /> Timer paused · the reading appears after you answer</p>
    </Modal>
  );
}

/** The sentence under the two paths: why this gap, in plain language. */
function outcomeNote(name: string, a: NonNullable<SubmitAnswerResponse['adapted']>): string {
  if (a.grade === 'wrong') return `A miss brings ${name} back tomorrow, so you see it again before it fades.`;
  if (a.gapBefore === null) return `First answer: ${name} is scheduled ${soon(a.gapAfter)}.`;
  if (a.gapAfter > a.gapBefore) {
    if (a.grade === 'fast') return 'You were fast, so the gap grew more than usual.';
    if (a.grade === 'slow') return 'You were slow, so the gap grew less than usual.';
    return 'A steady answer, so the gap grew as usual.';
  }
  return `The gap stayed at ${days(a.gapAfter)}; a faster answer would grow it.`;
}

/**
 * One row after answering: what the scheduler did, and -- on tap -- the path
 * it did not take. The row itself is the explanation; "See the full item" is a
 * second step, so a tap never throws the learner into a modal unasked.
 */
export function AdaptedLine({
  name,
  adapted,
  ctx,
  onOpen,
}: {
  name: string;
  adapted: NonNullable<SubmitAnswerResponse['adapted']>;
  ctx?: QuestionContext;
  onOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrong = adapted.grade === 'wrong';
  const grew = adapted.gapBefore !== null && adapted.gapAfter > adapted.gapBefore;
  const delta =
    adapted.gapBefore === null
      ? 'first answer'
      : grew
        ? `up from ${days(adapted.gapBefore)}`
        : wrong
          ? `was ${days(adapted.gapBefore)}`
          : `from ${days(adapted.gapBefore)}`;
  const alternate = wrong ? ctx?.ifRightDays : ctx?.ifWrongDays;
  return (
    <div className="adapted">
      <button
        type="button"
        className={`adapted-line ${wrong ? 'is-risk' : 'is-ok'}`}
        aria-expanded={open}
        aria-label={`${wrong ? 'Reset' : 'Adapted'}: next review ${soon(adapted.gapAfter)}, ${delta}. ${open ? 'Hide' : 'Show'} what changed.`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="adapted-icon" aria-hidden="true">
          <Icon name={wrong ? 'undo' : 'gear'} size={19} />
        </span>
        <span className="adapted-copy">
          <span className="adapted-tag">{wrong ? 'Reset' : 'Adapted'}</span>
          <span className="adapted-schedule">
            {wrong ? 'back ' : 'next review '}
            <b>{soon(adapted.gapAfter)}</b> <i>{delta}</i>
          </span>
        </span>
        <span className="adapted-chev" aria-hidden="true">
          <Icon name="arrow" size={14} />
        </span>
      </button>
      {open && (
        <div className="adapted-panel">
          <div className={`adapted-card ${wrong ? 'is-risk' : 'is-ok'}`}>
            <span className="adapted-lab">This answer</span>
            <b>{wrong ? 'Tomorrow' : `In ${days(adapted.gapAfter)}`}</b>
          </div>
          {alternate !== undefined && (
            <div className="adapted-card ghost">
              <span className="adapted-lab">{wrong ? 'If right' : 'If missed'}</span>
              <b>{alternate <= 1 ? 'Tomorrow' : `In ${days(alternate)}`}</b>
            </div>
          )}
          <p className="adapted-note">{outcomeNote(name, adapted)}</p>
          <button type="button" className="adapted-full" onClick={onOpen}>
            See the full item <Icon name="arrow" size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

/** "What the app did this session", one row per kind of change. */
export function EngineSummary({ engine }: { engine: NonNullable<FinishSessionResponse['engine']> }) {
  const rows: Array<{ icon: IconName; text: string; detail?: string }> = [];
  if (engine.cameBack) rows.push({ icon: 'clock', text: `${engine.cameBack} came back just before you'd forget ${engine.cameBack === 1 ? 'it' : 'them'}` });
  if (engine.grewCount)
    rows.push({
      icon: 'trend',
      text: `${engine.grewCount} now ${engine.grewCount === 1 ? 'waits' : 'wait'} longer before coming back`,
      detail: engine.grew.map((g) => `${g.name} ${g.before} → ${g.after} d`).join(' · '),
    });
  if (engine.reset.length)
    rows.push({ icon: 'undo', text: `${engine.reset.length} ${engine.reset.length === 1 ? 'comes' : 'come'} back tomorrow`, detail: engine.reset.slice(0, 6).join(' · ') });
  if (engine.weakTopic) rows.push({ icon: 'target', text: `${engine.weakTopic.count} extra from your weak topic`, detail: engine.weakTopic.name });
  if (engine.newItems) rows.push({ icon: 'spark', text: `${engine.newItems} new ${engine.newItems === 1 ? 'item' : 'items'} met` });
  if (!rows.length) return null;
  return (
    <div className="engine-summary">
      <h3><Icon name="gear" size={15} /> What the app did</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.text}>
            <span className="es-icon" aria-hidden="true"><Icon name={r.icon} size={16} /></span>
            <span>
              {r.text}
              {r.detail && <small>{r.detail}</small>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
