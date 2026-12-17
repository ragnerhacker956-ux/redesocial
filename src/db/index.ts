import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function isExpectedIdleDisconnect(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message || '';
  const code = (err as { code?: string }).code || '';
  return (
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('terminating connection due to administrator command') ||
    code === 'ECONNRESET' ||
    code === 'EPIPE' ||
    code === '57P01'
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
      connectionTimeoutMillis: 30000,
    });

    global._postgresPool.on('error', (err) => {
      // Cloud SQL Developer Edition scales to zero and closes idle proxy sockets.
      // pg.Pool automatically discards the idle client; suppress expected idle disconnects.
      if (isExpectedIdleDisconnect(err)) return;
      console.warn('SQL pool client notice:', err.message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
