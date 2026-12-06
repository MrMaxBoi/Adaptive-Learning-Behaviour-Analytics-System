import type { SkillIntro } from '@fyp/shared';
import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useJapaneseSpeech } from '../hooks/useJapaneseSpeech.js';
import { Icon } from './ui/Icon.js';

/**
 * A short teaching intro shown before a topic's exercises. One card per item,
 * moved with Next/Back, arrow keys or a swipe. Skip is always available, and
 * the last card hands straight off to practice: the exercises stay the point,
 * this is the 30-60 second warm-up that gives them context.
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
    <section className="card intro" aria-roledescription="lesson">
      <div className="intro-head">
        <span className="pill">Lesson · {name}</span>
        <div className="intro-head-actions">
          <button type="button" className="link-btn" disabled={busy} onClick={onSkip}>
            Skip to exercises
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
      </div>
      {i === 0 && <p className="intro-summary">{intro.summary}</p>}

      <div
        className="intro-card"
        key={i}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        aria-live="polite"
      >
        <div className="intro-display" lang="ja">
          {card.display}
        </div>
        <div className="intro-reading">{card.reading}</div>
        {card.meaning && <div className="intro-meaning">{card.meaning}</div>}
        <p className="intro-tip">{card.tip}</p>
        {speech.available && (
          <button
            type="button"
            className="ghost speak-btn"
            onClick={() => speech.speak(card.say ?? card.display)}
            aria-label={`Hear ${card.reading}`}
          >
            <Icon name="sound" size={16} /> Hear it
          </button>
        )}
      </div>

      <div className="intro-dots" aria-hidden="true">
        {intro.cards.map((_, k) => (
          <span key={k} className={k === i ? 'on' : k < i ? 'done' : ''} />
        ))}
      </div>

      <div className="row intro-nav">
        <button type="button" className="ghost" disabled={i === 0} onClick={() => go(-1)}>
          Back
        </button>
        {last ? (
          <button type="button" className="primary" disabled={busy} onClick={onDone}>
            {busy ? 'Starting…' : 'Start practising'}
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => go(1)}>
            Next
          </button>
        )}
      </div>
    </section>
  );
}
