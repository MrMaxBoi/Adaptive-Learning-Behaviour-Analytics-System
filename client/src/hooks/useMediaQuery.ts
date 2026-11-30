import { useEffect, useState } from 'react';

/** Track a CSS media query, e.g. useMediaQuery('(max-width: 639px)'). */
export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Phone-sized viewport (matches the CSS breakpoint in styles.css). */
export const PHONE = '(max-width: 639px)';
