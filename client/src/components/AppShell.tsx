import { UserButton } from '@clerk/clerk-react';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { Icon, type IconName } from './ui/Icon.js';

const LINKS: Array<{ to: string; label: string; icon: IconName; end: boolean }> = [
  { to: '/', label: 'Dashboard', icon: 'home', end: true },
  { to: '/practice', label: 'Practice', icon: 'practice', end: false },
  { to: '/profile', label: 'Profile', icon: 'profile', end: false },
];
const EDUCATOR_LINK = { to: '/educator', label: 'Class', icon: 'class' as IconName, end: false };

/**
 * App frame. Tablets and desktops get a sticky top bar with pill links; phones
 * get a compact top bar plus a bottom tab bar within thumb reach (CSS decides
 * which nav is visible, so there is one source of links). Educators get an
 * extra Class link; the server enforces the role either way (NFR-05).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const api = useApi();
  const { pathname } = useLocation();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const links = me.data?.role === 'educator' ? [...LINKS, EDUCATOR_LINK] : LINKS;
  // Pillar pages live under the dashboard, so keep its tab lit there.
  const cls = (to: string) => ({ isActive }: { isActive: boolean }) =>
    isActive || (to === '/' && pathname.startsWith('/progress')) ? 'active' : '';

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-full">Adaptive Learning</span>
        </div>
        <nav className="nav nav-top" aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={cls(l.to)}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <UserButton afterSignOutUrl="/sign-in" />
      </header>
      <main className="content">{children}</main>
      <nav className="tabbar" aria-label="Main">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={cls(l.to)}>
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
