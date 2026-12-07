import { ClerkLoading, RedirectToSignIn, Show } from '@clerk/react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.js';
import { EducatorPage } from './pages/EducatorPage.js';
import { HomePage } from './pages/HomePage.js';
import { PrivacyPage, TermsPage } from './pages/LegalPage.js';
import { PracticePage } from './pages/PracticePage.js';
import { ProfilePage } from './pages/ProfilePage.js';
import { SignInPage, SignUpPage } from './pages/SignInPage.js';
import { AcceptTermsPage, BootSplash, OnboardingGate, WelcomePage } from './pages/WelcomePage.js';
import { AccuracyPage } from './pages/progress/AccuracyPage.js';
import { DesignPage } from './pages/design/DesignPage.js';
import { HabitsPage } from './pages/progress/HabitsPage.js';
import { MemoryPage } from './pages/progress/MemoryPage.js';
import { TopicDetailPage } from './pages/progress/TopicDetailPage.js';
import { TopicsPage } from './pages/progress/TopicsPage.js';

/**
 * Route table. Clerk's <Show> gates the app (Core 3 replaced SignedIn/SignedOut):
 * an unauthenticated visitor is redirected to our own sign-in page; a signed-in
 * learner lands on the dashboard. The practice screen and dashboard live inside
 * the shared shell.
 */
export function App() {
  return (
    <>
      {/* Clerk renders nothing until the session resolves; this is the only
          moment a logo screen is honest. It is not shown on navigation. */}
      <ClerkLoading>
        <BootSplash />
      </ClerkLoading>
      <Routes>
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route
          path="/*"
          element={
            <>
              <Show when="signed-in">
                <OnboardingGate>
                  <Routes>
                    {/* First run lives outside the shell: no nav, one decision per screen. */}
                    <Route path="/welcome" element={<WelcomePage />} />
                    <Route path="/accept-terms" element={<AcceptTermsPage />} />
                    {/* Home uses the same frame; `flush` lets its own paper
                        container own the width. */}
                    <Route
                      path="/"
                      element={
                        <AppShell flush>
                          <HomePage />
                        </AppShell>
                      }
                    />
                    {/* Reference page for the warm tokens and primitives. */}
                    <Route path="/design" element={<DesignPage />} />
                    <Route
                      path="*"
                      element={
                        <AppShell>
                          <Routes>
                            <Route path="/progress/memory" element={<MemoryPage />} />
                            <Route path="/progress/topics" element={<TopicsPage />} />
                            <Route
                              path="/progress/topics/:skillId"
                              element={<TopicDetailPage />}
                            />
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
                </OnboardingGate>
              </Show>
              <Show when="signed-out">
                <RedirectToSignIn />
              </Show>
            </>
          }
        />
      </Routes>
    </>
  );
}
