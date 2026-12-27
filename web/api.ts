import { QueryClient, queryOptions, useQuery } from '@tanstack/react-query';
import type { Me, Problem } from '../shared/api.ts';
import type { Prices } from '../shared/finances.ts';
import { BASE } from '../shared/places.ts';
import type { Shipments } from '../shared/shipments.ts';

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
  // The sign-in service has a word of its own for this.
  if (data.code === 'INVALID_PASSWORD') throw new ApiError('wrong_password');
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
/** Asks for a session. The page changes by itself once there is one. */
export async function signIn(email: string, password: string) {
  const answer = await fetch('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  }).catch(() => null);
  if (answer?.ok) await queries.resetQueries({ queryKey: meQuery.queryKey });
  return answer?.status ?? 503;
}
/** What a customer sees. It starts with the key of the orders, so it is fresh after every change to one. */
export const shipmentsQuery = queryOptions({
  queryKey: ['orders', 'shipments'],
  queryFn: () => api<Shipments>('shipments'),
  refetchInterval: ({ state }) => (state.data?.live.length ? 5000 : 20_000),
});
export const pricesQuery = queryOptions({
  queryKey: ['prices'],
  queryFn: () => api<Prices>('prices'),
});
/** Only for screens inside the frame, which waits until this is known. */
export const useMe = () => useQuery(meQuery).data as Me;

export const useDepot = () => useMe().settings?.depot ?? BASE.depot;
