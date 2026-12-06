import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import './skeleton.css';

/**
 * A 2px rule at the top of the viewport while a page's first data load is in
 * flight. Delayed so a fast query never flashes, and held briefly so the bar
 * cannot blink; background refetches are ignored.
 */
const SHOW_DELAY = 150;
const MIN_VISIBLE = 300;

export function RouteProgress() {
  const pending = useIsFetching({ predicate: (query) => query.state.status === 'pending' }) > 0;
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (pending && !visible) {
      timer = setTimeout(() => {
        shownAt.current = performance.now();
        setVisible(true);
      }, SHOW_DELAY);
    } else if (!pending && visible) {
      const elapsed = performance.now() - shownAt.current;
      timer = setTimeout(() => setVisible(false), Math.max(0, MIN_VISIBLE - elapsed));
    }

    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [pending, visible]);

  if (!visible) return null;

  return (
    <div className={`route-progress${pending ? ' is-active' : ' is-done'}`} role="presentation">
      <span />
    </div>
  );
}
