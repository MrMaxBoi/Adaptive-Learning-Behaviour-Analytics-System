import type { FinishSessionResponse, MemoryItem, PublicQuestion, QuestionContext, QuestionKind, SubmitAnswerResponse } from '@fyp/shared';
import { DueBar, ItemMemoryGraph, WhyBlock, WhyPair } from './memory.js';
import { Modal } from './Modal.js';

/**
 * The engine, visible during practice:
 *  - ReasonChip: top right of each question, says why the app picked it.
 *  - QuestionSheet: the Memory page's item pop-up in "question mode": the
 *    answer is never shown, "Because -> So the app" comes first, and the
 *    bottom tiles say what a right or wrong answer will change.
 *  - AdaptedLine: after answering, what the scheduler actually did.
 *  - EngineSummary: at the end, what the app did over the session.
 */

export const KIND: Record<QuestionKind, { icon: string; label: string }> = {
  missed: { icon: '\u2716\uFE0E', label: 'Missed twice' },
  due: { icon: '⏰', label: 'Due today' },
  weak_topic: { icon: '🎯', label: 'Weak topic' },
  new: { icon: '✨', label: 'New' },
  refresh: { icon: '🔄', label: 'Refresher' },
};

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const when = (n: number) => (n <= 1 ? 'Tomorrow' : `In ${days(n)}`);
const JP = /[\u3040-\u30ff\u4e00-\u9faf\u30fc]+/;

/**
 * What the question itself shows of the item, for the pop-up header before
 * answering. Only text already on screen, never the answer: the Japanese in
 * the prompt ("Which romaji matches き?"), else the quoted reading or meaning
 * ("Which kana is read "ki"?", "Build the word for "egg""), else 🔊.
 */
export function promptShown(q: PublicQuestion): string {
  if (q.type === 'listen') return '🔊';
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
      <span aria-hidden="true">{k.icon}</span>
      <span className="reason-gear" aria-hidden="true">⚙️</span>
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
        because={<><span className="why-big">✨</span><span className="why-sm">you haven't met it yet</span></>}
        so={<><span className="why-big">👋 First look</span><span className="why-sm">{ctx.newIndex ?? 1} of {ctx.newCount} new today</span></>}
      />
    );
  if (ctx.kind === 'weak_topic') {
    const pct = ctx.topic?.masteryPercent ?? 0;
    return (
      <WhyPair
        label={`This topic is ${pct}% mastered, so the app adds ${ctx.topic?.extra ?? 1} questions from it.`}
        because={<><span className="why-topic">This topic</span><DueBar recall={pct} colour="var(--warn)" /><span className="why-sm">{pct}% mastered · needs work</span></>}
        so={<><span className="why-big">🎯 +{ctx.topic?.extra ?? 1}</span><span className="why-sm">questions from it today</span></>}
      />
    );
  }
  if (ctx.kind === 'refresh')
    return (
      <WhyPair
        label={`Memory is at ${item.recall}%, so the app refreshes it before it fades.`}
        because={<><DueBar recall={item.recall} colour="var(--ok)" /><span className="why-sm">{item.recall}% · still holding</span></>}
        so={<><span className="why-big">🔄 Refresh</span><span className="why-sm">keeps it from fading</span></>}
      />
    );
  // Missed or due: the same picture as on the Memory page.
  const asBadge: MemoryItem = { ...item, badge: ctx.kind === 'missed' ? 'missed' : 'due' };
  return <WhyBlock item={asBadge} />;
}

export function QuestionSheet({ question, onClose }: { question: PublicQuestion; onClose: () => void }) {
  const ctx = question.context!;
  const item = ctx.item;
  return (
    <Modal onClose={onClose} labelledBy="q-sheet-title" className="mem-sheet q-sheet">
      <div className="mem-sheet-head">
        <span id="q-sheet-title" className="mem-sheet-jp">{promptShown(question)}</span>
      </div>
      <span className={`mem-badge reason-badge reason-${ctx.kind}`}>
        {KIND[ctx.kind].icon} {KIND[ctx.kind].label}
      </span>
      <QuestionWhy ctx={ctx} />
      <div className="mem-stats q-stats">
        <div><span>Memory now</span><b>{item ? `${item.recall}%` : '—'}</b><small>{item ? 'estimate' : 'not seen yet'}</small></div>
        <div><span>Right</span><b>{item ? `${item.correct} of ${item.attempts}` : '—'}</b><small>{item ? 'all your answers' : 'first time'}</small></div>
        <div className="q-if-right"><span>✓ If right</span><b>{when(ctx.ifRightDays)}</b><small>next time</small></div>
        <div className="q-if-wrong"><span>{'\u2716\uFE0E'} If wrong</span><b>{when(ctx.ifWrongDays)}</b><small>to catch it early</small></div>
      </div>
      {item && item.history.length > 0 && (
        <>
          <h4 className="mem-sheet-h">Memory over time</h4>
          <ItemMemoryGraph item={item} compact />
        </>
      )}
      <p className="muted q-paused">⏸ Timer paused · the reading appears after you answer</p>
    </Modal>
  );
}

/** One line after answering: what the scheduler just did with this item. */
export function adaptedText(name: string, a: NonNullable<SubmitAnswerResponse['adapted']>): string {
  if (a.grade === 'wrong') return `${name} comes back tomorrow, so you see it again before it fades.`;
  if (a.gapBefore === null) return `First answer: ${name} comes back ${a.gapAfter <= 1 ? 'tomorrow' : `in ${days(a.gapAfter)}`}.`;
  const speed = a.grade === 'fast' ? ' You were fast, so the gap grows more next time.' : a.grade === 'slow' ? ' You were slow, so the gap grows less next time.' : '';
  if (a.gapAfter > a.gapBefore) return `${name} now comes back in ${days(a.gapAfter)}, up from ${days(a.gapBefore)}.${speed}`;
  return `${name} comes back in ${days(a.gapAfter)}.${speed}`;
}

export function AdaptedLine({ name, adapted, onOpen }: { name: string; adapted: NonNullable<SubmitAnswerResponse['adapted']>; onOpen: () => void }) {
  return (
    <button type="button" className="adapted-line" onClick={onOpen}>
      <span aria-hidden="true">⚙️</span>
      <span>
        <b>Adapted:</b> {adaptedText(name, adapted)} <span className="adapted-more">See its card →</span>
      </span>
    </button>
  );
}

/** "What the app did this session", one row per kind of change. */
export function EngineSummary({ engine }: { engine: NonNullable<FinishSessionResponse['engine']> }) {
  const rows: Array<{ icon: string; text: string; detail?: string }> = [];
  if (engine.cameBack) rows.push({ icon: '⏰', text: `${engine.cameBack} came back just before you'd forget ${engine.cameBack === 1 ? 'it' : 'them'}` });
  if (engine.grewCount)
    rows.push({
      icon: '📈',
      text: `${engine.grewCount} now ${engine.grewCount === 1 ? 'waits' : 'wait'} longer before coming back`,
      detail: engine.grew.map((g) => `${g.name} ${g.before} → ${g.after} d`).join(' · '),
    });
  if (engine.reset.length)
    rows.push({ icon: '↻', text: `${engine.reset.length} ${engine.reset.length === 1 ? 'comes' : 'come'} back tomorrow`, detail: engine.reset.slice(0, 6).join(' · ') });
  if (engine.weakTopic) rows.push({ icon: '🎯', text: `${engine.weakTopic.count} extra from your weak topic`, detail: engine.weakTopic.name });
  if (engine.newItems) rows.push({ icon: '✨', text: `${engine.newItems} new ${engine.newItems === 1 ? 'item' : 'items'} met` });
  if (!rows.length) return null;
  return (
    <div className="engine-summary">
      <h3>⚙️ What the app did</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.icon}>
            <span className="es-icon" aria-hidden="true">{r.icon}</span>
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
