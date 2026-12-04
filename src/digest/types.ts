// Contract for the morning digest (plan.md § 1). Section 2 (page, JSON, board link, route tests)
// types against this file; issue #2 implements `readNight` in `src/digest/read.ts` as
// `export const readNight: ReadNight`.

/** Status of one line in `runs/<night>.jsonl`. */
export type RunStatus = 'ok' | 'retry' | 'fail';

/** One line of the run log after parsing at the edge. */
export type RunLine = {
  /** ISO 8601 with the log's own offset, e.g. `2026-10-29T01:30:00+01:00`. Kept verbatim. */
  at: string;
  job: string;
  status: RunStatus;
  /** `null` when the log says `null` or leaves `owner` out. */
  owner: string | null;
  /** `null` when the line has no `error`. */
  error: string | null;
};

/** One job of one night: every line of that job folded into one row. */
export type DigestRow = {
  job: string;
  /** Owner on the job's last line. `null` renders as `—`; the row is never dropped. */
  owner: string | null;
  /** Number of lines for this job (every attempt, whatever its status). Always >= 1. */
  runs: number;
  /** Number of lines for this job with status `retry`. The page marks 3 or more. */
  retries: number;
  /** Status of the job's last line. The page marks `fail`. */
  lastStatus: RunStatus;
  /**
   * `error` of the job's most recent line that had one, even if a later line succeeded
   * (so a job that retried and then passed still says why). `null` when no line had an error.
   * Always present, never `undefined`, so the JSON has the same keys as the page.
   */
  lastError: string | null;
  /** `at` of the job's first line, verbatim from the log: keep the offset, never convert to UTC. */
  firstAt: string;
  /** `at` of the job's last line, verbatim from the log: keep the offset, never convert to UTC. */
  lastAt: string;
};

/**
 * ok / retry / fail counts for one night, for the board link (plan.md § 2c).
 *
 * Counted over parsed log lines, not over rows: a job that retried three times and then passed
 * adds 3 to `retry` and 1 to `ok`. Counting rows by last status would show such a night as all
 * green, and "what retried" is what the digest is for. Bad lines are not counted here (see
 * `badLines`), so `ok + retry + fail` is the number of parsed lines and equals the sum of
 * `runs` over the rows.
 */
export type StatusCounts = Record<RunStatus, number>;

/**
 * Result of reading one night.
 *
 * - `missing`: no `runs/<night>.jsonl` (or `night` is not `YYYY-MM-DD`, which is never read, so
 *   nothing outside `runsDir` is touched). Routes answer 404.
 * - `read`: the file exists. `rows.length === 0` means nothing ran (empty file, or only blank or
 *   bad lines): the page says "nothing ran", the JSON returns `rows: []`. Routes answer 200.
 */
export type NightResult =
  | { kind: 'missing'; night: string }
  | {
      kind: 'read';
      night: string;
      /** One row per job, sorted by `job` ascending (plain string order, `a < b`). The page and
       * the JSON use this order as is, so they never disagree. */
      rows: DigestRow[];
      /** Over parsed lines; see `StatusCounts`. */
      counts: StatusCounts;
      /**
       * Lines that did not parse: not JSON, or JSON without a string `at` and `job`, a `status`
       * of `ok | retry | fail`, an `owner` that is a string, `null` or absent, and an `error`
       * that is a string or absent. Counted, never thrown. Blank lines (including the trailing
       * newline) are skipped, not counted.
       */
      badLines: number;
    };

/**
 * Reads `<runsDir>/<night>.jsonl`. Synchronous like `nightsOnDisk`. Never throws for bad or
 * missing data; an unreadable file (other than "no such file") may throw.
 * Lines are folded in file order: "first" and "last" mean first and last in the file.
 */
export type ReadNight = (runsDir: string, night: string) => NightResult;
