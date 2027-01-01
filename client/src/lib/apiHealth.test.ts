import { afterEach, expect, it, vi } from 'vitest';
import { probeApiHealth } from './connectivity';
afterEach(() => vi.unstubAllGlobals());
it('checks the API endpoint without cookies and accepts only successful JSON health responses', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher);
  expect(await probeApiHealth('https://studybirds.net/api/health')).toBe(true);
  expect(fetcher).toHaveBeenCalledWith('https://studybirds.net/api/health', expect.objectContaining({ method: 'HEAD', credentials: 'omit', cache: 'no-store' }));
  for (const [status, type] of [[503, 'application/json'], [502, 'text/html'], [200, 'text/html']] as const) {
    fetcher.mockResolvedValueOnce(new Response(null, { status, headers: { 'content-type': type } }));
    expect(await probeApiHealth('https://studybirds.net/api/health')).toBe(false);
  }
});
it('treats connection failures as unavailable instead of a successful opaque response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  expect(await probeApiHealth('https://studybirds.net/api/health')).toBe(false);
});
