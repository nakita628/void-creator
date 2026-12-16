# Changesets

A pull request that changes what `void-creator` users get adds a changeset: run `pnpm changeset`, pick
the bump (`patch`, `minor` or `major`) and write a one-line summary. The summary becomes the entry
in `packages/void-creator/CHANGELOG.md`.

Once changesets reach `main`, `.github/workflows/release.yml` opens a `chore: bump version` pull
request that applies them, merges it, and publishes the new version to npm. Nobody has to approve
or merge the bump pull request.
