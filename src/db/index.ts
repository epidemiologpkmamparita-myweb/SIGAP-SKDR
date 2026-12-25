import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const TRANSIENT_DB_CODES = new Set([
  'EPIPE',
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'ENOTFOUND',
  '08003',
  '08006',
  '57P01',
  '57P02',
  '57P03',
]);

export function isTransientDbError(error: unknown): boolean {
  let curr: any = error;
  for (let depth = 0; depth < 5 && curr; depth++) {
    const code = typeof curr.code === 'string' ? curr.code : '';
    if (TRANSIENT_DB_CODES.has(code)) return true;
    const msg = typeof curr.message === 'string' ? curr.message.toLowerCase() : '';
    if (
      msg.includes('write epipe') ||
      msg.includes('econnreset') ||
      msg.includes('connection terminated') ||
      msg.includes('connection closed') ||
      msg.includes('server closed the connection') ||
      msg.includes('socket hang up') ||
      msg.includes('client has encountered a connection error')
    ) {
      return true;
    }
    curr = curr.cause;
  }
  return false;
}

export async function withDbRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts && isTransientDbError(error)) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 150));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

const pool = createPool();
export const db = drizzle(pool, { schema });
