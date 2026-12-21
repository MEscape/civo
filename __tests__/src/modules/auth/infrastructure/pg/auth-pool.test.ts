import { describe, expect, it, vi } from 'vitest';

import { getAuthPool } from '@modules/auth/infrastructure/pg/auth-pool';

describe('auth database pool', () => {
  it('bounds connection waits and statements using the supplied database budgets', async () => {
    const pool = getAuthPool({
      databaseUrl: 'postgresql://user:pass@localhost:5432/test_auth',
      maxConnections: 3,
      reuseAcrossReloads: false,
      connectionTimeoutMs: 2_000,
      statementTimeoutMs: 8_000,
    });
    try {
      // Constructing a real pg pool is lazy; inspecting its config opens no connection.
      expect(pool.options).toMatchObject({
        max: 3,
        connectionTimeoutMillis: 2_000,
        idleTimeoutMillis: 30_000,
        statement_timeout: 8_000,
      });
    } finally {
      await pool.end();
    }
  });

  it('logs only stable codes on idle pool errors without leaking credentials or messages', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const pool = getAuthPool({
      databaseUrl: 'postgresql://user:pass@localhost:5432/test_auth',
      maxConnections: 3,
      reuseAcrossReloads: false,
      connectionTimeoutMs: 2_000,
      statementTimeoutMs: 8_000,
    });
    try {
      const driverError = Object.assign(
        new Error('connection failed for postgresql://user:secret@host/db'),
        { code: '57P01' },
      );
      pool.emit('error', driverError);
      const logged = JSON.parse(String(errorSpy.mock.calls[0]?.[0]));
      expect(logged).toMatchObject({
        message: 'auth.pool_error',
        context: { module: 'auth.pg', pgCode: '57P01' },
        error: { name: 'infrastructure', message: 'auth.directory_failed' },
      });
      expect(JSON.stringify(logged)).not.toMatch(/secret|postgresql/u);
    } finally {
      errorSpy.mockRestore();
      await pool.end();
    }
  });
});
