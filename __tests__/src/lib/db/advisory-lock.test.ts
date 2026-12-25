import { describe, expect, it, vi } from 'vitest';

import { advisoryLock, advisorySharedLock } from '@lib/db/advisory-lock';
import type { Transaction } from '@lib/db/advisory-lock';

vi.mock('@lib/db/client', () => ({
  db: {
    raw: {
      sql: (strings: TemplateStringsArray, key: string) => ({
        returnsRow: () => ({ build: () => ({ sql: strings.join(`'${key}'`) }) }),
      }),
    },
  },
}));

describe('advisoryLock', () => {
  it('executes the pg_advisory_xact_lock plan on the transaction', async () => {
    const mockQuery = vi.fn().mockResolvedValue([{ locked: null }]);
    const mockTx = { query: mockQuery } as unknown as Transaction;

    await advisoryLock(mockTx, 'membership:site-123');

    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        sql: "SELECT pg_advisory_xact_lock(hashtextextended('membership:site-123', 0))::text AS locked",
      }),
    );
  });
});

describe('advisorySharedLock', () => {
  it('takes the shared lock on the same key an exclusive holder uses', async () => {
    const query = vi.fn().mockResolvedValue([{ locked: null }]);

    await advisorySharedLock({ query } as unknown as Transaction, 'membership:platform');

    expect(query).toHaveBeenCalledExactlyOnceWith({
      sql: "SELECT pg_advisory_xact_lock_shared(hashtextextended('membership:platform', 0))::text AS locked",
    });
  });
});
