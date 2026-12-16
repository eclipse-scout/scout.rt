/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import files from '../../util/files.ts';
import {type Dependencies, type PackageJson} from '../../util/PackageJson.ts';
import {type PnpmDependencyMap, type PnpmListOutput, type PnpmProject} from '../../util/pnpm.ts';

/**
 * Name of the lockfile pnpm writes into the virtual store (e.g. `node_modules/.pnpm/lock.yaml`), also with `--no-lockfile`.
 */
export const VIRTUAL_STORE_LOCKFILE_NAME = 'lock.yaml';

/**
 * Dependency fields of a {@link PnpmProject} that are visited.
 */
export const PROJECT_DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'] as const satisfies readonly (keyof PnpmProject)[];

/**
 * Peer dependencies of an installed package as listed in the `packages` section of a pnpm lockfile.
 */
export type LockfilePackagePeers = Pick<PackageJson, 'peerDependencies' | 'peerDependenciesMeta'>;

/**
 * Dependencies declared in a `package.json`.
 */
export type DeclaredDependencies = {
  /**
   * Declared version specifier by dependency alias of all dependencies, devDependencies, optionalDependencies and peerDependencies.
   */
  specifiers: Dependencies;
  /**
   * Aliases declared in the peerDependencies or peerDependenciesMeta (optional peer dependency) only, i.e. not in the dependencies or optionalDependencies.
   */
  peerOnly: Set<string>;
};

/**
 * Dependency graph of all projects of a pnpm workspace based on the output of `pnpm list --recursive --json`.
 * Provides the resolved dependencies of every installed package and the dependencies declared in its `package.json`. Both are computed once and may be shared.
 */
export class PnpmDependencyGraph {

  /**
   * Output of `pnpm list --recursive --json`.
   */
  projects: PnpmListOutput;

  protected _dependenciesByPath = new Map<string /* package directory */, PnpmDependencyMap>();
  protected _versionsByName = new Map<string /* package name */, Set<string>>();
  protected _projectsByRealPath: Promise<Map<string /* real path of the project directory */, PnpmProject>>;
  protected _declaredDependenciesByDir = new Map<string /* package directory */, Promise<DeclaredDependencies>>();
  protected _realPathsByPath = new Map<string /* path as listed by pnpm */, Promise<string>>();
  protected _lockfilePackagesByVirtualStoreDir = new Map<string /* virtual store directory */, Promise<Map<string /* name@version */, LockfilePackagePeers>>>();

  constructor(projects: PnpmListOutput) {
    this.projects = projects;
    this._index(projects);
  }

  /**
   * @returns `true` if the given directory is a project of the workspace and not an installed package. The directories are compared by their real path (see {@link getRealPath}).
   */
  async isProject(packageDirectory: string): Promise<boolean> {
    return !!await this._getProject(packageDirectory);
  }

  /**
   * @returns the resolved dependencies and optionalDependencies (without devDependencies) of the project in the given directory. The directories are compared by
   *   their real path (see {@link getRealPath}).
   */
  async getProjectRuntimeDependencies(projectDirectory: string): Promise<PnpmDependencyMap> {
    const project = await this._getProject(projectDirectory);
    return {...project?.dependencies, ...project?.optionalDependencies};
  }

  protected async _getProject(directory: string): Promise<PnpmProject> {
    this._projectsByRealPath ??= Promise.all(this.projects.map(async project => [await this.getRealPath(project.path), project] as const))
      .then(entries => new Map(entries));
    return (await this._projectsByRealPath).get(await this.getRealPath(directory));
  }

  /**
   * @returns the resolved dependencies of the installed package in the given directory.
   */
  getDependencies(packageDirectory: string): PnpmDependencyMap {
    return this._dependenciesByPath.get(packageDirectory);
  }

  /**
   * @returns the versions of all projects and installed packages by package name (not alias). Links are not included.
   */
  getVersionsByName(): ReadonlyMap<string, ReadonlySet<string>> {
    return this._versionsByName;
  }

  /**
   * Gets the real path (see {@link files.realPath}) of the given path listed by pnpm. pnpm lists the projects below the workspace root as declared in the
   * `pnpm-workspace.yaml`: symbolic links and junctions are not resolved and the casing may differ from the file system. The result is cached per path.
   */
  getRealPath(listedPath: string): Promise<string> {
    return getOrCreate(this._realPathsByPath, listedPath, () => files.realPath(listedPath));
  }

  /**
   * Gets the dependencies declared in the `package.json` in the given directory (see {@link _readDeclaredDependencies}). The result is cached per directory.
   */
  getDeclaredDependencies(packageJsonDirectory: string): Promise<DeclaredDependencies> {
    return getOrCreate(this._declaredDependenciesByDir, packageJsonDirectory, () => this._readDeclaredDependencies(packageJsonDirectory));
  }

  /**
   * Collects the dependencies of every package in the given projects by the absolute path of the package in {@link _dependenciesByPath}, and the versions of all
   * projects and packages in {@link _versionsByName}.
   * `pnpm list` lists the dependencies of a package only once and marks all other occurrences as deduped. This index resolves the dependencies of deduped packages.
   */
  protected _index(projects: PnpmListOutput) {
    const index = (dependencies: PnpmDependencyMap) => {
      for (const dependency of Object.values(dependencies ?? {})) {
        addVersion(this._versionsByName, dependency.from, dependency.version);
        if (dependency.dependencies) {
          if (!this._dependenciesByPath.has(dependency.path)) {
            this._dependenciesByPath.set(dependency.path, dependency.dependencies);
          }
          index(dependency.dependencies);
        }
      }
    };
    for (const project of projects) {
      addVersion(this._versionsByName, project.name, project.version);
      for (const field of PROJECT_DEPENDENCY_FIELDS) {
        index(project[field]);
      }
    }
  }

  /**
   * Reads the dependencies declared in the `package.json` in the given directory.
   * The peer dependencies of an installed package are completed from the lockfile of its virtual store (see {@link _getLockfilePackagePeers}), as pnpm may add
   * peer dependencies not declared in the `package.json` (packageExtensions and its built-in compatibility database, e.g. the optional peer dependency
   * `supports-color` of `debug@<4.2.0`).
   * @returns the declared dependencies or `null` if there is no `package.json`.
   */
  protected async _readDeclaredDependencies(packageJsonDirectory: string): Promise<DeclaredDependencies> {
    let packageJson: PackageJson;
    try {
      packageJson = JSON.parse(await readFile(path.join(packageJsonDirectory, 'package.json'), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
    const lockfilePeers = await this._getLockfilePackagePeers(packageJsonDirectory, packageJson);
    const peerDependencies = {...lockfilePeers?.peerDependencies, ...packageJson.peerDependencies};
    const peerDependenciesMeta = {...lockfilePeers?.peerDependenciesMeta, ...packageJson.peerDependenciesMeta};
    const peerOnly = new Set([...Object.keys(peerDependencies), ...Object.keys(peerDependenciesMeta)]
      .filter(alias => !packageJson.dependencies?.[alias] && !packageJson.optionalDependencies?.[alias]));
    return {
      // same priority as pnpm (peerDependencies < devDependencies < dependencies < optionalDependencies)
      specifiers: {
        ...peerDependencies,
        ...packageJson.devDependencies,
        ...packageJson.dependencies,
        ...packageJson.optionalDependencies
      },
      peerOnly
    };
  }

  /**
   * An installed package is located at `<virtualStoreDir>/<depPath>/node_modules/<name>`. pnpm writes the resolved manifests of all packages of the virtual
   * store into `<virtualStoreDir>/lock.yaml`.
   * @returns the peer dependencies of the given package from the lockfile of its virtual store or `null` if the given directory is not a package in a virtual
   *   store with a lockfile (e.g. a project) or the lockfile does not contain the package.
   */
  protected async _getLockfilePackagePeers(packageJsonDirectory: string, packageJson: PackageJson): Promise<LockfilePackagePeers> {
    if (!packageJson.name || !packageJson.version) {
      return null;
    }
    const nodeModulesDir = path.resolve(packageJsonDirectory, ...packageJson.name.split('/').map(() => '..'));
    if (path.basename(nodeModulesDir) !== 'node_modules' || path.join(nodeModulesDir, packageJson.name) !== path.resolve(packageJsonDirectory)) {
      return null;
    }
    const virtualStoreDir = path.dirname(path.dirname(nodeModulesDir));
    const lockfilePackages = getOrCreate(this._lockfilePackagesByVirtualStoreDir, virtualStoreDir,
      () => this._readLockfilePackages(path.join(virtualStoreDir, VIRTUAL_STORE_LOCKFILE_NAME)));
    return (await lockfilePackages).get(`${packageJson.name}@${packageJson.version}`) ?? null;
  }

  /**
   * Reads the peer dependencies of the `packages` section of the given lockfile.
   * @returns the peer dependencies by package key (`name@version`), empty if the lockfile does not exist.
   */
  protected async _readLockfilePackages(lockfile: string): Promise<Map<string, LockfilePackagePeers>> {
    let content: string;
    try {
      content = await readFile(lockfile, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        return new Map();
      }
      throw error;
    }
    const packages: Record<string, LockfilePackagePeers> = YAML.parse(content)?.packages ?? {};
    return new Map(Object.entries(packages)
      .filter(([, pkg]) => pkg?.peerDependencies || pkg?.peerDependenciesMeta)
      .map(([key, pkg]) => [key, {peerDependencies: pkg.peerDependencies, peerDependenciesMeta: pkg.peerDependenciesMeta}]));
  }
}

/**
 * Adds the given version of the package with the given name to the given versions by name. A missing name or version and a link (`link:...`) are ignored.
 */
export function addVersion(versionsByName: Map<string, Set<string>>, name: string, version: string) {
  if (!name || !version || version.startsWith('link:')) {
    return;
  }
  getOrCreate(versionsByName, name, () => new Set()).add(version);
}

/**
 * @returns the value of the given key, created by the given factory and added to the given map if missing.
 */
export function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}
