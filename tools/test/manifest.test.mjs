import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MANIFEST, PYTPL, TPL, evaluate, detectTypes, typeLabel, ignoredFor, sameContent, isLinkedWorktree } from '../lib/manifest.mjs';
import { fixtureRepo, cleanupFixtures } from './fixtures/repo.mjs';

after(cleanupFixtures);

// Template sources live in ai-template-repo (a sibling checkout locally; the
// tools CI checks it out next to tools/ for the same layout).
const CODEQL = readFileSync(join(PYTPL, 'codeql.yml'), 'utf8');
const PRECOMMIT = readFileSync(join(PYTPL, '.pre-commit-config.yaml'), 'utf8');
const CODEOWNERS = readFileSync(join(TPL, '.github', 'CODEOWNERS'), 'utf8');
const statusOf = (ev, dest) => ev.items.find(i => i.item.dest === dest)?.status;

test('detectTypes / typeLabel', () => {
  assert.deepEqual([...detectTypes(fixtureRepo({ 'pyproject.toml': '' }).path)], ['python']);
  const node = fixtureRepo({ 'package.json': '{}', 'pnpm-lock.yaml': '' });
  assert.equal(typeLabel(node.path), 'node·pnpm');
  assert.equal(typeLabel(fixtureRepo({ 'App/App.xcodeproj/project.pbxproj': '' }).path), 'xcode');
  assert.equal(typeLabel(fixtureRepo({ 'Cargo.toml': '' }).path), 'other');
});

test('ignoredFor skips comments and blank lines', () => {
  const r = fixtureRepo({ '.consistency-ignore': '# why\n\nLICENSE\n  presentation:screenshot  \n' });
  assert.deepEqual([...ignoredFor(r.path)], ['LICENSE', 'presentation:screenshot']);
});

test('evaluate: ok / missing / vary', () => {
  const r = fixtureRepo({
    'pyproject.toml': '',
    '.github/workflows/codeql.yml': CODEQL,  // identical → ok
    'renovate.json': '{"extends": []}',      // differs, drift:false → vary
  });                                        // no CODEOWNERS → missing
  const ev = evaluate(r.name);
  assert.equal(statusOf(ev, '.github/workflows/codeql.yml'), 'ok');
  assert.equal(statusOf(ev, 'renovate.json'), 'vary');
  assert.equal(statusOf(ev, '.github/CODEOWNERS'), 'missing');
  assert.ok(ev.missing.includes('.github/CODEOWNERS'));
  // python repos get the python codeql/renovate sources, not the node ones
  assert.equal(ev.items.find(i => i.item.dest === 'renovate.json').item.src, join(PYTPL, 'renovate.json'));
  assert.ok(!ev.items.some(i => i.item.types.includes('node') && !i.item.types.includes('all')));
});

test('evaluate: drift vs blessed via .consistency-ignore', () => {
  const drifted = fixtureRepo({ 'pyproject.toml': '', '.pre-commit-config.yaml': PRECOMMIT + '# local tweak\n' });
  assert.equal(statusOf(evaluate(drifted.name), '.pre-commit-config.yaml'), 'drift');
  assert.ok(evaluate(drifted.name).drift.includes('.pre-commit-config.yaml'));

  const blessed = fixtureRepo({
    'pyproject.toml': '',
    '.pre-commit-config.yaml': PRECOMMIT + '# local tweak\n',
    'renovate.json': '{}',
    '.consistency-ignore': '.pre-commit-config.yaml\n.github/CODEOWNERS\nrenovate.json\n',
  });
  const ev = evaluate(blessed.name);
  assert.equal(statusOf(ev, '.pre-commit-config.yaml'), 'blessed'); // differs + ignored
  assert.equal(statusOf(ev, '.github/CODEOWNERS'), 'blessed');           // absent + ignored
  assert.equal(statusOf(ev, 'renovate.json'), 'blessed');                // vary + ignored
  assert.ok(!ev.missing.includes('.github/CODEOWNERS'));
  assert.deepEqual(ev.drift, []);
});

test('evaluate: identical CODEOWNERS is ok; absent template source is miss-src', () => {
  const r = fixtureRepo({ '.github/CODEOWNERS': CODEOWNERS, 'pyproject.toml': '' });
  const ev = evaluate(r.name);
  assert.equal(statusOf(ev, '.github/CODEOWNERS'), 'ok');
  for (const { item, status } of ev.items) if (!existsSync(item.src)) assert.equal(status, 'miss-src', item.dest);
  const applicable = MANIFEST.filter(m => m.types.includes('all') || m.types.includes('python'));
  assert.equal(ev.items.length, applicable.length);
});

test('sameContent treats a Renovate SHA pin as its @v1 tag', () => {
  const sha = 'a'.repeat(40);
  const tagged = 'uses: and3rn3t/.github/.github/workflows/x.yml@v1\n';
  assert.ok(sameContent(`uses: and3rn3t/.github/.github/workflows/x.yml@${sha} # v1\n`, tagged));
  assert.ok(!sameContent(`uses: and3rn3t/.github/.github/workflows/x.yml@${sha} # v2\n`, tagged));
  assert.ok(!sameContent(tagged + 'extra\n', tagged));
});

test('isLinkedWorktree: a .git file marks a linked worktree, a .git folder does not', () => {
  assert.equal(isLinkedWorktree(fixtureRepo({ '.git': 'gitdir: /elsewhere/.git/worktrees/x\n' }).path), true);
  assert.equal(isLinkedWorktree(fixtureRepo({ '.git/HEAD': 'ref: refs/heads/main\n' }).path), false);
  assert.equal(isLinkedWorktree(fixtureRepo({ 'package.json': '{}' }).path), false);
});
