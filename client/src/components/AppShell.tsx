import { UserButton } from '@clerk/clerk-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';

const LINKS = [
  { to: '/', label: 'Dashboard', icon: '◧', end: true },
  { to: '/practice', label: 'Practice', icon: '✎', end: false },
  { to: '/profile', label: 'Profile', icon: '☺', end: false },
];

/**
 * App frame. Tablets and desktops get a sticky top bar with pill links; phones
 * get a compact top bar plus a bottom tab bar within thumb reach (CSS decides
 * which nav is visible, so there is one source of links).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-full">Adaptive Learning</span>
          <span className="brand-short">AL</span>
        </div>
        <nav className="nav nav-top" aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <UserButton afterSignOutUrl="/sign-in" />
      </header>
      <main className="content">{children}</main>
      <nav className="tabbar" aria-label="Main">
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <span className="tab-icon" aria-hidden>
              {l.icon}
            </span>
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
