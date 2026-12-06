import type { SkillIntro } from '@fyp/shared';
import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useJapaneseSpeech } from '../hooks/useJapaneseSpeech.js';
import { Icon } from './ui/Icon.js';

/**
 * A short teaching intro shown before a topic's exercises. One card per item,
 * moved with Next/Back, arrow keys or a swipe. Skip is always available, and
 * the last card hands straight off to practice: the exercises stay the point,
 * this is the 30-60 second warm-up that gives them context.
 *
 * Editorial layout rather than a card stack: a lesson header, one flat card
 * with the word as the only large object, then a progress rule. The nav sits
 * in a fixed dock above the tab bar so it is always in thumb reach.
 */
export function IntroLesson({
  name,
  intro,
  onDone,
  onSkip,
  onExit,
  busy,
}: {
  name: string;
  intro: SkillIntro;
  /** Called on the last card's "Start practising": only then is the lesson recorded. */
  onDone: () => void;
  /** Called on "Skip": starts the exercises without recording the lesson. */
  onSkip: () => void;
  /** Called on the X: leave the lesson without recording anything. */
  onExit: () => void;
  busy: boolean;
}) {
  const [i, setI] = useState(0);
  const card = intro.cards[i]!;
  const last = i === intro.cards.length - 1;
  const total = intro.cards.length;
  const pct = Math.round(((i + 1) / Math.max(1, total)) * 100);
  const speech = useJapaneseSpeech();

  const go = useCallback(
    (delta: number) => setI((cur) => Math.min(intro.cards.length - 1, Math.max(0, cur + delta))),
    [intro.cards.length],
  );

  // Stop any speech when moving to another card or leaving the lesson.
  useEffect(() => () => speech.cancel(), [i, speech]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Simple horizontal swipe.
  const startX = useRef<number | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    startX.current = e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  };

  return (
    <section className="practice-intro" aria-roledescription="lesson">
      <header className="practice-intro-head">
        <div>
          <span className="practice-eyebrow">
            Lesson · {total} {total === 1 ? 'card' : 'cards'}
          </span>
          <h1>{name}</h1>
          {intro.summary && <p className="practice-intro-summary">{intro.summary}</p>}
        </div>
        <div className="practice-intro-actions">
          <button
            type="button"
            className="practice-text"
            disabled={busy}
            onClick={onSkip}
            aria-label="Skip the lesson and start practising"
          >
            Skip
          </button>
          <button
            type="button"
            className="intro-exit"
            aria-label="Quit lesson"
            title="Quit lesson (nothing is recorded until you finish)"
            disabled={busy}
            onClick={onExit}
          >
            <Icon name="exit" size={17} />
          </button>
        </div>
      </header>

      <div className="practice-intro-progress">
        <span className="practice-intro-count">
          {String(i + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
        <div
          className="practice-intro-bar"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={i + 1}
          aria-label="Lesson progress"
        >
          <span style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div
        className="practice-intro-card"
        key={i}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        aria-live="polite"
      >
        <div className="practice-intro-display" lang="ja">
          {card.display}
        </div>
        <div className="practice-intro-reading">{card.reading}</div>
        {card.meaning && <p className="practice-intro-meaning">{card.meaning}</p>}
        <p className="practice-intro-tip">{card.tip}</p>
        {speech.available && (
          <button
            type="button"
            className="practice-intro-speak"
            onClick={() => speech.speak(card.say ?? card.display)}
            aria-label={`Hear ${card.reading}`}
          >
            <Icon name="sound" size={16} /> Hear it
          </button>
        )}
      </div>

      {createPortal(
        <div className="practice-intro-nav" role="group" aria-label="Lesson controls">
          <button type="button" className="ghost" disabled={i === 0} onClick={() => go(-1)}>
            Back
          </button>
          {last ? (
            <button type="button" className="primary" disabled={busy} onClick={onDone}>
              {busy ? 'Starting…' : 'Start practising →'}
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => go(1)}>
              Next →
            </button>
          )}
        </div>,
        document.body,
      )}
    </section>
  );
}
