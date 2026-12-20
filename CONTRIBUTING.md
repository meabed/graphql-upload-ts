# Contributing

Pull requests are welcome. Please include tests with behavior changes whenever possible.

## Development Setup

### Requirements

- Bun >= 1.3 (the repo pins `bun@1.5.0` in `packageManager`)
- Node.js >= 22 (the release workflow runs on Node 26, which semantic-release 26 requires)

### Install Dependencies

```bash
bun install
```

## Local Checks

CI (`.github/workflows/validate.yml`) runs these on Node 22, 24 and 26 with the locked graphql 17, and once more
on Node 22 with graphql 16 installed over the lockfile:

```bash
bun run lint        # Biome
bun run typecheck   # tsc for src and tests
bun run test        # bun test
bun run build       # rollup (CJS + ESM) and tsc declarations into dist/
bun run test:dist   # type-checks and runs scripts/dist-consumer against dist/ as ESM and CJS
```

To try graphql 16 locally without changing `package.json` or `bun.lock`: `bun add --dev --no-save graphql@^16`, run
the checks, then `bun install` to go back to the locked version.

`bun run lint:fix` applies Biome fixes, `bun run format` formats, and `bun run test:coverage` reports coverage.

## Examples

`examples/apollo`, `examples/express` and `examples/bunway` have their own package manifests and install
`graphql-upload-ts` from the repo root (run `bun run build` first). Each example's `readme.md` has its commands.

## Branching

- Open pull requests against `develop`.
- Avoid opening pull requests directly against `master`.
- Use a descriptive branch name such as `feature/file-upload-validation` or `42-fix-bun-tests`.

## Commits and Releases

Releases are cut by [semantic-release](https://semantic-release.gitbook.io/) in `.github/workflows/release.yml`
from the commit messages, using the rules in `.releaserc.json`:

- `feat` releases a minor; `fix`, `perf`, `refactor` and `revert` release a patch; a breaking change releases a major.
- `docs`, `style`, `test`, `build`, `ci` and `chore` release nothing.

Write commit messages in that format (`fix(process-request): …`), and pick the type by what a user of the package
sees: tooling and dependency updates are `chore`, `build` or `ci`.

- A push to `develop` publishes a prerelease to the `beta` dist-tag.
- A push to `master` publishes to the `latest` dist-tag.
- semantic-release tags the commit, publishes to npm with provenance and creates the GitHub release.
- `bun run release:local <version>` publishes from a local machine when CI is unavailable (see
  `scripts/release-local.mjs`).
