import './skeleton.css';

/**
 * Shared loading placeholders. Each skeleton mirrors the block it replaces --
 * page head, verdict, card grid -- so the content lands in the space already
 * reserved for it instead of pushing the page around.
 */

export function Skeleton({
  width = '100%',
  height = '10px',
  radius,
  className,
}: {
  width?: string;
  height?: string;
  radius?: string;
  className?: string;
}) {
  return (
    <span
      className={className ? `sk ${className}` : 'sk'}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}

/** The frame every pillar page uses: back link, title, verdict, two visuals. */
export function PillarSkeleton() {
  return (
    <div className="dash pillar sk-wrap" aria-busy="true">
      <span className="sk-sr">Loading this page…</span>
      <Skeleton width="112px" height="11px" className="sk-back" />
      <header className="dash-head">
        <Skeleton width="190px" height="36px" radius="6px" />
      </header>
      <div className="sk-card sk-verdict">
        <Skeleton width="78px" height="9px" />
        <Skeleton width="72%" height="26px" radius="6px" className="sk-gap" />
        <Skeleton width="100%" height="10px" className="sk-gap" />
        <Skeleton width="86%" height="10px" className="sk-line" />
        <Skeleton width="58%" height="10px" className="sk-line" />
      </div>
      <div className="pillar-grid">
        <div className="sk-card sk-panel" />
        <div className="sk-card sk-panel" />
      </div>
    </div>
  );
}

/** Topic detail: back link, medal and title, one action, then the tile grid. */
export function DetailSkeleton() {
  return (
    <div className="dash pillar topic-page sk-wrap" aria-busy="true">
      <span className="sk-sr">Loading this topic…</span>
      <Skeleton width="112px" height="11px" className="sk-back" />
      <header className="topic-head">
        <div className="topic-head-main">
          <Skeleton width="76px" height="76px" radius="50%" />
          <div className="topic-head-copy">
            <Skeleton width="58px" height="9px" />
            <Skeleton width="70%" height="34px" radius="6px" className="sk-gap" />
            <Skeleton width="55%" height="10px" className="sk-gap" />
          </div>
        </div>
      </header>
      <div className="topic-action">
        <Skeleton width="100%" height="48px" radius="10px" />
      </div>
      <section className="topic-items">
        <header className="topic-items-head">
          <h2>Items</h2>
          <Skeleton width="56px" height="10px" />
        </header>
        <TilesSkeleton />
      </section>
    </div>
  );
}

/** The item tiles alone, used while a topic's item list catches up. */
export function TilesSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="item-tiles sk-wrap" aria-busy="true">
      <span className="sk-sr">Loading items…</span>
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-card sk-tile" key={i}>
          <Skeleton width="62%" height="18px" radius="4px" />
          <Skeleton width="40%" height="8px" className="sk-line" />
          <Skeleton width="100%" height="4px" className="sk-gap" />
          <Skeleton width="52%" height="8px" className="sk-line" />
        </div>
      ))}
    </div>
  );
}

/** Profile: head, three fields, then the data section. */
export function ProfileSkeleton() {
  return (
    <div className="profile-page sk-wrap" aria-busy="true">
      <span className="sk-sr">Loading your profile…</span>
      <header className="profile-head">
        <div>
          <Skeleton width="58px" height="9px" />
          <Skeleton width="220px" height="38px" radius="6px" className="sk-gap" />
          <Skeleton width="170px" height="10px" className="sk-gap" />
        </div>
        <Skeleton width="78px" height="20px" radius="999px" />
      </header>
      <div className="profile-form">
        {[0, 1, 2].map((i) => (
          <div className="profile-field" key={i}>
            <Skeleton width="92px" height="9px" />
            <Skeleton width="100%" height="48px" radius="10px" className="sk-gap" />
          </div>
        ))}
      </div>
      <section className="profile-data">
        <Skeleton width="110px" height="22px" radius="4px" />
        <Skeleton width="88%" height="10px" className="sk-gap" />
        <Skeleton width="100%" height="44px" radius="10px" className="sk-gap" />
      </section>
    </div>
  );
}

/** The question sheet forming, while a session is picked. */
export function PracticeSkeleton() {
  return (
    <div className="sk-practice sk-wrap" aria-busy="true">
      <span className="sk-sr">Getting your session ready…</span>
      <Skeleton width="100%" height="2px" />
      <Skeleton width="58%" height="30px" radius="6px" className="sk-gap" />
      <div className="sk-options">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} width="100%" height="56px" radius="10px" />
        ))}
      </div>
    </div>
  );
}
