import type { PublicQuestion, SubmitAnswerResponse } from '@fyp/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './ui/Icon.js';

/**
 * Practice renderers, one per question format. Each ends in one answer
 * string sent to the server, which grades it (§5.1); nothing here knows the
 * right answer before the result comes back.
 */

interface Props {
  question: PublicQuestion;
  result: SubmitAnswerResponse | null;
  selected: string | null;
  disabled: boolean;
  onAnswer: (answer: string) => void;
}

export function QuestionBody(props: Props) {
  const { question } = props;
  if (question.type === 'build') return <BuildWord key={question._id} {...props} />;
  if (question.type === 'type') return <TypeAnswer key={question._id} {...props} />;
  return (
    <>
      {question.type === 'listen' && <ListenButton key={question._id} text={question.say ?? ''} />}
      {question.type === 'lookalike' && <p className="q-type-tag"><Icon name="eye" size={14} /> Look-alikes: look closely</p>}
      <Choices {...props} />
    </>
  );
}

/** The 4 options. After answering: the right one green, a wrong pick red, the rest dimmed. */
function Choices({ question, result, selected, disabled, onAnswer }: Props) {
  const jp = question.type !== 'mcq' || /[\u3040-\u30ff]/.test(question.options[0] ?? '');
  return (
    <div className={`options ${jp ? 'options-jp' : ''}`}>
      {question.options.map((opt) => {
        let cls = 'option';
        if (result) {
          if (opt === result.correctAnswer) cls += ' correct';
          else if (opt === selected) cls += ' wrong';
          else cls += ' dimmed';
        }
        return (
          <button key={opt} className={cls} disabled={!!result || disabled} onClick={() => onAnswer(opt)}>
            <span className="option-text">{opt}</span>
            {result && opt === result.correctAnswer && (
              <span className="option-mark is-ok" aria-hidden="true">
                <Icon name="check" size={15} strokeWidth={2.3} />
              </span>
            )}
            {result && opt === selected && opt !== result.correctAnswer && (
              <span className="option-mark is-no" aria-hidden="true">
                <Icon name="x" size={15} strokeWidth={2.3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ listen ------------------------------ */

function japaneseVoice(): SpeechSynthesisVoice | null {
  return window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith('ja')) ?? null;
}

/** Read Japanese text aloud with the device's own voice (no audio files). */
export function speak(text: string) {
  const synth = window.speechSynthesis;
  if (!synth || !text) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP';
  u.rate = 0.8;
  const v = japaneseVoice();
  if (v) u.voice = v;
  synth.speak(u);
}

function ListenButton({ text }: { text: string }) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [noVoice, setNoVoice] = useState(false);
  const [playing, setPlaying] = useState(false);
  const played = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!supported) return;
    // Voices load late on some browsers; check once they're there.
    const check = () => setNoVoice(window.speechSynthesis.getVoices().length > 0 && !japaneseVoice());
    check();
    window.speechSynthesis.addEventListener?.('voiceschanged', check);
    // Try to play straight away; iOS may need the tap on the button instead.
    const t = setTimeout(() => speak(text), 250);
    return () => {
      clearTimeout(t);
      window.clearTimeout(played.current);
      window.speechSynthesis.removeEventListener?.('voiceschanged', check);
      window.speechSynthesis.cancel();
    };
  }, [text, supported]);
  const play = () => {
    speak(text);
    setPlaying(true);
    window.clearTimeout(played.current);
    played.current = window.setTimeout(() => setPlaying(false), 1100);
  };
  if (!supported)
    return (
      <p className="q-type-tag">
        <Icon name="sound-off" size={14} /> This browser can&apos;t play sound, so pick your best guess.
      </p>
    );
  return (
    <div className="listen">
      <button
        type="button"
        className={`listen-btn ${playing ? 'is-playing' : ''}`}
        onClick={play}
        aria-label="Play the sound"
      >
        <Icon name="sound" size={30} />
      </button>
      <span className="listen-copy">
        <b>Hear it</b>
        <span>
          Tap to play
          {noVoice ? ' · no Japanese voice on this device, so it may sound off' : ''}
        </span>
      </span>
    </div>
  );
}

/* ------------------------------ build ------------------------------ */

/** Tap tiles in order to spell the word; tap a placed tile to take it back. */
function BuildWord({ question, result, disabled, onAnswer }: Props) {
  const [picked, setPicked] = useState<number[]>([]);
  const word = picked.map((k) => question.options[k]).join('');
  const place = useCallback((k: number) => setPicked((p) => (p.includes(k) ? p : [...p, k])), []);
  const remove = useCallback((k: number) => setPicked((p) => p.filter((x) => x !== k)), []);
  const done = !!result;
  return (
    <div className="build">
      <div className={`build-slots ${done ? (result!.correct ? 'ok' : 'no') : ''}`} aria-live="polite" aria-label={`Your word: ${word || 'empty'}`}>
        {picked.length === 0 && !done && <span className="muted">Tap the tiles in order</span>}
        {picked.map((k) => (
          <button key={k} type="button" className="build-tile placed" disabled={done || disabled} onClick={() => remove(k)}>
            {question.options[k]}
          </button>
        ))}
      </div>
      {done && !result!.correct && (
        <p className="build-answer">
          Answer: <b>{result!.correctAnswer}</b>
        </p>
      )}
      <div className="build-tiles">
        {question.options.map((t, k) => (
          <button key={k} type="button" className="build-tile" disabled={done || disabled || picked.includes(k)} onClick={() => place(k)}>
            {t}
          </button>
        ))}
      </div>
      {!done && (
        <div className="row build-actions">
          <button type="button" className="ghost" disabled={!picked.length || disabled} onClick={() => setPicked([])}>
            Clear
          </button>
          <button type="button" className="primary" disabled={!picked.length || disabled} onClick={() => onAnswer(word)}>
            Check
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ type it ------------------------------ */

/**
 * Type the romaji. Phone keyboards' autocorrect and auto-capitals are off,
 * Enter checks, and the field scrolls into view above the keyboard.
 */
function TypeAnswer({ result, selected, disabled, onAnswer }: Props) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const done = !!result;
  const submit = () => {
    if (text.trim() && !done && !disabled) onAnswer(text.trim());
  };
  return (
    <form
      className="type-answer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <input
        ref={input}
        className={`type-input ${done ? (result!.correct ? 'ok' : 'no') : ''}`}
        value={done ? selected ?? text : text}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => setTimeout(() => input.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)}
        disabled={done || disabled}
        placeholder="Type in romaji, e.g. ka"
        aria-label="Your answer in romaji"
        autoFocus
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="done"
        maxLength={40}
      />
      {!done && (
        <button type="submit" className="primary" disabled={!text.trim() || disabled}>
          Check
        </button>
      )}
      {done && !result!.correct && (
        <p className="type-note">
          {result!.close ? <>So close: you typed <b>{selected}</b>, the answer is </> : <>The answer is </>}
          <b>{result!.correctAnswer}</b>.
        </p>
      )}
    </form>
  );
}
