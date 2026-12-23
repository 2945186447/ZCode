# ZCode Lint Warning Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Remove all warnings reported by the current ZCode `pnpm lint` run without weakening rules or changing intended behavior.

**Architecture:** No architectural changes. Resolve diagnostics at their source, preserving existing state ownership and invalidation semantics; validate each related file group as changes are made.

**Tech Stack:** TypeScript, React, Oxlint, pnpm, repository engineering checks.

**Spec:** `docs/superpowers/specs/2026-12-23-lint-warning-cleanup-design.md`

## Global Constraints

- Preserve all pre-existing user changes; do not reset or overwrite them.
- Inspect captured values and invalidation behavior before changing Hook dependency arrays.
- Pause for user alignment if removing a warning requires an uncertain product behavior change.
- Do not batch-auto-fix Hook dependencies.
- Keep lint rules enabled and avoid blanket suppressions.

## Review Focus

- Hook effects/callbacks: when captured inputs change, validate intended rerun or callback replacement semantics with affected checks.
- Hook dependency removals: retain intentional invalidation signals and verify the documented behavior remains.
- Cleanup refs: capture the resource at effect setup so cleanup targets the same instance.
- Generated/fixture content and control regexes: preserve exact fixture and parser behavior while satisfying diagnostics.
- Large files: do not refactor unrelated behavior merely to meet max-lines; identify a focused extraction only if safe and testable.

---

### Task 1: Confirm diagnostics and map work groups

**Files:**
- Read: current lint output and `docs/testing/react-hooks-lint.md`
- Modify: none

- [ ] Re-run `pnpm lint` and record the fresh warning summary.
- [ ] Map all warning locations into groups: Hooks, other rule warnings, generated/fixture warnings, and file-size warning.
- [ ] Inspect relevant source context and identify targeted regression checks before each edit.

### Task 2: Remove focused non-Hook warnings

**Files:**
- Modify only files named by current non-Hook diagnostics.
- Test: existing tests or focused engineering checks for touched behavior.

- [ ] Fix unsafe-finally behavior with tests covering return/throw precedence.
- [ ] Remove the `this` alias without changing event-listener receiver semantics.
- [ ] Preserve regex/control-character behavior and generated fixture output while adjusting source expressions.
- [ ] Replace unnecessary spread and single-argument `new Array` idioms with behavior-equivalent forms.
- [ ] Run relevant focused checks and re-run lint; confirm these diagnostics decrease.

### Task 3: Resolve Hook warnings by source region

**Files:**
- Modify only files named by current non-Hook diagnostics.
- Test: existing tests or focused engineering checks for touched behavior.

- [ ] For each non-Hook diagnostic, inspect its rule and source context; make a minimal source change preserving behavior.
- [ ] Run relevant focused tests/checks after each logically related file group.
- [ ] Re-run lint and verify the addressed diagnostics disappear without introducing new warnings.

### Task 4: Handle max-lines diagnostic safely

**Files:**
- Modify the file named by the current max-lines warning only if a behavior-neutral extraction is clear.
- Test: existing tests covering the extracted code.

- [ ] Inspect file structure and ownership; avoid unrelated refactoring.
- [ ] If a minimal extraction is behavior-neutral and locally testable, extract it and run the owning checks; otherwise document the specific tradeoff and ask before changing architecture.

### Task 5: Full verification and review

**Files:**
- Review all touched files and `git diff`.

- [ ] Run `pnpm lint`; expected: zero warnings and zero errors.
- [ ] Run `pnpm typecheck`; expected: exit code 0.
- [ ] Run relevant engineering and regression checks for touched behavior.
- [ ] Run `pnpm architecture:check --changed` and report pre-existing/unrelated violations separately; do not repair unrelated user changes without permission.
- [ ] Review the final diff to ensure all unrelated workspace modifications remain intact and report any unresolved diagnostic or verification limitation.
