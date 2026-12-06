import { useCallback, useId, useState, type ReactNode } from 'react';
import { CARD_INFO, isInfoSpec, type InfoSpec } from './cardInfo.js';
import { Modal } from './Modal.js';
import { Icon } from './ui/Icon.js';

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
  info?: ReactNode | InfoSpec;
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

/** The ⓘ pop-up body: What it shows, How to read it (with an example), What to do. */
export function InfoBody({ info }: { info: ReactNode | InfoSpec }) {
  if (!isInfoSpec(info)) return <div className="info-sec info-plain">{info}</div>;
  return (
    <>
      <div className="info-sec">
        <span className="info-icon info-icon-shows" aria-hidden="true"><Icon name="eye" size={14} /></span>
        <div><h4>What it shows</h4><div>{info.shows}</div></div>
      </div>
      <div className="info-sec">
        <span className="info-icon info-icon-read" aria-hidden="true"><Icon name="book" size={14} /></span>
        <div>
          <h4>How to read it</h4>
          <div>{info.read}</div>
          {info.example && <div className="info-example">{info.example}</div>}
        </div>
      </div>
      {info.todo && (
        <div className="info-sec">
          <span className="info-icon info-icon-todo" aria-hidden="true"><Icon name="arrow" size={14} /></span>
          <div><h4>What to do</h4><div>{info.todo}</div></div>
        </div>
      )}
    </>
  );
}

/** A button in a card's top-right corner that opens something other than the "?" explainer. */
export interface CardAction {
  icon: string;
  label: string;
  onClick: () => void;
}

/**
 * The "?" pill on its own, with the same explainer pop-up used in a card head.
 * Lets a page put the same button next to a heading that is not a card title.
 */
export function InfoButton({
  title,
  info,
  label,
  icon,
  className,
}: {
  title: string;
  info: ReactNode | InfoSpec;
  /** Accessible label; defaults to "What does ... mean?". */
  label?: string;
  /** Optional face shown in the pop-up title, so it is about this thing. */
  icon?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        className={`pill-btn ${className ?? ''}`}
        aria-haspopup="dialog"
        aria-label={label ?? `What does "${title}" mean?`}
        onClick={() => setOpen(true)}
      >
        ?
      </button>
      {open && (
        <Modal onClose={close} labelledBy={id} className="info-modal">
          <h3 id={id} className={`info-title ${icon ? 'has-icon' : ''}`}>
            {icon && <span className="info-title-icon" aria-hidden="true">{icon}</span>}
            {title}
          </h3>
          <InfoBody info={info} />
        </Modal>
      )}
    </>
  );
}

/**
 * Card title with one button on the right, always the same pill shape:
 * "?" opens the explainer pop-up; an `action` (e.g. ⚖️) opens its own pop-up.
 */
export function CardHead({ title, info, action }: { title: string; info?: ReactNode | InfoSpec; action?: CardAction }) {
  return (
    <div className="card-head">
      <h3>{title}</h3>
      {action ? (
        <button type="button" className="pill-btn" aria-haspopup="dialog" aria-label={action.label} title={action.label} onClick={action.onClick}>
          <span aria-hidden="true">{action.icon}</span>
        </button>
      ) : (
        info && <InfoButton title={title} info={info} />
      )}
    </div>
  );
}

/** Render **bold** spans from the insight sentences without a markdown dep. */
export function renderBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>,
  );
}
