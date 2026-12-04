import type { NightResult } from '../digest/types.js';

type ReadNightResult = Extract<NightResult, { kind: 'read' }>;

const dash = <span class="mute">—</span>;

export function DigestMissing({ night }: { night: string }) {
  return (
    <>
      <h1>digest {night}</h1>
      <p class="warn">no run log for {night}</p>
    </>
  );
}

export function Digest({ result }: { result: ReadNightResult }) {
  return (
    <>
      <h1>digest {result.night}</h1>
      {result.badLines > 0 && (
        <p class="warn">
          {result.badLines} bad {result.badLines === 1 ? 'line' : 'lines'} in the log, not shown
        </p>
      )}
      {result.rows.length === 0 ? (
        <p class="mute">nothing ran</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>job</th>
              <th>owner</th>
              <th>runs</th>
              <th>retries</th>
              <th>last status</th>
              <th>last error</th>
              <th>first at</th>
              <th>last at</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((r) => (
              <tr>
                <td>{r.job}</td>
                <td>{r.owner ?? dash}</td>
                <td>{r.runs}</td>
                <td class={r.retries >= 3 ? 'warn' : undefined}>{r.retries}</td>
                <td class={r.lastStatus === 'fail' ? 'warn' : undefined}>{r.lastStatus}</td>
                <td>{r.lastError ?? dash}</td>
                <td>{r.firstAt}</td>
                <td>{r.lastAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
