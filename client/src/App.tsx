import { SignedIn, SignedOut, RedirectToSignIn } from '@clerk/clerk-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { EducatorPage } from './pages/EducatorPage.js';
import { PracticePage } from './pages/PracticePage.js';
import { ProfilePage } from './pages/ProfilePage.js';
import { SignInPage } from './pages/SignInPage.js';
import { AccuracyPage } from './pages/progress/AccuracyPage.js';
import { DesignPage } from './pages/design/DesignPage.js';
import { HabitsPage } from './pages/progress/HabitsPage.js';
import { MemoryPage } from './pages/progress/MemoryPage.js';
import { HomePrototypePage } from './pages/prototype/HomePrototype.js';
import { TopicDetailPage } from './pages/progress/TopicDetailPage.js';
import { TopicsPage } from './pages/progress/TopicsPage.js';

/**
 * Route table. Clerk's <SignedIn>/<SignedOut> gate the app: an unauthenticated
 * visitor is redirected to Clerk's hosted sign-in; a signed-in learner lands on
 * the dashboard. The practice screen and dashboard live inside the shared shell.
 */
export function App() {
  return (
    <Routes>
      <Route path="/sign-in/*" element={<SignInPage />} />
      <Route
        path="/*"
        element={
          <>
            <SignedIn>
              <Routes>
                {/* Scratch prototype: full-bleed warm theme, outside the shell. */}
                <Route path="/prototype" element={<Navigate to="/prototype/home" replace />} />
                <Route path="/prototype/home" element={<HomePrototypePage />} />
                {/* Reference page for the warm tokens and primitives. */}
                <Route path="/design" element={<DesignPage />} />
                <Route
                  path="*"
                  element={
                    <AppShell>
                      <Routes>
                        <Route path="/" element={<DashboardPage />} />
                        <Route path="/progress/memory" element={<MemoryPage />} />
                        <Route path="/progress/topics" element={<TopicsPage />} />
                        <Route path="/progress/topics/:skillId" element={<TopicDetailPage />} />
                        <Route path="/progress/accuracy" element={<AccuracyPage />} />
                        <Route path="/progress/habits" element={<HabitsPage />} />
                        <Route path="/practice" element={<PracticePage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/educator" element={<EducatorPage />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                      </Routes>
                    </AppShell>
                  }
                />
              </Routes>
            </SignedIn>
            <SignedOut>
              <RedirectToSignIn />
            </SignedOut>
          </>
        }
      />
    </Routes>
  );
}
