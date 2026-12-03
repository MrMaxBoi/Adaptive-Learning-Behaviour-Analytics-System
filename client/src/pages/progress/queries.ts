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
export function useProjection() {
  const api = useApi();
  return useQuery({ queryKey: ['projection'], queryFn: () => api.getProjection() });
}
export function useItems() {
  const api = useApi();
  return useQuery({ queryKey: ['items'], queryFn: () => api.getItems() });
}
export function useNextUp() {
  const api = useApi();
  return useQuery({ queryKey: ['next-up'], queryFn: () => api.getNextUp() });
}
export function useMe() {
  const api = useApi();
  return useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
}
export function useVerdicts() {
  const api = useApi();
  return useQuery({ queryKey: ['verdicts'], queryFn: () => api.getVerdicts() });
}
export function useMemory() {
  const api = useApi();
  return useQuery({ queryKey: ['memory'], queryFn: () => api.getMemory() });
}
