# Meta-workspace tools

Consistency + orchestration for every repo in this GitHub folder. Run everything
from the folder root via the top-level `Makefile`.

## Quick reference

| Command | What it does |
|---|---|
| `make doctor` | List each repo's type (node/pnpm, node/npm, python, other), its available scripts, and flag lockfile drift (both `pnpm-lock.yaml` and `package-lock.json` present) |
| `make status` | Git snapshot per repo: uncommitted file count, ahead/behind vs. upstream |
| `make sync` | Dry-run: show baseline files that are **missing** from any repo |
| `make sync-apply` | Create those missing files (never overwrites existing ones) |
| `make sync-update FILE=f` / `sync-update-apply` | The one deliberate overwrite: replace drifted copies of **one named, drift-tracked** file with the template version (e.g. after bumping `ai-template-repo/.nvmrc`). Blessed files are never touched; `vary` files (LICENSE, renovate.json…) are refused |
| `make drift` | Report files that **exist but differ** from `ai-template-repo` — for manual review |
| `make changes` | Week-over-week diff against `.consistency-snapshot.json`: **new repos**, newly missing files, new drift, and what got fixed — then re-snapshots. Add `--json` to `sync-configs.mjs` for machine-readable state |
| `make dashboard` | Regenerate `dashboard.html` — a consistency scorecard across all repos, split into **Active** / **Dormant** tiers, with a **Presentation** score for active repos. Scored from the same manifest as `make sync`/`make drift` (`tools/lib/manifest.mjs`), so its drift count always matches the drift report |
| `make versions` | Stack matrix: declared major of react, vite, vitest, typescript, tailwind, eslint, wrangler, playwright per repo (all `package.json`s merged, nested apps included), active repos first; majors behind the newest used in the workspace are highlighted. Also shown as the dashboard's (unscored) **Stack** column. A second table shows which Node repos use the shared `@and3rn3t/eslint-config` (eslint rules, `/prettier` base, `/tsconfig.json`) and the `packageManager` each pins — unscored, so adoption gaps never trip a budget |
| `make export` | Refresh GitHub data, then write the hosted dashboard's datasets to `.dashboard-data/` (summary, repos, checks, security, plan, ci, ci_history, flaky, sites, site_history, deploys, changes, versions, history, repo_history + `manifest.json` with hashes; `changes` compares against a weekly baseline kept there) and today's rows in the tracked `workspace-history*.json`. Security counts never go to tracked files — workspace-tools is public |
| `make history-commit` | Commit the two tracked history files `make export` updates as a single `chore(history): dashboard rows for <days>` commit. Commits only those paths (other staged work stays staged), never pushes; `node tools/history-commit.mjs --dry-run` prints the message |
| `make merge-green` / `merge-green-apply` | Bot-PR autopilot for active repos: classify every open Renovate/Dependabot PR (majors read from the PR body, so grouped Dependabot PRs can't hide a vitest 3→5), then merge only green patch/minor ones after a fresh re-check — normal squash merges, never `--admin`. In repos that require up-to-date branches, remaining Dependabot PRs get `@dependabot rebase` and merge on the next run. Opt a repo out with `"automerge": false` in `workspace.json` |
| `make security-fix` / `security-fix-apply REPO=x` | Security autopilot for npm/pnpm repos: sorts each active repo's open high+ Dependabot alerts into *refresh* (transitive, patched version exists), *direct* (needs a declared-range bump), *no fix* and *fixed* (origin's lockfile is already clean). `-apply` refreshes only those packages in a worktree under `.worktrees/` (`npm update` / `pnpm update --depth Infinity`), re-reads the lockfile to confirm which alerts are really fixed, runs the repo's lint/type-check/tests and opens one `fix/security-refresh` PR. Packages a parent still pins below the fix get an override suggestion. `--no-push` stops before committing; `--severity=medium`, `--all` (dormant too) |
| `make release-train` / `release-train-prepare REPO=x` / `release-train-apply REPO=x` | Release trains for active repos: next version from conventional commits since the highest published x.y.z (breaking → major, minor in 0.x; feat → minor; else patch) and a *due* flag (release-worthy commits + last release 14+ days ago, or never). `-prepare` opens a `chore/release-v<x>` PR when CHANGELOG.md or package.json/package-lock/pyproject versions don't match yet. `-apply` publishes through the repo's own mechanism, detected from its workflows: push a tag (tag-triggered release workflow), dispatch a `version` input, or the API (release-drafter draft or a new release; notes from the CHANGELOG section, else the draft, else commits). Repos that release themselves on green CI are left alone; red default-branch CI blocks. Override with `"release": "api"|"tag"|"dispatch"|"self"|"off"` in `workspace.json` |
| `make sites` | Live sites with a daily site check: 30-day uptime and link health, latest Lighthouse scores (when the reusable workflow uploads them). Also exported as the dashboard's Sites tab, with the wrangler deploy inventory |
| `make watchdog` | Refresh + export, then compare with the previous run (`.dashboard-data/watchdog-state.json`) and print only what got worse — a site down, new critical alerts, a workflow red 24h+, a newly flaky workflow, a newly breached budget, and a weekly reminder while a security alert stays past its SLA — plus recoveries; `quiet` when nothing changed. Meant for a daily scheduled task that notifies only when the output isn't `quiet` |
| `make tidy` / `tidy-apply` | Local hygiene across every clone: back to the default branch once a PR is merged/closed, fast-forward the default branch, delete fully-merged local branches, prune stale worktrees (only in clones without uncommitted changes; nothing pushed), then clear empty stale locks. Also nudges releases when a release-drafter draft has waited 30+ days |
| `make meta` | Refresh `.github-meta.json` (gitignored): one GraphQL query per repo (description, homepage, topics, protection, latest *published* release, open PRs by author, open issues) plus paginated Dependabot alerts by severity, and REST for rulesets, per-workflow CI on the default branch, code-scanning and secret-scanning alerts. Feeds presentation scoring, `make plan` and the export |
| `make new-repo NAME=x TYPE=node\|python` | Scaffold a new sibling repo (creates it — preview with `node tools/new-repo.mjs x --type=node`): every manifest file for the type, the AI instruction files and `.claude/skills`, plus the stack profile (`profiles/web` = working React+Vite+Workers starter). `make sync REPO=x` reports 0 missing / 0 drift right after |
| `make lint` / `build` / `test` / `typecheck` / `format` / `audit` | Fan the command out across all repos, auto-detecting the package manager |
| `make outdated` | Per-repo snapshot of outdated npm/pnpm deps, highlighting major bumps (needs installed deps; Python not included) |
| `make secrets-audit` | Cross-check every repo's `.github/workflows/*.yml` for `secrets.X` references against the Actions secrets actually configured on GitHub (via `gh`/API) — flags what's referenced but never set |
| `make secrets-sync` / `secrets-sync-apply` | Push shared secret values from a local, gitignored `.secrets.local.json` to many repos at once via `gh secret set`, instead of re-entering the same value per repo in the UI |
| `make health` | Lint + typecheck + build (+ test) per repo, **one** pass/fail per repo instead of one per sub-command — a lightweight CI surrogate for the polyrepo setup |
| `make git-doctor` / `git-doctor-fix` | Find (and optionally delete) stray duplicate files inside `.git/` — `index 2`, `HEAD 2`, broken refs, etc. — plus stale `*.lock` files older than a day (`--fix` removes only empty ones). Not cosmetic: these have twice broken `git fetch`/`status` outright this session |
| `make renovate-tier` / `renovate-tier-apply` | Point each `renovate.json` at the preset for its activity tier — `renovate-config` (active) or `renovate-config-dormant` (monthly window, 2 open PRs). Swaps only the and3rn3t preset entry; skips archived repos and `"enabled": false`, and flags active repos with Renovate disabled |
| `make renovate-status` | Aggregate every repo's Renovate "Dependency Dashboard" issue into one sorted view of pending major-bump approvals |
| `make report` / `report-quick` | One consolidated "morning report": refreshes `make meta`, then dashboard + git health + local git status + secrets audit + Renovate backlog + CI status (every failing workflow on each default branch). `-quick` skips anything needing the GitHub API |

> **Convention:** a bare target is always a dry run; the `-apply` twin (`sync-apply`, `sync-update-apply`, `merge-green-apply`, `security-fix-apply`, `release-train-prepare`/`-apply`, `renovate-tier-apply`, `tidy-apply`, `secrets-sync-apply`, `git-doctor-fix`) is what changes files, GitHub or PRs. `make apply` is the `make plan` counterpart. `make report-quick` is the offline `make report`. `make test-tools` runs this tooling's own suite (`node --test tools/test/*.test.mjs`) — run it after editing anything in `tools/`.

## Automation

- **Claude skill** — `.claude/skills/workspace/SKILL.md` (tracked here) maps cross-repo requests to these targets and says which ones need a go-ahead. Keep its table in step when adding a target.
- **`dashboard.html`** — open it in a browser for an at-a-glance scorecard. Regenerate with `make dashboard`. Self-contained, no server.
- **Weekly drift check** — a scheduled task (`weekly-repo-drift`, Mondays) runs `make sync` + `make drift` + `make dashboard` and reports newly-missing files, drift, and repos without CI. `make changes` gives it a precise "since last week" diff. It recommends `make sync-apply` but never applies changes automatically.
- **New repos start consistent** — always create them with `make new-repo` instead of `git init` from scratch, so they never need backfilling. As of this tooling update, `make new-repo` also drops in `.github/workflows/ci.yml` (from the node/python CI template) and `.github/workflows/consistency.yml`, so a brand-new repo has working CI and the drift guard from its first commit — no manual step required.
- **New repos are auto-discovered** — every `make` target (`doctor`, `status`, `sync`, `drift`, `dashboard`, plus `lint`/`build`/`test`/etc.) lists repos by scanning the folder at run time; there's no registry file to update. The moment a new top-level directory exists here, it's included in the next run and in the Monday scheduled checks. The one thing that stays manual: adding a row to the root `CLAUDE.md` project index, and creating the actual GitHub remote (`new-repo.mjs` only does local scaffolding + `git init`, no `gh repo create`/push) — plus confirming the Renovate GitHub App is scoped to include the new repo if it isn't installed org-wide.

Scope any target to one repo with `REPO=name`, e.g. `make lint REPO=guess` or
`make sync REPO=posture`.

## Design principle: non-destructive

`sync-configs.mjs` **only ever creates missing files**. It never overwrites a
file a repo already has, because several repos legitimately carry richer or
stricter variants that must not be clobbered (e.g. `health`'s project-specific
`SECURITY.md`, its stricter `commitlint` with a `type-enum`, and its detailed
`.editorconfig`; `guess`'s own commitlint). To surface divergence without
touching anything, use `make drift` and reconcile by hand where it matters.

### Source of truth

The managed-file manifest, type detection, `.consistency-ignore` handling and per-repo evaluation live in **`tools/lib/manifest.mjs`**. Both `sync-configs.mjs` and `dashboard.mjs` import it — edit the manifest there, not in either script.

The root `.gitignore` ignores every top-level folder except `tools/` (`/*/` + `!/tools/`), so newly cloned repos never show up as untracked here; `make sync` tags repos missing from the last snapshot as **NEW**.

**Every** baseline source lives in **`ai-template-repo/`**: shared files at its
root, stack files in `profiles/web/` and `profiles/python/` (python `renovate.json`,
`.pre-commit-config.yaml`, `codeql.yml`, `ci.yml`). `.github/workflow-templates/`
keeps copies only for GitHub's "New workflow" UI — it is not a sync source. Update
the file in `ai-template-repo`, then `make sync-apply` (missing files) or
`make sync-update FILE=…` (drifted copies) to propagate.

### Managed files

_Drift ignores Renovate SHA pins_ (`uses: …@<sha> # v1` equals `@v1`), and `codeql.yml` is not drift-tracked because `languages` and the schedule are tuned per repo.

| File | Applies to | Notes |
|---|---|---|
| `.editorconfig` | all | drift-tracked |
| `SECURITY.md`, `LICENSE`, `.gitignore` | all | per-repo variants expected |
| `.nvmrc` (24.22.2) | node | drift-tracked |
| `commitlint.config.mjs`, `.lintstagedrc.json`, `.husky/commit-msg` | node | hook is drift-tracked |
| `renovate.json` | node / python | per-repo variants expected (e.g. `guess`) |
| `.pre-commit-config.yaml` | python | drift-tracked |
| `.github/workflows/consistency.yml` | all (incl. Xcode) | drift-tracked — this is the PR-time guard itself |
| `.github/workflows/gitleaks.yml` | all (incl. Xcode) | drift-tracked — scans every push/PR for committed secrets via `reusable-gitleaks.yml`. **Note**: `gitleaks-action@v2` is free for public repos but needs a `GITLEAKS_LICENSE` secret for private ones — confirm each repo's visibility before assuming this runs clean. |
| `.github/workflows/stale.yml` | all (incl. Xcode) | not drift-tracked — hand-tune freely once created (see `weather-app`'s richer version) |
| `.claude/settings.json` | all (incl. Xcode) | not drift-tracked — shared Claude Code permissions: read-only git/gh plus lint/type-check/test/build/format pre-allowed, `.env*` / `.dev.vars` reads denied. Repos add their own rules on top; personal ones go in the untracked `settings.local.json` |
| `.claude/hooks/format-edited-file.sh` | all (incl. Xcode) | drift-tracked — the PostToolUse hook `.claude/settings.json` points at; runs the repo's own Prettier on edited files, silent no-op without one |
| `.github/workflows/actionlint.yml` | all (incl. Xcode) | drift-tracked — validates every other workflow file against the real Actions schema |
| `.github/CODEOWNERS` | all | from `ai-template-repo/.github/CODEOWNERS` (`* @and3rn3t`); not drift-tracked — richer path rules (homehub, catastrophe) are fine |
| `.github/pull_request_template.md` | all | skips repos already carrying either casing (`PULL_REQUEST_TEMPLATE.md` also recognized by GitHub) |
| `.github/labels.yml`, `.github/workflows/label-sync.yml` | all | label taxonomy (type/status/priority/size); sync uses `delete-other-labels: false`, only adds/updates |
| `.github/labeler.yml`, `.github/workflows/labeler.yml` | all | auto-labels PRs by changed file path |
| `.github/release-drafter.yml`, `.github/workflows/release-drafter.yml` | all | drafts (never publishes) release notes from merged PR labels |
| `.github/workflows/lighthouse.yml` | all | the disabled-by-default stub from `ai-template-repo` (workflow_dispatch only, no-op job) — **not** the org `workflow-templates` version, which actively schedules a run against a placeholder URL |
| `.github/workflows/dependency-review.yml` | all | calls `and3rn3t/.github`'s reusable workflow; no-op if there's nothing to review |
| `.github/workflows/codeql.yml` | node / python | language-specific source (`ai-template-repo` for JS/TS, `ai-template-repo/profiles/python/codeql.yml` for Python); not wired up for xcode/other types — Swift/C++ CodeQL needs a working build step first |

**Not managed** (inherently repo-specific): `AGENTS.md`, `CLAUDE.md`, ESLint,
`tsconfig`, Prettier, and the main CI workflow (`ci.yml`/`quality.yml`/etc. — every
repo's real build/test steps differ too much to template safely; `make sync-apply`
will never create or touch it in an existing repo). These stay hand-owned per repo.

## `workspace.json` — the source of truth

`workspace.json` (root of this repo) declares how every repo *should* be set up:
global `defaults`, named `policies` (the standard branch-protection rule set, the
active/dormant Renovate presets) and one entry per repo:

| Key | Meaning |
|---|---|
| `group` | CLAUDE.md index section: `web`, `python`, `apple`, `game`, `meta` |
| `summary` | the index's "What it is" text |
| `tier` | `auto` (from commits, default), or force `active` / `dormant` |
| `featured` | adds the `featured` topic — the profile README's featured block selects on it |
| `github` | `description`, `homepage`, `topics` |
| `protection` | a policy name from `policies.protection`, or `none` |
| `renovate` | `tier` (preset follows activity tier, default), `disabled`, or `dependabot` |
| `release` | release-train mode: `auto` (detected from workflows, default), `api`, `tag`, `dispatch`, `self`, `off` |
| `security` | `{ "alerts": bool, "updates": bool }` — Dependabot alerts and Dependabot security updates; both default to `true` (`defaults.security`) |
| `archived` | whether the GitHub repo should be archived; archived repos don't need a local folder |

Workflow: edit `workspace.json` → `make plan` (refreshes GitHub data, lists every
difference) → `make apply` (asks per category; `--yes=github,index` for scripted
runs). GitHub-side changes go through `gh`; `renovate.json` and the root
`CLAUDE.md` project index are rewritten locally for you to commit. The index is
generated — edit summaries in `workspace.json`, not in `CLAUDE.md`.
New repo? `make workspace-init` adds an entry seeded from its current state.

## Hosted dashboard

A private claude.ai dashboard (**and3rn3t Workspace**,
https://claude.ai/artifact/ExtjNb6AHaPEwEr73uTTkB) shows the same data as
`dashboard.html` plus pending `make plan` changes, failing workflows, the stack
matrix and a daily trend, readable from any device. Its data is six JSON files
written by `make export` (`tools/export.mjs` → `.dashboard-data/`, gitignored)
and uploaded to the page by Claude; `workspace-history.json` (tracked) keeps one
row per export day for the trend. Refresh: `make export`, then ask Claude to
upload the six files to the dashboard (the Monday task does this).

## Budgets

`workspace.json` `defaults.budgets` sets health targets for **active** repos —
`presentation_min`, `consistency_min`, `ci_pass_rate_30d_min` (%), and
`critical_alert_max_days` / `high_alert_max_days` (age of the oldest open alert).
Override per repo with `"budgets": {…}`; `null` turns one off. Breaches are
exported as the dashboard's `budgets` dataset, and a *new* breach is a watchdog event.

## Activity tiers & presentation score

Not every repo needs to look polished — only the ones being worked on.
`tools/lib/activity.mjs` marks a repo **active** when it has at least one human
commit in the last 90 days (on `@{u}`) that touches real project files. Bot
commits and workspace-wide sweeps that only touch manifest-managed files (e.g. a
release-drafter fix rolled out everywhere) don't count. Pin a repo either way
with `"tier"` on its `workspace.json` entry.

Active repos get a **Presentation** score (`tools/lib/presentation.mjs`) for
what a visitor to the GitHub page sees:

| Group | Checks |
|---|---|
| README | exists, H1 title, a badge, a screenshot/GIF (non-badge image), a Getting started / Install / Usage heading, a License heading |
| Docs | `AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md` |
| GitHub (from `make meta`) | description set, 3+ topics, homepage set (only when the repo has a `wrangler.*` deploy target), default branch protected (classic rule or ruleset), no failing workflow on the default branch, at least one published release (drafts don't count), no open critical/high Dependabot or code-scanning alerts |

GitHub checks are skipped (not failed) without a `.github-meta.json` cache.
`make changes` records each active repo's failing presentation checks and the
tier, so the Monday diff reports `+ present` regressions, `- present` fixes and
`TIER` moves — comparing only checks that were evaluable in both runs.

Bless a deliberate exception with a `presentation:<key>` line in the repo's
`.consistency-ignore` (keys: `readme title badges screenshot quickstart
license-sec agents claude changelog description topics homepage protected
ci-green release security`), e.g. `presentation:screenshot` for a CLI with nothing to show.

### Other dashboard checks

- **1 bot** — fails when a repo has Renovate enabled *and* Dependabot version updates in `.github/dependabot.yml` (duplicate PRs). Repos that deliberately use Dependabot with `"enabled": false` in `renovate.json` (hack, weather-app) pass.

## Intentional drift: `.consistency-ignore`

A repo can legitimately carry a richer/stricter version of a baseline file (e.g.
`health`'s detailed `SECURITY.md`/`.editorconfig` and its stricter `commitlint`,
or the pnpm repos' `pnpm exec` husky hook). To declare that as intentional, add a
top-level `.consistency-ignore` in the repo, one path per line:

```
.editorconfig
commitlint.config.mjs
```

Both `make drift` and the PR-time guard skip listed files; the dashboard shows
them as "blessed" rather than counting them as drift. Listing a file also
opts the repo *out* of it: `make sync-apply` won't re-create a listed file the
repo has deleted (e.g. `apple-photos-cleaner` drops the Lighthouse stub, since it's
a CLI with no site to audit).

## Bundle size reporting (opt-in)

`.github` also hosts `reusable-bundle-size.yml`, which comments on PRs with the
compressed-size diff for a Vite build (via `preactjs/compressed-size-action`,
report-only — no failing budget). Unlike the consistency guard and Gitleaks,
this is **not** auto-synced to every repo: build output layout (`dist/` path,
build script name) varies enough across the ~10 Vite repos that a blind
rollout risks a broken CI step somewhere unverified. It's live today on
`huggingface` and `jonah` (both confirmed working this session). Adopt it
elsewhere with the **Bundle Size** workflow template, adjusting `pattern`/
`build-script` to match that repo's actual output:

```yaml
jobs:
  bundle-size:
    uses: and3rn3t/.github/.github/workflows/reusable-bundle-size.yml@main
    with:
      build-script: build
      pattern: "dist/**/*.{js,css}"
      package-manager: npm   # or pnpm
```

## Cloudflare Pages deploy (opt-in)

`.github` hosts `reusable-cloudflare-pages-deploy.yml` — build + `wrangler pages
deploy`, with a production deploy on push to `main` and a preview deploy on
PRs (skipped for Dependabot/Renovate PRs). Live on `huggingface` and
`telescope`; adopt elsewhere with the **Cloudflare Pages Deploy** workflow
template. Repo-specific extras (a PR comment, a one-time `pages project
create` step) belong in a follow-up job (`needs: deploy`) in the caller, not
in the reusable workflow itself — see `telescope`'s `deploy.yml` for the
pattern. Like bundle-size reporting, this is **not** auto-synced via
`sync-configs.mjs`, since deploy setups vary too much to backfill blind.

## Stale issues/PRs and PR labeling

`stale.yml` (via `reusable-stale.yml`) is now a managed baseline file — synced
to every repo that didn't already have one. `weather-app` has its own richer,
hand-tuned version (different issue/PR thresholds, custom messages, a
`keep-open` exempt label) and was correctly left alone by `sync-apply`, which
only ever creates missing files.

PR auto-labeling (`guess`, `test-project`) is already about as lean as it gets
— a ~10-line `actions/labeler@v5` call reading a repo-local `.github/labeler.yml`.
There wasn't enough boilerplate there to justify a reusable-workflow wrapper;
the actual value (which paths map to which labels) is inherently repo-specific.
Copy `guess`'s `labeler.yml` workflow + `.github/labeler.yml` as a starting
point if you want this in another repo.

## PR-time consistency guard

The `.github` repo hosts `reusable-consistency-guard.yml`. It checks a repo's
baseline files against copies stored in `.github/baseline/` (public repo, so no
PAT needed) and fails or warns on drift, respecting `.consistency-ignore`. Adopt
it in a repo via the **Consistency** workflow template, or call it directly:

```yaml
jobs:
  consistency:
    uses: and3rn3t/.github/.github/workflows/reusable-consistency-guard.yml@main
    with:
      mode: warn   # start with warn, switch to fail once the repo is clean
```

When you change a canonical file in `ai-template-repo`, also update the matching
copy under `.github/baseline/` so the guard checks against the new standard.

## GitHub Actions secrets

Two scripts close the loop between "what a workflow needs" and "what's
actually configured on GitHub" — neither ever stores or prints a secret value.

- **`tools/audit-secrets.mjs`** (read-only) — greps every repo's
  `.github/workflows/*.yml` for `secrets.X` references, lists the Actions
  secrets actually configured via the GitHub API, and reports the gap.
  Auth: `$GH_TOKEN`/`$GITHUB_TOKEN`, or falls back to `gh auth token`.
- **`tools/sync-secrets.mjs`** (write) — define a shared secret once in a
  local, gitignored `.secrets.local.json` (start from
  `.secrets.local.example.json`) with the value and which repos should get
  it, then push to all of them via `gh secret set` in one pass instead of
  re-entering the same value in the GitHub UI per repo. Requires the GitHub
  CLI, authenticated. Refuses to run if `.secrets.local.json` isn't listed in
  `.gitignore`. Dry-run by default; `--apply` to actually push.

As of this tooling update, `make secrets-audit` found real gaps worth
knowing about: `remote`'s `release.yml` (tag-triggered) and `weather-app`'s
`android.yml`/`deploy-testflight.yml`/`deploy-playstore.yml` (path- and
manually-triggered) reference Apple/Android signing secrets that aren't
configured yet — those will fail the moment a real release or Android change
triggers them, not on every regular push. `health` (Fastlane match),
`net-traffic` (Codecov + Vite build vars), and `eslint-config` (`NPM_TOKEN`
for publishing) have smaller gaps. `.secrets.local.example.json` is
pre-filled with the `CODECOV_TOKEN`/`NPM_TOKEN` entries as a starting point.

## Postmortem: the `permissions: {}` CI outage (fixed)

`stale.yml`, `gitleaks.yml`, `consistency.yml`, and `actionlint.yml` were
originally synced out with a top-level `permissions: {}`, on the (wrong)
assumption that an empty caller permission block is safe when the actual job
runs inside a called reusable workflow. It isn't: GitHub Actions caps what a
`uses:`-called reusable workflow can request at whatever the **caller**
grants at the top level. Since `reusable-stale.yml` needs `issues: write` +
`pull-requests: write`, and the other three need `contents: read`, every one
of these runs failed with `conclusion: startup_failure` — before a single
job even started — across essentially the whole workspace. Only `codeql.yml`
was unaffected, because its caller already granted explicit permissions.

Fixed in `.github/workflow-templates/{stale,gitleaks,consistency,actionlint}.yml`
and propagated to all ~30 repos already carrying these files (this is a
correction to existing content, not a new-file sync, so it was a one-time
manual overwrite + commit + push rather than `sync-apply`, which only ever
creates missing files). Verified fixed via a live re-run (`flipper`'s
Gitleaks run flipped from `startup_failure` to `success` immediately after
the push). If you ever add another caller of a reusable workflow, give it
the permissions the *called* workflow's job actually needs — `permissions: {}`
is only safe if the reusable workflow requests nothing at all.

## Notes

- Zero dependencies — plain Node ESM. Requires Node (already present for the web repos).
- Xcode-only repos (`Printer`, `remote`, `weather-app`, `homekit-automator`) receive the
  universal files (`.editorconfig`, `SECURITY.md`) but no Node/Python tooling.
- After `make sync-apply` adds husky/lint-staged/commitlint to a Node repo, run
  `pnpm install` / `npm install` in that repo once so the hooks materialize.
