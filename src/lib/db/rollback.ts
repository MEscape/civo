const UNSCOPED_ROLLBACK_TOKEN = Symbol('rollback.unscoped');

/**
 * Why a transaction was ended on purpose. It carries the refusal the caller answers with, so a write
 * that finds out half way that it must not go on can undo what it already wrote and still return an
 * ordinary value instead of an exception.
 */
class Rollback<R> extends Error {
  constructor(
    readonly refusal: R,
    readonly token: symbol,
  ) {
    super('The transaction was rolled back on purpose.');
  }
}

/**
 * Ends the transaction it is called in and undoes its writes: the database client rolls a
 * transaction back when its body throws. Prefer the typed `rollback` callback passed to
 * `rollbackable((rollback) => ...)` so `R` is checked at compile time and nested scopes stay isolated.
 */
export function rollbackWith(refusal: unknown): never {
  throw new Rollback(refusal, UNSCOPED_ROLLBACK_TOKEN);
}

/** How a transaction that may roll back ended. */
export type Rollbackable<T, R> =
  | { readonly kind: 'done'; readonly value: T }
  | { readonly kind: 'rolled-back'; readonly refusal: R };

/**
 * Runs a transaction (or anything that opens one) and turns a `rollback(refusal)` (or `rollbackWith`)
 * inside it into `rolled-back` with its refusal. Every other failure, a driver error included,
 * passes through unchanged.
 */
export async function rollbackable<T, R>(
  run: (rollback: (refusal: R) => never) => Promise<T>,
): Promise<Rollbackable<T, R>> {
  const token = Symbol('rollback.scope');
  const rollback = (refusal: R): never => {
    throw new Rollback(refusal, token);
  };

  try {
    return { kind: 'done', value: await run(rollback) };
  } catch (thrown) {
    if (
      thrown instanceof Rollback &&
      (thrown.token === token || thrown.token === UNSCOPED_ROLLBACK_TOKEN)
    ) {
      return { kind: 'rolled-back', refusal: thrown.refusal as R };
    }
    throw thrown;
  }
}
