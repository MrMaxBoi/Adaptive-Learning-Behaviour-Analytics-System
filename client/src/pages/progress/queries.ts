import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../api/hooks.js';

/**
 * Shared queries for the dashboard and pillar pages. Same keys everywhere, so
 * moving from the dashboard to a pillar page reuses the cached data.
 */
export function useSummary() {
  const api = useApi();
  return useQuery({ queryKey: ['summary'], queryFn: () => api.getSummary() });
}
export function useTopics() {
  const api = useApi();
  return useQuery({ queryKey: ['topics'], queryFn: () => api.getTopics() });
}
export function useItems() {
  const api = useApi();
  return useQuery({ queryKey: ['items'], queryFn: () => api.getItems() });
}
export function useMe() {
  const api = useApi();
  return useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
}
export function useVerdicts() {
  const api = useApi();
  return useQuery({ queryKey: ['verdicts'], queryFn: () => api.getVerdicts() });
}
/** The one daily plan behind the Home hero. */
export function useToday() {
  const api = useApi();
  return useQuery({ queryKey: ['today'], queryFn: () => api.getToday(), staleTime: 30_000 });
}
/** The persisted coach note; a reload reads it rather than generating again. */
export function useCoach() {
  const api = useApi();
  return useQuery({ queryKey: ['coach'], queryFn: () => api.getCoach(), staleTime: 60_000 });
}
/**
 * FR-55: the AI summary, with its own server-side template fallback. It is a
 * separate query from the plan and the coach so a slow model only delays this
 * one paragraph -- the page never waits on it (NFR-03). The server caches one
 * summary per learner per day, so this is cheap on a reload.
 */
export function useInsight() {
  const api = useApi();
  return useQuery({
    queryKey: ['insight'],
    queryFn: () => api.getInsight(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
export function useMemory(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: ['memory'], queryFn: () => api.getMemory(), enabled });
}
/** FR-53: recall for the weakest items over the next 14 days if left unreviewed. */
export function useProjection(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: ['projection'], queryFn: () => api.getProjection(), enabled });
}
/** The recent accuracy window and its cause breakdown, for Accuracy & speed. */
export function useAccuracy() {
  const api = useApi();
  return useQuery({ queryKey: ['accuracy'], queryFn: () => api.getAccuracy() });
}
/** About 13 months of day rows, for the Habits month calendar. */
export function useHabitCalendar() {
  const api = useApi();
  return useQuery({
    queryKey: ['habit-calendar'],
    queryFn: () => api.getHabitCalendar(),
    staleTime: 60_000,
  });
}
/** One day's sessions, topics and misses; only fetched when a day is opened. */
export function useHabitDay(date: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['habit-day', date],
    queryFn: () => api.getHabitDay(date!),
    enabled: date !== null,
    staleTime: 60_000,
  });
}
/**
 * The session left midway, if any. Same key as Practice's own lookup, so both
 * pages see one answer: the topic detail must not offer "Practise" while a
 * session is open, or its tap would replace the session the learner is in.
 */
export function useActiveSession() {
  const api = useApi();
  return useQuery({
    queryKey: ['active-session'],
    queryFn: () => api.getActiveSession(),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}
