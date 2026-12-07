/**
 * Shared no-unsafe-* allowlist (ratchet P1.6).
 *
 * Source of truth for the `@typescript-eslint/no-unsafe-*` migration:
 * - eslint.config.mjs keeps these rules at `error` globally and applies a
 *   `warn` override to exactly the files listed here.
 * - The guard test (lib/__tests__/no-unsafe.contract.test.ts) enforces that no
 *   file outside this list carries a `no-unsafe-*` warning and that counts
 *   never grow past the baseline.
 *
 * Migrating a file = fixing its warnings AND removing its entry here AND from
 * the guard test baseline in the same change.
 */

/**
 * Baseline captured 2026-10-09 from a full eslint run across ALL five
 * no-unsafe-* rules (assignment, call, function, member-access, return):
 * file -> total no-unsafe-* messages.
 */
/** @type {Record<string, number>} */
export const NO_UNSAFE_BASELINE = {
    "features/credits/api/creditsApi.ts": 10,
    "features/treasury/api/treasuryApi.ts": 20,
    "features/workflow/api/workflowApi.ts": 10,
    "hooks/useTreasuryAccounts.ts": 6,
    "scripts/clean_detail_clients.ts": 19,
}

export const NO_UNSAFE_ALLOWLIST_FILES = Object.keys(NO_UNSAFE_BASELINE)
