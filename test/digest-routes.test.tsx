import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const tmp = mkdtempSync(join(tmpdir(), 'rig-digest-routes-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const app = createApp({
  adapter: 'shim',
  installed: '2026-10-29T14:06:00+01:00',
  beatEverySeconds: 60,
  runsDir: tmp,
});

function write(night: string, lines: string[]): void {
  writeFileSync(join(tmp, `${night}.jsonl`), lines.join('\n'));
}

type DigestJson = { night: string; rows: { job: string; owner: string | null }[]; badLines: number };

const at = '2026-03-01T01:00:00+01:00';
const line = (job: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ at, job, status: 'ok', ...extra });

write('2026-03-01', [line('zeta/job', { owner: 'amy' }), line('alpha/job', { owner: null }), line('mid/job', { owner: 'bob' })]);
write('2026-03-02', []);
write('2026-03-03', [line('b/job', { owner: 'amy' }), 'not json', '{"job":"x"}', line('a/job', { owner: 'bob' })]);

describe('digest routes: normal night', () => {
  it('page and JSON answer 200 and list the same jobs in the same order', async () => {
    const page = await app.request('/digest/2026-03-01');
    const api = await app.request('/api/digest/2026-03-01');
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);
    const json = (await api.json()) as DigestJson;
    const jobs = json.rows.map((r) => r.job);
    expect(jobs).toEqual(['alpha/job', 'mid/job', 'zeta/job']);
    const html = await page.text();
    const positions = jobs.map((j) => html.indexOf(`<td>${j}</td>`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('shows a null owner as a dash on the page and null in the JSON', async () => {
    const html = await (await app.request('/digest/2026-03-01')).text();
    expect(html).toContain('<td>alpha/job</td><td><span class="mute">—</span></td>');
    const json = (await (await app.request('/api/digest/2026-03-01')).json()) as DigestJson;
    expect(json.rows.find((r) => r.job === 'alpha/job')?.owner).toBeNull();
  });
});

describe('digest routes: night with no file', () => {
  it('answers 404 on the page', async () => {
    const res = await app.request('/digest/2026-03-09');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('no run log for 2026-03-09');
  });

  it('answers 404 in the JSON', async () => {
    const res = await app.request('/api/digest/2026-03-09');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'no run log', night: '2026-03-09' });
  });
});

describe('digest routes: empty night', () => {
  it('says nothing ran on the page', async () => {
    const res = await app.request('/digest/2026-03-02');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('nothing ran');
  });

  it('returns rows: [] in the JSON', async () => {
    const res = await app.request('/api/digest/2026-03-02');
    expect(res.status).toBe(200);
    const json = (await res.json()) as DigestJson;
    expect(json.rows).toEqual([]);
    expect(json.badLines).toBe(0);
  });
});

describe('digest routes: night with bad lines', () => {
  it('still answers 200 and reports the bad-line count on the page', async () => {
    const res = await app.request('/digest/2026-03-03');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('2 bad lines in the log');
    expect(html).toContain('<td>a/job</td>');
    expect(html).toContain('<td>b/job</td>');
  });

  it('reports badLines in the JSON and lists the same jobs', async () => {
    const res = await app.request('/api/digest/2026-03-03');
    expect(res.status).toBe(200);
    const json = (await res.json()) as DigestJson;
    expect(json.badLines).toBe(2);
    expect(json.rows.map((r) => r.job)).toEqual(['a/job', 'b/job']);
  });
});
