---
type: audit
source: naive main a7bc237b
created: 2026-12-08
ai-model: claude-opus-5-5
tags: [naive, debt]
---
# Naive debt ledger, main a7bc237b, 2026-12-08

Every item comes from a ledger the code itself keeps or from a "not built" sentence in the docs. Nothing here is estimated.

## 1. Code outside Effect (3064 counts in 336 files, packages/naive/src/checks/effect-foundation.json)

- fs-sync: 1890
- console: 389
- async-fn: 325
- throw-error: 258
- run-effect: 107
- spawn-sync: 95

### fs-sync: every file

- 56 packages/naive/src/router/orchestration/releases.ts
- 40 packages/naive/src/engine/upgrades.ts
- 36 packages/naive/src/engine/workspace.ts
- 28 packages/naive/src/engine/caching.ts
- 26 scripts/diagnose-transcripts.ts
- 25 scripts/build.ts
- 24 packages/naive/src/router/recipes.ts
- 24 packages/naive/src/interfaces/cli/naive.ts
- 23 packages/naive/src/engine/founders.ts
- 23 packages/naive/src/engine/decisions.ts
- 22 packages/naive/src/engine/port-venture.ts
- 22 packages/naive/src/engine/init-venture.ts
- 21 packages/naive/src/engine/gate-drafts.ts
- 20 packages/naive/src/interfaces/harness/run.ts
- 20 packages/naive/src/interfaces/demo/board.ts
- 20 packages/naive/src/checks/check-docs-claims.ts
- 20 packages/naive/src/checks/check-data-packages.ts
- 19 packages/naive/src/interfaces/harness/obsidian.ts
- 19 packages/naive/src/checks/check-team.ts
- 19 packages/naive/src/checks/check-signals.ts
- 19 packages/naive/src/checks/check-data-model.ts
- 18 packages/naive/src/records/routes/routes.ts
- 18 packages/naive/src/engine/freshness.ts
- 18 packages/naive/src/engine/foundation.ts
- 18 packages/naive/src/engine/adapters.ts
- 17 packages/naive/src/router/boundaries.ts
- 17 packages/naive/src/interfaces/cli/mentura.ts
- 17 packages/naive/src/interfaces/adapters.ts
- 17 packages/naive/src/engine/publish.ts
- 17 packages/naive/src/engine/calendar.ts
- 16 packages/naive/src/router/orchestration/migrate-venture.ts
- 16 packages/naive/src/router/context.ts
- 16 packages/naive/src/engine/migrations/src-layout.ts
- 16 packages/naive/src/core/effect/fs.ts
- 15 scripts/dependency-rules.ts
- 15 packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts
- 15 packages/naive/src/engine/user-frameworks.ts
- 15 packages/naive/src/engine/migrations/structured-layout.ts
- 15 packages/naive/src/engine/brand.ts
- 14 packages/naive/src/platform/check-timeline.ts
- 14 packages/naive/src/engine/telemetry.ts
- 14 packages/naive/src/engine/structure.ts
- 14 packages/naive/src/engine/packages.ts
- 14 packages/naive/src/engine/migrations/hidden-layout.ts
- 14 packages/naive/src/core/venture-paths.ts
- 12 packages/naive/src/router/router.ts
- 12 packages/naive/src/engine/decision-index.ts
- 12 packages/naive/src/engine/agents/function-spec.ts
- 12 packages/naive/src/core/instrumentation.ts
- 11 packages/naive/src/platform/check-provenance.ts
- 11 packages/naive/src/engine/visibility.ts
- 11 packages/naive/src/engine/check-public.ts
- 11 packages/naive/src/engine/activity.ts
- 11 packages/naive/src/checks/check-ventures.ts
- 10 packages/naive/src/router/orchestration/triggers.ts
- 10 packages/naive/src/interfaces/harness/evals.ts
- 10 packages/naive/src/functions/strategy/frameworks/idea-map/ideamap.ts
- 10 packages/naive/src/functions/capabilities/skills/design-coverage/check.ts
- 10 packages/naive/src/engine/stale.ts
- 10 packages/naive/src/engine/publish-lint.ts
- 10 packages/naive/src/engine/need-now.ts
- 10 packages/naive/src/checks/check-roles.ts
- 9 packages/naive/src/router/package-routes.ts
- 9 packages/naive/src/router/orchestration/model-steps.ts
- 9 packages/naive/src/functions/strategy/frameworks/idea-map/route.ts
- 9 packages/naive/src/engine/weekly-judges.ts
- 9 packages/naive/src/engine/migrations/package-layout.ts
- 9 packages/naive/src/engine/frames.ts
- 9 packages/naive/src/engine/assets.ts
- 9 packages/naive/src/checks/check-recipes.ts
- 9 packages/naive/src/checks/check-ready.ts
- 8 packages/naive/src/interfaces/beta-gate.ts
- 8 packages/naive/src/engine/retrieval-export.ts
- 8 packages/naive/src/engine/recipes/eval-set.ts
- 8 packages/naive/src/engine/check-frameworks.ts
- 8 packages/naive/src/checks/lint-validation.ts
- 8 packages/naive/src/checks/check-validation.ts
- 8 packages/naive/src/checks/check-publication.ts
- 8 packages/naive/src/checks/check-people.ts
- 8 packages/naive/src/checks/check-observed.ts
- 8 packages/naive/src/checks/check-nextjs-status.ts
- 7 packages/naive/src/terms/admit.ts
- 7 packages/naive/src/router/brand.ts
- 7 packages/naive/src/platform/check-private.ts
- 7 packages/naive/src/functions/strategy/frameworks/idea-map/graph.ts
- 7 packages/naive/src/engine/signals.ts
- 7 packages/naive/src/engine/migrations/kit-to-package.ts
- 7 packages/naive/src/engine/lean-canvas.ts
- 7 packages/naive/src/engine/harness-sandbox.ts
- 7 packages/naive/src/engine/departments.ts
- 7 packages/naive/src/engine/check-publications.ts
- 7 packages/naive/src/engine/check-artifacts.ts
- 7 packages/naive/src/engine/agents/brief.ts
- 7 packages/naive/src/checks/check-evals.ts
- 6 scripts/import-onet.ts
- 6 packages/naive/src/store/connectors/eval.ts
- 6 packages/naive/src/router/raw-source.ts
- 6 packages/naive/src/router/orchestration/setup.ts
- 6 packages/naive/src/records/validate.ts
- 6 packages/naive/src/platform/worker-tokens.ts
- 6 packages/naive/src/functions/capabilities/skills/design-coverage/scan.ts
- 6 packages/naive/src/engine/rename-relations.ts
- 6 packages/naive/src/engine/premise-graph.ts
- 6 packages/naive/src/engine/naive-config.ts
- 6 packages/naive/src/engine/generators/generate.ts
- 6 packages/naive/src/core/effect/durable.ts
- 6 packages/naive/src/checks/lint-customers.ts
- 6 packages/naive/src/checks/check-config.ts
- 5 scripts/reference-methods.ts
- 5 scripts/md-reflow.ts
- 5 scripts/layer-rules.ts
- 5 scripts/fill-engines.ts
- 5 packages/naive/src/terms/operating-rules.ts
- 5 packages/naive/src/router/vitals.ts
- 5 packages/naive/src/router/reads.ts
- 5 packages/naive/src/router/orchestration/signals.ts
- 5 packages/naive/src/router/gate-hooks.ts
- 5 packages/naive/src/roles/roles.ts
- 5 packages/naive/src/records/record-types.ts
- 5 packages/naive/src/records/index.ts
- 5 packages/naive/src/platform/check-where-used.ts
- 5 packages/naive/src/platform/check-sources.ts
- 5 packages/naive/src/interfaces/demo/live-agent.ts
- 5 packages/naive/src/functions/marketing-and-sales/marketing/site/plan.ts
- 5 packages/naive/src/engine/research-programs.ts
- 5 packages/naive/src/engine/library/index-db.ts
- 5 packages/naive/src/engine/interview-coding.ts
- 5 packages/naive/src/engine/impact.ts
- 5 packages/naive/src/engine/design-system.ts
- 5 packages/naive/src/engine/check-roadmap.ts
- 5 packages/naive/src/engine/check-leaks.ts
- 5 packages/naive/src/engine/brand-lint.ts
- 5 packages/naive/src/engine/agents/teams.ts
- 5 packages/naive/src/engine/agents/lead-spec.ts
- 5 packages/naive/src/checks/lint-product.ts
- 5 packages/naive/src/checks/lint-people.ts
- 5 packages/naive/src/checks/lint-legal.ts
- 5 packages/naive/src/checks/lint-foundation.ts
- 5 packages/naive/src/checks/check-execution.ts
- 5 packages/naive/src/checks/check-bets.ts
- 4 scripts/stack-rules.ts
- 4 scripts/decisions.ts
- 4 packages/naive/src/terms/ontology-gate.ts
- 4 packages/naive/src/terms/lean-agreement.ts
- 4 packages/naive/src/terms/gen-concepts.ts
- 4 packages/naive/src/platform/sync-credentials.ts
- 4 packages/naive/src/platform/check-traces.ts
- 4 packages/naive/src/interfaces/harness/obsidian-read.ts
- 4 packages/naive/src/interfaces/demo/decision-harness.ts
- 4 packages/naive/src/interfaces/cli/start-release.ts
- 4 packages/naive/src/functions/products/frameworks/product-anatomy/anatomy.ts
- 4 packages/naive/src/functions/marketing-and-sales/marketing/site/presence.ts
- 4 packages/naive/src/engine/workspace-init.ts
- 4 packages/naive/src/engine/time-to-ready.ts
- 4 packages/naive/src/engine/step-judge.ts
- 4 packages/naive/src/engine/release-read.ts
- 4 packages/naive/src/engine/migrations/specialists-to-workers.ts
- 4 packages/naive/src/engine/meeting-memory.ts
- 4 packages/naive/src/engine/kits.ts
- 4 packages/naive/src/engine/handoff-review.ts
- 4 packages/naive/src/engine/gate.ts
- 4 packages/naive/src/engine/canonical.ts
- 4 packages/naive/src/engine/agents/skill-suggest.ts
- 4 packages/naive/src/engine/agents/openshell-bridge.ts
- 4 packages/naive/src/engine/add-department.ts
- 4 packages/naive/src/core/scope.ts
- 4 packages/naive/src/checks/lint-finance.ts
- 4 packages/naive/src/checks/check-governance.ts
- 4 packages/naive/src/checks/check-delegation.ts
- 4 frameworks/telos/adapter.ts
- 3 scripts/to-ts.ts
- 3 scripts/import-spdx.ts
- 3 packages/naive/src/store/connectors/suite.ts
- 3 packages/naive/src/platform/check-write-scope.ts
- 3 packages/naive/src/platform/check-direct-writes.ts
- 3 packages/naive/src/functions/capabilities/skills/fidelity-ladder-audit/ladder-census.ts
- 3 packages/naive/src/engine/workspace-rules.ts
- 3 packages/naive/src/engine/venture-program.ts
- 3 packages/naive/src/engine/run-handoff.ts
- 3 packages/naive/src/engine/prerequisites.ts
- 3 packages/naive/src/engine/payouts.ts
- 3 packages/naive/src/engine/migrations/telos-to-goals.ts
- 3 packages/naive/src/engine/migrations/stakeholder-audiences.ts
- 3 packages/naive/src/engine/migrations/risk-impact-label.ts
- 3 packages/naive/src/engine/migrations/icp-profiles.ts
- 3 packages/naive/src/engine/load-packages.ts
- 3 packages/naive/src/engine/detectors.ts
- 3 packages/naive/src/engine/citations.ts
- 3 packages/naive/src/engine/bugs.ts
- 3 packages/naive/src/engine/assess-problem.ts
- 3 packages/naive/src/core/scripts.ts
- 3 packages/naive/src/checks/check-types.ts
- 3 packages/naive/src/checks/check-pre-registration.ts
- 2 scripts/vendored.ts
- 2 scripts/quick-check.ts
- 2 scripts/pcf-roles.ts
- 2 scripts/import-scinet.ts
- 2 scripts/import-pcf.ts
- 2 scripts/import-naics.ts
- 2 scripts/graph-lean.ts
- 2 packages/naive/src/router/orchestration/venture-package.ts
- 2 packages/naive/src/router/orchestration/seams.ts
- 2 packages/naive/src/router/orchestration/recipe-search.ts
- 2 packages/naive/src/router/orchestration/pre-registration.ts
- 2 packages/naive/src/router/orchestration/bets.ts
- 2 packages/naive/src/router/kit-boundary.ts
- 2 packages/naive/src/platform/effect-pin.ts
- 2 packages/naive/src/platform/clock.ts
- 2 packages/naive/src/platform/check-record-paths.ts
- 2 packages/naive/src/platform/access.ts
- 2 packages/naive/src/interfaces/harness/site.ts
- 2 packages/naive/src/interfaces/harness/citation-hook.ts
- 2 packages/naive/src/engine/upgrade-venture.ts
- 2 packages/naive/src/engine/transcripts.ts
- 2 packages/naive/src/engine/subphase-cases.ts
- 2 packages/naive/src/engine/release-card.ts
- 2 packages/naive/src/engine/record-copy.ts
- 2 packages/naive/src/engine/reasons.ts
- 2 packages/naive/src/engine/problems.ts
- 2 packages/naive/src/engine/lifecycle.ts
- 2 packages/naive/src/engine/library/cli.ts
- 2 packages/naive/src/engine/generators/research-program.ts
- 2 packages/naive/src/engine/generators/bug.ts
- 2 packages/naive/src/engine/element-owners.ts
- 2 packages/naive/src/engine/element-cases.ts
- 2 packages/naive/src/engine/documents.ts
- 2 packages/naive/src/engine/docket-eval.ts
- 2 packages/naive/src/engine/bdd.ts
- 2 packages/naive/src/engine/agents/run.ts
- 2 packages/naive/src/engine/agents/reach.ts
- 2 packages/naive/src/engine/activity-kinds.ts
- 2 packages/naive/src/core/crash-seam.ts
- 2 packages/naive/src/checks/role-program.ts
- 2 packages/naive/src/checks/premise-lint.ts
- 2 packages/naive/src/checks/method-contract.ts
- 2 packages/naive/src/checks/lint-money.ts
- 2 packages/naive/src/checks/lint-investors.ts
- 1 packages/naive/src/terms/fixtures.ts
- 1 packages/naive/src/router/write-check.ts
- 1 packages/naive/src/router/orchestration/build-release.ts
- 1 packages/naive/src/router/agent-files.ts
- 1 packages/naive/src/interfaces/cli/trace-cli.ts
- 1 packages/naive/src/interfaces/api/openapi.ts
- 1 packages/naive/src/engine/workflow-run.ts
- 1 packages/naive/src/engine/venture-type.ts
- 1 packages/naive/src/engine/spend-match.ts
- 1 packages/naive/src/engine/spec-gates.ts
- 1 packages/naive/src/engine/runtime-providers.ts
- 1 packages/naive/src/engine/roadmaps.ts
- 1 packages/naive/src/engine/recipes/starter.ts
- 1 packages/naive/src/engine/recipes/sandbox.ts
- 1 packages/naive/src/engine/library/data-room.ts
- 1 packages/naive/src/engine/generators/standard.ts
- 1 packages/naive/src/engine/docket.ts
- 1 packages/naive/src/engine/decision-duplicates.ts
- 1 packages/naive/src/engine/decision-analytics.ts
- 1 packages/naive/src/engine/capabilities.ts
- 1 packages/naive/src/engine/authority.ts
- 1 packages/naive/src/engine/agents/workers.ts
- 1 packages/naive/src/engine/agents/assignments.ts
- 1 packages/naive/src/engine/activity-proposals.ts
- 1 packages/naive/src/engine/activity-briefing.ts
- 1 packages/naive/src/core/judge-questions.ts
- 1 packages/naive/src/checks/check-functions.ts
- 1 frameworks/ambition-tier/adapter.ts

### console: every file

- 22 packages/naive/src/router/orchestration/bets.ts
- 22 packages/naive/src/interfaces/harness/run.ts
- 20 packages/naive/src/router/brand.ts
- 20 packages/naive/src/engine/upgrade-venture.ts
- 18 packages/naive/src/router/orchestration/build-release.ts
- 15 packages/naive/src/router/orchestration/signals.ts
- 15 packages/naive/src/router/orchestration/pre-registration.ts
- 14 packages/naive/src/engine/recipes/cli.ts
- 11 packages/naive/src/checks/check-docs-claims.ts
- 11 packages/naive/src/checks/check-detectors.ts
- 10 packages/naive/src/platform/check-provenance.ts
- 10 packages/naive/src/engine/agents/run.ts
- 9 packages/naive/src/functions/products/frameworks/product-anatomy/anatomy.ts
- 9 packages/naive/src/engine/library/cli.ts
- 8 packages/naive/src/interfaces/demo/live-agent.ts
- 7 packages/naive/src/engine/retrieval-export.ts
- 7 packages/naive/src/engine/agents/workers.ts
- 7 packages/naive/src/checks/check-ready.ts
- 6 packages/naive/src/checks/role-check.ts
- 6 packages/naive/src/checks/check-venture-mode.ts
- 6 packages/naive/src/checks/check-nouns.ts
- 6 packages/naive/src/checks/check-decisions.ts
- 5 packages/naive/src/records/validate.ts
- 5 packages/naive/src/functions/capabilities/skills/design-coverage/check.ts
- 5 packages/naive/src/engine/workspace-init.ts
- 5 packages/naive/src/engine/add-department.ts
- 5 packages/naive/src/checks/check-ventures.ts
- 5 packages/naive/src/checks/check-observed.ts
- 5 packages/naive/src/checks/check-nextjs-status.ts
- 5 packages/naive/src/checks/check-delegation.ts
- 4 packages/naive/src/store/connectors/suite.ts
- 4 packages/naive/src/router/orchestration/recipe-search.ts
- 4 packages/naive/src/platform/check-where-used.ts
- 4 packages/naive/src/engine/generators/generate.ts
- 4 packages/naive/src/checks/check-types.ts
- 4 packages/naive/src/checks/check-telos.ts
- 4 packages/naive/src/checks/check-team.ts
- 4 packages/naive/src/checks/check-sdlc-catalog.ts
- 4 packages/naive/src/checks/check-publication.ts
- 4 packages/naive/src/checks/check-governance.ts
- 3 packages/naive/src/router/context.ts
- 3 packages/naive/src/records/record-types.ts
- 3 packages/naive/src/platform/check-sources.ts
- 3 packages/naive/src/platform/check-private.ts
- 3 packages/naive/src/interfaces/demo/decision-harness.ts
- 3 packages/naive/src/functions/capabilities/skills/fidelity-ladder-audit/ladder-census.ts
- 3 packages/naive/src/checks/check-people.ts
- 3 packages/naive/src/checks/check-execution.ts
- 3 packages/naive/src/checks/check-departments.ts
- 3 packages/naive/src/checks/check-data-packages.ts
- 3 packages/naive/src/checks/check-data-model.ts
- 2 packages/naive/src/engine/unattributed.ts
- 2 packages/naive/src/engine/staffing.ts
- 2 packages/naive/src/engine/port-venture.ts
- 2 packages/naive/src/core/provenance.ts
- 2 packages/naive/src/checks/check-integrations.ts
- 2 packages/naive/src/checks/check-evals.ts
- 2 packages/naive/src/checks/check-boundary.ts
- 1 packages/naive/src/functions/capabilities/skills/design-coverage/scan.ts
- 1 packages/naive/src/engine/venture-anatomy.ts
- 1 packages/naive/src/engine/calendar.ts

### async-fn: every file

- 29 packages/naive/src/router/orchestration/signals.ts
- 19 packages/naive/src/router/orchestration/model-steps.ts
- 14 packages/naive/src/router/agent-files.ts
- 12 packages/naive/src/router/router.ts
- 9 packages/naive/src/engine/signals.ts
- 9 packages/naive/src/engine/recipes/eval-set.ts
- 9 packages/naive/src/engine/agents/openshell-bridge.ts
- 8 packages/naive/src/router/context.ts
- 7 packages/naive/src/router/writes.ts
- 7 packages/naive/src/router/recipes.ts
- 7 packages/naive/src/router/package-routes.ts
- 7 packages/naive/src/router/orchestration/bets.ts
- 7 packages/naive/src/router/brand.ts
- 7 packages/naive/src/checks/check-signals.ts
- 6 packages/naive/src/router/orchestration/setup.ts
- 6 packages/naive/src/router/orchestration/releases.ts
- 6 packages/naive/src/engine/workflow-run.ts
- 6 packages/naive/src/engine/upgrades.ts
- 5 packages/naive/src/router/orchestration/pre-registration.ts
- 5 packages/naive/src/engine/freshness.ts
- 5 packages/naive/src/engine/caching.ts
- 4 packages/naive/src/store/connectors/suite.ts
- 4 packages/naive/src/router/reads.ts
- 4 packages/naive/src/router/gate-hooks.ts
- 4 packages/naive/src/interfaces/cli/naive.ts
- 4 packages/naive/src/engine/frames.ts
- 4 packages/naive/src/core/effect/durable.ts
- 3 packages/naive/src/router/orchestration/triggers.ts
- 3 packages/naive/src/router/orchestration/seams.ts
- 3 packages/naive/src/router/orchestration/recipe-search.ts
- 3 packages/naive/src/router/orchestration/migrate-venture.ts
- 3 packages/naive/src/router/detection-ledger.ts
- 3 packages/naive/src/interfaces/api/server.ts
- 3 packages/naive/src/engine/recipes/sandbox.ts
- 3 packages/naive/src/engine/recipes/render.ts
- 3 packages/naive/src/engine/adapters.ts
- 2 scripts/quick-check.ts
- 2 packages/naive/src/store/connectors/index.ts
- 2 packages/naive/src/store/connectors/catalog.ts
- 2 packages/naive/src/router/reads-as-of.ts
- 2 packages/naive/src/router/kit-boundary.ts
- 2 packages/naive/src/platform/check-write-scope.ts
- 2 packages/naive/src/interfaces/mcp/server.ts
- 2 packages/naive/src/interfaces/harness/site.ts
- 2 packages/naive/src/interfaces/demo/decision-harness.ts
- 2 packages/naive/src/interfaces/demo/board.ts
- 2 packages/naive/src/interfaces/adapters.ts
- 2 packages/naive/src/engine/venture-program.ts
- 2 packages/naive/src/engine/run-handoff.ts
- 2 packages/naive/src/engine/publish-lint.ts
- 2 packages/naive/src/engine/citations.ts
- 2 packages/naive/src/engine/calendar.ts
- 2 packages/naive/src/engine/agents/skill-suggest.ts
- 2 packages/naive/src/core/instrumentation.ts
- 1 scripts/diagnose-transcripts.ts
- 1 packages/naive/src/store/connectors/eval.ts
- 1 packages/naive/src/router/write-check.ts
- 1 packages/naive/src/router/orchestration/durable-handoff.ts
- 1 packages/naive/src/router/boundaries.ts
- 1 packages/naive/src/router/acting.ts
- 1 packages/naive/src/interfaces/mcp/http.ts
- 1 packages/naive/src/interfaces/harness/run.ts
- 1 packages/naive/src/interfaces/harness/citation-hook.ts
- 1 packages/naive/src/interfaces/dev/setup.ts
- 1 packages/naive/src/interfaces/cli/mentura.ts
- 1 packages/naive/src/interfaces/cli/freshness.ts
- 1 packages/naive/src/interfaces/beta-gate.ts
- 1 packages/naive/src/functions/products/frameworks/product-anatomy/anatomy.ts
- 1 packages/naive/src/functions/capabilities/skills/design-coverage/check.ts
- 1 packages/naive/src/engine/workspace-init.ts
- 1 packages/naive/src/engine/venture-type.ts
- 1 packages/naive/src/engine/triage.ts
- 1 packages/naive/src/engine/telemetry.ts
- 1 packages/naive/src/engine/sync.ts
- 1 packages/naive/src/engine/structure.ts
- 1 packages/naive/src/engine/step-judge.ts
- 1 packages/naive/src/engine/spend-match.ts
- 1 packages/naive/src/engine/screen.ts
- 1 packages/naive/src/engine/run-proof.ts
- 1 packages/naive/src/engine/roadmaps.ts
- 1 packages/naive/src/engine/recipes/starter.ts
- 1 packages/naive/src/engine/publish.ts
- 1 packages/naive/src/engine/meeting-memory.ts
- 1 packages/naive/src/engine/interview-coding.ts
- 1 packages/naive/src/engine/handoff-review.ts
- 1 packages/naive/src/engine/generators/generate.ts
- 1 packages/naive/src/engine/feedback-route.ts
- 1 packages/naive/src/engine/decision-duplicates.ts
- 1 packages/naive/src/engine/case-triage.ts
- 1 packages/naive/src/engine/borrowed-parts.ts
- 1 packages/naive/src/engine/bdd.ts
- 1 packages/naive/src/engine/agents/run.ts
- 1 packages/naive/src/engine/activity-kinds.ts
- 1 packages/naive/src/core/judge-questions.ts
- 1 packages/naive/src/core/effect/run.ts
- 1 packages/naive/src/core/effect/node-sqlite.ts
- 1 packages/naive/src/core/effect/host.ts
- 1 packages/naive/src/checks/role-program.ts
- 1 packages/naive/src/checks/premise-lint.ts
- 1 packages/naive/src/checks/check-roles.ts
- 1 packages/naive/src/checks/check-recipes.ts
- 1 packages/naive/src/checks/artifact-lint.ts

### throw-error: every file

- 22 packages/naive/src/engine/upgrades.ts
- 11 packages/naive/src/engine/caching.ts
- 10 scripts/stack-rules.ts
- 10 packages/naive/src/engine/founders.ts
- 10 packages/naive/src/engine/agents/function-spec.ts
- 8 packages/naive/src/router/orchestration/migrate-venture.ts
- 8 packages/naive/src/engine/port-venture.ts
- 8 packages/naive/src/engine/freshness.ts
- 8 packages/naive/src/engine/agents/run.ts
- 7 packages/naive/src/engine/workspace.ts
- 6 packages/naive/src/terms/gen-concepts.ts
- 6 packages/naive/src/records/validate.ts
- 5 packages/naive/src/records/record-types.ts
- 5 packages/naive/src/records/index.ts
- 5 packages/naive/src/platform/graph/machine.ts
- 5 packages/naive/src/engine/agents/openshell-bridge.ts
- 5 packages/naive/src/core/rechain.ts
- 4 scripts/build.ts
- 4 packages/naive/src/router/router.ts
- 4 packages/naive/src/core/judge-questions.ts
- 3 scripts/to-ts.ts
- 3 scripts/layer-rules.ts
- 3 packages/naive/src/router/recipes.ts
- 3 packages/naive/src/engine/venture-program.ts
- 3 packages/naive/src/engine/user-frameworks.ts
- 3 packages/naive/src/engine/gate-drafts.ts
- 3 packages/naive/src/engine/documents.ts
- 3 packages/naive/src/engine/agents/lead-spec.ts
- 3 packages/naive/src/engine/adapters.ts
- 3 packages/naive/src/core/runtime.ts
- 2 scripts/fill-engines.ts
- 2 scripts/diagnose-transcripts.ts
- 2 packages/naive/src/platform/check-direct-writes.ts
- 2 packages/naive/src/interfaces/harness/site.ts
- 2 packages/naive/src/interfaces/adapters.ts
- 2 packages/naive/src/engine/workflow-run.ts
- 2 packages/naive/src/engine/subphase-cases.ts
- 2 packages/naive/src/engine/stale.ts
- 2 packages/naive/src/engine/signals/render.ts
- 2 packages/naive/src/engine/generators/generate.ts
- 2 packages/naive/src/engine/calendar.ts
- 2 packages/naive/src/engine/brand.ts
- 2 packages/naive/src/core/provenance.ts
- 2 packages/naive/src/core/instrumentation.ts
- 2 packages/naive/src/checks/role-program.ts
- 2 packages/naive/src/checks/check-config.ts
- 1 scripts/dependency-rules.ts
- 1 packages/naive/src/terms/ontology-gate.ts
- 1 packages/naive/src/terms/fixtures.ts
- 1 packages/naive/src/terms/authorship.ts
- 1 packages/naive/src/store/connectors/suite.ts
- 1 packages/naive/src/store/as-of.ts
- 1 packages/naive/src/router/orchestration/triggers.ts
- 1 packages/naive/src/router/orchestration/releases.ts
- 1 packages/naive/src/router/detection-ledger.ts
- 1 packages/naive/src/records/research-methods.ts
- 1 packages/naive/src/platform/sync-credentials.ts
- 1 packages/naive/src/platform/effect-pin.ts
- 1 packages/naive/src/platform/clock.ts
- 1 packages/naive/src/platform/check-record-paths.ts
- 1 packages/naive/src/interfaces/harness/run.ts
- 1 packages/naive/src/interfaces/harness/obsidian.ts
- 1 packages/naive/src/interfaces/demo/board.ts
- 1 packages/naive/src/interfaces/cli/trace-cli.ts
- 1 packages/naive/src/interfaces/cli/freshness.ts
- 1 packages/naive/src/functions/strategy/frameworks/idea-map/graph.ts
- 1 packages/naive/src/engine/venture-type.ts
- 1 packages/naive/src/engine/run-handoff.ts
- 1 packages/naive/src/engine/recipes/knobs.ts
- 1 packages/naive/src/engine/reasons.ts
- 1 packages/naive/src/engine/phase-gate.ts
- 1 packages/naive/src/engine/payouts.ts
- 1 packages/naive/src/engine/need-now.ts
- 1 packages/naive/src/engine/naive-config.ts
- 1 packages/naive/src/engine/meeting-memory.ts
- 1 packages/naive/src/engine/load-packages.ts
- 1 packages/naive/src/engine/kinds/document.ts
- 1 packages/naive/src/engine/interview-coding.ts
- 1 packages/naive/src/engine/handoff-review.ts
- 1 packages/naive/src/engine/gate-calibration.ts
- 1 packages/naive/src/engine/frames.ts
- 1 packages/naive/src/engine/foundation.ts
- 1 packages/naive/src/engine/experiments.ts
- 1 packages/naive/src/engine/element-state.ts
- 1 packages/naive/src/engine/element-cases.ts
- 1 packages/naive/src/engine/detectors.ts
- 1 packages/naive/src/engine/activity.ts
- 1 packages/naive/src/core/venture-paths.ts
- 1 packages/naive/src/core/scripts.ts
- 1 packages/naive/src/core/blobs.ts
- 1 packages/naive/src/checks/check-authorship.ts

### run-effect: every file

- 13 packages/naive/src/engine/agents/workers.ts
- 7 packages/naive/src/store/connectors/index.ts
- 7 packages/naive/src/core/provenance.ts
- 6 packages/naive/src/store/connectors/filesystem.ts
- 6 packages/naive/src/engine/workflow-run.ts
- 4 packages/naive/src/engine/venture-anatomy.ts
- 4 packages/naive/src/checks/check-config.ts
- 3 packages/naive/src/store/connectors/catalog.ts
- 3 packages/naive/src/engine/staffing.ts
- 3 packages/naive/src/engine/prerequisites.ts
- 3 packages/naive/src/engine/agents/run.ts
- 3 packages/naive/src/core/blobs.ts
- 2 packages/naive/src/store/connectors/contract.ts
- 2 packages/naive/src/engine/weekly-judges.ts
- 2 packages/naive/src/engine/subphase-cases.ts
- 2 packages/naive/src/engine/publish-lint.ts
- 2 packages/naive/src/engine/gate-calibration.ts
- 2 packages/naive/src/engine/capabilities.ts
- 2 packages/naive/src/engine/caching.ts
- 2 packages/naive/src/checks/check-detectors.ts
- 1 packages/naive/src/store/record-write.ts
- 1 packages/naive/src/router/orchestration/pre-registration.ts
- 1 packages/naive/src/router/gate-hooks.ts
- 1 packages/naive/src/functions/products/frameworks/product-anatomy/anatomy.ts
- 1 packages/naive/src/engine/venture-program.ts
- 1 packages/naive/src/engine/tool-recommendations.ts
- 1 packages/naive/src/engine/step-judge.ts
- 1 packages/naive/src/engine/spend-match.ts
- 1 packages/naive/src/engine/run-proof.ts
- 1 packages/naive/src/engine/retrieval-export.ts
- 1 packages/naive/src/engine/position.ts
- 1 packages/naive/src/engine/phase-proof.ts
- 1 packages/naive/src/engine/phase-gate.ts
- 1 packages/naive/src/engine/need-now.ts
- 1 packages/naive/src/engine/naive-config.ts
- 1 packages/naive/src/engine/lifecycle.ts
- 1 packages/naive/src/engine/library/import.ts
- 1 packages/naive/src/engine/interview-coding.ts
- 1 packages/naive/src/engine/harness-sandbox.ts
- 1 packages/naive/src/engine/decision-queue.ts
- 1 packages/naive/src/engine/case-triage.ts
- 1 packages/naive/src/engine/agents/reach.ts
- 1 packages/naive/src/engine/agents/brief.ts
- 1 packages/naive/src/engine/agents/assignments.ts
- 1 packages/naive/src/engine/activity-proposals.ts
- 1 packages/naive/src/core/effect/durable.ts
- 1 packages/naive/src/checks/check-seams.ts
- 1 packages/naive/src/checks/check-roles.ts
- 1 packages/naive/src/checks/check-connections.ts

### spawn-sync: every file

- 10 packages/naive/src/interfaces/harness/run.ts
- 7 packages/naive/src/interfaces/cli/mentura.ts
- 6 packages/naive/src/interfaces/cli/naive.ts
- 5 packages/naive/src/engine/agents/openshell-bridge.ts
- 4 packages/naive/src/interfaces/adapters.ts
- 3 scripts/quick-check.ts
- 3 packages/naive/src/router/router.ts
- 3 packages/naive/src/platform/sync-credentials.ts
- 3 packages/naive/src/engine/run-handoff.ts
- 2 scripts/to-ts.ts
- 2 scripts/build.ts
- 2 packages/naive/src/store/connectors/eval.ts
- 2 packages/naive/src/engine/workspace-init.ts
- 2 packages/naive/src/engine/upgrades.ts
- 2 packages/naive/src/engine/upgrade-venture.ts
- 2 packages/naive/src/engine/port-venture.ts
- 2 packages/naive/src/core/provenance.ts
- 2 packages/naive/src/checks/check-types.ts
- 2 packages/naive/src/checks/check-ready.ts
- 2 packages/naive/src/checks/check-data-packages.ts
- 1 scripts/md-reflow.ts
- 1 scripts/dependency-rules.ts
- 1 packages/naive/src/store/connectors/suite.ts
- 1 packages/naive/src/router/orchestration/releases.ts
- 1 packages/naive/src/router/orchestration/migrate-venture.ts
- 1 packages/naive/src/router/boundaries.ts
- 1 packages/naive/src/platform/check-record-paths.ts
- 1 packages/naive/src/platform/check-direct-writes.ts
- 1 packages/naive/src/interfaces/demo/live-agent.ts
- 1 packages/naive/src/interfaces/demo/decision-harness.ts
- 1 packages/naive/src/interfaces/demo/board.ts
- 1 packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts
- 1 packages/naive/src/functions/marketing-and-sales/marketing/copy.ts
- 1 packages/naive/src/functions/capabilities/skills/design-coverage/scan.ts
- 1 packages/naive/src/engine/workflow-run.ts
- 1 packages/naive/src/engine/view-draft.ts
- 1 packages/naive/src/engine/time-to-ready.ts
- 1 packages/naive/src/engine/loop.ts
- 1 packages/naive/src/engine/init-venture.ts
- 1 packages/naive/src/engine/docket.ts
- 1 packages/naive/src/engine/agents/run.ts
- 1 packages/naive/src/core/sync.ts
- 1 packages/naive/src/core/runtime.ts
- 1 packages/naive/src/core/effect/host.ts
- 1 packages/naive/src/checks/check-route-not-path.ts
- 1 packages/naive/src/checks/check-docs-claims.ts
- 1 packages/naive/src/checks/check-data-model.ts
- 1 packages/naive/src/checks/check-clock.ts
- 1 packages/naive/src/checks/check-authority.ts

## 2. Stateful things not on the graph machine (86 listed, packages/naive/src/checks/graph-coverage.json)


**41: not-built: a record status any write may set to any value; it needs a transitions block and a generated kind (audit rank 11)**

- schema:account.schema.json#status
- schema:bug.schema.json#status
- schema:deal.schema.json#status
- schema:decision.schema.json#decisions[].status
- schema:engagement.schema.json#changes[].status
- schema:engagement.schema.json#deliverables[].status
- schema:engagement.schema.json#status
- schema:fixed-asset.schema.json#status
- schema:founder-idea.schema.json#status
- schema:framework.schema.json#status
- schema:integration.schema.json#status
- schema:kit.schema.json#status
- schema:lead-plan.schema.json#bets[].status
- schema:lease.schema.json#status
- schema:marketing-sitemap.schema.json#pages[].sections[].draft_copy.status
- schema:obligation.schema.json#status
- schema:ontology-catalog.schema.json##scope.status
- schema:ontology-metamodel.schema.json##noun.status
- schema:postmortem.schema.json#actions[].status
- schema:postmortem.schema.json#status
- schema:process.schema.json#status
- schema:product-capability.schema.json#status
- schema:product.schema.json#status
- schema:purchase-order.schema.json#status
- schema:raise.schema.json#materials[].status
- schema:raise.schema.json#status
- schema:raise.schema.json#targets[].status
- schema:requirement.schema.json#status
- schema:risk.schema.json#status
- schema:service-offer.schema.json#status
- schema:spend-register.schema.json#status
- schema:stakeholder-update.schema.json#status
- schema:standard.schema.json#status
- schema:strategic-initiative.schema.json#milestones[].status
- schema:strategic-initiative.schema.json#status
- schema:supplier.schema.json#status
- schema:support-case.schema.json#status
- schema:team-plan.schema.json#roles[].status
- schema:triage.schema.json#status
- schema:validation-plan.schema.json#assumptions[].status
- schema:validation-problem.schema.json#forms[].status

**6: not-built: a definition Naive ships; the definition kind and its ledger are not built (audit rank 12)**

- graph:control
- graph:decision-class
- graph:measure
- graph:practice
- graph:skill
- graph:tool

**2: not-built: the meeting engine moves it with no table (audit rank 10)**

- schema:meeting.schema.json#agenda[].status
- schema:meeting.schema.json#status

**1: not-built: its statechart is engine/element-state.ts, an interpreter of its own beside the machine (audit rank 3)**

- graph:element

**1: not-built: live and held live in the gate (engine/gate.ts); a record with no status of its own needs the generic record kind (audit rank 11)**

- graph:record

**1: not-built: due and blocked are worked out per call in engine/due.ts and engine/prerequisites.ts; a run of a workflow is the workflow-run kind (engine/kinds/workflow-run.ts), but the workflow itself has no state of its own on the machine yet (audit rank 8)**

- graph:workflow

**1: not-built: its table is the hand-written LIFECYCLE in engine/bets.ts (audit rank 5)**

- schema:bet.schema.json#status

**1: not-built: its table is the hand-written LIFECYCLE in engine/goals.ts (audit rank 5)**

- schema:goal.schema.json#status

**1: not-built: its only rule is the claim in router/handoff-claim.ts (audit rank 10)**

- schema:handoff.schema.json#status

**1: not-built: an opportunity's place in the sales pipeline is a lifecycle the weekly pipeline review moves; it becomes an opportunity kind (open, qualified, proposal, won, lost) when the sales function's kinds are built.**

- schema:opportunity.schema.json#pipeline_stage

**1: not-built: its rules are a refusal function in engine/pre-registration.ts (audit rank 5)**

- schema:pre-registration.schema.json#status

**1: not-built: engine/time-box-exit.ts derives a box state beside it (audit rank 10)**

- schema:time-box.schema.json#status

**1: not-built: the business's standing has no rules at all (audit rank 2)**

- schema:venture.schema.json#status

**1: not-built: its rules are a hold in engine/version-scopes.ts (audit rank 5)**

- schema:version-scope.schema.json#status

**9: reference: names a phase of the business, so it becomes an edge to the business node**

- schema:decision-record.schema.json#provenance.phase
- schema:decision-record.schema.json#reopened[].phase
- schema:exit-criteria.schema.json#phase
- schema:idea-graph.schema.json#phase
- schema:knowledge-sources.schema.json#rules[].phase
- schema:lifecycle-playbook.schema.json#phases[].phase
- schema:playbook.schema.json#phase
- schema:telos.schema.json#phases[].phase
- schema:tool-catalog.schema.json#tools[].phase

**6: event: the result of one event, which belongs on that event and not on a node**

- schema:detector-trial.schema.json#outcome
- schema:experiment.schema.json#verdict
- schema:judgment.schema.json#outcome
- schema:provenance-entry.schema.json#judgment.verdict
- schema:telemetry.schema.json#outcome
- schema:trace-span.schema.json#status

**4: payload: what a person's act on another node carries, not a state of its own**

- schema:bet.schema.json#resolution.outcome
- schema:handoff.schema.json#verification.outcome
- schema:pre-registration.schema.json#results[].verdict
- schema:pre-registration.schema.json#verdict.outcome

**3: grade: the grade of a cell, which the element anatomy holds**

- schema:element-anatomy.schema.json#controls[].state
- schema:nextjs-status.schema.json#rows[].status
- schema:venture-anatomy.schema.json#submatrices[].status

**2: classification: a label on a role or a fact, with no life of its own**

- schema:agent-capability.schema.json#capabilities[].status
- schema:where-used.schema.json#facts[].children[].status

**1: reference: names the phase a role is needed by; the phase is the business root's state, not this record's.**

- schema:validation-team.schema.json#needed[].by_phase

**1: reference: names the phase a sub-matrix applies from; the phase is the business root's state, not this record's.**

- schema:venture-anatomy.schema.json#submatrices[].from_phase

## 3. Imports that go the wrong way between layers (83, scripts/layer-rules.json)

- "packages/naive/src/checks/artifact-lint.ts -> packages/naive/src/engine/adapters.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/checks/artifact-lint.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/activity-proposals.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/due.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/loop.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/phase-gate.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/prerequisites.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/research-programs.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/tool-recommendations.ts"
- "packages/naive/src/checks/check-config.ts -> packages/naive/src/engine/workspace-rules.ts"
- "packages/naive/src/checks/role-program.ts -> packages/naive/src/engine/adapters.ts"
- "packages/naive/src/core/guardrails.ts -> packages/naive/src/core/judge-questions.ts"
- "packages/naive/src/engine/activity-briefing.ts -> packages/naive/src/engine/agents/assignments.ts"
- "packages/naive/src/engine/activity-briefing.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/caching.ts -> packages/naive/src/core/judge-protocol.ts"
- "packages/naive/src/engine/caching.ts -> packages/naive/src/engine/judge-answers.ts"
- "packages/naive/src/engine/classify-task.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/classify-task.ts -> packages/naive/src/engine/agents/lead-spec.ts"
- "packages/naive/src/engine/due.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/element-graph.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/element-owners.ts -> packages/naive/src/engine/agents/assignments.ts"
- "packages/naive/src/engine/freshness.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/engine/gate-drafts.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/engine/generators/worker.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/generators/worker.ts -> packages/naive/src/engine/agents/reach.ts"
- "packages/naive/src/engine/generators/worker.ts -> packages/naive/src/engine/agents/workers.ts"
- "packages/naive/src/engine/init-venture.ts -> packages/naive/src/core/code-over-docs.ts"
- "packages/naive/src/engine/migrations/specialists-to-workers.ts -> packages/naive/src/engine/agents/workers.ts"
- "packages/naive/src/engine/naive-config.ts -> packages/naive/src/engine/detectors.ts"
- "packages/naive/src/engine/naive-config.ts -> packages/naive/src/engine/workspace-rules.ts"
- "packages/naive/src/engine/prerequisites.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/run-proof.ts -> packages/naive/src/engine/agents/reach.ts"
- "packages/naive/src/engine/skipped.ts -> packages/naive/src/engine/agents/brief.ts"
- "packages/naive/src/engine/skipped.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/spec-gates.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/staffing.ts -> packages/naive/src/engine/agents/workers.ts"
- "packages/naive/src/engine/structure.ts -> packages/naive/src/engine/packages.ts"
- "packages/naive/src/engine/sync-conflicts.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/engine/tool-recommendations.ts -> packages/naive/src/engine/agents/function-spec.ts"
- "packages/naive/src/engine/upgrade-venture.ts -> packages/naive/src/engine/kits.ts"
- "packages/naive/src/engine/upgrades.ts -> packages/naive/src/engine/adapters.ts"
- "packages/naive/src/engine/upgrades.ts -> packages/naive/src/engine/packages.ts"
- "packages/naive/src/engine/upgrades.ts -> packages/naive/src/engine/research-programs.ts"
- "packages/naive/src/engine/workflow-run.ts -> packages/naive/src/engine/agents/brief.ts"
- "packages/naive/src/engine/workflow-run.ts -> packages/naive/src/engine/agents/run.ts"
- "packages/naive/src/engine/workspace.ts -> packages/naive/src/core/code-over-docs.ts"
- "packages/naive/src/engine/workspace.ts -> packages/naive/src/engine/calendar.ts"
- "packages/naive/src/engine/workspace.ts -> packages/naive/src/engine/canonical.ts"
- "packages/naive/src/functions/marketing-and-sales/marketing/copy.ts -> packages/naive/src/engine/agents/brief.ts"
- "packages/naive/src/functions/marketing-and-sales/marketing/copy.ts -> packages/naive/src/engine/agents/run.ts"
- "packages/naive/src/router/gate-hooks.ts -> packages/naive/src/engine/agents/reach.ts"
- "packages/naive/src/router/gate-hooks.ts -> packages/naive/src/engine/prerequisites.ts"
- "packages/naive/src/router/gate-hooks.ts -> packages/naive/src/router/detection-ledger.ts"
- "packages/naive/src/router/kit-boundary.ts -> packages/naive/src/router/orchestration/model-steps.ts"
- "packages/naive/src/router/orchestration/triggers.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/router/orchestration/triggers.ts -> packages/naive/src/engine/kits.ts"
- "packages/naive/src/router/orchestration/triggers.ts -> packages/naive/src/engine/packages.ts"
- "packages/naive/src/router/package-routes.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/router/package-routes.ts -> packages/naive/src/router/orchestration/venture-package.ts"
- "packages/naive/src/router/raw-source.ts -> packages/naive/src/terms/sources.ts"
- "packages/naive/src/router/reads.ts -> packages/naive/src/engine/foundation.ts"
- "packages/naive/src/router/router.ts -> frameworks/telos/adapter.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/agents/workers.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/brand.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/canonical.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/check-public.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/goals.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/research-programs.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/time-box-span.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/venture-core.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/version-scopes.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/visibility.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/engine/workspace-rules.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/router/bets.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/router/handoff-brief.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/router/handoff-claim.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/router/pre-registration.ts"
- "packages/naive/src/router/router.ts -> packages/naive/src/router/recipes.ts"
- "packages/naive/src/router/write-check.ts -> packages/naive/src/core/judge-questions.ts"
- "packages/naive/src/router/writes.ts -> packages/naive/src/engine/decisions.ts"
- "packages/naive/src/router/writes.ts -> packages/naive/src/engine/need-now.ts"
- "packages/naive/src/router/writes.ts -> packages/naive/src/router/orchestration/venture-package.ts"

## 4. Modules that write files without the router (59, packages/naive/src/platform/direct-writes.json)

- ["packages/naive/src/checks/check-config.ts", {"writes": 1, "why": "A copy of the config in a temporary folder, validated and then deleted"}]
- ["packages/naive/src/checks/check-docs-claims.ts", {"writes": 2, "why": "With --fix-pins or --confirm, this repository's docs (repinned line numbers) and doc-claims.lock.json; no record"}]
- ["packages/naive/src/checks/check-effect-foundation.ts", {"writes": 1, "why": "With --fix, this repository's effect-foundation.json baseline, lowered to what the code holds; no record"}]
- ["packages/naive/src/checks/check-nextjs-status.ts", {"writes": 1, "why": "A generated docs page in this repository"}]
- ["packages/naive/src/engine/adapters.ts", {"writes": 2, "why": "A harness adapter's entry files and skill copies in the harness folder, and the adapter state under .naive/"}]
- ["packages/naive/src/engine/add-department.ts", {"writes": 1, "why": "The README that explains the department's folder; no record"}]
- ["packages/naive/src/interfaces/folders.ts", {"writes": 2, "why": "With naive render folders, the derived pages of the business folder and the marker that lists them under .naive/; a page is a view of the records and is never a record, so it has no schema, no route and no provenance line of its own"}]
- ["packages/naive/src/interfaces/rules.ts", {"writes": 2, "why": "The rules files a harness reads in the business folder (AGENTS.md at the top and in each function folder, .claude/, .mcp.json and .cursor/rules/) and the marker that lists them under .naive/; a rules file must stay where the harness looks for it, which the hidden layout would not do with a record of that logical path, so it has no route and no provenance line of its own"}]
- ["packages/naive/src/interfaces/beta-gate.ts", {"writes": 1, "why": "The beta unlock state under .naive/"}]
- ["packages/naive/src/engine/caching.ts", {"writes": 2, "why": "A cache entry under .naive/cache, written to a temporary name and renamed"}]
- ["packages/naive/src/engine/calendar.ts", {"writes": 3, "why": "The workspace's calendar files and an ICS export to a path the person names, outside any venture"}]
- ["packages/naive/src/engine/decision-index.ts", {"writes": 2, "why": "The decision index cache and its history log under .naive/"}]
- ["packages/naive/src/engine/decisions.ts", {"writes": 2, "why": "A temporary copy for the schema validator, and cannot move yet: the records a merged decision changes, because merge accepts a schema gap the target already had and refuses only errors the answer adds, which the writer would refuse; the merge line logs each"}]
- ["packages/naive/src/engine/docket.ts", {"writes": 1, "why": "Copies the venture into a temporary folder to rank a what-if, and writes nothing in the venture"}]
- ["packages/naive/src/engine/element-cases.ts", {"writes": 1, "why": "A generated Lean file in this repository"}]
- ["packages/naive/src/engine/founders.ts", {"writes": 1, "why": "Founder folders, the private person file and workspace.json at the workspace level, outside any venture"}]
- ["packages/naive/src/engine/freshness.ts", {"writes": 5, "why": "Two scratch files in the OS temp folder, an append to the freshness log, and the frozen copy written to an output folder outside the venture"}]
- ["packages/naive/src/engine/subphase-cases.ts", {"writes": 1, "why": "A generated Lean file in this repository, like element-cases.ts"}]
- ["packages/naive/src/engine/gate-drafts.ts", {"writes": 4, "why": "Held drafts under _drafts/ and their gate sidecars; a draft is not a live record, and the router logs it as a draft with fields this module does not have"}]
- ["packages/naive/src/engine/generators/generate.ts", {"writes": 1, "why": "A temporary file for validation, deleted straight after"}]
- ["packages/naive/src/engine/init-venture.ts", {"writes": 8, "why": "Template folders, folder READMEs, .gitkeep files and the root AGENTS.md, which are no records; and cannot move yet: the first venture.json of a structured, src or hidden venture, which its schema refuses (owners are null until a person names them, and a src or hidden venture has no layers at that point)"}]
- ["packages/naive/src/engine/lint-findings.ts", {"writes": 1, "why": "An append to the lint findings log under .naive/, the one writer for the publish lint and the artifact lint (EE-231); moved here from publish-lint.ts"}]
- ["packages/naive/src/engine/migrations/hidden-layout.ts", {"writes": 2, "why": "Cannot move yet: the rename that moves files to the new layout, and the layout field of the venture record, which the upgrade command logs after the migration returns; fold the two when that line moves into the migration"}]
- ["packages/naive/src/engine/migrations/src-layout.ts", {"writes": 2, "why": "Cannot move yet: the rename that moves files to the new layout, and the layout field of venture.json, which the upgrade command logs after the migration returns; fold the two when that line moves into the migration"}]
- ["packages/naive/src/engine/migrations/structured-layout.ts", {"writes": 2, "why": "Cannot move yet: the rename that moves files to the new layout, and the layout field of venture.json, which the upgrade command logs after the migration returns; fold the two when that line moves into the migration"}]
- ["packages/naive/src/engine/naive-config.ts", {"writes": 1, "why": "Cannot move yet: writeConfig still writes directly for the two callers that pass no author (the loop, which logs the line itself, and the triggers runner, which logs nothing); each must pass its author first"}]
- ["packages/naive/src/engine/packages.ts", {"writes": 3, "why": "The regenerated package view under package/, a derived file the data model marks as derived"}]
- ["packages/naive/src/engine/port-venture.ts", {"writes": 4, "why": "The port plan and run trace under .release/, and the rename that moves the ported folder in, which the port line logs"}]
- ["packages/naive/src/engine/publish.ts", {"writes": 2, "why": "The built output and its versioned copy under .release/, derived files that the publish line already names by sha256"}]
- ["packages/naive/src/engine/rename-relations.ts", {"writes": 1, "why": "A one-time rewrite of idea records at the workspace level, outside any venture"}]
- ["packages/naive/src/engine/research-programs.ts", {"writes": 1, "why": "Cannot move yet: copies a function's research program template into a venture once; the program is a record only a person writes, so the copy needs an author and a line of its own first"}]
- ["packages/naive/src/engine/retrieval-export.ts", {"writes": 1, "why": "With naive export retrieval, a derived export under --out, outside any venture, no record"}]
- ["packages/naive/src/engine/stale.ts", {"writes": 2, "why": "The stale marks under .naive/"}]
- ["packages/naive/src/platform/sync-credentials.ts", {"writes": 1, "why": "The sign-in token in the user's config folder, outside any venture; a credential never goes through the writer, because its bytes must not reach the blob store"}]
- ["packages/naive/src/engine/sync.ts", {"writes": 1, "why": "The sync state under .naive/"}]
- ["packages/naive/src/engine/telemetry.ts", {"writes": 3, "why": "The telemetry salt, the telemetry log and the send cursor, all under .naive/"}]
- ["packages/naive/src/engine/upgrades.ts", {"writes": 6, "why": "A migration's file moves and .gitkeep files, the staged upgrade under .naive/upgrade/ and its copy back on accept, which the accept line logs; and cannot move yet: a migration's own writes, which upgrade() logs afterwards with the migration id and decision"}]
- ["packages/naive/src/engine/user-frameworks.ts", {"writes": 4, "why": "A person's framework files at the workspace level, and the publish bundle under .naive/"}]
- ["packages/naive/src/engine/workspace.ts", {"writes": 10, "why": "Workspace-level files outside any venture: the meta logs, raw captures, inbox chunks, workspace.json, AGENTS.md and .gitkeep files; and one untriaged chunk dropped into a venture's raw/inbox/, which no record type claims"}]
- ["packages/naive/src/functions/capabilities/skills/design-coverage/check.ts", {"writes": 2, "why": "The coverage report (JSON and Markdown) of a vault entity, written where the command says; no venture's record. Its model answers are kept by the judgment cache since EE-252"}]
- ["packages/naive/src/functions/capabilities/skills/design-coverage/scan.ts", {"writes": 1, "why": "The status page at a vault's root, a workspace-level file"}]
- ["packages/naive/src/functions/capabilities/skills/fidelity-ladder-audit/ladder-census.ts", {"writes": 1, "why": "A census report of a component tree, written to the path the command names; no venture's record"}]
- ["packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts", {"writes": 1, "why": "The publish build's output in the release folder, a build file that publishing reads; no venture's record"}]
- ["packages/naive/src/functions/products/frameworks/product-anatomy/anatomy.ts", {"writes": 1, "why": "Cannot move yet: the anatomy answers file is written to whatever path the caller passes, with no venture folder named; the command must take a venture and a path first"}]
- ["packages/naive/src/functions/strategy/frameworks/idea-map/graph.ts", {"writes": 1, "why": "Cannot move yet: the idea graph (purpose/ideas/graph.json) is a venture's file, but the module reads and writes it at the folder root and not through the venture's layout, so its reads must move to ventureFile first"}]
- ["packages/naive/src/functions/strategy/frameworks/idea-map/ideamap.ts", {"writes": 1, "why": "Cannot move yet: the idea map (purpose/ideas/map.mdx) is a venture's file, but the module reads and writes it at the folder root and not through the venture's layout, so its reads must move to ventureFile first"}]
- ["packages/naive/src/interfaces/adapters.ts", {"writes": 2, "why": "The adapter verification suite edits a harness entry file in a temporary venture to prove adapt keeps a person's edit; no record"}]
- ["packages/naive/src/interfaces/cli/naive.ts", {"writes": 2, "why": "The generated type files under .naive/types in this repository"}]
- ["packages/naive/src/interfaces/demo/board.ts", {"writes": 1, "why": "A cache of vendored script and style files in the user's home folder"}]
- ["packages/naive/src/interfaces/demo/decision-harness.ts", {"writes": 1, "why": "Copies the example workspace into a temporary folder for the demo"}]
- ["packages/naive/src/interfaces/demo/live-agent.ts", {"writes": 2, "why": "Copies the example workspace into a temporary folder and writes the agent's MCP config there"}]
- ["packages/naive/src/interfaces/harness/run.ts", {"writes": 3, "why": "The agent's MCP config, the run trace and a temporary answers file at the workspace root, all outside any venture"}]
- ["packages/naive/src/records/record-types.ts", {"writes": 1, "why": "The generated record types in this repository"}]
- ["packages/naive/src/terms/admit.ts", {"writes": 1, "why": "A generated file in this repository (admitted.json); terms comes before store and may not import the writer"}]
- ["packages/naive/src/terms/gen-concepts.ts", {"writes": 1, "why": "Generated Lean concepts in this repository"}]
- ["packages/naive/src/terms/operating-rules.ts", {"writes": 1, "why": "A temporary file for the schema validator"}]
- ["packages/naive/src/interfaces/harness/obsidian.ts", {"writes": 3, "why": "With naive obsidian, a derived mirror of a business written into a person's Obsidian vault, outside any venture, the list of files it wrote, and the document stylesheet in the vault's .obsidian/snippets; no record"}]
- ["packages/naive/src/platform/worker-tokens.ts", {"writes": 1, "why": "The hashes of the venture's worker tokens under .naive/, mode 0600; never a token and no record"}]
- ["packages/naive/src/engine/agents/openshell-bridge.ts", {"writes": 2, "why": "Temp policy files for the prover and the openshell CLI, and one append shared by .naive/sandboxes.jsonl and .naive/sandbox-rules.jsonl. The sandbox id and an approved rule are not fields of the worker"}]

## 5. Harness and model files outside interfaces/ (3, scripts/stack-rules.json)

- ["packages/naive/src/engine/agents/skill-suggest.ts", "Frozen (AGENT_STACK section 5). Skill suggestion duplicates a harness picking skills from their descriptions. Kept only for a harness that loads every skill at once."]
- ["packages/naive/src/engine/cascade.ts", "Frozen (AGENT_STACK section 5). Choosing a cheap or a strong model per call is model routing, which a harness or a model gateway already does."]
- ["packages/naive/src/engine/recipes/sandbox.ts", "Kept narrow (AGENT_STACK section 5). It runs pure recipe code with no I/O. It is not a runtime for agents and must not become one."]

## 6. JavaScript still not TypeScript (41 .mjs files)

- docs/design/models/hosted-worker/worker.view.mjs
- docs/design/models/plugin-setup/connection/view.mjs
- docs/design/models/plugin-setup/decision/view.mjs
- docs/design/models/plugin-setup/document/view.mjs
- docs/design/models/plugin-setup/model/view.mjs
- docs/design/models/plugin-setup/path/view.mjs
- docs/design/models/plugin-setup/permission/view.mjs
- docs/design/models/plugin-setup/record/view.mjs
- docs/design/models/plugin-setup/role/view.mjs
- docs/design/models/plugin-setup/setup/view.mjs
- docs/design/models/plugin-setup/sync/view.mjs
- docs/design/models/plugin-setup/worker/view.mjs
- docs/design/models/plugin-setup/workflow/view.mjs
- docs/design/models/sync/sync.view.mjs
- eslint.config.mjs
- packages/create-venture/index.mjs
- schema/venture-paths.mjs
- site/lib/templates/catalog.mjs
- site/lib/templates/commands.mjs
- site/lib/templates/filter.mjs
- site/next.config.mjs
- site/postcss.config.mjs
- site/pr-review/content.mjs
- site/pr-review/design.mjs
- site/pr-review/pr-review-test.mjs
- site/scripts/artifact-style.mjs
- site/scripts/artifact.mjs
- site/scripts/canaries-test.mjs
- site/scripts/check-content.mjs
- site/scripts/foundation.mjs
- site/scripts/nextra-meta.mjs
- site/scripts/patch-nextra.mjs
- site/scripts/publish-build-test.mjs
- site/scripts/search-index.mjs
- site/scripts/tokens.mjs
- site/scripts/venture-facts-test.mjs
- site/scripts/venture-facts.mjs
- site/verification/site-nav/view.mjs
- site/verification/site-nextra/view.mjs
- site/verification/site-templates/replay.mjs
- site/verification/site-templates/view.mjs

## 7. Every "not built" sentence in the docs (563 lines)


### AGENTS.md

- L16: Dimensions, members and facts belong in that list and are not built.
- L19: One replay over every object is not built.
- L22: The loop that takes a new fact or document and places it among the elements, the dimensions and the documents is not built.
- L38: One replay over every object, propagation over edges and anything that detects a new entry and relates it are not built.
- L154: Moving the frozen files under `interfaces/` is not built, and confining `tools` the same way is not built.
- L191: Not built: the pipeline's own wrappers (the action scope, vitals, who is acting, `around` in `packages/naive/src/router/writes.ts`) are Promise code over `AsyncLocalStorage`, so they are not interruptible in themselves, and the reach rule, the detection ledger hook and the recipe route still run an Effect mid-program.
- L229: - `node packages/naive/src/engine/gate-calibration.ts <venture dir> [--json] [--propose] [--valid-at <date>]` (route `system/phase-gate/calibrate`) derives the gate's thresholds from the venture's primary market (`markets/<id>.json`) and its industry (`industries/<id>.json`) by the rules in `packages/naive/src/phases/gate-calibration.json` (EE-157); unknown or lapsed cells become assumptions, `--p
- L260: Not built: a person's override of a capability lock; the lock reaching a covered workflow, which is held today by the routes its steps write, so `naive due` and `naive loop` do not read the registry; and `naive publish`, which writes outside the router (`packages/naive/src/platform/direct-writes.json`), so no route lock reaches it, which is why `site-publish` locks no route (`node packages/naive/s
- L271: Stage-Gate's kill and hold outcomes are not built, and replaying the phase from the timeline is not built (`node packages/naive/src/engine/kinds/phase-test.ts`, `node packages/naive/src/engine/lifecycle-test.ts`).
- L293: Retries inside a tick and a watch that survives a restart are not built (`docs/design/HOOKS_AND_LOOPS_2026-11-26.md`).
- L302: A `requires` on a handoff and a lock on an activity assignment are not built.
- L308: No route serves the ledger and no record holds it (not built).
- L328: A route that serves it is not built.
- L345: A rule's `sets` names the field of the venture's `operations/activity-assignments.json` its answer sets, `performer` (agent or person) or `approval` (person or none): the decision offers those values as options and names one field per activity in `applies_to`, and once a person decides it `mentura merge <decision>` writes the answer for each activity and refuses an answer outside the options (EE-1
- L349: A person reads APQC levels 1 and 2 as a briefing (EE-180, `packages/naive/src/engine/activity-briefing.ts`): `naive activities briefing [--venture <dir>] [--function <id>] [--json]` gives each function the venture lists with its APQC category and process groups, and under each group the activities a person performs or approves, by the venture's assignment or by default, and how many are left to th
- L356: A route that serves the list, catalog activities as elements and the gate enforcing an owner are not built.
- L367: Reading a business's own workflows is not built (`node packages/naive/src/engine/element-graph-test.ts`).
- L369: The rules are pure in `packages/naive/src/engine/element-state.ts`: the statechart absent, started, operating, degraded (with its causes and the state it left) and retired, a total `transition` over record written, run finished, run failed, run overdue, record stale, upstream down, workflow blocked, cause cleared and retire, with retired absorbing; a capability level after ISO/IEC 33020 from evide
- L372: No element is derived retired, since retirement has no record (not built) (`node packages/naive/src/engine/element-state-test.ts`, `node packages/naive/src/engine/element-effects-test.ts`).
- L376: The data room is a view over the index by the 13 functions, each document labelled Register, Ledger, Guide, Assessment or Source, every value citing its filing and every missing document a gap; an observed venture record per company and reading a record pack are not built (`node packages/naive/src/interfaces/tests/library-test.ts`).
- L406: Not built: the kind has no timer, so a connection that stops answering is failing only once something reports it, and `stored.intents`, so the door decodes a write by comparing the stored status with the written one (`node packages/naive/src/engine/kinds/connection-test.ts`, `node packages/naive/src/interfaces/tests/connection-door-test.ts`).
- L433: Nothing feeds a route its edges at runtime yet, because propagation is not built (`node packages/naive/src/engine/kinds/route-test.ts`).
- L456: The door is built for the worker, the decision, the role, the connection, the permission configuration and the target part, and admitting the other records is not built.
- L457: Not built: propagation over edges and the checkpoint cache; signals as a journal, because a signal is content-addressed and the pull's provenance line is the moment the business took it in; and detector ledgers, experiment logs and the definitions ledger as one file (`node packages/naive/src/platform/graph/machine-test.ts`, `node packages/naive/src/platform/graph/timeline-test.ts`, `node packages/
- L463: Moving each listed module's writes behind the router is not built.
- L482: Launch readiness and a roadmap by date are not built (`node packages/naive/src/engine/feature-report-test.ts`).
- L491: Its SKILL.md states the principles: layout first, every word in a named container and never loose, a container's kind is the sitemap section's component, each kind fixes its landmark, layout and slots, the stack is the Next.js App Router with shadcn/ui and Tailwind utilities that read design tokens and no other CSS framework or component kit, no stylesheet, raw colour, colour function, palette col
- L512: A route that serves the audience catalog is not built.
- L527: Not built: nothing feeds the guards their edges at runtime, so `rungStates` answers them from the rungs it has already read; the door does not admit an artifact write through the kind, so it has no `stored.intents` and `check-documents.ts` still holds the ladder at rest; a `superseded` state is not built; and nothing reads `requires.status` at a write (`node packages/naive/src/engine/kinds/documen
- L531: Remapping the catalog's strategy kinds onto the registry, the migration that folds the telos, exit criteria, constraints and the `core` fields into these records, and the moves and archives the decision names are not built.
- L551: The graph reads no practice or control, so those cells stay absent or not applicable and the command says not built.
- L555: The business layer, `naive anatomy count` and `naive anatomy gaps` are built from assignments, workers, runs, connections and provenance, the routes `system/anatomy` and `system/anatomy/[element]` read those cells and write nothing, and a function roll-up command and business cells for goals, owners, role overlays, decision rights, artifacts and element effects are not built.
- L557: The graph does not read practice and control from the element-anatomy record yet (not built).
- L572: The other twelve functions are not built.
- L573: `naive sandbox --element` keeps every record place denied, adds the places the element's routes cover, and prints those routes as where its MCP writes reach; installing the settings is still not built.
- L605: Not built: a command that drafts, activates or widens one, so a person's write through the router does it; and a widening that asks for a decision right rather than a write glob, so the `widening` block's `writes` is what the reach the record keeps is compared with, while its `tooling` is the connection ids a widening asks for (`node packages/naive/src/engine/permissions-test.ts`, `node packages/n
- L622: Not built: an entry names a cluster or a kind and no action, so nothing holds an action to an approval class; `tools` is written out on `purchasing-agent` alone, because twelve of the 13 function agents have no `role.json` until K2 of the plugin setup build plan lands and the derivation is what gives the 13 their tools today; and the generated plugin listing (`node packages/naive/src/engine/role-t
- L637: Not built: the fail-open and fail-closed modes of the other lints, gate rules, delegation and decision rights flowing down, and a venture passing its own decisions to the ventures it holds (`node packages/naive/src/interfaces/tests/workspace-rules-test.ts`).
- L702: A route that serves the tree and the history is not built.
- L708: A release (`packages/naive/src/router/orchestration/releases.ts`) is the venture's frozen static shell and not a product version, so a release that names its version scope is not built (`node packages/naive/src/interfaces/tests/version-scope-test.ts`, `node packages/naive/src/checks/test.ts`).
- L716: Not built: mission and vision are no record types and the telos is a framework over the goals, so the chain starts at the goals and there is no telos-to-goal link; nothing reads the chain downward (a met goal whose requirements are unfinished), and a goal nothing derives from is not reported (`node packages/naive/src/checks/check-derivation-test.ts`).
- L738: The lock asks for a live record, not a registered one: registering is the person's next step and is not enforced by the lock (not built).
- L751: A Lean property of the lifecycle, a prose-style runner and a rule that mission lines cite only registered bets are not built.
- L756: `packages/naive/src/engine/feedback-route.ts` routes feedback with one Choice over its five destinations through the judge seam (EE-252, `judge` in `packages/naive/src/engine/caching.ts`), sent only when `beta.jev.send` is true and `beta.jev.set_by` names a person, or under the venture's `judge.send`, and accepted at the feedback-accept line (0.95), else a keyword fallback; Naive holds no Typesafe
- L776: Claude Code gets an Edit deny rule and a sandbox `denyWrite` per place holding a record or log, with no unsandboxed retry, and Codex a read-only sandbox, because it documents no rule that denies a folder inside a writable workspace; `--worker` runs the server as that active digital worker, and installing the files is not built (`node packages/naive/src/engine/harness-sandbox-test.ts`).
- L799: Not built: an mcp endpoint is no network rule, a worker whose role is not a function agent reaches no tool, so a lead's whole portfolio is not covered, and the boundary the proposals path builds for the prover names no tool, because a rule is pending only for a host the policy does not already allow (`node packages/naive/src/engine/runtime-policy-test.ts`).
- L813: The bridge runs only when `naive workers sandbox sync` runs, so until then a sandbox keeps the state it had; running it on every status change is not built.
- L825: MCP rules, a workspace sandbox and the `mcp` network rule are not built (`node packages/naive/src/engine/agents/openshell-proposals-test.ts`).
- L832: `naive workers role`, `naive workers promote` and a decision merged into `governance/roles/<id>/role.json` all go through `roleAdmission`, and a command that retires a role is not built (`node packages/naive/src/engine/kinds/role-test.ts`).
- L848: Practice (`follows`) and control (`governed-by`) are declared and have no source yet (not built).
- L850: The worker schema has no `element` field yet (not built).
- L855: The gates are data in `packages/naive/src/phases/spec-gates.json` (record type `spec-gates`, `packages/naive/src/records/spec-gates.schema.json`): each gate is named by its question, each answer by the record type and field it is read from, and a question no record type answers is a hole, reported as not built and never blocking (the research synthesis and the venture's own data model).
- L895: Only a person confirms a slot, and no write path enforces that yet, because the router serves no workspace-level record (not built).
- L901: Not built: the `Source:` lines a rendered document prints keep their own wording, which `artifact-lint.ts` and `citations.ts` read with their own readers, and the Obsidian read-back refuses a section whose path names a list rather than writing back to the wrong field.
- L903: The slot engine, the `naive idea` commands and the seeding of a business's records on resolve are plan items 5 to 9 and are not built; the two fields the onboarding adds elsewhere are `revenue_description` on a product card and `skills` with `hours_per_week` on each person of `people/people.json`.
- L909: A linked goal met matches and missed differs, a linked bet supported matches and refuted differs, and a requirement and the telos keep no status, so they are unknown (not built).
- L947: A pattern with a live recipe (`<pattern>.recipe.ts`, autoresearch build plan item 9) renders through it in the sandbox instead of the plain fold, with the input the scorer gives it, and the pull writes `<record>.reception.json` beside each record it renders as the projector (lag, age and the producer's confirmed and withdrawn shares; uptake is not built); once the render's as-of point plus the rec
- L950: `explain` does not show a recipe's receptions (not built).
- L963: Running monitor on each pull is not built.
- L981: Probes (`packages/naive/src/engine/recipes/probes.ts`, `research.probe_rate` in `naive.config.json`, 0 by default): a deterministic share of noise receptions per record marked `probe: { rate }`, and `ipwEstimate` scores a candidate on them by inverse propensity (`node packages/naive/src/engine/recipes/probes-test.ts`); the pull marking them in reception files is not built.
- L1020: A code step whose workflow has no module, or whose module holds no body for it, still goes to the agent, and the other workflows are JSON alone (not built) (`node packages/naive/src/engine/workflow-module-test.ts`, `node packages/naive/src/functions/strategy/workflows/competitor-review-test.ts`).
- L1028: Syncing the run log is not built (`node packages/naive/src/engine/run-chain-test.ts`).
- L1031: Signed identity is not built: a role and a session are declared through the environment (`node packages/naive/src/engine/run-proof-test.ts`, `node packages/naive/src/engine/phase-proof-test.ts`).
- L1033: A person decides and runs `mentura merge`, which writes the chosen body with a provenance line in their name; `--list` writes nothing, a rerun files nothing it filed, a business with no provenance log is refused, and records that are not JSON are not checked (not built) (`node packages/naive/src/engine/unattributed-test.ts`).
- L1050: `judge()` is still a Promise, which the provider crosses once with `Effect.tryPromise`, and a check that every shipped question file maps is not built (`node packages/naive/src/engine/judge-model-test.ts`).
- L1109: An agent's transcript outside a meeting is not built (`node packages/naive/src/engine/meeting-memory-test.ts`).
- L1113: Running the cascade inside `naive copy draft` is not built (`node packages/naive/src/engine/cascade-test.ts`).
- L1120: The other seams are listed as not built with the record each one misses (`node packages/naive/src/interfaces/tests/seams-test.ts`).
- L1132: A GET SSE stream, sessions, resumability, the 2024-11-05 HTTP+SSE transport, and the `mcp` rule in `policyFor` are not built (`packages/naive/src/interfaces/mcp/http.ts`, `node packages/naive/src/interfaces/tests/mcp-http-test.ts`).
- L1153: `readNotesBack` and `readBack` are Effect programs run where their command begins, and the one promise they wait on is the router's `call`, whose rejection is an `IoError` on the route; `readerFor` returns the renderer's own synchronous `Read`, so its reads are still `node:fs` and a record that is not JSON reads as a hole, because an effectful `Read` would make the pure document renderer effectful
- L1154: Reading back an edit to a record note is not built (`node packages/naive/src/interfaces/harness/obsidian-test.ts`, `node packages/naive/src/interfaces/harness/obsidian-read-test.ts`).
- L1173: Not built: the Codex config, a machine-level file (`~/.codex/config.toml`) and not a file in the business folder, so `naive sandbox codex` still only prints it; the Stop citation hook of the claude-code adapter (EE-260), which `.claude/settings.json` does not name yet; a subagent per library role, since only the function agents are generated; and reading a person's edit to a rules file back into a
- L1184: Not built: an edit to a section bound to `venture.json`, which no route takes a write to, so it is reported as not written and the page is left as it is (the mission, the competence and the tagline have `foundation/core`, which writes only those fields and confirms each statement a person names, and the industry has no route at all); a read-back on every tick of `naive watch --every`; and keeping 
- L1190: Freshness on the document is not built (`node packages/naive/src/engine/retrieval-export-test.ts`).
- L1204: Every checker and lint, and the engine modules that read the manifest (`packages/naive/src/engine/structure.ts`, `packages/naive/src/engine/packages.ts`), still open a `venture.json` by that name, so they do not see a hidden venture and the `venture` route is not served in one; moving those callers onto `isVentureDir` and `ventureFile` is not built.
- L1208: `naive upgrade --layout hidden` does not rewrite a venture's own `.gitignore`, so a venture that already ignored `.naive/` keeps its records out of git after the move: not built.
- L1211: The two records stay two files, because `naive.config.json` is a syncable record of its own that the router writes and hashes whole: one file holding both would give two records one set of bytes, so merging them into one is not built.
- L1225: The point is compared as a bare counter, so a restored store that then writes past the copy's old head is not detected (not built).
- L1232: Not built in the client: a record that is not JSON, the append-only logs, a file a record does not name by hash, and the gate on a merged record.
- L1239: Something not built says "not built" in that sentence.
- L1321: Agent harnesses (Claude Code, Cursor, Codex) are the default kind; the operator console is a custom one, listed as a candidate and not built (`packages/naive/src/interfaces/operator-console/` holds a README only).

### README.md

- L7: 3. **Around the elements are the objects that do the work**, each with a lifecycle of its own: the workflows that perform an element, the records they read and write, the documents built from records section by section, and the decisions, goals, bets, pre-registrations, target parts, gaps, workers and teams. Dimensions, members and facts are node kinds the model calls for and are not built.
- L8: 4. **One event stream drives it.** Every write is a line in the venture's hash-chained provenance log, every run a line in the run log, and business time comes from one clock. State is replayed from those lines, so a record reads as it stood at any past time (`naive goals history`, `naive goals show <id> --at <iso>`) and the elements read as of a date (`naive effects --at <iso>`). The whole busine
- L13: [`docs/design/VENTURE_IN_A_BOX_2026-12-03.md`](./docs/design/VENTURE_IN_A_BOX_2026-12-03.md) is the full description, with the object graph, the event stream, how the four layers map onto them and what is built and not built (EE-301).
- L26: - There is no single node interface, no single replay over every event source, and nothing that notices a new fact or document and relates it to what is already there. Unifying them is the venture graph design, in design now and not built.
- L179: `naive trace show` prints a session as a tree. Transaction time comes from the provenance log and the blob store; application time (`valid_from`, `valid_to`) exists only on Venture Anatomy cells, and generalizing it is not built.

### agents/README.md

- L55: ## Not built

### agents/instruction-steward/SKILL.md

- L34: - Add an instruction for something not built. Something not built says "not built" in its sentence.

### docs/archive/roles-2026-11/roles-README.md

- L80: human-capital sits with strategy-lead (default 2). Each lead may be granted `accept-verified-work`, `defer-or-route` and `set-priorities`, all from the chief of staff (`chief-of-staff-to-<lead>` and `chief-of-staff-to-<lead>-priorities` in `../delegation.json`), and is verified by the founder. A lead reads every record and writes only its lead plan (`operations/lead/<lead>`), `decisions/*` and `op

### docs/design/ACTIVITY_CATALOG_2026-11-25.md

- L3: Date: 2026-11-25. Decisions: EE-164, EE-165, EE-166, EE-167, EE-168, EE-169, EE-170, EE-171, EE-172, EE-173, EE-176, EE-179, EE-180. Status: the record type, the scales, the check and the generator are built, and APQC's Process Classification Framework 8.0, levels 1 to 5, is built as `packages/naive/src/functions/pcf.json`; the catalog holds a first seed of 38 activities from SciNet, and the rest 
- L167: ## Not built

### docs/design/AGENT_STACK_2026-12-01.md

- L95: | `naive agent run`, `naive workflow run`, `naive loop` | Harness | Keep as orchestration of business work: which workflow is due, which role runs it, what proves it ran. Each step is handed to the harness through `NAIVE_AGENT_CMD` today; since EE-307 Naive's own reasoning loop may run a step, as one adapter of the agent port (not built) |
- L132: 2. **Signed identity.** Run proof says today that "signed identity is not built: a role and a session are declared through the environment". A worker in a sandbox cannot choose who it is: the supervisor adds the worker's token to every request to Naive's API, and the API reads the worker from the token.
- L151: A connection may name `endpoints` (host, port, protocol), decided in EE-304. `providerProfiles` in `packages/naive/src/engine/runtime-providers.ts` turns the connections a function owns into provider profiles. Wiring those profiles into `policyFor` is not built.
- L213: ## 7. Gaps this exposes in Naive (not built)
- L218: 4. Connection records name scopes and, since EE-304, optional endpoints. `providerProfiles` turns those into provider profiles. Wiring them into `policyFor` is not built.
- L231: 6. `endpoints` on connections and provider profiles from them (EE-304). Wiring the profiles into `policyFor` is not built.
- L296: **How Naive complements.** Naive is a plug-in to every harness: a plugin, skills, hooks, AGENTS.md and the MCP server, with one adapter per harness in `packages/naive/src/interfaces/adapters/` (Claude Code, Codex and Cursor today). Since EE-307 Naive also owns a harness for business workflows (section 4): the runner chooses which workflow is due and which role runs it, and a step goes either to an
- L356: | P12 | Connection records name scopes but no hosts, so no network rule can be generated | Add `endpoints` (host, port, protocol) to connections, by its own decision. Built as EE-304. The join into `policyFor` is not built | Build step 6 |
- L369: | 0 Detect | Always, every business | A watcher (`naive watch`, not built) compares each changed record with its last provenance line. A change no provenance line explains files a decision at once: adopt it as a named person's edit, or restore the last version from the blob store | Naive alone |
- L424: | Layer | Port today | Adapter today | Not built |
- L433: 1. Every port is registered one way, with `registerHook` in `packages/naive/src/core/runtime.ts`. An environment command such as `NAIVE_JUDGE_CMD` becomes the laptop default for that hook rather than a second mechanism. Not built.
- L434: 2. Each port gets a contract in its README: what Naive sends, what it expects back, and how it fails closed when no adapter is registered. Not built.
- L510: Not built: the person handing the token to OpenShell is a manual step, and hosted sync refuses (scenario 5).
- L546: Not built: `naive api --require-token` is off unless passed, so without it the API still takes the `x-mentura-actor` header.
- L574: Not built: sync on every status change.
- L608: Not built: an `agent` hook on Mentura, and the checkout and commit around a hosted sync, which `HOSTED_WORKING_COPY_2026-11-07.md` describes for other commands.

### docs/design/ARCHITECTURE_2026-11-28.md

- L3: > Read `VENTURE_IN_A_BOX_2026-12-03.md` first (EE-301). It is the top-level frame: Naive is a venture in a box, one live model of a business in which everything the business is and does is a stateful object in one graph. This document is unchanged and still holds. Its eight viewpoints are views of that graph, and it is where each stakeholder concern, each governing check and each "not built" lives
- L5: Date: 2026-11-28. This is an architecture description after ISO/IEC/IEEE 42010:2022, not a plan. It describes the system that is in this repository at this commit. Every claim about the system was read in the code, and each one names the file it was read from. The stakeholders and their concerns are the one judgement in it. Anything the code does not do says "not built" in the sentence that mentio
- L25: - [What is not built](#what-is-not-built)
- L240: Judge sites that a workflow step can be handed to are a registry. `SITES` in `packages/naive/src/engine/step-judge.ts` holds seven: `feed-decisions`, and the six weekly reviews in `packages/naive/src/engine/weekly-judges.ts`. A site prepares either a rule, which settles the step with no judge asked, or a request with an optional next request staged from the answers so far, at most six, and a reade
- L270: The identity an actor claims is declared, not proved. `packages/naive/src/router/acting.ts` reads the acting role from the call or from `MENTURA_ACTOR_ID`, and refuses only the projector's reserved id. Signed identity is not built.
- L291: step --> code["code, to the agent, because its runner is not built"]
- L397: 2. `AGENTS.md` contradicts itself about `naive signals emit`. Its one-writer paragraph calls the command not built, and its signal paragraph documents what the command does. It is built. `packages/naive/src/interfaces/cli/naive.ts` dispatches it, and `EMIT_HINT` in `packages/naive/src/engine/gate.ts` is the refusal's hint.
- L398: 3. The head comment of `packages/naive/src/engine/due.ts` says the loop is not built. `packages/naive/src/engine/loop.ts` is built (EE-183).
- L401: 6. `docs/design/README_DOCS_CONVENTIONS_2026-11-02.md` recommends that `docs/design/` be an archive with a README and a status per file, and that live reference move to `docs/reference/`. This document is live reference in `docs/design/`, as the work asked, and `docs/design/README.md` does not exist (not built).
- L404: ## What is not built
- L410: - Signed identity for a run is not built. A role and a session are declared through the call or the environment.
- L413: - Retries inside a loop tick, and a watch that survives a restart, are not built.
- L415: - Running the model cascade inside copy drafting is not built, and the quiet-function sentinels are design only.

### docs/design/BETS_2026-11-26.md

- L15: Date: 2026-11-26. Decision: EE-221. Status: the record type, the two-level freeze, the write refusals, `naive bets`, `check-bets.ts`, the premise-lint aspect over bets, the `bet-review` workflow and the `bet-writing` skill are built. The Lean property, the prose-style runner and the mission-line rule are not built, and are listed under What is not built.
- L128: ## What is not built

### docs/design/BUSINESS_DOCUMENTS_2026-12-01.md

- L79: ## What is not built

### docs/design/DOCUMENTS_2026-11-26.md

- L175: through the router is the obvious next step and is not built.
- L177: record path is one the data model has. Not built.
- L179: them. A command for it is not built.

### docs/design/ELEMENT_ANATOMY_2026-12-04.md

- L32: Each part names where the framework layer and the business layer read it, and the element graph nodes and edges its cell is a query over. Purpose, outcome, practices, service offered and external links, and the skill and control facts no other record holds, are record type `element-anatomy`: one record per element, keyed by hierarchy id, under the function that owns the element. An agent drafts th
- L94: A worker deployed for an element takes its identity. Its write reach is the element's record types and routes, its brief loads the element's skills, it recommends and raises the element's decision classes, and it runs under the element's controls. Where the role and the element disagree, the narrower holds. A worker is not activated for an agent-performed activity whose controls cell is not built.
- L98: A control is enforced, never asked for. The router enforces reach, the gate, decision classes, the one-writer rule and the prerequisite lock, and is built. The harness settings from `naive sandbox` deny direct writes; installing them is not built. An operating system sandbox policy generated from the element is designed in naive#326 and not built. Every step names its engine (EE-254), and the pref
- L117: The other twelve functions are not built. A2, A3, A4, A6, A7 and A10 are built by Cursor from issues. The other functions' new parts follow A5 in dependency order, finance then products.

### docs/design/FEATURE_REPORTS_2026-11-27.md

- L3: Date: 2026-11-27. Decision: EE-228. Status: built, with the parts listed under "Not built" left out.
- L88: ## Not built

### docs/design/FORECASTS_AND_MACHINE_VERIFICATION_2026-12-02.md

- L50: In Naive it would sit beside goals (EE-210), bets (EE-221) and gaps (EE-267): a `forecast` record type owned by finance, its statechart modelled in Lean and checked through the EE-095 term engine with generated cases, as `Gaps.lean` is. Not built.
- L56: Proven on the dataset: 199 events from the strategy facts of two businesses, 17 split from compound sentences. In Naive it would extend milestones and the content-addressed ids signals already use. Not built.
- L69: Proven on the dataset: 1,605 distinct strategy facts, 966 machine-verified and 639 machine-adjudicated. In Naive it would extend the judge seam (EE-252) and the citation check (EE-260). Not built.

### docs/design/FUNCTIONS_TO_AGENTS_2026-11-02.md

- L126: 3. Same repo, `docs/design/NAIVE_SYSTEMS_2026-11-01.md` section 2 (functions, the four tests, EE-090, "ten core packages cover eight functions", "five functions have no package", function modules not built, no phase adds or removes a function).

### docs/design/FUNCTION_PACKAGES_2026-12-01.md

- L80: Not built: everything after step 1.

### docs/design/GLOSSARY_LOOP_HARNESS_2026-11-02.md

- L31: EE-089 already says how they should join: code, schemas and docs cite term ids and never redefine a term, and a changed term marks every citing file stale. That part is not built yet. The loop is the thing that builds it.
- L79: | Decisions | `docs/decisions/decisions.json` | EE-014 standards first; EE-089 knowledge base and code joined at the glossary (stale marking "planned as schema/terms/stale.ts", not built); EE-095 one admission for every new or contested term | the loop implements EE-089's missing half |

### docs/design/HOOKS_AND_LOOPS_2026-11-26.md

- L19: | Quality | ISO/IEC 33020 process capability levels 0 to 5 | Built for levels 0 to 3 (EE-190). Levels 4 and 5 need element measures, not built. |
- L20: | Effect of absence or weakness on others | Failure mode and effects analysis (FMEA) | Propagation over the feeds edges and a what-if per element (EE-190). Severity, occurrence and detection ratings are not built. |
- L35: D -.step 2, not built.-> L[Durable loop on Effect]
- L127: Not built: a time box's own measures and review, a check that a time box names workflows the venture has, and a command to open or close one (a person writes the record through its route).
- L132: Everything here runs on the laptop, in one process per tick, holding `.naive/loop.lock`. The hosted working copy is designed and not built, so no host runs the loop yet.
- L155: The table differs from the model in two ways. The model folds a start and the end of its run into one step, and the kind splits them into `start` and `run-failed`, because the loop learns the outcome after the start returns. The model counts the answers each key used, and the kind holds that count as its state: started, failed and skipped have no `start` or `skip` row, so the model's bug path ends
- L157: What the model does not cover. The lock keeps two loop ticks apart, but a person who starts the same workflow by hand with `naive workflow run` while a tick starts it is not kept apart from it, so that occurrence can run twice (not built). A question a person withdraws leaves its occurrence waiting: the loop does not ask again until a new run is recorded, so a person starts it by hand or records i
- L255: Not built for owners: a route that serves the list, the catalog's own activities (`activities.json`) as elements, the gate refusing a write by a role that does not own the element, a consulted and informed list for the C and I of RACI, and a person's name checked against the venture's people.
- L336: | 4 | predictable | Capped. It needs a measure with a target bound to the element and run results against it. Naive keeps neither (not built). |
- L337: | 5 | innovating | Capped. It needs changes to the process made from those measures (not built). |
- L362: `propagate(own, feeds)` treats every feeds edge as a need, because a workflow does not say which reads are optional (not built). Each round recomputes every element from its own state and level and the previous round's values:
- L438: ## Not built
- L445: - Language choice: Naive is TypeScript on Effect, with Lean for proofs. The rubric for choosing a language for a system is built (EE-189, see Language choice above), and `naive languages` serves it as a command; a route that serves it, and worked examples beyond Naive's own two, are not built.

### docs/design/HOSTED_WORKING_COPY_2026-11-07.md

- L15: Designed, not built.

### docs/design/IDEA_GENERATOR_2026-11-30.md

- L155: ## Not built after this plan

### docs/design/JEV_IN_NAIVE_2026-11-28.md

- L21: - An `engine` field on every workflow step, set to code, judge, generate or person, and checked by `check-functions.ts`. Built (EE-254); a person's review of each function's assignments is not built.
- L22: - The P0 sites, in about nine pull requests. Feed-decisions (EE-256), task routing and the independent write check (EE-257), raw triage and customer case triage (EE-258), guardrails (EE-259), the citation checks on copy (EE-260) and proof of work review (EE-261) are built; the rest are not built.
- L97: | `engine/triage.ts` (raw triage) | One Noul per venture and per duplicate candidate; duplicates by shared words | Built (EE-258): a Choice of where each fragment belongs over the caller's destinations with a companion Noul, code drawing at most three duplicate candidates by shared terms and a same, related or different Choice for each, and `triageEntry` asking through the seam. The one-way door N
- L100: | `engine/venture-type.ts` | One Noul per type at a line of 0.5; refused every hosted run | Built: it asks through the seam, hosted included. One Choice with a companion Noul is not built; the 0.5 line stays. |
- L101: | frames, the packages question matrix, the idea map and graph, site presence, the discovery harness, validation scores, docket eval | Built on the judge | Keep them. Item 1 removed their pinned `jev-latest`. The idea graph asks a Noul for every pair of ideas; screening each idea with a Noul first is not built. |
- L102: | `engine/feedback-route.ts` | Keyword fallbacks, designed for an injected client never built, and a `TYPESAFE_API_KEY` read | Built: one Choice over the five destinations through the seam, accepted at 0.95, the keyword fallback otherwise. The companion Noul is not built. |
- L105: | `engine/need-now.ts` | Claimed Jev re-scores its priors | Item 1 marked the sentence not built. |
- L139: - One seam. Every judge call in the five callers goes through `judge()` behind the judgment cache, which asks through `askJudge`. On a laptop it runs `NAIVE_JUDGE_CMD`; hosted, it uses the host's judge hook and spawns nothing. Naive holds no TypeSafe key and calls no TypeSafe endpoint. Mentura owns the client, the key, model pinning and retries on 429 and 529 (EE-041); that client is item 11 and i
- L141: - Answer log. Every call from a venture appends one line to `.naive/judge-answers.jsonl` with the site, the model, the questions, which were cached and which asked, the input tokens and the answers, which a private request leaves out. A report of cost per site, or of drift after a model release, is not built.
- L142: - Privacy. Nothing leaves the machine until the caller passes `send` after reading a person's consent itself, or the venture's `naive.config.json` sets `judge.send` true with `judge.set_by` naming a person. `check-config.ts` accepts the keys. Feedback routing passes `send` only when `beta.jev.send` and `beta.jev.set_by` allow it, so `beta.jev` keeps working. Redaction before a state leaves the mac
- L169: - Lines earn authority. A line moves only through the detection ledger (Wilson intervals and d' on outcomes a person confirmed), proposed as a decision a person accepts. Not built.
- L170: - Pre-write checks. The independent write check runs in the router's write path as one Effect step before the gate, writing only `confidence` and `confidence_by` (built, EE-257, below). Citation checks are not built. Guardrails run where untrusted text comes in, not in the write path (built, EE-259, below).
- L175: Task routing, the independent write check, guardrails, raw triage, customer case triage and the citation checks on copy are built (EE-257, EE-258, EE-259, EE-260, and the section after this table says how routing, the write check and guardrails differ from the rows here); the other rows are not built, except feed-decisions and proof of work review (sections below). These run on every write, every 
- L179: | feed-decisions, 364 steps (built, EE-256) | A Choice over the open decisions in scope, staged by function above 255 (staging not built). A Choice of effect: confirms, changes or unrelated. A companion Noul: is it none of them. | Attach as evidence at 0.8. A "changes" answer at 0.7 raises it to the lead. Otherwise the agent writes it up. | retrieval with a companion Noul |
- L184: | Copy and cited drafts (support check built, EE-260) | Per cited record, a Choice: supports, contradicts or silent. A Noul for fabricated detail. A voice Score. | Built: every candidate is filed with what the check found in its why, and the person still chooses. Not built: dropping and regenerating a contradicted candidate once, the fabricated-detail Noul and the voice Score. | citation check, mo
- L185: | Proof of work review (`run-proof.ts`) | Per step: do the records do what the step says (a Noul), and how completely (a Score). Built (EE-261). Wrote outside scope and irreversible action permitted are not built. | A flag beside the code verdict, which stays authoritative. | agent run review |
- L192: `naive workflow run` (`packages/naive/src/engine/workflow-run.ts`) sends each step to its engine. A judge step goes to `packages/naive/src/engine/step-judge.ts`, which builds the state its questions need and asks all of them in one request through `judge()`. The runner builds a state for feed-decisions only: the records the run wrote in its earlier steps, private fields kept out, and the venture's
- L198: E -- code --> CA[the agent runs it: a code step's runner is not built, and the result says so]
- L218: - A person's step is skipped for a person, so it is on the skipped ledger. A code step goes to the agent, because no step names a code criterion yet and a code runner is not built.
- L229: - Reviewing a run when it is recorded, and in loop auto mode before a run counts as done, is not built.
- L272: - The write check asks two questions, whether the record satisfies its route and whether it claims what it does not support, built from the route and its schema's description, because a write has no step to compare with until a run names one. The provenance confidence is the lower of p(satisfies) and 1 - p(unsupported). It runs only when a gate rule with `confidence_below` covers the write, since 
- L277: The P1 sites below are built (EE-262 for lints and matching, EE-263 for the weekly reviews and agent cost), as the two sections after this list say, except the parts those sections name as not built. The P2 sites are not built. The full rows are in the inventory that came with the review.
- L313: - Activity kinds (`engine/activity-kinds.ts`, `activity-kinds.questions.json`, `naive activities defaults --judge`): a Choice over the kinds and other and a person-kind Noul. At or above 0.3 a person performs it; an agent does only on a clear no with a sure other; the venture's own assignment still wins. The agent brief still reads the verb rule alone (not built).
- L316: - Spend (`engine/spend-match.ts`): unlinked active spend lines against connected tools no line pays for, and pairs of active lines. The seams run passes the links to the sensor, which then reports an unlinked spend line instead of an unpaid tool. The monthly spend review's `find-unused` step and the quarterly access review's `match-spend` step name the question file; the observed runner builds no 
- L317: - Migrate (`router/orchestration/migrate-venture.ts`): each plan item's sentence-like fields go through the citation check against its source files; the judge's least support replaces the confidence and the agent's is kept; an item below 0.7 is named in its decision note. Asking for the route with a Choice and each field's meaning against its schema are not built.
- L318: - Interview coding (`engine/interview-coding.ts`): a staged Choice down `foundation/problem.json`, then three Nouls on the form reached, proposed for a person to write. Nothing is sent without the interview's consent, and one form per interview is reached (more is a person's, not built).
- L319: - Handoff review (`engine/handoff-review.ts`): conformance and missing evidence are code; each self-proof and review criterion is read against its evidence output through the citation check, suggesting accept, rework or unsure to the requester. A clarity Score over the brief is not built.
- L323: Verify answers against their sources, guardrails and agent run review are built (EE-260, EE-259, EE-261). Skill suggestion and simple memory for meetings are built (EE-263). The model cascade's check and config are built and its runtime is not (EE-263). Quiet-function sentinels are planned only. The P2 and later rows are not built.
- L344: 1. Answer format. A reply that states what a record says carries the sentence, the record's exact words on lines starting `> `, and `Source: <route or path>#<field>`. The rendered form, a block and then ``Source: `<path>` (`<field>`)``, is read the same way. `parseCited` in `packages/naive/src/engine/citations.ts` reads both. The writing-documents skill states the format; the agent brief does not 
- L346: 3. Jev check second, only on what passed. `checkCitations` asks the citation-check question file's support Choice for every remaining claim in one request through the seam: supports at or above 0.7 is supported, contradicts at or above 0.7 is contradicted, and anything else is unsupported. The paraphrase Noul (`unquoted`) is in the file but not asked, and marking a reply below 0.8 for a person is 
- L373: | Cursor, Codex and others | No hook on the reply. A check when the reply is written as a record through the router is not built. |
- L374: | Mentura | Running the check on every reply it renders is Mentura's and is not built. |
- L435: - The build-handoff check's four risks are not built.
- L472: - An agent's own transcript outside a meeting is not built: the meeting schema keeps memory in meetings alone.
- L474: ## Model cascade (check and config built, runtime not built, EE-263)
- L493: - Not built: running the cascade inside `naive copy draft`, which still asks `NAIVE_AGENT_CMD` alone, and the design's other sites (migrate, documents, handoff evidence).
- L495: ## Quiet-function sentinels (plan, not built)
- L531: 3. The engine field on workflow steps, filled by script across all steps and enforced by `check-functions.ts` (EE-254). Built, except that the generate steps holding a judgment in passing are not split and a person's review of each function's assignments is not built.
- L540: - EE-263 built the weekly reviews as judge steps, skill suggestion for agent briefs, simple memory for meetings and the model cascade's plan, check and config; running the cascade inside copy drafting is not built, and quiet-function sentinels are planned only, in their sections above.
- L541: 11. Mentura's TypeSafe client behind the host's judge hook, with a pinned model and retries, in Mentura's repository. Not built.
- L556: | `need-now.ts` said Jev re-scores its priors, with no scorer and no "not built". | Fixed: the sentence says not built. |
- L559: | The research note `TYPESAFE_JEV_VS_LLM_2026-11-02.md` recommends sentinels for quiet functions; they are not built, and nothing adopted the note as a decision. | Open: sentinels are P1 above, not built. |
- L569: - This design said item 3 was not built, though EE-254 built the engine field. Fixed above.

### docs/design/JUDGE_ON_DECISION_MODEL_2026-12-07.md

- L94: | The option-order bias test | `reverseOptions` and `optionOrderStable` ([packages/naive/src/core/judge-questions.ts](../../packages/naive/src/core/judge-questions.ts)) take a `ChoiceQuestion`, and `check-judges.ts` runs them over the question files. | Unchanged, and still right: the order a decision's options carry is the order its file or its fill gave. A pair over a `Decision.Classify` is not b

### docs/design/LAYERS_AND_KITS_2026-10-27.md

- L56: A layer manifest lists its skills, the record types it still owns, the record types it reads and writes, and its checks. Each layer has a manifest at `<layer>/layer.json`, and the system layer is at `schema/layer.json` (was `<layer>/kit.json`). A venture package, at `library/packages/<name>/package.json`, owns the venture records it lists. A kit is Mentura's enhanced package and is not built yet (

### docs/design/LEAD_AGENTS_2026-11-08.md

- L15: Designed, not built. Nothing in this note exists in Naive or Mentura yet, unless a sentence names a file that is already there.
- L235: **Open:** several compared records do not exist yet (deal promises, approved claims, IT tool records). Item 6 builds detectors only for seams whose records exist, and lists the rest as not built.
- L271: - Runs still take the venture lock one at a time (everything-ecosystem `platform/agents/README.md` lists shared appends as not built). A lead with four handoffs out runs them in sequence.

### docs/design/LEAN_CANVAS_SHARED_KERNEL_2026-11-22.md

- L37: ## Not built

### docs/design/MAD_CONTRACT_2026-11-19.md

- L66: ## Not built

### docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md

- L3: Date: 2026-11-29. A design, decided with Torian on 2026-11-29. The plan below is built. What is still not built after it is listed under "Not built after this plan". The decisions are EE-265 to EE-271 in `docs/decisions/decisions.json`.
- L106: ## Not built after this plan

### docs/design/MEASURED_EVIDENCE_2026-11-19.md

- L60: ## Not built

### docs/design/NAIVE_SYSTEMS_2026-11-01.md

- L168: | Function module | `functions/<id>` (R-06 says a file `functions/<id>.ts`; EE-090 says a folder per function) | Not built |
- L169: | State reader | Exported by the module | Not built |
- L170: | Owned decision classes | Exported by the module | Not built; decisions today are owned by nobody in code |
- L171: | Agenda per phase | Exported by the module; a phase sets it (R-13) | Not built; today the per-phase weights are on packages (`base` in each `package.json`) |
- L172: | Checks | Exported by the module; one generic test runs the four tests over every module (R-08) | Not built |
- L173: | Lean mirror | The four tests as `def`s returning `Prop` (R-09) | Not built; Lean lives in PR #135 |
- L338: | Phase span | valid_from, valid_to, recorded_at, evidence, person (R-12) | Not built |
- L339: | Sub-phases | Ordered markers that never gate (R-15). "Idea" is Discovery's first (R-14) | Not built |
- L340: | Function agenda per phase | What each function works on in this phase (R-13) | Not built; the nearest thing is the per-phase weight on packages and need-now priors |
- L540: | Generated index (R-19) | A rebuildable index answering why, then-and-now and where-used questions | Not built; `naive export` (R-32) is the first generated view |
- L541: | Research provenance (R-33) | How a research finding was found: question, queries, sources, agent, time | Not built |
- L542: | Publishing attestations (R-57) | A certificate per published file | Designed, not built |

### docs/design/OFFLINE_SYNC_2026-11-25.md

- L3: Date: 2026-11-25. Decision: EE-174. Status: the field merge (`packages/naive/src/platform/merge.ts`), conflict decisions (`packages/naive/src/engine/sync-conflicts.ts`, EE-175) and the client, `naive sync link|pull|push|status` (`packages/naive/src/engine/sync.ts`, EE-178), are built; the rest is listed under Not built. Torian's review copy of this design is the Claude Doc "Syncing an offline busi
- L88: The state is now the node kind `sync-copy` on the venture graph's one machine (EE-300, `packages/naive/src/engine/kinds/sync-copy.ts`): unlinked, linked, pulling, pushing and conflicted. `link`, `pull` and `push` in `sync.ts` ask the kind's table before each move and write the point it returns, so the point moves only on `pull-done`, which the client fires once its loop over the store's answer has
- L137: - Built: all of it. Not built: removing a record (the host refuses the whole push), records that are not JSON, the append-only logs.
- L226: - Built: all of it. Not built: a conflict over a whole record (removed on one side, edited on the other).
- L251: ## Not built

### docs/design/PERSON_GRAPH_2026-11-10.md

- L15: Designed, not built, unless a sentence names a file that is already there.

### docs/design/PHASE_GATE_STRENGTH_2026-11-22.md

- L136: What the model does not cover. In the model the check and the write are one step. In the code `changePhase` reads `venture.json`, asks the kind and then writes it, with no lock, so two changes that both pass the check within those few milliseconds can still both land. A lock around that read and write is not built. The model also lets a recycle go back only one phase and has no `--override`, which
- L175: Not built: a second person's sign-off on an override, which gate calibration says a harmful product needs.
- L201: Not built: withdrawing that decision when the move is refused; Stage-Gate's kill and hold.
- L203: ## Not built

### docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md

- L72: | 6 | Sign in and link | Hosted | Partly: `naive sync link` runs device sign-in (RFC 8628) and keeps the token in the keychain. The host side is not built |
- L73: | 7 | Push to the hosted store | Your machine to hosted | Partly: `naive sync push` and `pull` merge field by field and file conflicts as decisions. The store is not built |
- L74: | 8 | Hosted workers run due workflows | Hosted | Not built: digital workers, worker tokens, `policyFor` and the `agent` host hook are built in Naive; the runner that picks up each tenant's due workflows, tenants and billing are not |
- L76: | 10 | Work comes back | Hosted to your machine | Partly: records, held drafts, handoffs and decisions return on the next pull, and each run carries its proof (EE-227). The store they come from is not built |
- L77: | 11 | You decide | Plugin | Partly: decisions reach Claude Code through the local MCP server. The hosted MCP server that lets any model subscription reach a hosted business (HOSTED_WORKING_COPY_2026-11-07.md, "What stays the host's") is not built |
- L153: 3. A decision opens with the candidate cuts. The founder decides, and merge commits the scope (built as records; the decision on the machine is not built).
- L154: 4. The roadmap's sections bind the version scopes and capabilities. The committed scope makes the reading copy stale, the agent redrafts it and the founder approves it (`approved_by`, built; the `binds` edge and the stale state are not built).
- L155: 5. Putting the roadmap on the site needs the live rung, which needs the publication policy and a decided `public-commitment` decision (built as `requires` on the ladder; the rung on the machine is not built).
- L313: 4. **The hosted store.** On push the host writes every accepted change through its own router, so an edit that breaks a rule cannot enter the business. This is the guarantee. Not built.

### docs/design/PRECOG_DEFINITION_2026-11-02.md

- L30: | site/content/marketing/how.mdx | The page compares Naive to Next.js: Prefetching maps to Precog, described as "Agents draft the next likely decisions before you reach them." It also says "Precog drafting on its own ... [is] not built yet." | [18] |
- L31: | docs/master/naive-docs.md | Status table: "Precog, decisions that fill in as evidence arrives, phase handoffs: Not built" | [19] |

### docs/design/PRE_REGISTRATION_2026-11-26.md

- L82: The intake step `pre-register-the-first-test` writes the pre-registration itself and waits on nothing, so the chain always has a first step. `check-functions.ts` fails any workflow that writes a foundation record without such an entry, so a new workflow cannot skip it. The lock asks for a live record, not a registered one; registering is the person's next step and the lock does not wait on it (not
- L84: ## What is not built

### docs/design/PROBLEM_HIERARCHY_2026-11-26.md

- L95: ## What is not built

### docs/design/PROVING_WORK_2026-11-27.md

- L71: Everything here runs on the laptop: the runner is one Node process, each step it hands an agent is one child process of the harness in `NAIVE_AGENT_CMD`, and every write goes through the router into the venture's `provenance.jsonl` and `.naive/blobs/`. The run log is `.naive/workflow-runs.jsonl`, written by `recordRun` in `packages/naive/src/engine/due.ts` under the one timeline lock. No host runs
- L90: `Concurrent.cfg` checks two processes that start the same workflow and subject at once, as a person's `naive workflow run` and a `naive loop tick` can, on the memory engine. TLC breaks `HonestRunVerifies` in 9 states: the first process opens run 1 and its agent writes at time 2; the second process starts, `openRun` reads the same file and returns run 1, and its step begins at time 3; it gathers th
- L162: - A run's own state is now a node kind (`packages/naive/src/engine/kinds/workflow-run.ts`, EE-300): running, waiting, finished, failed or abandoned, folded from the run line and `verifyRun`'s verdicts. A run waiting under `--wait` records no run line, so the kind does not see it (not built); it reaches waiting only from a person's step the runner skipped for a person.
- L164: - Two runs of one workflow and subject at once share a run id and its sessions (`Concurrent.cfg` above). A lock that keeps them apart is not built.
- L168: - Duplicate writes on a resumed step are kept, not merged: no step is idempotent by design (not built).
- L173: - **Who someone is.** A role and a session are declared through environment variables, so a process that sets another role's id can write as that role. The router's reach rules limit what any role writes, and the provenance chain catches an edit after the fact, but signed identity is not built (the code audit of 2026-11-27 names it).

### docs/design/RAW_TRIAGE_2026-11-09.md

- L15: Designed, not built, unless a sentence names a file that is already there.
- L188: Not built by this plan: the Neon Function on insert (waits for the Neon services branch), the phone share sheet and email channels, object storage for originals, transcription, and a Jev key in any environment (none is set in the cloud environment today).

### docs/design/README_DOCS_CONVENTIONS_2026-11-02.md

- L15: - Facts are written by hand in several places and have drifted. The layer list is in `README.md`, `AGENTS.md` and each `layer.json`. `AGENTS.md` still names an `execution/` (as of 2026-11-02; since moved/removed) folder that does not exist and says kits are not built, though two are.
- L77: | mdBook | One `SUMMARY.md` defines every chapter, its order, its nesting and its source file; "Without this file, there is no book." It has parts (h1), numbered chapters, prefix and suffix chapters, and draft chapters with no file yet [19] | One ordering file. Draft chapters are a clean way to show "not built" |
- L143: - **README:** orientation and reference for one folder. What it is, what is in it, how to run it, how it connects, the rules it keeps, and what is not built. Keep it to about a page (`docs/readme-template.md:5`).
- L177: - **The template** gives `Up: [<parent folder>](../README.md)` at `docs/readme-template.md:11`, and the sections What this is, Where things are, Run and test, How it connects and Not built at lines 13, 17, 23, 28 and 34.
- L180: - **Partial matches:** only `interface/operator-console/README.md` (as of 2026-11-02; since moved/removed) has "What this is", and only `console/README.md` (as of 2026-11-02; since moved/removed) has a near match ("Not built yet").
- L196: 1. **Kits.** `AGENTS.md:38` says a kit "will live under `platform/kits/` (as of 2026-11-02; since moved/removed) and is not built yet". `platform/kits/README.md:9` (as of 2026-11-02; since moved/removed) lists two kits. `platform/kits/agent-upgrade/` (as of 2026-11-02; since moved/removed) has `kit.json`, `run.mjs` and `stand-in-agent.mjs`, and `platform/kits/validation-kickoff/kit.json` (as of 20
- L273: 9. `## Not built`. *Generated* from `layer.json.gaps`. It may carry a hand-written line for folders without a manifest.

### docs/design/REQUIREMENT_OWNERS_2026-11-19.md

- L45: ## Not built

### docs/design/RESEARCH_PRIORITIES_2026-11-24.md

- L23: > "Runs still take the venture lock one at a time (… shared appends as not built). A lead with four handoffs out runs them in sequence."
- L33: - Shared appends are still listed as not built in `docs/design/LEAD_AGENTS_2026-11-08.md` (open question 12). The running code does not take one venture lock that runs every agent in sequence.
- L71: - `packages/naive/src/store/README.md` says that reading a log as of a time by its lines' own times is "not built", and that lines from before the blob store read back as null.

### docs/design/ROLES_AS_AGENTS_2026-11-28.md

- L164: - A question no record type answers is a hole, reported as not built, and it never blocks. Today there are two: the research synthesis (0B) and the venture's own data model (1B).
- L240: - Failure path: refused, with nothing written, while the specs no longer reach 1B, while no decision exists, and while the decision is open, withdrawn or decided as no candidate. A move that fails partway leaves the workers already moved as they are. A rerun finishes ending and activating them, but if it stopped while deploying fresh workers for a chosen candidate whose workers had all ended, the 
- L286: - Two processes deploying onto the same team seat at once. `deployPlan` checks the seat is vacant, and `takeSeat` in `packages/naive/src/engine/agents/workers.ts` reads the team again and writes it, but with no lock between the read and the write two processes can each take the seat and the later write wins, leaving one worker naming a team that does not seat it. `node packages/naive/src/checks/ch
- L288: - Temporary workers in a staffing plan (not built), timers that fire an expiry on their own (not built), and the sandbox each worker runs in, which `docs/design/models/hosted-worker/` models.
- L299: ## Not built

### docs/design/SIGNAL_DETECTION_2026-11-07.md

- L15: Designed, not built.

### docs/design/SKIPPED_WORK_AND_SPECIALISTS_2026-11-26.md

- L105: ## Not built

### docs/design/STANDARDS_CATALOG_2026-11-19.md

- L60: ## Not built

### docs/design/STRATEGY_BUILDING_BLOCKS_2026-12-01.md

- L92: Not built yet, each in its own pull request:

### docs/design/TOOL_VISIBILITY_2026-11-26.md

- L82: ## What is not built

### docs/design/UPPER_ONTOLOGY_2026-11-19.md

- L41: falcon -->|bears| supply["supply to Starlink (role, not built)"]
- L58: ## Not built

### docs/design/VENTURE_ANATOMY_MATRIX_2026-11-22.md

- L3: Date: 2026-11-22. Decision: EE-157. Status: built, except where Not built says otherwise.
- L187: ## Not built

### docs/design/VENTURE_GRAPH_2026-12-03.md

- L86: // None of these files exists: this is the design, not built.
- L803: **Financial facts, dimensions and members (EE-290).** Kinds: `dimension` and `concept` as shipped definitions, `member` and the extension `element` as definitions a business makes with a person's `activate`, and `fact` with states asserted, confirmed, restated and retracted, where `assert` is anyone's, `confirm` and `retract` a person's, and `restate {value, why}` is held for a person when the sce
- L905: Each PR is one verifiable unit. Each migration moves its callers and deletes the old path in the same PR. Lean moves with the TypeScript it models. The docs a change owes ship in the same PR. Only PR 0 is being written now; PRs 1 to 19 are not built.

### docs/design/VENTURE_IN_A_BOX_2026-12-03.md

- L9: Every claim about the system names the file it was read from, at origin/main `fe3c97ec`. Anything the code does not do says "not built" in the sentence that mentions it.
- L97: One replay over one timeline, for every node kind at once, is **not built**. Each kind replays its own sources in its own code.
- L115: Dimensions and members, and facts as concept, members, period and unit, are **not built**: no such record type exists in `packages/naive/src/records/`.
- L119: See [One event stream](#one-event-stream). Every write goes through the router and appends a provenance line with the bytes' hash and the bytes in the blob store (`packages/naive/src/router/router.ts`), every run appends a chained line, every decision is itself a record and so leaves provenance lines, and business time comes from one clock (`packages/naive/src/platform/clock.ts`). What is built is
- L125: Most edges still carry nothing. The data model's 247 `refs` across 218 record types are checked for existence only. Document bindings, role RACI, bet premises and the derivation chain report a broken reference and move no state. The one propagating graph sees elements alone: `effectsGraph` in `packages/naive/src/engine/element-effects.ts` rebuilds the graph with its roles and documents removed. A 
- L129: Some transitions are a person's: decide, accept, register, activate, commit, confirm, resolve, recycle. An agent does the rest, under the gate, and its write is either refused or held as a draft for a person to accept (`packages/naive/src/engine/gate.ts`, `packages/naive/src/engine/gate-drafts.ts`). Authority is enforced today, and it is enforced in several places rather than one: there are seven 
- L133: The CLI (`packages/naive/src/interfaces/cli/`), the MCP server (`packages/naive/src/interfaces/mcp/`), the local HTTP API with its generated OpenAPI document (`packages/naive/src/interfaces/api/`) and the Obsidian mirror (`packages/naive/src/interfaces/harness/obsidian.ts`) all run over one router, so each one meets the same gate, the same one-writer rule and the same provenance. Saved views (`pac
- L189: Not built:

### docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md

- L10: Status: approved by Torian on 2026-12-07. Built: the evidence-first rule (the workflow-run kind is its own pull request), the typed workflow module and its builders (`packages/naive/src/engine/workflow-module.ts`), the JSON generator (`scripts/workflow-json.ts`) and the competitor review as a module whose code steps and `when` tests the runner settles by rule. Not built: `mark-guesses`, because an
- L21: - A step's `engine` is `code`, `judge`, `generate` or `person`. A code step's runner is not built, so every code step goes to the agent.
- L186: **Not built.** The workflow-run kind, the evidence-first rule, the code step runner, the typed workflow module and its builders, skill sections as prompts, and the JSON generator.
- L241: | Memory across runs | worker memory (EE-277), meeting memory, retrieval export | search over memory records; vector search stays not built until a need shows | 6 |
- L363: Failure scenarios: a refused write is fed back and the model must change course; a schema failure is fed back and costs one call; the budget runs out and the step fails, so a required step fails the run; a person stops the loop and the step fails. Not built: all of it. Built: the router, the gate, provenance, the agent hook, evidence gathering.

### docs/readme-template.md

- L5: Copy everything below the line. Keep each README to about a page; when a section outgrows that, give the subfolder its own README and link to it. Write only what is built; anything planned says "not built" in that sentence.
- L34: ## Not built

### docs/reference/ROUTES.md

- L168: | `operations/activity-briefing` | command | run, view, layout | `packages/naive/src/engine/activity-briefing.ts` |  |  | The briefing a person reads about the venture's activities, APQC levels 1 and 2 (EE-180): each function the venture lists with its APQC category and process groups, and under each group the activities a person performs, the activities an agent performs and a person approves, ea
- L275: | `system/element-anatomy` | command | run, view, layout | `packages/naive/src/engine/element-anatomy.ts` |  |  | The element anatomy records (EE-302), not the Venture Anatomy Matrix: one record per APQC element for purpose, outcome, practices, service offered, external links, and the skill and control facts no other record holds. A value names one hierarchy id and the answer is that element's sev

### docs/reviews/AGENT_DEFINITIONS_REVIEW_2026-11-26.md

- L91: A lead is a role over a portfolio of functions. The four lead role templates pointed their `skill` at a function's own skill (`strategy-lead` at the `telos` skill, `finance-lead` at the finance package skill), and `brief.ts` carries that file's whole text as the lead's instructions. So a lead asking what it should do was handed instructions for writing records it may not write. The roles README sa
- L93: Fix: one generic lead skill, `packages/naive/src/interfaces/skills/lead/SKILL.md`, which all four templates point at: the lead plan and the measures it binds, turning a bet into handoffs, verifying work others did and never its own, what the grant covers, what stays a person's, what to do when it does not know, and a table of the tools with how each is called. A skill per lead is still not built, 
- L167: - **A skill per lead.** All four leads read the one generic lead skill. A growth lead and a finance lead want different questions. Left as stated, with `packages/naive/template/governance/roles/README.md` saying it is not built.

### packages/README.md

- L18: ## Not built

### packages/create-venture/README.md

- L17: Not built: `naive upgrade --layout hidden` does not rewrite a venture's own `.gitignore`, so a venture that already ignored `.naive/` keeps its records out of git after the move, and its `src/naive/` example programs and `.vscode/settings.json` stay where they were.
- L121: What the model does not cover, and not built: a run killed by a signal (Ctrl-C, `SIGKILL`) runs no exit handler, so it leaves a partial folder and, from `init-venture.ts`, a `.naive-init.lock` that refuses every later run until a person removes it, from `init-venture.ts` or from `index.mjs` while it holds the claim; a stale lock is not detected (not built). create-venture's own check reads the sta

### packages/naive/evals/README.md

- L28: ## Not built

### packages/naive/founder-templates/README.md

- L28: ## Not built

### packages/naive/library/packages/competitors/README.md

- L54: ## Not built
- L56: - Kits' listeners are not built. The signal engine (`engine/signals.ts`), the pull from a library and `naive signals emit` (build item 5) and `check-signals` (item 7) are built: `node packages/naive/src/checks/check-signals.ts` checks these types, their worked cases and listeners.

### packages/naive/library/patterns/README.md

- L46: ## Not built

### packages/naive/src/checks/README.md

- L93: | [`check-seams.ts`](./check-seams.ts) | The seam sensors (lead agents build item 6): pure checks that score each record on both sides of a seam by how many ways it disagrees with the other function's records, with no model and no write. Built: `seam-tools-spend`, IT's connection records (`it/connections/`) against the spend register (`finance/spend/`): a connected connection no active line pays f
- L129: | [`check-route-not-path.ts`](./check-route-not-path.ts) | Route, not path (`docs/design/AGENT_STACK_2026-12-01.md` section 12, tier 1): an agent writes a record through the router, so the words that tell it what to write name the route. Reads every tracked SKILL.md and agent.md and the harness adapters clause by clause, and fails on a clause where a write verb comes before a record file a write r
- L136: | [`check-derivation.ts`](./check-derivation.ts) | Checks that every spec-level record traces to the record above it (EE-264), after the bidirectional traceability of ISO/IEC/IEEE 29148: the chain of goals, requirements and product capabilities, with the bets and the pre-registrations beside it. The chain is declared once as data: `DERIVATION` is the table of links (child record type, the field th
- L205: T["telos (frameworks/telos)<br/>no link: not built"] -.-> G

### packages/naive/src/core/README.md

- L33: | [`scope.ts`](./scope.ts) | The three scope levels (EE-264): `SCOPE_LEVELS` is `global`, `project` and `local`, widest first, with the type `ScopeLevel`; `SCOPE_NAME` gives Naive's own name for each (the workspace, the venture, local); `WORKSPACE_FILE` is `naive-workspace.json`, which [`../engine/workspace.ts`](../engine/README.md) re-exports; and `scopeOf(dir)` says which level a folder is. `sco
- L34: | [`code-over-docs.ts`](./code-over-docs.ts) | `CODE_OVER_DOCS`, the rule every instruction file Naive writes carries (EE-225): when the documentation and the existing code disagree, follow the code and name each mismatch. The sentence is word for word from Xu and Wu (2026, arXiv 2610.30571), who found agents otherwise follow a stale AGENTS.md or CLAUDE.md over the code. `init-venture.ts` and `nai
- L61: ## Not built

### packages/naive/src/core/effect/README.md

- L51: | [`config.ts`](./config.ts) | `NaiveConfig`, the venture's `naive.config.json` as a service: `read(dir)` gives the file as written, `{}` when there is none, and fails with `ParseError` when it is not JSON. `NaiveConfigFile`, its default layer, reads through `VentureFs`; `NaiveConfigOf` gives fixed configs by folder for a test or a host; `configOf(dir)` reads through whichever is provided. The eng
- L88: ## Not built
- L91: - The venture layer holds `VentureFs`, `NaiveConfig`, `Provenance`, `HostRuntime`, `Judge` and the tracer. `RecordValidator` (`../../records/record-validator.ts`) and `Connectors` (`../../store/connectors/service.ts`) are references with defaults in their own units, because those units import core and not the other way, so they need no layer. The other services in [the design](../../../../../docs/

### packages/naive/src/engine/README.md

- L24: | [`element-anatomy.ts`](./element-anatomy.ts) | The seven cells of an element-anatomy record (EE-302): purpose, outcome, practices, service offered, external links, skills and controls, each built or absent. Pure `cellsOf`. The route is `system/element-anatomy`. Strategy's category and process groups read built. The other functions are not built. |
- L62: | Founder (workspace) | `packages/naive/src/records/workspace-founder.schema.json`, `packages/naive/src/records/founder-idea.schema.json`, `packages/naive/src/records/founder-reference.schema.json`, `packages/naive/src/records/founder-inspiration.schema.json`, `packages/naive/src/records/founder-private.schema.json`, `packages/naive/src/engine/founders.ts` | defined | `founders/<handle>/`, above e
- L63: | Idea profile (EE-279) | `packages/naive/src/records/idea-profile.schema.json`, `packages/naive/src/engine/generators/idea-profile.ts` | defined | `people/<person-id>/ideas/<id>.profile.json`, beside the idea it belongs to: what a conversation-first onboarding read out of a person's own words, as ten slots (industry, offering, customer, problem, revenue, place, team, practice, resources, ambition
- L78: | hidden layout move | `packages/naive/src/engine/migrations/hidden-layout.ts` | defined | `naive upgrade <venture dir> --layout hidden [--check]` moves a venture of any earlier layout onto the hidden layout (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4): the whole store goes under `.naive/`, so the folder a person opens holds the rules a harness reads and nothing else; `na
- L82: | Ontology catalog | `packages/naive/src/terms/ontology-catalog.json`, `packages/naive/src/records/ontology-catalog.schema.json`, `packages/naive/src/terms/catalog-test.ts` | defined | The catalog of ontologies (N-050): one file lists every `name@function` scope with its own version, owner, status (proposed, in-force or retired) and imports. It holds one scope per function, `naive@<function id>` f
- L83: | Golden ruling | `packages/naive/src/records/golden-ruling.schema.json`, `scripts/golden-ruling-test.ts`, `docs/reviews/ontology-golden/README.md` | defined | Torian's ruling on one field of one idea record, at `docs/reviews/ontology-golden/<idea>.<field>.json`: the idea id, the field (status, importance, relation or scope), his value in the shape that field takes in `packages/naive/src/records/f
- L84: | Glossary terms | `packages/naive/src/terms/terms.ts`, `packages/naive/src/terms/levels.ts`, `packages/naive/src/terms/fixtures.ts`, `packages/naive/src/terms/admit.ts`, `packages/naive/src/terms/admitted.json`, `packages/naive/lean/Naive/` | defined | Every new or contested term is admitted by `node packages/naive/src/terms/admit.ts` (EE-095): properties checked on facts, never on the label, fro
- L124: | Knowledge | Field merge for offline sync (EE-174) | `packages/naive/src/platform/merge.ts`, pure, tested by `packages/naive/src/platform/merge-test.ts`: `mergeRecord(base, local, store)` merges one record from the version a working copy last pulled, its local copy and the store copy, and returns the merged record and the conflicts. Fields changed on one side land; objects merge key by key and ar
- L126: | Governance | Detection arithmetic (signal detection, build item 3) | `packages/naive/src/engine/detection.ts`, pure, tested by `packages/naive/src/engine/detection-test.ts`: from resolved trials (score, call, outcome) the hit and false alarm rates with Wilson intervals; `d'`, `c` and beta under the equal-variance Gaussian model, with the log-linear correction (Hautus 1995) on every cell; the opt
- L131: | Knowledge | Signal library record types (signal library design, build item 2) | `packages/naive/src/records/signal-type.schema.json`, `signal.schema.json`, `signal-library.schema.json`, `signal-log.schema.json` and the part `listener.schema.json`; `competitor.schema.json` and `competitor-signals.schema.json`, owned by the competitors package (`packages/naive/library/packages/competitors/`, with 
- L137: | Interface | The document catalog (EE-218) | `packages/naive/src/records/document-catalog.schema.json` for the catalog at `packages/naive/src/functions/documents.json`: the formats a document may take with how a person takes each one in and who renders it, the rules for choosing one, the ladder each kind climbs, and fifteen kinds (one-pager, memo, brief, meeting-pack, board-update, pitch-deck, si
- L141: | Operations | The activity catalog (EE-164) | `packages/naive/src/records/activity-catalog.schema.json` for the catalog at `packages/naive/src/functions/activities.json`: activities in O*NET task statement form under the tool catalog's APQC level 2 process groups, cross-industry or for one NAICS industry, and the seven scales an activity may be scored on, with who rated it; generator `packages/na
- L144: | Operations | Harness sandbox settings | [`harness-sandbox.ts`](./harness-sandbox.ts): `naive sandbox <claude-code\|codex> [--worker <id>] [--element <id>] [--json]` prints, and writes nothing, the settings a person installs so an agent harness refuses direct writes to the business's records and reaches them only through the naive MCP server. The places protected are the top-level folders and fil
- L145: | Operations | OpenShell sandbox policy | [`runtime-policy.ts`](./runtime-policy.ts): `policyFor` maps an active worker to an OpenShell 0.1.11 sandbox policy (`version`, `filesystem_policy`, `process`, `network_policies`), the boundary of its role's write reach, and provider names for the worker token and, when the input names one, the model endpoint. Names and hosts only, never a secret. The file
- L146: | Operations | Unattributed record changes | [`unattributed.ts`](./unattributed.ts): on a laptop anything that can write the business folder can change a record without the router. `naive watch` reads every JSON record outside held drafts, hidden folders, `_eval/` and `_private/` and finds the ones whose bytes differ from the last provenance line naming them (changed) or that no line names (unreco
- L152: | Operations | Judge steps in a run (EE-256) | [`step-judge.ts`](./step-judge.ts): the observed runner asks a judge step through the judge seam instead of the agent. For feed-decisions ([`feed-decisions.questions.json`](./feed-decisions.questions.json)) the state is the records the run wrote before the step, with private fields kept out, and the venture's open decision records; `feedCall` (pure) r
- L158: | Operations | The model cascade (EE-263) | [`cascade.ts`](./cascade.ts), pure: `cascadePlan` reads `cascade` in `naive.config.json` (each model named by the environment variable holding its command), `cascadeAsk` asks one field-wrong Noul per field ([`cascade-check.questions.json`](./cascade-check.questions.json)) and `cascadeCheck` keeps a cheap draft only when every field is at or below the no 
- L160: | Operations | Time boxes (EE-186) | `packages/naive/src/records/time-box.schema.json` at `<venture>/operations/time-boxes/<id>.json`, route `operations/time-box/[id]`, function null, data transactional, writer person: one campaign or sprint with a goal, a start, an end, a status (active, closed or cancelled), the functions or workflows it covers and an optional `loop_mode` with `set_by`. Drafted 
- L161: | Operations | Meetings (EE-200) | `packages/naive/src/records/meeting.schema.json` at `<venture>/operations/meetings/<id>.json`, route `operations/meeting/[id]`, function null, data transactional: one meeting with a goal and expected outcome, attendees, an agenda that may walk a function workflow step by step (each item pending, done, skipped or handed-off), minutes, the outcome and per-attendee 
- L162: | Operations | Element owners (EE-187) | [`element-owners.ts`](./element-owners.ts): one accountable owner, a role or a person, for each element of APQC's framework (`packages/naive/src/functions/pcf.json`) under a function the venture lists. An owner the venture names in `operations/element-owners.json` wins (record type `element-owners`, generator `generators/element-owners.ts`); else an activit
- L163: | Operations | The element graph (EE-188) | [`element-graph.ts`](./element-graph.ts): the APQC elements, workflows, routes and record types of the 13 function modules as one Effect `Graph`, with contains, belongs-to, performs, writes, reads, binds, listens and resolves edges and the derived feeds: element A feeds element B of the same level when a route a step attached to A writes resolves to a re
- L164: | Operations | Element state, quality and effects (EE-190) | [`element-state.ts`](./element-state.ts) is pure and total, and [`Naive/Elements.lean`](../../lean/Naive/Elements.lean) models it and proves its properties (step 8): the statechart (absent, started, operating, degraded with its causes and the state it left, retired) as a tagged union with `transition` over nine events, `levelOf`, a capab
- L168: | Governance | The SPDX License List (EE-264) | `packages/naive/src/records/spdx-licenses.schema.json` for `packages/naive/src/functions/spdx-licenses.json`: the identifiers of one SPDX License List release, its licence ids, the ones SPDX has deprecated and its exception ids, with the release version, its date and the reference it came from (`spdx-license-list`). It holds identifiers only: no lice
- L169: | Governance | Authorship: licence and contributors (EE-264) | Two optional fields on a product card (`packages/naive/src/records/product.schema.json`) and an artifact (`packages/naive/src/records/artifact.schema.json`): `license`, an SPDX license expression, and `contributors`, each a person of the venture or the role that ran an agent with the CRediT roles it holds. The 14 CRediT roles of ANSI/N
- L173: | Interface | Document passages (EE-282) | Markdown at `<venture>/documents/<kind>.md` (form markdown, no schema), route `documents/[id]`, function null, which any actor writes whole under the gate: the prose of each written section of one document kind and each passage that fills a hole, under its heading in catalog order with the section id in an HTML comment a reader never sees (`passagesMarkdo
- L175: | Operations | Lead plans and the routing rule (lead agents design, build plan item 3) | `packages/naive/src/records/lead-plan.schema.json` at `<venture>/operations/leads/<lead>.json`, route `operations/lead/[id]`, function null: the lead, its portfolio, the telos measure ids it is bound to, its bets (each citing measure ids and handoff ids) and its review cadence; drafted by `packages/naive/src/e
- L176: | Purpose | Spend register (lead agents design, build plan item 2) | `packages/naive/src/records/spend-register.schema.json` at `<venture>/finance/spend/<id>.json`, route `finance/spend/[id]`, owned by the finance package: one paid service per record with vendor, purpose, amount, currency, cadence, renewal date, the paying account by money record id (never a card or account number), the using func
- L192: | Interface | The element anatomy (EE-302) | `packages/naive/src/records/anatomy-parts.schema.json` at `packages/naive/src/functions/anatomy-parts.json`, the parts every APQC element has, and `packages/naive/src/records/anatomy-profiles.schema.json` at `packages/naive/src/functions/anatomy-profiles.json`, one rule per part, level and performer; generators `packages/naive/src/engine/generators/anat
- L212: Naive builds no index, no retrieval service and no vector search. A record with no provenance line is left out. Freshness on the document is not built.
- L222: The recipe sandbox (autoresearch build plan item 4) and the eval sets and scoring (item 5) have their own README: [`packages/naive/src/engine/recipes/`](./recipes/README.md). The sandbox lints a venture recipe, runs a batch of calls in one child process under Node's permission model with a fresh `vm` realm per call, and checks that the receptions cover each heard signal once. It is layered defence
- L224: `workspace-init.ts`, `workspace-init-test.ts` and `frames-test.ts` run create-venture from [`packages/create-venture/index.mjs`](../../../create-venture/index.mjs). It moved there from the interface folder in step 2 of the Naive layout (EE-118). Not built yet: Naive as one package, the rest of that layout. Its packed-install test also packs the framework's runtime dependencies (`effect`) from this
- L287: `node packages/naive/src/interfaces/tests/decision-candidates-test.ts` tests it on a goal: two agents' ideas coexisting, a patch idea, the matrix and the route read, one command withdrawing an idea and a person putting it back, the chosen body written and the rest kept, a body that breaks the record's schema refused, and reopening in Discovery, past Validation and through a one-way door. Not built
- L314: `node packages/naive/src/engine/decision-queue-test.ts` tests the owning-function rule, the score, themes, a phase change that reorders the queue, and the index's old fields unchanged. Not built: a person's own reordering of the queue, and notes on queue items.
- L316: [`lean-canvas.ts`](./lean-canvas.ts) resolves the Lean Canvas, the venture's shared kernel (EE-155), from [`../functions/strategy/lean-canvas.json`](../functions/strategy/lean-canvas.json): nine boxes, each a reference to a record attribute (read through `statement` in [`foundation.ts`](./foundation.ts), so it copies nothing), its owner (the function the data model gives its record type), its stat
- L318: [`problems.ts`](./problems.ts) reads and ranks the customer problem tree (EE-219, docs/design/PROBLEM_HIERARCHY_2026-11-26.md). The tree is `foundation/problem.json` (or `purpose/validation/problem.json`): its `statement` is the root problem and its `forms` are the problems below it, held together by two different claims, `parent` (a narrower case, Teresa Torres's opportunity solution tree) and `c
- L320: [`feature-report.ts`](./feature-report.ts) writes feature reports from a venture's records (EE-228, docs/design/FEATURE_REPORTS_2026-11-27.md). A feature is a product capability (EE-224, `product/capabilities/<id>.json`), and a category's report covers it and every capability under it. One report has eight sections: place (the product and the categories above it), lifecycle (its status now and eve
- L322: [`venture-anatomy.ts`](./venture-anatomy.ts) resolves the Venture Anatomy Matrix (EE-157, docs/design/VENTURE_ANATOMY_MATRIX_2026-11-22.md) from [`../functions/strategy/venture-anatomy.json`](../functions/strategy/venture-anatomy.json): the venture's architecture description after ISO/IEC/IEEE 42010, eleven sub-matrices each read from the record types that hold it, with its owner, cells known, est
- L326: [`phase-gate.ts`](./phase-gate.ts) measures gate strength (EE-156): each item of the current phase gate, from [`../phases/gate-policies.json`](../phases/gate-policies.json), on an evidence ladder (very low, low, moderate, high) the way a password meter has one, against the minimum and boundary the venture's policy sets. A fail-closed item below its minimum refuses the phase change; a fail-open one
- L343: [`gate-calibration.ts`](./gate-calibration.ts) calibrates the phase gate to the venture (EE-157): thresholds follow from its market and industry, never a fixed number. The rules are data in [`../phases/gate-calibration.json`](../phases/gate-calibration.json), each with an id, the cells it reads, a plain reason and the mark that its numbers are unvalidated priors. It reads the venture's primary mar
- L433: What the model does not cover, and what is not built. Two people deciding at once: each door loads the record and writes it with no lock or compare-and-swap, so the later write wins and the earlier one is only in provenance (not built). The merge's own steps are not atomic: a crash after the targets are written and before `merged` is set leaves the version unmerged, and a rerun writes the same val
- L471: The decision is recorded before the phase moves, because a decision door can refuse and a refused recycle must leave the phase where it was. It is written as a decided decision at `decisions/recycle-<n>.decision.json`, one per recycle, through [`decisions.ts`](./decisions.ts): the question is worded by the framework (`drafted_by` kind `framework`, id `lifecycle`), the class is `continue-or-stop`, 
- L485: The phase kind's table is generated into the Lean tables by `node scripts/graph-lean.ts`, so it gets the machine's theorems. Not built: Stage-Gate's kill and hold outcomes, and replaying the phase from the timeline.
- L489: [`spec-gates.ts`](./spec-gates.ts) asks SAD's gate questions for 0A, 0B, 0C, 1A and 1B of a venture's own Naive records, never of SAD's documents (EE-036 stands). The gates are data in [`../phases/spec-gates.json`](../phases/spec-gates.json): each gate is named by its question, and each question says which record type answers it, at which field, and what value counts. An answer holds when at least
- L491: [`staffing.ts`](./staffing.ts) is the staffing gate. `naive staffing [status]` prints each gate by its question with the records each answer cites and where the plan stands. `naive staffing draft [--by <lead>] [--sponsor <person>]` is refused, naming every missing question, until 1B is reached, and writes nothing then. Once it is reached, the lead whose portfolio holds human capital files one open
- L539: `node packages/naive/src/engine/prerequisites-test.ts` tests the pure rules, the shipped chain, the checks, and one venture end to end: nothing live, the foundation records settling the record entries, a meeting open then closed partly then closed with its goal reached, a person's line in `naive.config.json` opening one lock, `naive blocked`, due, loop, `naive agent run` and the router refusing an
- L620: `node packages/naive/src/interfaces/tests/capability-lock-test.ts` tests what covers what, a venture walked from nothing to the site build open, the refusal through the router for a person and for an agent, a read that is not refused, the offer statement site-publish needs beyond its checkpoint, a lock that fails closed, and several locks composing beside the beta gate. `node packages/naive/src/ch
- L660: `node packages/naive/src/engine/permissions-test.ts` tests the three ceilings, the rights a record and a matrix give, the tooling in force, the rule both rights are held to, a business with no record, a permission file and a delegation that do not read, without the router; `node packages/naive/src/interfaces/tests/permission-config-test.ts` drives the router for the door, the widening path, the ri
- L664: [`element-graph.ts`](./element-graph.ts) reads the role library (`loadRoles` in [`roles/roles.ts`](../roles/roles.ts)) and the document catalog into the element graph. Each role is a node, and so is each document kind a role produces. A role's `pcf` links are `raci` edges to elements, naming the RACI part, and an element only a role names joins the graph with its ancestors. A `record_type` artifac
- L696: Practice and control are declared so a caller can name them (`follows`, `governed-by`). No file ships one, so the shipped graph holds neither. Not built.
- L698: Worker nodes come only from a business. `naive graph --venture <dir>` reads `operations/workers/*.json`. An active worker whose `element` names an element in the graph has a `deployed-for` edge to it. The worker schema does not have `element` yet (not built). A worker with no element, or one that is not active, is a node with no such edge.
- L713: EL -->|follows| P["practice, not built"]
- L714: EL -->|governed-by| K["control, not built"]
- L718: Goal, party, accountable and orchestrates are not edges of this graph. The parts catalog no longer names them. A goal node is not built. Framework cells are queried from this graph by `frameworkCells` (see [the anatomy folder](./anatomy/README.md)). Business cells read a venture's records in [`anatomy/business.ts`](./anatomy/business.ts).
- L735: Installing the settings is not built.

### packages/naive/src/engine/agents/README.md

- L18: | [`openshell-bridge.ts`](./openshell-bridge.ts) | The agent host hook's OpenShell bridge (agent stack steps 3 and 4). `sandboxActions` reads the worker kind's table. `syncSandboxes` applies create, stop and delete once from provenance, and `sandboxOf` reads `.naive/sandboxes.jsonl`. `syncProposals` files one decision per pending rule and applies a person's allow or deny. `naive workers sandbox`, 
- L22: | [`assignments.ts`](./assignments.ts) | What a venture's activity assignments (`operations/activity-assignments.json`, EE-172) mean for a function agent (EE-173): `assignedActivities` gives the catalog activities under the function's process groups that the venture has assigned, each with `performer`, `approval` and a `rule` in plain sentences (`ruleFor`), and `assignedSteps` marks a workflow ste
- L59: A pending rule becomes one open decision, `sandbox-<worker>-<hash>`, drafted by the framework, with options allow and deny. `naive workers sandbox proposals` files it. A rerun files nothing already filed. Only a person decides. Allow runs `openshell rule approve` and records the rule for that worker in `.naive/sandbox-rules.jsonl`. Deny runs `openshell rule reject --reason` with the person's reaso

### packages/naive/src/engine/anatomy/README.md

- L64: | [`framework.ts`](./framework.ts) | `frameworkCells` returns one framework cell per part. A member is a node of the part's kinds reached from the element along the part's edges. A workflow tied by `belongs-to` or `performs`, and a role tied by `raci`, carry a part edge that does not touch the element. Stakeholders keep consulted and informed only. Identity has no edges, and its member is the elem
- L120: ## Not built
- L124: - The graph reads no practice or control, though the `element-anatomy` record holds them. Their cells stay absent or not applicable, and the command says not built.

### packages/naive/src/engine/kinds/README.md

- L208: ## Not built
- L210: - Nothing feeds the route its edges at runtime, because the capability and the prerequisite are not kinds and propagation is not built; the router still asks the locks and the gate directly. The document rung answers its own guards the same way, from the rungs `rungStates` has already read.
- L213: - The phase kind has no `stored.intents`, so a write of `venture.json` is not decoded into an advance or a recycle at the router; only `changePhase` asks the table. Replaying the phase from the timeline is not built, and a lock around `changePhase`'s read and write is not built, so two changes that both pass `fresh` within those milliseconds can still both land.
- L214: - A run that waits on a person with `--wait` records no run line until it is resumed, so the workflow run kind reads it as absent and never as waiting, and a run's events are admitted on every read rather than logged on the timeline (not built).
- L215: - Every other kind of the venture graph (EE-300, the units after this one) is not built.
- L216: - The door does not admit an artifact write through the document kind, so that kind has no `stored.intents` and [`../../checks/check-documents.ts`](../../checks/README.md) still holds the ladder at rest. A `superseded` state, for a rung a newer document replaces, is not built, and nothing reads a section's `requires.status` at a write.

### packages/naive/src/engine/library/README.md

- L34: ## Not built

### packages/naive/src/engine/recipes/README.md

- L18: The hardening path is QuickJS compiled to wasm behind the same interface (not built).
- L25: - **Losses.** Each field's loss is from the closed catalog in the record type's `settles`: `exact` (canonical JSON equal), `set-jaccard` (1 minus the Jaccard index of the two lists as sets; an entry's `signal` field is left out, so entries match by what they say) and `abs-scaled` (the difference over the scale, capped at 1). A forecast field is scored by Brier against whether a settled signal of i
- L33: `naive recipes plan <pattern> --by <person>` is a person's: it refuses with no `--by`, and when an agent is acting (`MENTURA_ACTOR` other than person, `MENTURA_MODEL`, or a `MENTURA_ACTOR_ID` other than `--by`). It draws as-of points on the record type's cadence from the first signal about the pattern's subjects to the time the plan is made less the horizon, about 60, 20 and 20 percent training, d
- L45: - **Receptions.** Beside each record it renders, `<record>.reception.json` through the reception generator: the record, the recipe's sha256, the render's as-of time, and per heard signal its kind, fields or reasons, valid and transaction times, `withdrawn_at` as known then, and the factors lag, age and the producer's confirmed and withdrawn shares (of the producer's signals observed before this on
- L53: - **Probes.** `probes.ts` decides which noise a consumer surfaces anyway. `research.probe_rate` in `naive.config.json` (0 to 1, and 0 by default because probes cost attention) is the share; a signal is probed when the first 52 bits of sha256 of the record's path and the signal's id, as a share, fall below it, so the probed share does not move when the recipe changes, a higher rate probes every sig
- L90: ## Not built
- L92: - Running monitor on each signal pull is not built: monitor runs when called (build plan item 8). Marking probes in the reception files the pull writes, rendering a pattern without `[id]` through a recipe, uptake, and `explain` showing a recipe's receptions are not built.
- L94: - Forecasts resolved by a person's decision have outcome null, a plan for a pattern without `[id]`, and libraries in connectors other than filesystem are not built. Their schemas exist (item 3, `packages/naive/src/records/recipe.schema.json`, `eval-plan.schema.json`, `experiment.schema.json` and `reception.schema.json`), and the data model's recipe record type covers this folder's fixture.

### packages/naive/src/engine/signals/README.md

- L31: ## Not built

### packages/naive/src/functions/README.md

- L21: | `skills/<process group name>/SKILL.md` | One skill per APQC level 2 process group (74 in all, EE-226), named by its frontmatter `process_group`: the method for each process in the group, the routes the work reads and writes and the records Naive does not have (marked not built), the standards it rests on, and what the person decides. Every step of the group's process workflows names it, and the 
- L65: | [`audiences.json`](./audiences.json) | The audience catalog (EE-303): who a document is written for. One id enum, shared by document kinds, artifacts and stakeholder updates. `node packages/naive/src/checks/check-audience.ts` holds the catalog to the enum. A route that serves it is not built |
- L71: | [`anatomy-parts.json`](./anatomy-parts.json) | The element anatomy's parts (EE-302): the 24 parts every APQC element has, in 8 groups, each with its definition, where the framework holds it (or `new:` and where it will), where one business holds it, and the element graph's node kinds and edges its cell is read along. The graph holds skill, measure, decision-class, tool, worker, practice and cont
- L106: - Every module carries the function's autoresearch work: `templates/research-program.md`, a starter research program with one section per pattern the function researches (strategy's covers `competitors/[id]/signals`, whose record type the competitors package owns; the rest have none yet and say what to research and how). Each starter's research questions and signals to watch come from the function

### packages/naive/src/functions/assets/skills/design-and-construct-assets/SKILL.md

- L64: Not built: Naive has no record for a capital plan, a construction schedule, a work order, a milestone, a defect list, a permission or a commissioning result. Each of those goes on the handoff as evidence and into the decision it serves, and the asset record carries only what its schema holds (cost, dates, warranty, useful life, status and a note). Purchase orders belong to the supply chain functio

### packages/naive/src/functions/assets/skills/maintain-assets/SKILL.md

- L58: Not built: Naive has no record for a maintenance policy, a work order, a job history, a service contract or a maintenance target. Each lives on the handoff as evidence and, for anything the founder must settle, in the decision; the asset record carries the next due date and a short history in its note, which is what the schema allows.

### packages/naive/src/functions/assets/skills/manage-asset-end-of-life/SKILL.md

- L98: Not built: Naive has no record for a parts list, a take-back route, a hazardous material inventory, a safety data sheet, a disposal manifest, a government filing or a site monitoring obligation. Each of those goes on the handoff as evidence and into the decision it serves; the only disposal fields that persist are the ones the asset record's disposal block holds.

### packages/naive/src/functions/assets/skills/plan-and-acquire-assets/SKILL.md

- L66: Not built: Naive has no record for a property shortlist, a fit-out project, a facilities access list or a move plan. Those outputs go on the handoff as evidence and into the decision they serve, and an issued key or fob is registered as an item so that at least its holder is a record.

### packages/naive/src/functions/capabilities/skills/develop-and-manage-enterprise-wide-knowledge/SKILL.md

- L66: A knowledge management strategy record, a maturity score and a capture-rate series are not built: the strategy is a process record, the assessment is evidence on a handoff, and freshness is read from `system/freshness` rather than stored.

### packages/naive/src/functions/capabilities/skills/develop-manage-and-deliver-analytics/SKILL.md

- L98: An analysis record, a dataset record and a model record are not built: each run is a handoff with evidence, and a repeated analysis becomes a process record. Nothing in these workflows writes a measure into the venture's telos, which the strategy function owns.

### packages/naive/src/functions/capabilities/skills/foreshadowing-audit/SKILL.md

- L170: The shared backfill pattern (`operations/skills/_patterns/gate-backfill.md`) is not built, so follow these notes:

### packages/naive/src/functions/capabilities/skills/manage-business-processes/SKILL.md

- L76: A process map as a drawing, a separate measure series over time, and a record of who was trained on what are not built: the process record holds the current measures with one as-of date, and history is read from provenance.

### packages/naive/src/functions/capabilities/skills/manage-change/SKILL.md

- L68: A change record, a stakeholder register, a training record and a communication log are not built: the plan and its stakeholder list are evidence on the handoff, and the commitment is a decision.

### packages/naive/src/functions/capabilities/skills/manage-content/SKILL.md

- L81: A content item record of this function's own, a content inventory and an audit log are not built: public copy lives in marketing's `marketing/content/[id]` and `marketing/message/[id]`, which the marketing function writes, and this function's audits and drafts are evidence on handoffs.

### packages/naive/src/functions/capabilities/skills/manage-enterprise-quality/SKILL.md

- L70: A quality plan record, a test result record and a non-conformance register of their own are not built: the plan lives on the process record as steps with control points, each test run is evidence on a handoff, and a non-conformance is a postmortem record.

### packages/naive/src/functions/capabilities/skills/manage-environmental-health-and-safety-ehs/SKILL.md

- L57: An incident record, a permit register, an EHS policy record and a training record are not built: an event is a postmortem record, a duty sits in `legal/obligations`, which the risk and compliance function writes, and the policy text is held on a process record until a person adopts and publishes it.

### packages/naive/src/functions/capabilities/skills/manage-portfolio-program-and-project/SKILL.md

- L60: A project record, a program record, a portfolio record and a schedule with dependencies are not built. The portfolio is derived by reading the handoffs against the goals, and a program is held as a process record naming its projects. A Gantt chart is not built and is not planned.

### packages/naive/src/functions/capabilities/skills/manage-sustainability/SKILL.md

- L50: A sustainability report record, an emissions inventory and a questionnaire register are not built: the requirement list and the measure definitions sit on a process record, each statement is a draft on a handoff until the founder approves it, and a published statement becomes marketing's or investor relations' record, not this function's.

### packages/naive/src/functions/capabilities/skills/measure-and-benchmark/SKILL.md

- L56: A measure record, a time series store and a benchmark record are not built: a process record carries its current measures with one as-of date, each reading is evidence on a handoff, and earlier values are read from provenance.

### packages/naive/src/functions/customer-service/skills/develop-customer-service-strategy/SKILL.md

- L68: A record for one service level agreement per customer, separate from the policy, is not built; a per-segment target in the policy is as far as the records go.

### packages/naive/src/functions/customer-service/skills/evaluate-customer-service-operations-and-customer/SKILL.md

- L62: A satisfaction survey record, a score record and a customer service metrics record are not built. The answers sit on the cases they came from and the period's counts go on the handoff as evidence, each count citing the cases behind it, which also keeps the count re-checkable later.

### packages/naive/src/functions/customer-service/skills/manage-product-recalls-and-regulatory-audits/SKILL.md

- L68: A recall record is not built: the recall lives as the founder's decision, with its scope and date, the affected holder list on the handoff, and one case per affected customer contact. A hazard register of its own is not built either, so the rating goes to risk and compliance on a handoff.

### packages/naive/src/functions/customer-service/skills/plan-and-manage-customer-service-contacts/SKILL.md

- L62: A return or RMA record of its own, a workforce schedule record and a regulatory filing record are not built: the return's amount and reason go on its case, the proposed hours and the forecast go on the handoff as evidence, and the drafted report goes to the founder and counsel outside the records.

### packages/naive/src/functions/customer-service/skills/service-products-after-sales/SKILL.md

- L56: A warranty claim record, a product registration record, a service order record, a supplier recovery claim record and a parts or field service record are not built. Naive has no route for any of them, so the claim and the service order live on the case, the recovery claim lives on the handoff as evidence, and a repair done by someone outside the venture is recorded on the case in plain words.

### packages/naive/src/functions/external-relationships/skills/build-investor-relationships/SKILL.md

- L62: An analyst or a publication has no record type of its own, and neither has a lender covenant as a thing apart from its investor record: both are not built, so the analyst list, the coverage log and the lender packet go on the handoff as evidence.

### packages/naive/src/functions/external-relationships/skills/manage-government-and-industry-relationships/SKILL.md

- L73: A government body, a standards body and a trade group have no record type, and neither has a contact log nor a lobbying position: these are not built, so each one lives on the handoff as evidence until a record type exists. The obligations register itself is risk and compliance's to write, so a rule change is handed to it.

### packages/naive/src/functions/external-relationships/skills/manage-legal-and-ethical-issues/SKILL.md

- L123: `legal/obligations` and `legal/risks` are risk and compliance's to write, so a gap found here is handed to it. An ethics policy, a contract register, a matter file for outside counsel, an intellectual property register, a litigation hold and a dispute record have no record type at all: these are not built, and each lives on the handoff as evidence until one exists.

### packages/naive/src/functions/external-relationships/skills/manage-public-relations-program/SKILL.md

- L82: A press release, a media list, a community log and a political risk assessment have no record type: these are not built, so each lives on the handoff as evidence. `governance/publications` is marketing and sales's to write, so where a release was published is handed to it. Public copy that belongs on the venture's own pages is a marketing message, written by marketing and sales, not here.

### packages/naive/src/functions/external-relationships/skills/manage-relations-with-board-of-directors/SKILL.md

- L55: There is no board meeting record, no minutes record and no audit record: these are not built, so the agenda, the findings list and the evidence behind each figure go on the handoff. Resolutions a board passes belong to governance, not to this function.

### packages/naive/src/functions/finance/README.md

- L88: The monthly spend review's `find-unused` step is a judge step on spend matching (EE-262): it names `packages/naive/src/engine/spend-match.questions.json` and the `spend-match` detector. The observed runner builds no state for it yet (not built), so its agent runs `node packages/naive/src/engine/spend-match.ts <venture dir>`, which writes nothing.

### packages/naive/src/functions/finance/skills/manage-fixed-asset-project-accounting/SKILL.md

- L46: Not built: Naive has no record for a capital project, a project approval or a project's cost-to-date, and the finance agent does not write `assets/register`, which the assets function owns. A project lives as its own spend category plus the case and the close-out on the handoff, and the entry that capitalizes it is prepared for the founder or the bookkeeper to post.

### packages/naive/src/functions/finance/skills/manage-internal-controls/SKILL.md

- L54: Not built: Naive has no record for a control, a control test, a risk tolerance, a remediation plan or a compliance report. The control list, the tests and the reports go on the handoff as evidence, the decision rights and delegation the work reads are `governance/decision-rights` and `governance/delegation`, which the governance side owns, and the detectors in `governance/detector` are the nearest

### packages/naive/src/functions/finance/skills/manage-international-funds-consolidation/SKILL.md

- L58: Not built: Naive has no record for an exchange rate, a conversion, a currency exposure or a translated statement. The rates, the transactions, the exposure measurement and the report go on the handoff as evidence, and only the balances, the costs and the position reach `money/[id]`, `finance/spend/[id]` and `purpose/money/summary`.

### packages/naive/src/functions/finance/skills/manage-taxes/SKILL.md

- L46: Not built: Naive has no record for a tax, a tax registration, a tax return, a filing deadline or a tax authority notice. The list, the calendar, the identifiers and the returns go on the handoff as evidence, the amounts go into `finance/budget/[id]`, and a filing obligation the venture must track long term belongs in `legal/obligations`, which the legal side owns.

### packages/naive/src/functions/finance/skills/manage-treasury-operations/SKILL.md

- L76: Not built: Naive has no record for a treasury policy, a payment approval, a cash forecast of its own, a loan, an investment, a hedge, an internal entity account or a fraud case. The forecast's figures go into `finance/budget/[id]` and `purpose/money/summary`, and the policies, procedures, instrument terms, exposure workings and case files go on the handoff as evidence.

### packages/naive/src/functions/finance/skills/perform-general-accounting-and-reporting/SKILL.md

- L62: Not built: Naive has no record for an accounting policy, a chart of accounts, a journal entry, a trial balance, a financial statement or a filing. The policy page, the prepared entries and the statements go on the handoff as evidence, and the asset register they draw on is `assets/register`, which the finance agent reads and the assets function writes.

### packages/naive/src/functions/finance/skills/perform-global-trade-services/SKILL.md

- L100: Not built: Naive has no record for a screening result, an export control determination, a tariff classification, a shipment, a customs declaration, a duty calculation, a preference claim, a reclaim or a letter of credit. All of them live on the handoff as evidence, with the money consequences in `finance/spend/[id]` and `money/[id]`, and a continuing obligation such as a retention period or a lice

### packages/naive/src/functions/finance/skills/perform-planning-and-management-accounting/SKILL.md

- L70: Not built: Naive has no record for an accounting or budget policy, for a chart of accounts, for a cost-driver catalogue or for a general ledger. The budget rules, the cost-of-sales working, the driver list and the period comparison go on the handoff as evidence, and the figures that must survive go into `finance/budget/[id]` and `purpose/money/summary`.

### packages/naive/src/functions/finance/skills/perform-revenue-accounting/SKILL.md

- L69: Not built: Naive has no record for an invoice, a receivable, a receipt, a credit limit, a payment plan or a ledger entry. The invoice drafts, the matched and unmatched receipts, the ageing report and the entries a bookkeeper must post all go on the handoff as evidence, and only the figures that must survive go into `finance/budget/[id]`, `money/[id]` and `purpose/money/summary`.

### packages/naive/src/functions/finance/skills/process-accounts-payable-and-expense/SKILL.md

- L53: Not built: Naive has no record for a supplier bill, a payment, an expense claim, a receipt, a credit card or a card statement. Each bill and claim lives as a spend register entry plus its document on the handoff, and the supplier and order records the matching reads are `supply-chain/suppliers` and `supply-chain/purchase-orders`, which the supply chain function owns.

### packages/naive/src/functions/finance/skills/process-payroll/SKILL.md

- L56: Not built: Naive has no record for a timesheet, a pay run, a payslip, a person's earnings or deductions, a payroll tax filing or an employment agreement. The hours, the run and the tax workings all go on the handoff as evidence, and the people records the work reads are `people/team` and `people/founders`, which the human capital function owns.

### packages/naive/src/functions/human-capital/skills/develop-and-manage-human-resources-hr-planning/SKILL.md

- L47: The venture's HR strategy, its policies, its job descriptions and its competency list have no record route of their own: not built. Each one lives on the handoff as evidence and in the decision that adopts it until Naive has a route for it.

### packages/naive/src/functions/human-capital/skills/manage-employee-communication/SKILL.md

- L43: A communication plan, a sent-message log and a survey with its answers: not built. Naive has no route for any of them, so the plan and the log live on the handoff as evidence, the plan's adoption lives in a decision, and survey answers are kept only in grouped form so that no one person can be identified.

### packages/naive/src/functions/human-capital/skills/manage-employee-information-and-analytics/SKILL.md

- L68: A people report, an inquiry log, a time entry, a people measure definition and a workforce analysis: not built. Naive has no route for any of them, so each lives on the handoff as evidence, and a measure the venture decides to keep is recorded in the decision that adopts it.

### packages/naive/src/functions/human-capital/skills/manage-employee-onboarding-training-and/SKILL.md

- L47: An onboarding checklist, a performance objective, a training record and a certification register: not built. Naive has no route for any of them, so each lives on the handoff as evidence, with the dates written out, and anything that commits money or a promise lives in the decision that settles it.

### packages/naive/src/functions/human-capital/skills/manage-employee-relations/SKILL.md

- L52: A grievance record, a collective agreement record and an employment obligation register owned by this function: not built. `legal/obligations` and `legal/risks` are read here and written by the legal function, so an obligation this work finds is raised as a decision rather than written directly, and a grievance file lives on the handoff with access kept narrow.

### packages/naive/src/functions/human-capital/skills/recruit-source-and-select-employees/SKILL.md

- L52: A requisition record and an applicant or candidate record: not built. Naive has no route for either, so a requisition lives in the decision that approves it and the applicant file lives on the handoff, which is also why the archive and removal dates must be written out rather than relied on.

### packages/naive/src/functions/human-capital/skills/redeploy-and-retire-employees/SKILL.md

- L44: A separation record, an offboarding checklist, a leave register and an assignment record: not built. Each lives on the handoff with its dates written out, and anything that commits money or survives the engagement lives in the decision that settles it.

### packages/naive/src/functions/human-capital/skills/reward-and-retain-employees/SKILL.md

- L52: A compensation structure, a benefit enrolment, a benefits claim, a payroll run and a suggestion log: not built. Naive has no route for any of them, so each lives on the handoff as evidence and in the decision that commits the money.

### packages/naive/src/functions/it/README.md

- L84: The seven process group skills sit in `skills/`, one per level 2 group: [develop-and-manage-it-customer-relationships](./skills/develop-and-manage-it-customer-relationships) (8.1), [develop-and-manage-it-business-strategy](./skills/develop-and-manage-it-business-strategy) (8.2) and [develop-and-manage-it-resilience-and-risk](./skills/develop-and-manage-it-resilience-and-risk) (8.3) for the relatio
- L90: The quarterly access review's `match-spend` step is a judge step on spend matching (EE-262): it names `packages/naive/src/engine/spend-match.questions.json` and the `spend-match` detector. The observed runner builds no state for it yet (not built), so its agent runs `node packages/naive/src/engine/spend-match.ts <venture dir>`, which writes nothing.

### packages/naive/src/functions/it/skills/create-and-manage-support-services-solutions/SKILL.md

- L96: There is no record type for a service catalog, a service level target, an incident, an operating schedule, a configuration item or a support knowledge article: those are not built. The service list and the schedule go on the handoff, an incident is recorded on the handoff and raised as a decision where it needs one, and a support request is kept in `support/cases`, which this function reads but do

### packages/naive/src/functions/it/skills/deploy-services-solutions/SKILL.md

- L72: There is no record type for a release, a change request, a deployment window or a rollout group: those are not built, so the release and its outcome are carried on the handoff and the approval lives in the decision the founder settles.

### packages/naive/src/functions/it/skills/develop-and-manage-it-business-strategy/SKILL.md

- L100: Not built: Naive has no record type for an IT strategy, an architecture principle, an architecture exception, an IT project in a portfolio, or an IT measure and its reading. Principles and exceptions are recorded as decisions; projects and measures live on the handoff. Do not invent a route for them.

### packages/naive/src/functions/it/skills/develop-and-manage-it-customer-relationships/SKILL.md

- L94: Not built: Naive has no record type for an IT service catalog entry, an internal service level agreement, or an IT request queue of its own. The catalog and the levels are fields on the connection record, and the request list and every plan or note this group produces live on the handoff as evidence. Say so rather than writing them somewhere they do not belong.

### packages/naive/src/functions/it/skills/develop-and-manage-it-resilience-and-risk/SKILL.md

- L109: Not built: Naive has no record type for an IT risk register row, an IT control and its dated test result, a security policy, a continuity plan, an incident or a compliance finding. All of these live on the connection record and the handoff today. Say that plainly instead of writing them to a route that means something else.

### packages/naive/src/functions/it/skills/develop-and-manage-services-solutions/SKILL.md

- L70: There is no record type for an architecture description, an architecture decision record, a dependency inventory or a standards exception: those are not built, so they are carried on the handoff as evidence and settled in the decision the founder reads.

### packages/naive/src/functions/it/skills/manage-information/SKILL.md

- L64: A venture-level data dictionary, a retention schedule and an information-policy record are not built: there is no route for them, so the question list, the field inventory and the written rule go on the handoff as evidence and the rule itself is carried by the decision the founder settles.

### packages/naive/src/functions/marketing-and-sales/README.md

- L129: Not built: nothing logs the element's events, so its state is read back from the folder on each call, and the door does not admit a message record's write through the kind.
- L190: What the model does not cover, and what is not built:
- L194: - The builders read the business while it may change, and the second gate run checks only the copy, not the facts a builder read (not built).

### packages/naive/src/functions/marketing-and-sales/skills/develop-and-manage-marketing-plans/SKILL.md

- L109: A marketing plan, a budget line, a promotion or campaign, a package and a go-to-market plan have no record types of their own: that is not built. A campaign's time box (`operations/time-box/[id]`) is written only by a person, and the marketing budget belongs to finance, so this function proposes both and writes neither.

### packages/naive/src/functions/marketing-and-sales/skills/develop-and-manage-sales-plans/SKILL.md

- L51: Then the buyer's requirements in their own words, with the ambiguous and missing ones marked and turned into questions for the founder to ask back before anything is priced. Map each requirement to a product capability or an offer that already exists, and open a handoff for anything the proposal would promise that is not built: a promise made in a proposal binds whoever has to deliver it.
- L67: Contact details, addresses and phone numbers belong in the system of record the source map names, never on an opportunity, and `customers/[id]` has no field for them: that is not built.
- L107: A proposal or quote, an order, a partner, an outlet and a sales visit have no record types of their own: that is not built. Each is recorded against its opportunity or its customer, and a field no record type has, such as a buyer's email or phone number, stays in the system of record the source map names and is never written into a Naive record.

### packages/naive/src/functions/marketing-and-sales/skills/develop-marketing-strategy/SKILL.md

- L99: A channel record, a communication calendar, a pricing policy and a loyalty program have no record types of their own: that is not built. Until they exist, each run's plan goes on the handoff as evidence and the choice it asks for goes into a decision, which is where the founder's answer is kept.

### packages/naive/src/functions/marketing-and-sales/skills/develop-sales-strategy/SKILL.md

- L75: A forecast, a sales budget, a partner or alliance, a trade program and a sales measure have no record types of their own: that is not built. The forecast and the budget go on the handoff as evidence and into the decision that settles them, the measures are handed to strategy to land on a goal record, and a partner is recorded on `customers/[id]` where it also buys from the venture.

### packages/naive/src/functions/marketing-and-sales/skills/site-copy/SKILL.md

- L49: Every option cites the records its words come from (`cites`). An option that cites nothing is not an option. Write only what those records support: no customer, number, quote or result that no record holds, no feature that is not built, and nothing the publication policy keeps off the site.

### packages/naive/src/functions/marketing-and-sales/skills/understand-markets-customers-and-capabilities/SKILL.md

- L53: A market study, a segment and a trend have no record types of their own: that is not built, so a run's narrative findings go on the handoff as evidence and into the decision they bear on, and only the numbers that match a market cell are written as a record.

### packages/naive/src/functions/marketing-and-sales/templates/research-program.md

- L26: - Whether first-response time to a lead predicts a booked meeting and a close, and past what delay the effect disappears. A lead record type is not built, so there is no pattern for it yet.
- L27: - Which loss reasons sellers record match what buyers say in win-loss interviews, treating sellers as a producer whose reliability is measured. A win-loss record type is not built either.
- L38: The first patterns for this function would be leads and win-loss reasons. Their record types are not built, so they are research questions above until they are.

### packages/naive/src/functions/products/sdlc/README.md

- L32: Nothing sends MAD a method-request yet: the `--phase` projection prints what one would carry, but turning a venture's phase into a request is not built.

### packages/naive/src/functions/products/skills/develop-products-and-services/SKILL.md

- L85: Records this work wants that Naive has no route for, and so are not built: a design specification and a prototype result as records of their own, a market study record, a launch rehearsal and runbook record, a warranty policy and claim register, and a recall plan record. Until they exist, the specification lines live on the capability record, the problems found become bugs, and the rest lives on t

### packages/naive/src/functions/products/skills/generate-and-define-new-product-service-ideas/SKILL.md

- L63: Records this work wants that Naive has no route for, and so are not built: an idea or opportunity record with its sources and its status, a concept record for a product that does not exist yet, a technology scan record, and a support model record. Until they exist, the list, the concepts and the model live on the handoff, and the concept the founder picks becomes a product card.

### packages/naive/src/functions/products/skills/govern-and-manage-product-service-development/SKILL.md

- L75: Records this work wants that Naive has no route for, and so are not built: a portfolio record holding the lineup's cost, quality and timing targets; a launch plan and post launch review record; a licence and intellectual property register for the product; a bill of materials and a routing as records of their own. Until they exist, these live on the handoff and in the decision that settled them, an

### packages/naive/src/functions/products/templates/research-program.md

- L26: - How many distinct ICP accounts must ask for a capability before shipping it measurably raises their retention or expansion, resolved by how the accounts that asked use it after release. A feature-request register that counts distinct ICP accounts per request would hold this; its record type is not built, so there is no pattern for it yet.
- L37: The first pattern for this function would be the feature-request register counted by distinct ICP accounts. Its record type is not built, so it is a research question above until it is.

### packages/naive/src/functions/risk-and-compliance/skills/manage-business-resiliency/SKILL.md

- L77: There is no record type for a continuity plan, a runbook, a recovery objective or a test result: that is not built. They live on the handoff as evidence, and what must outlast the run becomes an obligation or a risk.

### packages/naive/src/functions/risk-and-compliance/skills/manage-compliance/SKILL.md

- L56: The written compliance rules, the regulatory procedures and the scorecard have no record type of their own: that is not built, so they stay on the handoff. There is also no route for a filed return or a regulator's correspondence; the evidence goes on the obligation it proves.

### packages/naive/src/functions/risk-and-compliance/skills/manage-enterprise-risk/SKILL.md

- L62: The risk policy, the tolerance figures and the board risk page have no record type of their own: that is not built, so they live on the handoff as evidence and in the decision the founder settles. Do not invent a route for them.

### packages/naive/src/functions/risk-and-compliance/skills/manage-remediation-efforts/SKILL.md

- L83: There is no record type for a remediation plan, an incident, a timeline, an expert's opinion, a legal hold or a policy document: that is not built. All of it lives on the handoff as evidence and in the decisions the founder settles, and the lasting part lands as a risk or an obligation. `capabilities/postmortems` exists but belongs to the capabilities function, so hand the write-up over rather tha

### packages/naive/src/functions/service-delivery/skills/deliver-service-to-customer/SKILL.md

- L62: Naive has no invoice, payment or revenue record in this function's reach, so the final amount goes to the finance function as a handoff: not built here. The statement of work itself is a document in the venture, and the engagement record only carries the date it was signed.

### packages/naive/src/functions/service-delivery/skills/establish-service-delivery-governance-and/SKILL.md

- L54: Naive has no record type for a delivery scorecard, a labour policy or a workplace plan, so each of those lives on the handoff as evidence and in the decision it supports: not built. The delivery procedure itself is a file in the venture that the offer's `runbook` field points at, not a record.

### packages/naive/src/functions/service-delivery/skills/manage-and-operate-service-delivery-system/SKILL.md

- L68: Naive has no record type for a service level or an availability promise, for an incident, or for the delivery system's own inventory, so a promise is read from the offer and the statement of work, an interruption is recorded on the handoff as evidence, and the parts list lives there too: not built. A customer's own report of a problem belongs to the customer service function in `support/cases`, wh

### packages/naive/src/functions/service-delivery/skills/manage-service-delivery-resources/SKILL.md

- L62: Naive has no record type for a demand forecast, a resource plan, a skills taxonomy owned by this function, or a training plan and its test results, so each lives on the handoff as evidence and in the decision it supports: not built. The venture's skills and gaps belong to `people/team` and its hiring to `people/team-plan`, which the human capital function writes, so send findings there as a handof

### packages/naive/src/functions/strategy/README.md

- L52: | [elements.json](./elements.json) | The strategy function's essential documents and the elements they are made of (EE-283): eight documents (business plan, executive summary, business model canvas, strategic plan, annual plan and OKRs, SWOT, competitive analysis, market analysis) and 29 elements, each with exactly one home, a record type and its fields: `venture.json`, the customer profiles, the 
- L53: | [anatomy/](./anatomy/1.0.json) | One element-anatomy record per hierarchy id (EE-302): category 1.0 and process groups 1.1, 1.2, 1.3 and 1.4. Each holds purpose, outcome, practices, the service offered, external links, and the skill and control facts no other record holds, drafted by an agent with provenance. `packages/naive/src/engine/element-anatomy.ts` reads the seven cells. The other functio

### packages/naive/src/functions/strategy/skills/ambition-tier/SKILL.md

- L164: The shared backfill pattern (`operations/skills/_patterns/gate-backfill.md`) is not built, so follow these notes:

### packages/naive/src/functions/strategy/skills/bet-writing/SKILL.md

- L35: - Before the mission and the vision. Those read differently once there is a claim they have to survive, and `lint-foundation` is where a rule that mission lines cite only registered bets would sit (not built).
- L77: - A house prose style as rule files (a Vale style, say) is **not built**. It would add a binary dependency, and for a bet the two lints above catch what such a rule file would catch.

### packages/naive/src/functions/strategy/skills/define-the-business-concept-and-long-term-vision/SKILL.md

- L87: Not built: no record type holds environmental factors, social and cultural change, demographic counts or a process baseline, so those go on the handoff as evidence. There is no vision record and no mission record: the end state and its horizon are fields of `foundation/telos`. There is no deal or due-diligence record, so a restructuring comparison lives on the decision it serves.

### packages/naive/src/functions/strategy/skills/develop-and-maintain-business-models/SKILL.md

- L65: Not built: there is no business model record of its own, so the model is the Lean Canvas resolved over the records above; no record holds a review cadence or a model's governance, so those live in the decision the founder settles them on.

### packages/naive/src/functions/strategy/skills/develop-and-measure-strategic-initiatives/SKILL.md

- L103: Not built: there is no initiative, portfolio or project-plan record type, so an initiative is a goal record and its work is handoffs; no record holds a review itself, so a review's findings sit on the handoff and in the decisions it raises. A goal's status, and a time box, are written only by a person.

### packages/naive/src/functions/strategy/skills/develop-business-strategy/SKILL.md

- L127: Not built: there is no mission record and no vision record, so the mission is the telos statement and the end state is its end_state; no record holds a customer journey, a persona separate from `foundation/icp/[id]`, an organisation chart, a partner policy or an internal strategy statement, so those sit on the handoff as evidence or in the decision they serve. A time box (`operations/time-box/[id]

### packages/naive/src/functions/strategy/skills/metrics-review/SKILL.md

- L91: pattern (`operations/skills/_patterns/gate-backfill.md`) is not built, so follow the notes below:

### packages/naive/src/functions/strategy/skills/run-experiment/SKILL.md

- L48: 4. **The page comes before a public run.** When the catalog marks the experiment public, hand the page to `marketing-and-sales/site-copy`, which has the founder approve each element's words as a record first. That approval is the gate on a public run today. The capabilities `site-build` and `site-publish` are the ones a checkpoint unlocks (`packages/naive/src/phases/discovery/phase.json`), and the

### packages/naive/src/functions/supply-chain/skills/manage-logistics-and-warehousing/SKILL.md

- L70: Naive has no record type for an inventory position or stock count, a shipment, a delivery order, a return authorisation, a carrier invoice or a delivery service policy: not built. Until there is one, the stock position, the receiving calendar, the shipment log and the delivery outcomes go on the handoff (`operations/handoff/*`) as the run's evidence; a carrier or forwarder is recorded as a supplie

### packages/naive/src/functions/supply-chain/skills/plan-for-and-align-supply-chain-resources/SKILL.md

- L94: Naive has no record type for a bill of materials, a demand forecast, a master production schedule, a distribution or materials plan, an acceptance standard or a test procedure: not built. Until there is one, each of those lives on the handoff (`operations/handoff/*`) as the run's evidence, and the figures a later run depends on, a confirmed lead time, a capacity, a minimum order quantity, go on th

### packages/naive/src/functions/supply-chain/skills/procure-materials-and-services/SKILL.md

- L70: Naive has no record type for a requisition, a request for quotation, a received quote, a procurement or category plan, or a supplier scorecard: not built. A quote and a score go on the supplier record as the figures with the date they were given; a requisition, a plan and a comparison go on the handoff (`operations/handoff/*`) as the run's evidence, and the money itself is recorded by the finance 

### packages/naive/src/functions/supply-chain/skills/produce-assemble-test-product/SKILL.md

- L62: Naive has no record type for a production order, a lot, a run record, a test result, a maintenance request or an equipment calibration: not built. Until there is one, the run record, the test results and the lot history go on the handoff (`operations/handoff/*`) as the run's evidence, the quantities received and the lot a shipment fed go on the purchase order the materials arrived on, and the acce

### packages/naive/src/functions/supply-chain/templates/research-program.md

- L24: - Whether store sell-through over the last 4 weeks predicts the next 8 weeks of demand better than pre-order counts. An inventory position record type (weeks of supply and sell-through per SKU) is not built, so there is no pattern for it yet.
- L25: - Whether a supplier's quote response time and completeness predict its later on-time-in-full rate. Shipment and supplier scorecard record types are not built either.
- L36: The first patterns for this function would be inventory position, shipments and the supplier scorecard. Their record types are not built, so they are research questions above until they are.

### packages/naive/src/interfaces/README.md

- L26: | [`mcp/`](./mcp) | The MCP server over the router. It lists a resource for each record route without a dynamic segment (`[id]` or the recipe route's `[...pattern]`). `mentura_agent_brief` tells any MCP client how to act as a function agent or lead, and at which scope level (global, project or local, EE-264), and `mentura_route_task` who takes a task ([`engine/agents`](../engine/agents/README.md))
- L43: - `naive sandbox <claude-code|codex> [--worker <id>] [--element <id>]` runs [`../engine/harness-sandbox.ts`](../engine/harness-sandbox.ts) and prints harness settings. It writes nothing. `--element <id>` keeps every place denied and names the routes that element's steps write, and the places they cover, as where its MCP writes reach (EE-302). Installing the settings is not built.
- L44: - `naive sandbox openshell --worker <id> --api <host:port> [--boundary] [--json]` prints the OpenShell sandbox policy for that active worker, or the role's boundary with `--boundary`. It writes nothing. The mapping is [`../engine/runtime-policy.ts`](../engine/runtime-policy.ts). `naive workers sandbox <id> [--json]` shows the sandbox and its generation, and `naive workers sandbox sync --api <host:
- L75: - `naive anatomy show <element> [--json]` runs [`anatomy/framework.ts`](../engine/anatomy/framework.ts) over that same graph (EE-302). It prints one element's framework cells. Each part's members are the neighbours along the edges the parts catalog names, graded by `cellOf`. Practice and control have no source, so the command says not built. `naive anatomy count` and `naive anatomy gaps` read the 
- L155: The hook reads the venture from `--venture`, else `NAIVE_VENTURE`, else the directory Claude Code runs in. `adapt` writes nothing for it, because `.claude/settings.json` is the founder's file. Cursor and Codex have no hook on the reply; a check when a reply is written as a record through the router is not built.
- L159: `naive obsidian [<venture dir>] --out <folder in a vault> [--json]` ([`harness/obsidian.ts`](./harness/obsidian.ts)) shows a business in Obsidian the way a Notion database shows rows. Under `<out>/<venture id>/` it writes one note per JSON record the data model types, filed by what the business does rather than where the record sits: a folder per function, numbered in APQC's order (`03 Marketing a
- L177: So a document page is rendered with `markers: "sections"`, which wraps each section in `<!-- naive:section <id> -->` and `<!-- naive:end -->` and leaves out the rows marker, one line of up to forty-six record paths that nothing reads: the read-back works out each table row's record from the records themselves. Every page ends with one line naming the document kind or the question it renders. A sid
- L185: Not built: an edit to a section bound to `venture.json`, which no route takes a write to, so it is reported as not written and the page is left as it is (the mission, the competence and the tagline have `foundation/core`, which writes only those fields and confirms each statement a person names, and the industry has no route at all); a read-back on every tick of `naive watch --every`, because the 
- L201: Not built: the Codex config, a machine-level file (`~/.codex/config.toml`) and not a file in the business folder, so `naive sandbox codex` still only prints it; the Stop citation hook of the claude-code adapter (EE-260), which `.claude/settings.json` does not name yet; a subagent per library role (EE-229), since only the function agents are generated here; and reading a person's edit to a rules fi

### packages/naive/src/interfaces/operator-console/README.md

- L7: A surface that is not built: the console a founder would read the graph in.
- L13: ## Not built

### packages/naive/src/interfaces/skills/lead/SKILL.md

- L82: | Seam detectors that open a decision for a lead | built for tools against spend (`packages/naive/src/router/orchestration/seams.ts`); the other seams are listed there as not built |
- L83: | A lead skill of its own per lead, beyond this one | not built: every lead reads this file |

### packages/naive/src/interfaces/skills/research/SKILL.md

- L43: 7. Go back to step 3. Stop when the plan's dev budget is spent (counted from the log for this plan's sha), when the program says to stop, or when the person stops you. The unattended loop that stops itself at the budget is Mentura's (not built).
- L64: - Every heard signal gets exactly one reception. Calling a signal noise means the record is the same without it. `node packages/naive/src/checks/check-recipes.ts` holds you to that across files (built): it renders the record again with each noise signal dropped and fails when the record changes. The training feedback of `naive recipes check` is not built (build plan item 5).
- L81: | Accept with the holdout check, and the forward monitor | built (`mentura accept recipes/<pattern>`, `mentura recipes/<pattern> monitor`, build plan item 8); running monitor on each pull is not built |
- L85: | The unattended loop with spend limits | Mentura, not built |
- L86: | Research methods: the fixed list, and every reference naming its method | built (`packages/naive/src/records/research-method.schema.json`, EE-233); a research program has no field naming its methods (not built) |

### packages/naive/src/phases/README.md

- L34: | [`spec-gates.json`](./spec-gates.json) | The specification gates and the staffing gate (EE-236): SAD's gate questions for 0A, 0B, 0C, 1A and 1B, each gate named by its question and each answer by the record type and field it is read from, a hole for each question no record type answers yet (reported as not built, never blocking), and the staffing plan a lead drafts once 1B is reached, with its d
- L51: ## Not built

### packages/naive/src/platform/README.md

- L27: | [`check-write-scope.ts`](./check-write-scope.ts) | Naive writes only inside the venture (docs/design/HOSTED_WORKING_COPY_2026-11-07.md, point 1). Runs the router's writes test, the interfaces tests (router, CLI, MCP and API, agent files, the gate, freshness, the decision index, connectors through the router), the engine's lifecycle, decision versions and upgrades tests, the traces test, the as-o
- L70: ## Not built

### packages/naive/src/platform/graph/README.md

- L18: | [`admit.ts`](./admit.ts) | The door (EE-300). `admit` is the one place a write is judged: the table has a row, the guards hold, and the actor may fire it. `authorityTable` is the rows `naive authority` prints. `admitWrite` is the router's entry: it reads who is acting and calls `admitRecord`, passing `where`, what the caller read for a decoder whose rule is measured against that business's own r
- L61: - Called by: [`admit.ts`](./admit.ts), the door, [`../../engine/kinds/worker.ts`](../../engine/kinds/README.md), the worker kind, through `describe`, and [`kinds/gap.ts`](../../engine/kinds/gap.ts), which describes the gap kind and folds its events through `step`. The kinds register when [`../../engine/agents/workers.ts`](../../engine/agents/workers.ts) loads, which the router already imports. The
- L65: ## Not built
- L67: - Propagation over edges and the checkpoint cache (EE-300, the units after this one). The door admits the worker, the target part, the role and the permission configuration. Of the node kinds, the worker, the target part, the gap, the route, the decision, the role, the document rung and the permission configuration are built. Admitting the other records is not built.

### packages/naive/src/records/README.md

- L55: - Meetings (EE-200). `meeting.schema.json` is one meeting at `operations/meetings/<id>.json` (route `operations/meeting/[id]`), in the operations layer with function null, data transactional and writer any: a `goal` and `outcome_expected` stated before it opens, `called_by`, `attendees` (people and agents), an `agenda` worked in order whose items may name a `step` of the `workflow` it walks, each 
- L60: - `naive-config.schema.json` holds `cascade` (EE-263): `set_by` a person, and under `sites.copy-draft` the environment variables holding the cheap model's command (`draft`) and the stronger one's (`escalate`, default `NAIVE_AGENT_CMD`), each matching `^NAIVE_[A-Z0-9_]+_CMD$` so the config never holds a command line. `packages/naive/src/engine/cascade.ts` reads it; running the cascade in copy draft
- L70: - `decision-record.schema.json` carries `phase_change` on a decision that records a lifecycle phase change (EE-264): the `kind` of gate outcome, after Cooper's Stage-Gate (go, kill, hold, recycle), the phase it came `from`, the phase it went `to`, and the `gate_items` of the phase it left that motivated it, by id. Only `recycle` is built, a person's move back to an earlier phase, written as a deci
- L79: - `element-anatomy.schema.json` (EE-302) is one element's home for the seven parts no other record holds: purpose, outcome, practices, the service offered, external links, and the skill and control facts no SKILL.md or control record holds. One file per element at `packages/naive/src/functions/<function>/anatomy/<element>.json`, keyed by hierarchy id, under the function that owns it. An agent draf
- L114: - The spend register (lead agents design, build plan item 2, `docs/design/LEAD_AGENTS_2026-11-08.md`). `spend-register.schema.json` is one spend line, `finance/spend/<id>.json`, owned by the finance package with function `finance`: vendor, purpose, amount, currency, cadence, renewal and last charge dates, the paying account as a money record id that must start with a letter (so a card or account n
- L122: - `idea-profile.schema.json` (EE-279) is the idea's profile, `people/<person-id>/ideas/<id>.profile.json`, beside the `founder-idea` it names in `idea`: what a conversation-first onboarding read out of a person's own words, as ten slots (`industry`, `offering`, `customer`, `problem`, `revenue`, `place`, `team`, `practice`, `resources`, `ambition`). The idea's text stays in the idea, verbatim (EE-1
- L123: - `role.schema.json` (EE-229) is one role module in the role library, `packages/naive/src/roles/<id>/role.json`, beside the role's `SKILL.md`, and it replaces `role-template.schema.json` and `venture-role.schema.json`. `kind` is required: `person`, `agent` or `either`. An agent or either role also needs `function`, `grantable_classes`, `default_tier`, `lint_suites`, `verified_by` and `skill`, whic
- L142: `record-validator.ts` is the same validator for Effect code (EE-161, phase 6). `RecordValidator` is a `Context.Reference`, so an Effect that asks for it needs no layer: its default checks through `validateValue` (so `useValidator` applies), and `RecordValidatorOver(validator)` is a layer over another registry. `validate(schema, value)` fails with `SchemaInvalid` (the validator's lines) or `CannotR
- L155: ## Not built

### packages/naive/src/records/examples/coaching/README.md

- L43: ## Not built

### packages/naive/src/records/examples/coaching/ventures/steadfast/programs/marketing-and-sales.md

- L26: - Whether first-response time to a lead predicts a booked meeting and a close, and past what delay the effect disappears. A lead record type is not built, so there is no pattern for it yet.
- L27: - Which loss reasons sellers record match what buyers say in win-loss interviews, treating sellers as a producer whose reliability is measured. A win-loss record type is not built either.
- L38: The first patterns for this function would be leads and win-loss reasons. Their record types are not built, so they are research questions above until they are.

### packages/naive/src/records/examples/coaching/ventures/steadfast/programs/products.md

- L26: - How many distinct ICP accounts must ask for a capability before shipping it measurably raises their retention or expansion, resolved by how the accounts that asked use it after release. A feature-request register that counts distinct ICP accounts per request would hold this; its record type is not built, so there is no pattern for it yet.
- L37: The first pattern for this function would be the feature-request register counted by distinct ICP accounts. Its record type is not built, so it is a research question above until it is.

### packages/naive/src/records/examples/coaching/ventures/steadfast/programs/supply-chain.md

- L24: - Whether store sell-through over the last 4 weeks predicts the next 8 weeks of demand better than pre-order counts. An inventory position record type (weeks of supply and sell-through per SKU) is not built, so there is no pattern for it yet.
- L25: - Whether a supplier's quote response time and completeness predict its later on-time-in-full rate. Shipment and supplier scorecard record types are not built either.
- L36: The first patterns for this function would be inventory position, shipments and the supplier scorecard. Their record types are not built, so they are research questions above until they are.

### packages/naive/src/records/routes/README.md

- L25: The command routes `routes.ts` adds itself include `product/features` (EE-228), which runs `packages/naive/src/engine/feature-report.ts`: the portfolio of the venture's features, or with an input value one feature's report; `system/phase-gate` (EE-156), which runs `packages/naive/src/engine/phase-gate.ts`: each item of the current phase gate on its evidence ladder against the venture's policy, and
- L41: ## Not built

### packages/naive/src/roles/README.md

- L124: ## Not built
- L127: - A role is deployed as a digital worker (EE-235, `naive workers deploy <role> --sponsor <person>`), and only a person activates one. Deploying Naive's own roles against Naive's records is not built (`agents/README.md`).
- L128: - Roles for APQC elements below level 2 are not built. The person roles link to no PCF element.
- L129: - `tools` is written out on one role, `purchasing-agent`, whose function names no clusters. The 13 function agents and the four leads derive theirs, because twelve of the 13 have no `role.json` until K2 of the plugin setup build plan lands; writing them out is that step's work. An entry names a cluster or a kind and no action, so nothing holds an action to an approval class, and the generated plug
- L130: - Setting a role program's own design rules (`reads-present`, a `role.ts` warning) off, warn or error is not built: they always warn. The artifact lint's design rules follow `artifact_lint.rules`, and a lint suite's findings follow that suite's own rule modes.

### packages/naive/src/roles/release-manager/SKILL.md

- L34: When the business keeps code in repositories, a change is a pull request and going out is a merge. Order them the same way: parallel pull requests stay drafts, one is made ready only when it is next, the main branch is brought into it once, and it merges when its checks pass, so each change costs one full run of the checks. A code-only digital worker of this role that does this on its own is not b

### packages/naive/src/roles/web-and-digital-interface-designer/SKILL.md

- L24: These rules move to Virtu, the design library, once it is stable (not built). Until then they live here.

### packages/naive/src/router/README.md

- L62: Still plain, run inside the program as they are: the hooks that read files themselves (`ownerOfWrite`, `reachOfWrite`, `heldDraft`, `ledgerHook` and the decision lookups in `../engine/decisions.ts`), the recipe route (`recipes.ts`) and `around` in `writes.ts`, which adds what a write changed and what comes next. Reads, layouts, checks and command routes are plain async code too. Each of those is a
- L78: | [`router.ts`](./router.ts) authority | The one authority point (EE-300). A worker write, a permission write, a target write, a decision write and a connection write are admitted by [`../platform/graph/admit.ts`](../platform/graph/admit.ts) (`admitWrite`), after the kinds register from [`../engine/agents/workers.ts`](../engine/agents/workers.ts). A worker is refused before the schema (`gate_rule:
- L98: | [`reads-as-of.ts`](./reads-as-of.ts) | The researcher's read clamp (autoresearch build item 7). A `<function>-researcher` role reads only as of its cut, `reads_as_of` on the call (or `MENTURA_READS_AS_OF`); a researcher read with no cut is refused, never served live. Any caller may pass `reads_as_of`. As of a cut, records come from the blob store (`readAsOf`) and lists from `pathsAsOf`, never th

### packages/naive/src/router/orchestration/README.md

- L23: | [`signals.ts`](./signals.ts) | The signal pull (signal library design, build item 5), at router level because only router code may act as the signal projector (`asProjector`). The signal engine [`packages/naive/src/engine/signals.ts`](../../engine/signals.ts) reads and decides; this commits. `pull` reads the log lines each library published after the cursor (`.naive/signals.json`), finds the tou
- L51: `durable-handoff.ts` runs a handoff as a durable Effect workflow when `naive.config.json` sets `durable.engine` to `sqlite` (EE-161, Effect runtime plan phase 11): one workflow per venture, handoff and attempt, each done-criterion an activity named for its id, the state in `<venture>/.naive/durable.sqlite` through [`node-sqlite.ts`](../../core/effect/node-sqlite.ts). A run that dies resumes withou

### packages/naive/src/store/README.md

- L22: `readAsOf` answers null when the last line at or before `t` has no blob. That is every line written before the blob store existed: nothing backfills them, so a record's versions before then read null (a `baseline` or any new write stores the current version from then on). It is also every line whose caller stored no blob: a log route's append and a publish. Reading a log as of a time by its lines'

### packages/naive/src/store/connectors/README.md

- L90: `service.ts` names how a venture reaches its sources as one Effect service, `Connectors` (EE-161, phase 7): `connect(source, dir)`, `connectAll(dir)` and `sourceFor(dir, recordType, context)`, and `connectorFor(dir, recordType)` for the source and connector that hold a record type. It is a `Context.Reference` whose default is the `registerConnector` registry above, so an Effect that asks for it ne

### packages/naive/src/terms/README.md

- L11: The ontology has seven top categories, each mapped to a BFO class: information artifact, party, capacity, process, characteristic, material object and place. A product is a role (a capacity) that a thing bears, so one thing can be a product and a supply at once; what kind of thing bears it (software, a material object, a service) picks the framework that builds it. No noun sits under material obje
- L44: | [`ontology.json`](./ontology.json) | The canonical nouns (EE-014). `team` is the operations-level noun for a long-lived group with one topology, a mission and a bounded context it owns, broader `party`, after Team Topologies and Evans (EE-276). `scope level` is the system-level noun for how far a setting, a rule or a record reaches, one of global, project and local, after ISO/IEC 22123-1's tenan

### packages/naive/src/terms/standards/README.md

- L36: ## Not built

### packages/naive/template/governance/README.md

- L77: ## Not built

### packages/naive/test/verification/write-chain/README.md

- L20: TLC reached 88 states and 122 steps; the chart draws 17 states and 26 arrows. The research branch from the first step is designed, not built (EE-100) and hides the `Done` step (an end state that changes nothing).

### site/verification/site-nextra/README.md

- L5: **Out of date since 2026-12-04.** The docs pages, their Markdown and llms exports, their Open Graph images and the old paths that redirected to them were removed, and `site/proxy.ts` now gates only `/templates`. The model below still describes the docs routes, so the rules about docs, `llms.txt` and old paths no longer describe the site. Revising the model is not built.
