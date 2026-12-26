import { QueryClient, queryOptions, useQuery } from '@tanstack/react-query';
import type { Me, Problem } from '../shared/api.ts';

export class ApiError extends Error {
  problem: Problem;
  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const answer = await fetch(`/api/${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new ApiError('failed');
  });
  const data = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new ApiError(data.problem ?? 'failed');
  return data;
}

export const problemOf = (e: unknown): Problem => (e instanceof ApiError ? e.problem : 'failed');

export const queries = new QueryClient({
  defaultOptions: {
    queries: { retry: (n, e) => problemOf(e) === 'failed' && n < 2, staleTime: 10_000 },
  },
});

export const meQuery = queryOptions({ queryKey: ['me'], queryFn: () => api<Me>('me') });
/** Only for screens inside the frame, which waits until this is known. */
export const useMe = () => useQuery(meQuery).data as Me;
