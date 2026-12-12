import type {
  AbandonSessionResponse,
  AccuracyDiagnosisResponse,
  ActiveSessionResponse,
  CoachNoteResponse,
  CreateSessionResponse,
  DashboardSummaryResponse,
  ClassLearnerDetailResponse,
  EducatorOverviewResponse,
  FinishSessionResponse,
  HabitCalendarResponse,
  HabitDayDetailResponse,
  InsightResponse,
  IntroResponse,
  IntroSeenResponse,
  ItemsResponse,
  MemoryPageResponse,
  MeResponse,
  OnboardingRequest,
  ProjectionResponse,
  StrategyName,
  SubmitAnswerResponse,
  TodayPlan,
  TopicsResponse,
  UpdateProfileRequest,
  VerdictsResponse,
} from '@fyp/shared';

/**
 * Typed API client for the practice + dashboard backend (§9). Every call goes
 * through `request`, which attaches the Clerk session token (NFR-04/05: the
 * backend trusts only the verified token, never a client-supplied user id) and
 * unwraps the uniform `{ error: { code, message } }` envelope.
 *
 * `getToken` is injected by the caller (from Clerk's useAuth) so this module
 * stays framework-light and unit-testable.
 */

const BASE = import.meta.env.VITE_API_BASE ?? '';

export class ApiRequestError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export type GetToken = () => Promise<string | null>;

async function request<T>(
  getToken: GetToken,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await getToken();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  // Calendar days (streak, habits grid) are the learner's days, not the
  // server's. The API validates the zone and falls back to its own clock.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (zone) headers.set('X-Time-Zone', zone);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${BASE}/api/v1${path}`, { ...init, headers });
  const text = await res.text();
  const body = text ? JSON.parse(text) : undefined;

  if (!res.ok) {
    const code = body?.error?.code ?? 'unknown';
    const message = body?.error?.message ?? res.statusText;
    throw new ApiRequestError(code, message, res.status);
  }
  return body as T;
}

/**
 * Fetch a CSV with the session token and hand it to the browser as a file.
 * A plain <a href> can't carry the Authorization header, hence the blob.
 */
async function downloadCsv(getToken: GetToken, path: string): Promise<void> {
  const token = await getToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${BASE}/api/v1${path}`, { headers });
  if (!res.ok) {
    const body = await res.json().catch(() => undefined);
    throw new ApiRequestError(body?.error?.code ?? 'unknown', body?.error?.message ?? res.statusText, res.status);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'export.csv';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function makeApi(getToken: GetToken) {
  return {
    getMe: () => request<MeResponse>(getToken, '/me'),
    updateMe: (patch: UpdateProfileRequest) =>
      request<MeResponse>(getToken, '/me', { method: 'PATCH', body: JSON.stringify(patch) }),
    /** First-run completion: records the name/goal and marks the intro seen. */
    completeOnboarding: (body: OnboardingRequest) =>
      request<MeResponse>(getToken, '/me/onboarding', {
        method: 'POST',
        body: JSON.stringify(body),
      }),

    createSession: (strategy?: StrategyName, focusSkillId?: string | null, redoOf?: string) =>
      request<CreateSessionResponse>(getToken, '/practice/sessions', {
        method: 'POST',
        body: JSON.stringify({
          ...(strategy ? { strategy } : {}),
          ...(focusSkillId ? { focusSkillId } : {}),
          ...(redoOf ? { redoOf } : {}),
        }),
      }),
    getActiveSession: () =>
      request<ActiveSessionResponse>(getToken, '/practice/sessions/active'),
    abandonSession: (sessionId: string) =>
      request<AbandonSessionResponse>(
        getToken,
        `/practice/sessions/${sessionId}/abandon`,
        { method: 'POST' },
      ),
    getTopics: () => request<TopicsResponse>(getToken, '/practice/topics'),
    getIntro: (skillId: string) =>
      request<IntroResponse>(getToken, `/practice/topics/${encodeURIComponent(skillId)}/intro`),
    markIntroSeen: (skillId: string) =>
      request<IntroSeenResponse>(
        getToken,
        `/practice/topics/${encodeURIComponent(skillId)}/intro-seen`,
        { method: 'POST' },
      ),
    submitAnswer: (
      sessionId: string,
      questionId: string,
      selectedOption: string,
      responseTimeMs: number,
    ) =>
      request<SubmitAnswerResponse>(getToken, `/practice/sessions/${sessionId}/answers`, {
        method: 'POST',
        body: JSON.stringify({ questionId, selectedOption, responseTimeMs }),
      }),
    finishSession: (sessionId: string) =>
      request<FinishSessionResponse>(getToken, `/practice/sessions/${sessionId}/finish`, {
        method: 'POST',
      }),

    getSummary: () => request<DashboardSummaryResponse>(getToken, '/dashboard/summary'),
    // FR-55: the AI summary, shown in Home's "The read" band with a template fallback.
    getInsight: () => request<InsightResponse>(getToken, '/dashboard/insight'),
    getItems: () => request<ItemsResponse>(getToken, '/dashboard/items'),
    getMemory: () => request<MemoryPageResponse>(getToken, '/dashboard/memory'),
    getProjection: () => request<ProjectionResponse>(getToken, '/dashboard/projection'),
    getAccuracy: () => request<AccuracyDiagnosisResponse>(getToken, '/dashboard/accuracy'),
    getVerdicts: () => request<VerdictsResponse>(getToken, '/dashboard/verdicts'),
    getToday: () => request<TodayPlan>(getToken, '/dashboard/today'),
    getCoach: () => request<CoachNoteResponse>(getToken, '/dashboard/coach'),
    regenerateCoach: () =>
      request<CoachNoteResponse>(getToken, '/dashboard/coach/regenerate', { method: 'POST' }),
    getHabitCalendar: () =>
      request<HabitCalendarResponse>(getToken, '/dashboard/habits/calendar'),
    getHabitDay: (date: string) =>
      request<HabitDayDetailResponse>(
        getToken,
        `/dashboard/habits/day/${encodeURIComponent(date)}`,
      ),

    getClassOverview: (classCode: string, opts: { period?: number; segment?: string } = {}) => {
      const q = new URLSearchParams();
      if (opts.period) q.set('period', String(opts.period));
      if (opts.segment) q.set('segment', opts.segment);
      const qs = q.toString();
      const suffix = qs ? `?${qs}` : '';
      return request<EducatorOverviewResponse>(
        getToken,
        `/educator/classes/${encodeURIComponent(classCode)}/overview${suffix}`,
      );
    },

    getClassLearner: (classCode: string, pseudonym: string, opts: { period?: number } = {}) => {
      const q = new URLSearchParams();
      if (opts.period) q.set('period', String(opts.period));
      const qs = q.toString();
      const suffix = qs ? `?${qs}` : '';
      return request<ClassLearnerDetailResponse>(
        getToken,
        `/educator/classes/${encodeURIComponent(classCode)}/learners/${encodeURIComponent(pseudonym)}${suffix}`,
      );
    },

    downloadMyAttempts: () => downloadCsv(getToken, '/export/attempts.csv'),
    downloadClassAttempts: (classCode: string) =>
      downloadCsv(getToken, `/export/classes/${encodeURIComponent(classCode)}/attempts.csv`),
  };
}

export type Api = ReturnType<typeof makeApi>;
