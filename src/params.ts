/**
 * Errors shared by the whole library.
 *
 * A parameter combination that would build an impossible or unprintable frame is
 * a `DesignError`, thrown by `validate()` before any geometry is built, with a
 * message naming the parameter to change.
 */

/** A parameter combination that would build an unprintable or broken part. */
export class DesignError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DesignError';
  }
}

/** Throws a `DesignError` with `message` unless `condition` holds. */
export function check(condition: boolean, message: string): void {
  if (!condition) throw new DesignError(message);
}
