import { SignIn, SignUp } from '@clerk/react';
import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { MemoryCurve } from '../components/MemoryCurve.js';
import './signin.css';

/**
 * Sign in and sign up. Clerk owns the credentials (Google OAuth; NFR-04), so
 * this page is the frame around its card: the product's promise on the left,
 * one task on the right. The same frame serves both routes, with the copy
 * swapped, so the two never look like different products.
 */

const APPEARANCE: ComponentProps<typeof SignIn>['appearance'] = {
  variables: {
    colorPrimary: '#2c4a6e',
    colorPrimaryForeground: '#faf3e6',
    colorBackground: '#fffdf7',
    colorForeground: '#241b16',
    colorMutedForeground: '#7c6a5a',
    colorInput: '#faf3e6',
    colorInputForeground: '#241b16',
    colorBorder: '#e6d7c3',
    colorDanger: '#b23a22',
    // Core 3 renders colorRing at full opacity; keep the old 15% focus ring.
    colorRing: 'rgba(44, 74, 110, 0.15)',
    fontFamily: "'Public Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontSize: '14px',
    borderRadius: '10px',
  },
  elements: {
    rootBox: { width: '100%' },
    cardBox: { width: '100%', boxShadow: 'none', border: 'none' },
    card: {
      width: '100%',
      padding: '0',
      backgroundColor: 'transparent',
      boxShadow: 'none',
      border: 'none',
    },
    logoBox: { display: 'none' },
    header: { display: 'none' },
    socialButtonsBlockButton: {
      height: '48px',
      border: '1px solid var(--border)',
      borderRadius: '10px',
      backgroundColor: 'var(--surface)',
      color: 'var(--text)',
      boxShadow: 'none',
      fontWeight: '700',
    },
    socialButtonsBlockButtonText: { fontSize: '13px', fontWeight: '700' },
    socialButtonsProviderIcon: { width: '18px', height: '18px' },
    dividerRow: { margin: '18px 0' },
    dividerLine: { backgroundColor: 'var(--border)' },
    dividerText: {
      color: 'var(--muted)',
      fontSize: '9px',
      fontWeight: '700',
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
    },
    formFieldLabel: {
      color: 'var(--muted)',
      fontSize: '9px',
      fontWeight: '800',
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
    },
    formFieldInput: {
      // Core 3 gives the input its own height rule; minHeight is what wins.
      height: '48px',
      minHeight: '48px',
      border: '1px solid var(--border)',
      borderRadius: '10px',
      backgroundColor: 'var(--bg)',
      color: 'var(--text)',
      fontSize: '15px',
    },
    formButtonPrimary: {
      height: '48px',
      borderRadius: '10px',
      backgroundColor: 'var(--text)',
      color: 'var(--bg)',
      fontSize: '13px',
      fontWeight: '800',
      boxShadow: 'none',
    },
    formButtonReset: { color: 'var(--muted)' },
    footer: {
      marginTop: '18px',
      paddingTop: '14px',
      borderTop: '1px solid var(--border)',
      backgroundColor: 'transparent',
    },
    footerAction: { fontSize: '11px' },
    footerActionText: { color: 'var(--muted)' },
    footerActionLink: { color: 'var(--primary)', fontWeight: '700' },
    identityPreview: {
      border: '1px solid var(--border)',
      borderRadius: '10px',
      backgroundColor: 'var(--bg)',
    },
    otpCodeFieldInput: {
      border: '1px solid var(--border)',
      borderRadius: '8px',
      backgroundColor: 'var(--bg)',
      color: 'var(--text)',
    },
    alert: {
      border: '1px solid color-mix(in srgb, var(--no) 30%, var(--border))',
      backgroundColor: 'var(--no-soft)',
      color: 'var(--no)',
    },
  },
};

function AuthStory() {
  return (
    <section className="signin-story" aria-label="About Adaptive Learning">
      <div className="signin-brand">
        <span className="signin-mark" aria-hidden="true">
          あ
        </span>
        <span>Adaptive Learning</span>
      </div>

      <div className="signin-pitch">
        <span className="signin-eyebrow">Spaced practice · Japanese</span>
        <h1>Stop deciding what to revise.</h1>
        <p>
          Every answer moves the next review. The app schedules the words you&apos;re about to
          forget and gives you one plan each day — what&apos;s due, what&apos;s new, and when to
          stop.
        </p>
      </div>

      <div className="signin-curve">
        <MemoryCurve />
      </div>

      <p className="signin-foot">Hiragana to kanji · one plan a day · works on a phone</p>
    </section>
  );
}

function AuthShell({ mode, children }: { mode: 'in' | 'up'; children: ReactNode }) {
  const signIn = mode === 'in';

  return (
    <div className="signin">
      <AuthStory />
      <section className="signin-panel-wrap">
        <div className="signin-panel">
          <span className="signin-kicker">{signIn ? 'Sign in' : 'Create account'}</span>
          <h2>{signIn ? 'Welcome back.' : 'Start your first plan.'}</h2>
          <p className="signin-sub">
            {signIn
              ? 'Use your Google account to continue. This app never sees your password.'
              : 'Use your Google account. Your first lesson starts right after this.'}
          </p>

          {children}

          <p className="signin-note">
            Sign-in is handled by Clerk. This app stores your name, email and practice data, and
            nothing else.
          </p>
          <p className="signin-legal">
            By continuing you agree to the <Link to="/terms">Terms of Service</Link> and{' '}
            <Link to="/privacy">Privacy Policy</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}

export function SignInPage() {
  return (
    <AuthShell mode="in">
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/"
        appearance={APPEARANCE}
      />
    </AuthShell>
  );
}

export function SignUpPage() {
  return (
    <AuthShell mode="up">
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/"
        appearance={APPEARANCE}
      />
    </AuthShell>
  );
}
