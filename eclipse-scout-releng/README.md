<p style="text-align: center;">
  <a href="https://eclipse.dev/scout/" target="_blank" rel="noopener noreferrer"><img src="https://eclipsescout.github.io/assets/img/eclipse-scout-logo.svg"></a>
</p>

<p style="text-align: center;">
  <a href="https://ci.eclipse.org/scout/job/scout-integration-27.1-RT-nightly_pipeline/" target="_blank" rel="noopener noreferrer"><img alt="Jenkins" src="https://img.shields.io/jenkins/build?jobUrl=https%3A%2F%2Fci.eclipse.org%2Fscout%2Fjob%2Fscout-integration-27.1-RT-nightly_pipeline%2F"></a>
  <a href="https://ci.eclipse.org/scout/job/scout-integration-27.1-RT-nightly_pipeline/" target="_blank" rel="noopener noreferrer"><img alt="Jenkins tests" src="https://img.shields.io/jenkins/tests?jobUrl=https%3A%2F%2Fci.eclipse.org%2Fscout%2Fjob%2Fscout-integration-27.1-RT-nightly_pipeline%2F"></a>
  <a href="https://www.npmjs.com/package/@eclipse-scout/releng" target="_blank" rel="noopener noreferrer"><img alt="npm" src="https://img.shields.io/npm/dm/@eclipse-scout/releng"></a>
  <a href="https://www.eclipse.org/legal/epl-2.0/" target="_blank" rel="noopener noreferrer"><img alt="NPM" src="https://img.shields.io/npm/l/@eclipse-scout/releng"></a>
  <a href="https://www.npmjs.com/package/@eclipse-scout/releng" target="_blank" rel="noopener noreferrer"><img alt="npm (scoped)" src="https://img.shields.io/npm/v/@eclipse-scout/releng"></a>
  <a href="https://www.npmjs.com/package/@eclipse-scout/releng" target="_blank" rel="noopener noreferrer"><img alt="node" src="https://img.shields.io/node/v/@eclipse-scout/releng"></a>
  <a href="https://eclipse.dev/scout/" target="_blank" rel="noopener noreferrer"><img alt="Website" src="https://img.shields.io/website?url=https%3A%2F%2Feclipse.dev%2Fscout%2F"></a>
</p>

# Eclipse Scout - Releng

Contains release engineering scripts for the [Eclipse Scout](https://www.npmjs.com/package/@eclipse-scout/core) framework.

## Usage

```
pnpx @eclipse-scout/releng <command> [options]
```

There is no `--help` option; this section is the reference for all commands and options.

### Option syntax

- Values may be given as `--name value` or `--name=value`.
- Option names are case-sensitive and only accepted in camelCase (e.g. `--workspaceRoot`, not `--workspace-root`).
- Boolean options may be given as `--name`, `--name=true`, `--name=false` or `--name false`.
- Option names containing dots create nested values, e.g. `--mapping.0.regex @eclipse-scout --mapping.0.version 26.2.0`.
- Options not listed for a command fail the command (e.g. `--dryRun` instead of `--dryrun`).
- Number options fail if the value is not a number.

### Commands

#### `version:snapshot`

Changes the version of all modules of the pnpm workspace to a snapshot version with timestamp.

| Option            | Type    | Default | Description                                                                                  |
|-------------------|---------|---------|----------------------------------------------------------------------------------------------|
| `--workspaceRoot` | string  |         | Path to the pnpm workspace root directory. Determined from the current directory if not set. |
| `--dryrun`        | boolean | `false` | Prints the changed `package.json` files instead of writing them.                             |
| `--verbose`       | boolean | `false` | More logging.                                                                                |

#### `version:snapshot:dependencies`

Currently, does nothing, as no update is necessary for snapshot dependencies which are not part of the pnpm workspace. Supports `--workspaceRoot` and `--dryrun` (see `version:snapshot`).

#### `version:release`

Replaces the snapshot versions of the modules of the pnpm workspace with the given version and updates the dependencies to these modules accordingly.

| Option            | Type    | Default | Description                                                                                                         |
|-------------------|---------|---------|---------------------------------------------------------------------------------------------------------------------|
| `--newVersion`    | string  |         | New version of the modules. Required unless `--useRegexMap` and `--mapping` are given.                              |
| `--useRegexMap`   | boolean | `false` | Use the `--mapping` to determine the version of each module (for workspaces whose modules have different versions). |
| `--mapping`       |         |         | See `version:release:dependencies`.                                                                                 |
| `--workspaceRoot` | string  |         | See `version:snapshot`.                                                                                             |
| `--dryrun`        | boolean | `false` | See `version:snapshot`.                                                                                             |
| `--verbose`       | boolean | `false` | More logging.                                                                                                       |

#### `version:release:dependencies`

Updates snapshot dependencies that are not part of the pnpm workspace to the release versions of the given mapping.

| Option                                         | Type    | Default | Description                                                                                    |
|------------------------------------------------|---------|---------|------------------------------------------------------------------------------------------------|
| `--mapping.<n>.regex`, `--mapping.<n>.version` | string  |         | One or more mappings. A dependency whose name starts with a match of `regex` gets the version. |
| `--workspaceRoot`                              | string  |         | See `version:snapshot`.                                                                        |
| `--dryrun`                                     | boolean | `false` | See `version:snapshot`.                                                                        |
| `--verbose`                                    | boolean | `false` | More logging.                                                                                  |

The value of `--mapping.<n>.regex` is a [regular expression](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions) matched
at the start of the module name (`^<regex>`), not a literal prefix:

- Special characters must be escaped to be matched literally, e.g. `@scope/a\.b` (otherwise `.` matches any character, so `@scope/a.b` also matches `@scope/aXb`).
- The match does not need to cover the whole name: `@eclipse-scout` matches `@eclipse-scout/core` and `@eclipse-scout-other/core`. Use `@eclipse-scout/` to
  match the scope only, or end the regex with `$` to match the whole name.
- The mappings are tested in the order of their number, the first matching one wins.
- An invalid regular expression fails the command.

Example:

```
releng-scripts version:release:dependencies --mapping.0.regex @your-dep --mapping.0.version 1.2.3 --mapping.1.regex @your-dep2 --mapping.1.version 4.5.6
```

#### `cleanup:snapshots`

Deletes old snapshot modules from an Artifactory repository. Authentication uses `--apikey` (recommended) or, if not set, `--user` and `--pwd`.
Credentials not given as arguments are read from the environment variables `ARTIFACTORY_APIKEY`, `ARTIFACTORY_USER` and `ARTIFACTORY_PWD`. Prefer them in CI:
command line arguments are visible in the process list and in logs printing the command.

| Option       | Type    | Default | Description                                              |
|--------------|---------|---------|----------------------------------------------------------|
| `--url`      | string  |         | URL of the Artifactory (with or without trailing slash). |
| `--reponame` | string  |         | Name of the repository.                                  |
| `--keep`     | number  | `5`     | Number of snapshots to keep per module and version.      |
| `--apikey`   | string  |         | API key (default: env `ARTIFACTORY_APIKEY`).             |
| `--user`     | string  |         | Username (default: env `ARTIFACTORY_USER`).              |
| `--pwd`      | string  |         | Password (default: env `ARTIFACTORY_PWD`).               |
| `--dryrun`   | boolean | `false` | Logs the snapshots to delete without deleting them.      |
| `--verbose`  | boolean | `false` | Logs the search result.                                  |

#### `install`

Installs all dependencies using pnpm and updates the Scout overrides if required.

| Option                  | Type   | Default    | Description                                               |
|-------------------------|--------|------------|-----------------------------------------------------------|
| `--updateMode`          | string | `required` | Which dependencies are updated (see below).               |
| `--convergenceLogLevel` | string | `own`      | Which non-convergent dependencies are logged (see below). |

Values of `--updateMode`:

- `required`: snapshots and packages that do not fulfil the specifier in the `package.json`. All other packages keep their version.
- `all`: all packages for which a newer version exists.
- `snapshots`: snapshots only. The Scout overrides are not updated.

Values of `--convergenceLogLevel`:

- `all`: all packages with non-unique versions.
- `single-external`: as `own`, and packages for which a single dependency from outside the pnpm workspace exists. May be used to eliminate duplicate dependencies by adapting the workspace to the external one.
- `own`: only mixed versions within the pnpm workspace. These may be misconfigured packages.
- `none`: logging disabled.

## Scout overrides

The `install` command pins the versions of all transitive dependencies of the pnpm workspace using
[overrides](https://pnpm.io/settings#overrides). Snapshot dependencies and dependencies already declared with a fix version are not pinned.

The generated overrides are written into the `overrides` of each `pnpm-workspace.yaml`, between two marker comments:

```yaml
overrides:
  # manual overrides, not touched by the generator
  foo: 1.2.3
  # >>> generated by @eclipse-scout/releng, do not edit until the end marker
  lodash@4.17.21: 4.17.21
  parent>lodash@4.17.20: 4.17.20
  parent>my-alias: npm:other@1.0.0
  # <<< end of generated overrides
```

Each generated override has the pinned version as version selector of the dependency (`lodash@4.17.21`). pnpm applies such an override only to dependencies
whose declared range includes this version. So the override pins the version wherever it is compatible, but does not force it on a package requiring another
version:

- A dependency whose range was changed in a `package.json` and no longer includes the pinned version is resolved anew.
- A package updated to a new version (e.g. a snapshot) with other ranges for its own dependencies gets dependencies matching these ranges.

The next generation pins the newly resolved versions. Overrides of npm aliases (`npm:<name>@<version>`) have no version selector, as pnpm does not match a
version selector with a dependency declared as npm alias.

A dependency used as peer dependency by an installed package gets overrides with parent only (e.g. `espree@7.3.1>acorn@7.4.1`), also if it is installed in a
single version. pnpm also applies an override without parent to the peer ranges of the packages using it: it would replace the peer range with the pinned version
and cause unmet peer dependencies wherever another version is provided.
Optional peer dependencies declared in the `peerDependenciesMeta` only count as peer dependencies too. The dependencies of a peer dependency get overrides only
if they are reached through a package providing it: if pnpm takes a peer dependency from another project or installs it itself, its dependencies would not be
installed when the workspace of a nested `pnpm-workspace.yaml` is installed on its own.
If the overrides used by the `install` contained an override of a peer dependency that is removed (e.g. a global override migrated from the former format, or
generated before a newly added package declared the dependency as peer), this override may have influenced the resolution of the peer dependency. Then the scout
install runs `pnpm update` and the update of the overrides once more, so that the result does not change on the next install.

- Only the entries between the markers are replaced. Overrides outside the markers (e.g. written manually or by `pnpm audit --fix`) are not changed.
- The markers are added at the end of the `overrides` if they are missing. Do not remove only one of them: the generator fails if a marker is missing or duplicated.
- With `--updateMode=all`, the generated overrides are temporarily turned into comment lines between the markers.
- A `pnpm-workspace.yaml` using the former format (a `scout.overrides` block merged into the `overrides` using `<<: *scout-overrides`) is migrated automatically:
  the `scout` block and the merge key are removed and the generated overrides are written between the markers at the position of the merge key. The overridden
  version is added as version selector (`lodash: 4.17.21` becomes `lodash@4.17.21: 4.17.21`), so that pnpm no longer forces it on dependencies whose range does
  not include it. With `--updateMode=required`, the scout install migrates the `pnpm-workspace.yaml` before running `pnpm update`.

### Manual overrides

Overrides outside the markers are not touched by the generator. No override is generated for the same parent and dependency as a manual override, regardless of
the versions in the selectors: e.g. the manual override `lodash: 4.17.20` prevents the generated `lodash@4.17.21`, and `app>lodash: 4.17.20` prevents
`app@1.0.0>lodash@4.17.21`.

pnpm does not distinguish manual from generated overrides, but applies the most specific override to a dependency:

1. Overrides with a parent (`<parent>><dependency>`) take precedence over overrides without (`<dependency>`), regardless of their position.
2. Among overrides with a matching parent (or among the ones without parent), the one with the narrowest version selector of the dependency wins
   (`<dependency>@1.2.3` over `<dependency>`). A version of the parent does not count: of `<parent>@1.0.0><dependency>` and `<parent>><dependency>` the first
   one in the file wins.

As a consequence, a manual override without parent (e.g. `lodash: 4.17.20`) does not replace the generated overrides with a parent
(e.g. `parent>lodash@4.17.21`). To pin a dependency for a single package, write a manual override with this package as parent.

## Deploy

1. Update version in `package.json`: set to a unique new version without `-snapshot` suffix.
2. Run tests using npm script `npm run test`.
3. Build using npm script `npm run build`.
4. Deploy to a local registry to test the new package: `npm publish --registry http://127.0.0.1:4873/`.
5. If all is fine: Deploy to real registry: `npm publish` (requires corresponding access token in your `.npmrc`).
