# ZCode Lint Warning Cleanup Design

## Intent

Clear the warnings emitted by the current `pnpm lint` run while preserving intended behavior and the repository's lint rules. The current baseline is 96 warnings and 0 errors; the earlier 97-warning log is stale.

## Goals and non-goals

- Goal: investigate each current diagnostic, apply the smallest justified source change, and finish with a fresh lint run showing zero warnings.
- Goal: run `pnpm typecheck` and targeted regression checks for Hook behavior where relevant.
- Non-goal: disable or weaken lint rules, use blanket suppressions, or treat every warning as a product bug.
- Non-goal: repair the six separate `unmanaged-new-file` architecture violations reported by `architecture:check --changed`; they are existing unrelated workspace findings.

## Constraints

- Preserve all pre-existing user changes; do not reset or overwrite them.
- For Hook diagnostics, inspect the captured values, dependency identity, and invalidation behavior before changing dependency arrays.
- Pause for user alignment if removing a warning requires an uncertain product behavior change.
- Do not batch-auto-fix Hook dependencies.

## Approaches

1. Bulk auto-fix or rule suppression: fastest, but can change Hook invalidation and hides real issues; rejected.
2. Fix only non-Hook warnings: smaller, but leaves 83+ Hook warnings; rejected by the requested zero-warning outcome.
3. Diagnose all current diagnostics and make focused fixes with checks: selected because it meets the requested outcome while preserving behavior.

## Verification

Run `pnpm lint` and confirm the fresh summary is zero warnings and zero errors; run `pnpm typecheck`; run relevant targeted checks for changes whose semantics require regression coverage. Report unrelated baseline failures separately.
