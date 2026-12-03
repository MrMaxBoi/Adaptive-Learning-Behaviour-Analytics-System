import { useId, useState, type ReactNode } from 'react';
import { CARD_INFO } from './cardInfo.js';

/**
 * One dashboard metric: a title, the plain-language sentence (FR-51), and a
 * chart/children below. The sentence is the primary content: learners read
 * it without decoding a chart (NFR-07). `info` adds an ⓘ button in the
 * header that opens a short plain-language explainer inside the card.
 */
export function MetricCard({
  title,
  sentence,
  className,
  info,
  children,
}: {
  title: string;
  sentence: string;
  className?: string;
  info?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className={`metric ${className ?? ''}`}>
      <CardHead title={title} info={info ?? CARD_INFO[title]} />
      <p className="sentence">{renderBold(sentence)}</p>
      {children && <div className="chart">{children}</div>}
    </section>
  );
}

/** Card title with an optional ⓘ toggle; the explainer opens under the title. */
export function CardHead({ title, info }: { title: string; info?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div className="card-head">
        <h3>{title}</h3>
        {info && (
          <button
            type="button"
            className={`info-btn ${open ? 'open' : ''}`}
            aria-expanded={open}
            aria-controls={id}
            aria-label={open ? `Hide what "${title}" means` : `What does "${title}" mean?`}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? '×' : 'i'}
          </button>
        )}
      </div>
      {info && open && (
        <div id={id} className="info-panel" role="note">
          {info}
        </div>
      )}
    </>
  );
}

/** Render **bold** spans from the insight sentences without a markdown dep. */
export function renderBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>,
  );
}
