import { UserButton } from '@clerk/clerk-react';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { Icon, type IconName } from './ui/Icon.js';
import { RouteProgress } from './ui/RouteProgress.js';
import { TopBar } from './ui/index.js';

type NavItem = { to: string; label: string; icon: IconName; end: boolean };

const LINKS: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/practice', label: 'Practice', icon: 'practice', end: false },
  { to: '/progress/topics', label: 'Topics', icon: 'topics', end: false },
  { to: '/profile', label: 'Profile', icon: 'profile', end: false },
];
const EDUCATOR_LINK: NavItem = { to: '/educator', label: 'Class', icon: 'class', end: false };

/**
 * One frame for every signed-in page, Home included. The warm TopBar is the
 * only brand and the only nav: desktop and tablet get its text links, phones
 * hide them and use the bottom tab bar with the same destinations.
 *
 * `flush` lets a page own its horizontal measure and top padding (Home already
 * has its own inner container), while the bar and tab bar stay identical.
 */
export function AppShell({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  const api = useApi();
  const { pathname } = useLocation();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const links = me.data?.role === 'educator' ? [...LINKS, EDUCATOR_LINK] : LINKS;

  // Memory, Accuracy and Habits have no tab of their own, so they roll up to
  // Home. Topics is the one /progress route with its own tab.
  const active = (to: string, matched: boolean) => {
    if (to === '/') {
      return (
        pathname === '/' ||
        (pathname.startsWith('/progress') && !pathname.startsWith('/progress/topics'))
      );
    }
    if (to === '/progress/topics') return pathname.startsWith('/progress/topics');
    return matched;
  };
  const linkClass = (l: NavItem) => ({ isActive }: { isActive: boolean }) =>
    active(l.to, isActive) ? 'active' : '';

  return (
    <div className="shell theme-warm">
      <RouteProgress />
      <TopBar
        home="/"
        nav={links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={linkClass(l)}>
            {l.label}
          </NavLink>
        ))}
        right={<UserButton afterSignOutUrl="/sign-in" />}
      />
      <main className={flush ? 'content content-flush' : 'content'}>{children}</main>
      <nav className="tabbar" aria-label="Main">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={linkClass(l)}>
            <span className="tab-icon" aria-hidden>
              <Icon name={l.icon} size={20} />
            </span>
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
