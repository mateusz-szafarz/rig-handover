import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { readNight } from '../src/digest/read.js';
import type { NightResult } from '../src/digest/types.js';

const tmp = mkdtempSync(join(tmpdir(), 'rig-digest-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function write(night: string, text: string): void {
  writeFileSync(join(tmp, `${night}.jsonl`), text);
}

function read(result: NightResult): Extract<NightResult, { kind: 'read' }> {
  if (result.kind !== 'read') throw new Error(`expected a read night, got ${result.kind}`);
  return result;
}

describe('readNight on runs/2026-10-28.jsonl', () => {
  const night = read(readNight('runs', '2026-10-28'));

  it('folds the night into 5 jobs sorted by job, with 1 bad line', () => {
    expect(night.night).toBe('2026-10-28');
    expect(night.rows.map((r) => r.job)).toEqual([
      'digest/render',
      'fixtures/refresh',
      'lane/sync',
      'notes/backup',
      'rig/rotate-logs',
    ]);
    expect(night.badLines).toBe(1);
  });

  it('keeps a job whose owner is null', () => {
    expect(night.rows.find((r) => r.job === 'digest/render')).toEqual({
      job: 'digest/render',
      owner: null,
      runs: 1,
      retries: 0,
      lastStatus: 'ok',
      lastError: null,
      firstAt: '2026-10-29T05:41:09+01:00',
      lastAt: '2026-10-29T05:41:09+01:00',
    });
  });

  it('keeps the last error of a job that retried and then passed', () => {
    expect(night.rows.find((r) => r.job === 'fixtures/refresh')).toEqual({
      job: 'fixtures/refresh',
      owner: 'rook',
      runs: 4,
      retries: 3,
      lastStatus: 'ok',
      lastError: 'upstream 503',
      firstAt: '2026-10-29T01:30:00+01:00',
      lastAt: '2026-10-29T01:37:00+01:00',
    });
  });

  it('reports a failed job with its error', () => {
    const row = night.rows.find((r) => r.job === 'notes/backup');
    expect(row).toMatchObject({ owner: 'lane-07', runs: 1, lastStatus: 'fail', lastError: 'quota exceeded' });
  });

  it('keeps times verbatim with their offset', () => {
    const row = night.rows.find((r) => r.job === 'lane/sync');
    expect(row).toMatchObject({
      runs: 8,
      retries: 1,
      lastStatus: 'ok',
      lastError: 'lock held',
      firstAt: '2026-10-28T23:00:06+01:00',
      lastAt: '2026-10-29T05:00:04+01:00',
    });
  });

  it('counts ok / retry / fail over parsed lines, not rows', () => {
    expect(night.counts).toEqual({ ok: 10, retry: 4, fail: 1 });
    const runs = night.rows.reduce((sum, r) => sum + r.runs, 0);
    expect(night.counts.ok + night.counts.retry + night.counts.fail).toBe(runs);
  });
});

describe('readNight edge cases', () => {
  it('returns missing for a night with no file', () => {
    expect(readNight(tmp, '2026-01-01')).toEqual({ kind: 'missing', night: '2026-01-01' });
  });

  it('returns missing for a night that is not YYYY-MM-DD, without reading it', () => {
    write('not-a-night', '{"at":"x","job":"j","status":"ok"}\n');
    expect(readNight(tmp, 'not-a-night')).toEqual({ kind: 'missing', night: 'not-a-night' });
    expect(readNight(tmp, '../runs/2026-10-28')).toEqual({ kind: 'missing', night: '../runs/2026-10-28' });
  });

  it('reads an empty file as a night where nothing ran', () => {
    write('2026-02-01', '');
    expect(readNight(tmp, '2026-02-01')).toEqual({
      kind: 'read',
      night: '2026-02-01',
      rows: [],
      counts: { ok: 0, retry: 0, fail: 0 },
      badLines: 0,
    });
  });

  it('skips blank lines and counts lines of the wrong shape as bad', () => {
    write(
      '2026-02-02',
      [
        '',
        '{"at":"2026-02-02T01:00:00+01:00","job":"b/job","status":"ok"}',
        '   ',
        '{"at":"2026-02-02T01:00:00+01:00","job":"a/job","status":"done","owner":"x"}',
        '{"at":"2026-02-02T01:00:00+01:00","job":"a/job","status":"ok","owner":7}',
        '{"at":"2026-02-02T01:00:00+01:00","job":"a/job","status":"ok","error":null}',
        '{"job":"a/job","status":"ok"}',
        '[1,2]',
        'null',
        'not json',
        '',
      ].join('\n'),
    );
    const night = read(readNight(tmp, '2026-02-02'));
    expect(night.badLines).toBe(7);
    expect(night.rows).toEqual([
      {
        job: 'b/job',
        owner: null,
        runs: 1,
        retries: 0,
        lastStatus: 'ok',
        lastError: null,
        firstAt: '2026-02-02T01:00:00+01:00',
        lastAt: '2026-02-02T01:00:00+01:00',
      },
    ]);
    expect(night.counts).toEqual({ ok: 1, retry: 0, fail: 0 });
  });

  it('takes owner and status from the last line, error from the last line that had one', () => {
    write(
      '2026-02-03',
      [
        '{"at":"2026-02-03T01:00:00-05:00","job":"x","status":"retry","owner":"amy","error":"first"}',
        '{"at":"2026-02-03T01:01:00-05:00","job":"x","status":"retry","owner":"amy","error":"second"}',
        '{"at":"2026-02-03T01:02:00-05:00","job":"x","status":"fail","owner":null}',
      ].join('\n'),
    );
    const [row] = read(readNight(tmp, '2026-02-03')).rows;
    expect(row).toEqual({
      job: 'x',
      owner: null,
      runs: 3,
      retries: 2,
      lastStatus: 'fail',
      lastError: 'second',
      firstAt: '2026-02-03T01:00:00-05:00',
      lastAt: '2026-02-03T01:02:00-05:00',
    });
  });

  it('sorts rows in plain string order', () => {
    write(
      '2026-02-04',
      ['b', 'B', 'a', 'a/b', 'a-b'].map((job) => JSON.stringify({ at: 't', job, status: 'ok' })).join('\n'),
    );
    expect(read(readNight(tmp, '2026-02-04')).rows.map((r) => r.job)).toEqual(['B', 'a', 'a-b', 'a/b', 'b']);
  });
});
