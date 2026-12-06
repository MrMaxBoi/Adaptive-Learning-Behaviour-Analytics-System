import { Link } from 'react-router-dom';
import {
  Button,
  EmptyState,
  Eyebrow,
  InstrumentBar,
  InstrumentMatrix,
  InstrumentSpark,
  InstrumentWeek,
  ReadoutCard,
  ReadoutGrid,
  StatusDot,
  TopBar,
} from '../../components/ui/index.js';
import './design.css';

/**
 * Reference page for the warm layer. It is outside the AppShell so the tokens
 * and primitives can be judged on their own; Home is the only screen that
 * consumes the primitives directly.
 */

const PALETTE = [
  { name: 'Paper', token: '--w-paper', css: 'var(--w-paper)', hex: '#FAF3E6', use: 'Page' },
  { name: 'Paper 2', token: '--w-paper-2', css: 'var(--w-paper-2)', hex: '#F1E6D4', use: 'Wells' },
  { name: 'Surface', token: '--w-surface', css: 'var(--w-surface)', hex: '#FFFDF7', use: 'Cards' },
  { name: 'Ink', token: '--w-ink', css: 'var(--w-ink)', hex: '#241B16', use: 'Text, buttons' },
  { name: 'Muted', token: '--w-muted', css: 'var(--w-muted)', hex: '#7C6A5A', use: 'Labels' },
  { name: 'Line', token: '--w-line', css: 'var(--w-line)', hex: '#E6D7C3', use: 'Rules' },
  { name: 'Accent', token: '--w-accent', css: 'var(--w-accent)', hex: '#2C4A6E', use: 'Needs you' },
  { name: 'Risk', token: '--w-risk', css: 'var(--w-risk)', hex: '#B23A22', use: 'At risk, wrong' },
  { name: 'Warn', token: '--w-warn', css: 'var(--w-warn)', hex: '#A8741A', use: 'Watch, new' },
  { name: 'OK', token: '--w-ok', css: 'var(--w-ok)', hex: '#4C6844', use: 'Good' },
];

export function DesignPage() {
  return (
    <div className="theme-warm design">
      <TopBar
        badge="Design system"
        home="/design"
        nav={
          <>
            <Link to="/">Home</Link>
            <Link to="/practice">Practice</Link>
            <Link to="/progress/topics">Topics</Link>
          </>
        }
        right={
          <Link className="w-exit" to="/">
            ← Back to app
          </Link>
        }
      />

      <div className="design-inner">
        <header className="design-head">
          <Eyebrow>Warm layer</Eyebrow>
          <h1>Paper, ink, indigo.</h1>
          <p className="design-lead">
            One token set, one primitive set, one reference page. Everything here is scoped to{' '}
            <code>.theme-warm</code>; the app shell uses the same layer, and Home is the only screen
            that consumes these primitives directly.
          </p>
        </header>

        <section className="design-section">
          <h2 className="design-h2">Palette</h2>
          <div className="design-swatches">
            {PALETTE.map((p) => (
              <div className="swatch" key={p.token}>
                <div className="chip" style={{ background: p.css }} />
                <div className="meta">
                  <b>{p.name}</b>
                  <code>{p.hex}</code>
                  <em>
                    {p.token} · {p.use}
                  </em>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="design-section">
          <h2 className="design-h2">Type</h2>
          <div className="design-type">
            <div className="t">
              <span className="label">Display · Georgia · 42</span>
              <div className="display">Good afternoon, Chan</div>
            </div>
            <div className="t">
              <span className="label">Section · Georgia · 26</span>
              <div className="h2">Start with the N5 numbers.</div>
            </div>
            <div className="t">
              <span className="label">Body · UI sans · 13</span>
              <p className="body">
                Short, regular practice beats long, rare sessions. The page is a briefing, not a
                report.
              </p>
            </div>
            <div className="t">
              <span className="label">Eyebrow · 9 uppercase · 0.14em</span>
              <Eyebrow>Today · clear the deck</Eyebrow>
            </div>
          </div>
        </section>

        <section className="design-section">
          <h2 className="design-h2">Actions and status</h2>
          <div className="design-actions">
            <Button to="/">Start 26 reviews →</Button>
            <Button variant="ghost" to="/practice">
              See what&apos;s due
            </Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="design-status">
            <StatusDot status="act" />
            <StatusDot status="watch" />
            <StatusDot status="good" />
            <StatusDot status="new" />
            <span className="design-status-note">
              Red is not a status here; it is reserved for risk and wrong answers.
            </span>
          </div>
        </section>

        <section className="design-section">
          <h2 className="design-h2">Readout cards</h2>
          <ReadoutGrid>
            <ReadoutCard
              index="01"
              name="Memory"
              status="act"
              value="13"
              denominator="/37"
              unit="holding"
              qualifier={<span className="neg">25 slipping</span>}
              instrument={
                <InstrumentBar
                  segments={[
                    { value: 10, tone: 'ok' },
                    { value: 3, tone: 'warn' },
                    { value: 24, tone: 'risk' },
                  ]}
                />
              }
            />
            <ReadoutCard
              index="02"
              name="Topics"
              status="watch"
              value="7"
              denominator="/27"
              unit="opened"
              qualifier="5 mastered"
              instrument={<InstrumentMatrix total={27} mastered={5} opened={7} />}
            />
            <ReadoutCard
              index="03"
              name="Accuracy"
              status="act"
              value="69"
              denominator="%"
              unit="right"
              qualifier="2.8s typical"
              instrument={<InstrumentSpark values={[62, 64, 61, 70, 68, 74, 71, 69]} />}
            />
            <ReadoutCard
              index="04"
              name="Consistency"
              status="good"
              value="5"
              denominator="/7"
              unit="days"
              qualifier="3-day streak"
              instrument={
                <InstrumentWeek
                  days={[
                    { date: 'mon', active: true },
                    { date: 'tue', active: true },
                    { date: 'wed', active: true },
                    { date: 'thu', active: true },
                    { date: 'fri', active: true },
                    { date: 'sat', active: false },
                    { date: 'sun', active: false },
                  ]}
                />
              }
            />
          </ReadoutGrid>
        </section>

        <section className="design-section">
          <h2 className="design-h2">Empty state</h2>
          <EmptyState title="Nothing due today">
            The next reviews will appear here as they come up. Rest is part of the plan.
          </EmptyState>
        </section>

        <p className="design-note">
          Tokens live in <code>client/src/theme.css</code>; primitives in{' '}
          <code>client/src/components/ui</code>. A page opts in with <code>.theme-warm</code>. The
          live Home and this page are the only consumers so far.
        </p>
      </div>
    </div>
  );
}
