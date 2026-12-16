# Contributing

## Setup

The repository is a pnpm workspace run with [Vite+](https://viteplus.dev/) (`vp`): the generator
in `packages/void-creator`, and the projects it generates in `examples/*`.

| Tool | Version                                                          |
| ---- | ---------------------------------------------------------------- |
| Node | 22 or later. CI tests on 22; the release runs on 24 (see below). |
| pnpm | The `packageManager` of the root `package.json`, through `vp`.   |

```bash
vp install --frozen-lockfile
```

## Checks

These are the commands `.github/workflows/test.yml` runs on every pull request, in this order.
The examples import the built package, so the build comes first.

```bash
vp run build   # packages/void-creator/dist
vp run test    # the tests of packages/void-creator
vp run check   # oxfmt over the repository, then oxlint and the type check of the package
```

`vp run fix` writes what `check` can fix by itself.

An example is regenerated and type-checked by hand, after a build:

```bash
pnpm --filter petstore generate
pnpm --filter petstore typecheck
```

`examples/*/routes`, `src`, `db` and `docs` are generator output: change the generator and
regenerate, and commit what a change to the generator rewrites there.

### Docs and workflows

Markdown (`README.md`, `docs/`, this file) and the workflows in `.github/workflows` are formatted
by oxfmt, so `vp run check` fails on one that is not, and `vp run fix` formats it. Nothing checks
what a workflow does before it runs:

- pin every action to a commit, with its `@vX.Y.Z` tag in a comment, as the existing steps do;
- leave `permissions` as narrow as they are. `release.yml` holds the only write permissions, and
  npm Trusted Publishing matches its file name and its `release` environment;
- a change to `test.yml` runs on its own pull request. A change to `release.yml` first runs on
  `main`, so read it twice.

## Pull requests

A pull request is squash-merged with its title as the commit message, and `pr-title.yml` checks
that the title is a Conventional Commit: `fix(routes): summary`, without a period at the end.

### Changesets

Add a changeset with `pnpm changeset` when the pull request changes what the users of
`void-creator` get: the generated code, the CLI, the config, the Vite plugin, or the
`dependencies` of `packages/void-creator/package.json`. Tests, docs, examples, workflows and
`devDependencies` need none. [.changeset/README.md](.changeset/README.md) says what happens to a
changeset once it is on `main`.

## Dependency updates

[Renovate](https://docs.renovatebot.com/) opens the update pull requests, from `renovate.json`:
the root, `packages/void-creator`, `examples/*` and the actions of the workflows, on Saturdays
(Asia/Tokyo), once a release is 7 days old.

- Merged by itself once the checks pass: pins, lock file maintenance, and minor and patch updates
  of packages at 1.0 or later.
- Left to a maintainer: majors, packages below 1.0, action digests, and the groups `effect`,
  `better-auth`, `void` and `hekireki`. The `description` of each rule in `renovate.json` says
  what to look at before merging it.
- The `dependencies` of the published package keep their range while it still holds, and only the
  lock file moves. An update that does change `packages/void-creator/package.json` needs a
  changeset.

## Releases

`.github/workflows/release.yml` releases from `main`, and nobody publishes from a working copy.
It runs on Node 24 where the tests run on 22: Node 24 ships the npm that publishes through
Trusted Publishing. It builds, tests and checks again before publishing, as the `chore: bump
version` pull request it opens does not start the Test workflow.
