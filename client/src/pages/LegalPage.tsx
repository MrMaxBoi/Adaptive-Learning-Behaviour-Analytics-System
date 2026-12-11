import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL_UPDATED, LEGAL_VERSION } from '@fyp/shared';
import './legal.css';

/**
 * The two legal pages, reachable signed in or out. Short, specific and true to
 * this build: Clerk for identity, MongoDB Atlas for data, OpenRouter for the
 * AI summary, no analytics and no advertising. Version and date are stated on
 * the page so a later change is visible.
 */

const UPDATED = `${LEGAL_UPDATED} · version ${LEGAL_VERSION}`;

function LegalLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="legal">
      <header className="legal-bar">
        <Link to="/" className="legal-brand">
          <span className="legal-mark" aria-hidden="true">
            あ
          </span>
          <span>Adaptive Learning</span>
        </Link>
        <Link to="/" className="legal-home">
          ← Home
        </Link>
      </header>

      <main className="legal-main">
        <header className="legal-head">
          <span className="legal-eyebrow">Legal</span>
          <h1>{title}</h1>
          <p className="legal-meta">Effective {UPDATED}</p>
        </header>

        <div className="legal-body">{children}</div>

        <footer className="legal-foot">
          <span>Adaptive Learning · a final-year project</span>
          <span>
            <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
          </span>
        </footer>
      </main>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalLayout title="Terms of Service">
      <p>
        These terms are a short agreement between you and the Adaptive Learning project (“the
        app”). By signing in or using the app, you agree to them. If you do not agree, please do
        not use the app.
      </p>

      <section>
        <h2>1. What this is</h2>
        <p>
          Adaptive Learning is a final-year university project: a Japanese practice app that
          schedules reviews from your answers. It is not a commercial service, and it is not a
          substitute for a teacher, a textbook or an exam board.
        </p>
      </section>

      <section>
        <h2>2. Your account</h2>
        <p>
          You sign in with Google through Clerk. You must be old enough to consent to an online
          service where you live, or have permission from a parent, guardian or teacher. Keep
          your Google account secure — you are responsible for activity under your account.
        </p>
      </section>

      <section>
        <h2>3. Acceptable use</h2>
        <p>Use the app for your own learning. Please do not:</p>
        <ul>
          <li>try to break, overload or reverse-engineer the app;</li>
          <li>scrape, copy or redistribute the question bank;</li>
          <li>share your account or impersonate another learner;</li>
          <li>upload unlawful or harmful content, or use the app to harass anyone.</li>
        </ul>
      </section>

      <section>
        <h2>4. Content and estimates</h2>
        <p>
          The questions and explanations are written for this project. Memory percentages, due
          dates, streaks and the AI-written summary are estimates, not guarantees. The summary
          can be wrong; use it as guidance, not fact. Content, scheduling and the interface may
          change at any time.
        </p>
      </section>

      <section>
        <h2>5. Your data</h2>
        <p>
          The <Link to="/privacy">Privacy Policy</Link> explains what is stored and why. In
          short: your account details, your answers, and the learning state built from them. The
          app records which version of these terms you accepted and when. You can download every
          answer you have given from Profile.
        </p>
      </section>

      <section>
        <h2>6. Availability and changes</h2>
        <p>
          This is a student project. It may be unavailable, change or be discontinued without
          notice. These terms may be updated; the version and date above will change, and
          continuing to use the app means you accept the new version.
        </p>
      </section>

      <section>
        <h2>7. Ending use</h2>
        <p>
          You can stop using the app at any time. To have your account and learning data deleted,
          contact the project maintainer.
        </p>
      </section>

      <section>
        <h2>8. Liability</h2>
        <p>
          The app is provided “as is”. To the extent the law allows, the project owner is not
          liable for indirect or consequential loss, or for decisions you make from the app’s
          estimates. Nothing here limits rights you have under mandatory law.
        </p>
      </section>

      <section>
        <h2>9. Contact</h2>
        <p>
          Questions about these terms, or a request to delete your data: contact the project
          maintainer through the contact details on the project repository.
        </p>
      </section>
    </LegalLayout>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p>
        This page explains what the app stores, who processes it, and what you can ask us to do.
        It covers the learner app and the educator view.
      </p>

      <section>
        <h2>1. What we collect</h2>
        <ul>
          <li>
            <b>Account.</b> Your name and email from Google through Clerk, your role (learner or
            educator), and, if an administrator assigns you to a class, its class code.
          </li>
          <li>
            <b>Practice.</b> The questions shown, the answer you chose, whether it was right, how
            long you took, the session it belonged to, and the memory state derived from them
            (mastery, recall estimate, next review).
          </li>
          <li>
            <b>Preferences.</b> Your display name, daily goal, whether you have seen the intro,
            and which version of these legal pages you accepted and when.
          </li>
          <li>
            <b>Browser storage.</b> Clerk keeps you signed in with a session cookie and browser
            storage. The app also keeps one small local flag so a practice hint is not shown
            again.
          </li>
        </ul>
        <p>We do not run analytics, advertising or third-party trackers.</p>
      </section>

      <section>
        <h2>2. Why we use it</h2>
        <p>
          To choose the next question, schedule reviews, show your progress, and let an educator
          see class totals. We rely on performing the service you asked for and on the project’s
          legitimate interest in operating and improving it.
        </p>
      </section>

      <section>
        <h2>3. Who processes it</h2>
        <ul>
          <li>
            <b>Clerk</b> handles sign-in with Google. We never see your Google password.
          </li>
          <li>
            <b>MongoDB Atlas</b> stores the account, practice records and learning state.
          </li>
          <li>
            <b>OpenRouter</b> is used only when the AI summary is enabled. The app sends a
            structured summary: accuracy and trends, weakest topic names, at-risk item labels,
            due counts and any pillar verdicts that need attention. It never sends your name,
            email, raw answers or free text. The returned sentences are shown on Home; they are
            not used to grade or schedule anything.
          </li>
        </ul>
        <p>We do not sell your data.</p>
      </section>

      <section>
        <h2>4. Classes and educators</h2>
        <p>
          If your account is assigned to a class, your educator sees class totals and a per-learner
          view under a term-stable pseudonym, never your name or email. They can open one learner's
          topics and the questions that learner missed. The CSV export uses labels that are
          reshuffled on every download and contains no name, email, user id or Clerk id.
        </p>
      </section>

      <section>
        <h2>5. Cookies</h2>
        <p>
          Clerk uses a session cookie to keep you signed in. It is strictly necessary, which is
          why there is no cookie banner: there are no optional or advertising cookies to consent
          to.
        </p>
      </section>

      <section>
        <h2>6. How long we keep it</h2>
        <p>
          Account and learning data are kept while your account exists. If you ask for deletion,
          the account and its learning records are removed. A CSV you downloaded is yours to
          keep.
        </p>
      </section>

      <section>
        <h2>7. Your choices</h2>
        <p>
          You can download your answers from Profile, correct your name there, and
          ask the project maintainer for a copy or deletion of your data. Depending on where you
          live, you may also have rights to access, correct, delete, restrict or object to
          processing; we will respond within a reasonable time.
        </p>
      </section>

      <section>
        <h2>8. Children</h2>
        <p>
          The app is not directed at children under 13. If it is used in a classroom, the
          educator and school are responsible for the permissions required in their jurisdiction.
        </p>
      </section>

      <section>
        <h2>9. Changes</h2>
        <p>
          If this policy changes, the version and date above will change. Continuing to use the
          app after a change means the new policy applies.
        </p>
      </section>

      <section>
        <h2>10. Contact</h2>
        <p>
          Questions about this policy, or a request to access or delete your data: contact the
          project maintainer through the contact details on the project repository.
        </p>
      </section>
    </LegalLayout>
  );
}
