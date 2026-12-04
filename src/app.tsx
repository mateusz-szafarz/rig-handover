import { Hono } from 'hono';
import { loadConfig, type RigConfig } from './config.js';
import { lane } from './lane.js';
import { readStatus } from './status.js';
import { readNight } from './digest/read.js';
import { Digest, DigestMissing } from './views/digest.js';
import { Layout } from './views/layout.js';
import { StatusBoard } from './views/status.js';

export function createApp(config: RigConfig = loadConfig()) {
  const app = new Hono();

  app.get('/health', (c) => c.json({ ok: true, lane: lane().id }));

  app.get('/', (c) =>
    c.html(
      <Layout title="status" lane={lane()}>
        <StatusBoard status={readStatus(config)} />
      </Layout>,
    ),
  );

  app.get('/digest/:night', (c) => {
    const result = readNight(config.runsDir, c.req.param('night'));
    if (result.kind === 'missing') {
      return c.html(
        <Layout title="digest" lane={lane()}>
          <DigestMissing night={result.night} />
        </Layout>,
        404,
      );
    }
    return c.html(
      <Layout title={`digest ${result.night}`} lane={lane()}>
        <Digest result={result} />
      </Layout>,
    );
  });

  app.get('/api/digest/:night', (c) => {
    const result = readNight(config.runsDir, c.req.param('night'));
    if (result.kind === 'missing') return c.json({ error: 'no run log', night: result.night }, 404);
    const { night, rows, counts, badLines } = result;
    return c.json({ night, rows, counts, badLines });
  });

  return app;
}
