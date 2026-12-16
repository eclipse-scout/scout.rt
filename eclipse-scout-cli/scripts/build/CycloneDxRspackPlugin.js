/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * AI Disclosure: This file was partially AI-generated.
 * The AI-generated portions are made available under CC0-1.0
 * and not subject to the project's licence.
 *
 * SPDX-License-Identifier: EPL-2.0 and CC0-1.0
 */

const fs = require('node:fs');
const path = require('node:path');
const {Builders, Factories: PackageJsonFactories, Utils: PackageJsonUtils} = require('@cyclonedx/cyclonedx-library/Contrib/FromNodePackageJson');
const {Factories: LicenseFactories, Utils: LicenseUtils} = require('@cyclonedx/cyclonedx-library/Contrib/License');
const {ComponentType, LicenseAcknowledgement, LifecyclePhase} = require('@cyclonedx/cyclonedx-library/Enums');
const Models = require('@cyclonedx/cyclonedx-library/Models');
const Serialize = require('@cyclonedx/cyclonedx-library/Serialize');
const {SpecVersionDict, Version} = require('@cyclonedx/cyclonedx-library/Spec');
const normalizePackageData = require('normalize-package-data');
const {PackageURL, PurlQualifierNames} = require('packageurl-js');
const spdxExpressionParse = require('spdx-expression-parse');

const pluginName = 'CycloneDxRspackPlugin';
const PACKAGE_JSON = 'package.json';
const NODE_MODULES = 'node_modules';

/**
 * Creates a CycloneDX Software Bill of Materials (SBOM) in JSON format (bom.json) of the packages bundled by rspack.
 * The result corresponds to the one of the CycloneDX webpack plugin (https://github.com/CycloneDX/cyclonedx-webpack-plugin) with the options reproducibleResults and collectEvidence.
 *
 * Each package containing a bundled module is a component. The dependencies between the components are derived from the module graph.
 * The package of the module built (the package.json in the compiler context) is the root component (metadata.component).
 * The license files of the packages are added as evidence. Credentials are removed from the URLs of the packages.
 * The SBOM is reproducible: it has no serial number and no timestamp, and its lists are sorted.
 *
 * With the option externalDependencies (e.g. for libraries), the packages of the external modules (provided at runtime by the application) are components as well,
 * including their runtime dependencies (dependencies, optionalDependencies and peerDependencies of their package.json, recursively).
 * Their version is the one installed for the module built.
 */
module.exports = class CycloneDxRspackPlugin {

  /**
   * @param {object} [options]
   * @param {string} [options.specVersion] CycloneDX spec version. Default is '1.6'.
   * @param {string} [options.outputLocation] the folder of bom.json: absolute or relative to the output path. Default is './cyclonedx'.
   * @param {string} [options.rootComponentType] the component type of the root component. Default is 'application'.
   * @param {boolean} [options.externalDependencies] true to add the packages of the external modules and their runtime dependencies. Default is false.
   */
  constructor(options = {}) {
    this.options = {
      specVersion: Version.v1dot6,
      outputLocation: './cyclonedx',
      rootComponentType: ComponentType.Application,
      externalDependencies: false,
      ...options
    };
  }

  apply(compiler) {
    compiler.hooks.thisCompilation.tap(pluginName, compilation => this._applyToCompilation(compiler, compilation));
  }

  _applyToCompilation(compiler, compilation) {
    this._packagesByDir = new Map();
    const logger = compilation.getLogger(pluginName);
    const spec = SpecVersionDict[this.options.specVersion];
    if (!spec) {
      logger.warn(`⚠️ Skip CycloneDX SBOM generation due to unknown specVersion: ${this.options.specVersion}. Expected one of: ${Object.keys(SpecVersionDict)}`);
      return;
    }
    const componentBuilder = new Builders.ComponentBuilder(new PackageJsonFactories.ExternalReferenceFactory(), new LicenseFactories.LicenseFactory(spdxExpressionParse));
    let bom = null;

    compilation.hooks.finishModules.tap(pluginName, modules => {
      bom = this._createBom(compiler, compilation, [...modules], componentBuilder, logger);
    });

    compilation.hooks.processAssets.tap({name: pluginName, stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL}, () => {
      const serialized = new Serialize.JsonSerializer(new Serialize.JSON.Normalize.Factory(spec)).serialize(bom, {sortLists: true, space: 2});
      // absolute locations (e.g. outside the output path) are emitted relative to the output path
      const assetName = path.relative(compiler.outputPath, path.resolve(compiler.outputPath, this.options.outputLocation, 'bom.json')).replaceAll(path.sep, '/');
      compilation.emitAsset(assetName, new compiler.webpack.sources.RawSource(serialized));
    });
  }

  /**
   * @returns {Models.Bom}
   */
  _createBom(compiler, compilation, modules, componentBuilder, logger) {
    const bom = new Models.Bom();
    bom.metadata.lifecycles.add(LifecyclePhase.Build);
    // modules are resolved to their real paths
    const rootPackage = this._getPackage(fs.realpathSync(compiler.context));
    const components = this._createComponents(compiler, compilation, modules, rootPackage, componentBuilder, logger);

    const rootComponent = rootPackage ? components.get(rootPackage.path) : undefined;
    if (rootComponent) {
      rootComponent.type = this.options.rootComponentType;
      bom.metadata.component = rootComponent;
    }
    for (const component of components.values()) {
      if (component !== rootComponent) {
        bom.components.add(component);
      }
    }

    bom.metadata.tools.components.add(new Models.Component(ComponentType.Application, 'rspack', {version: compiler.webpack.rspackVersion}));
    for (const tool of this._createToolComponents(componentBuilder)) {
      bom.metadata.tools.components.add(tool);
    }
    return bom;
  }

  /**
   * @returns {Map<string, Models.Component>} the components by the path of their package.json
   */
  _createComponents(compiler, compilation, modules, rootPackage, componentBuilder, logger) {
    const componentsByPackageJsonPath = new Map();
    const componentsByBomRef = new Map();
    const getComponent = pkg => {
      let component = componentsByPackageJsonPath.get(pkg.path);
      if (component) {
        return component;
      }
      try {
        component = this._createComponent(pkg, componentBuilder, logger);
      } catch (error) {
        logger.warn(`⚠️ Skipped component of ${pkg.path}: ${error.message}`);
        return null;
      }
      // the same package version may be installed in several folders (e.g. for different peer dependencies)
      component = componentsByBomRef.get(component.bomRef.value) ?? component;
      componentsByBomRef.set(component.bomRef.value, component);
      componentsByPackageJsonPath.set(pkg.path, component);
      return component;
    };

    const componentsByModule = new Map();
    const externalPackages = [];
    const resolver = this.options.externalDependencies ? compiler.resolverFactory.get('normal', {}) : null;
    for (const module of modules) {
      let pkg;
      if (module instanceof compiler.webpack.ExternalModule) {
        pkg = resolver ? this._resolveExternalPackage(resolver, compiler.context, module.userRequest) : undefined;
        if (!pkg || pkg.path === rootPackage?.path) {
          continue;
        }
        externalPackages.push(pkg);
      } else if (module.context) {
        pkg = this._getPackage(module.context);
      }
      const component = pkg ? getComponent(pkg) : null;
      if (component) {
        componentsByModule.set(module, component);
      }
    }

    // link the components of modules depending on each other
    for (const [module, component] of componentsByModule) {
      for (const dependency of getAllDependencies(module)) {
        const dependencyModule = compilation.moduleGraph.getModule(dependency);
        const dependencyBomRef = dependencyModule ? componentsByModule.get(dependencyModule)?.bomRef : undefined;
        if (dependencyBomRef && dependencyBomRef !== component.bomRef) {
          component.dependencies.add(dependencyBomRef);
        }
      }
    }

    // runtime dependencies of the external packages
    const visited = new Set();
    const queue = [...externalPackages];
    while (queue.length) {
      const pkg = queue.shift();
      if (visited.has(pkg.path)) {
        continue;
      }
      visited.add(pkg.path);
      const component = getComponent(pkg);
      for (const name of Object.keys(getRuntimeDependencies(pkg.packageJson))) {
        const dependencyPackage = this._findInstalledPackage(name, path.dirname(pkg.path));
        const dependencyComponent = dependencyPackage ? getComponent(dependencyPackage) : null;
        if (!dependencyComponent) {
          continue; // e.g. optional or peer dependency not installed
        }
        if (component && dependencyComponent !== component) {
          component.dependencies.add(dependencyComponent.bomRef);
        }
        queue.push(dependencyPackage);
      }
    }
    return componentsByPackageJsonPath;
  }

  /**
   * @param resolver the resolver of the compiler (considers the resolve options, e.g. aliases)
   * @param {string} context the directory the request is resolved from
   * @param {string} request the request of an external module, e.g. 'jquery' or '@eclipse-scout/core/testing'
   * @returns {{path: string, packageJson: object}|undefined} the package of the file the request resolves to. undefined for relative requests or if it cannot be resolved.
   */
  _resolveExternalPackage(resolver, context, request) {
    if (!request || request.startsWith('.') || path.isAbsolute(request)) {
      return undefined;
    }
    let file;
    try {
      file = resolver.resolveSync({}, context, request);
    } catch {
      return undefined;
    }
    return file ? this._getPackage(path.dirname(file)) : undefined;
  }

  /**
   * Finds the installed package with the given name like Node.js does: in the node_modules folders of the given directory and its parents.
   * @returns {{path: string, packageJson: object}|undefined}
   */
  _findInstalledPackage(name, fromDir) {
    let dir = fs.realpathSync(fromDir);
    while (true) {
      const packageJsonPath = path.join(dir, NODE_MODULES, name, PACKAGE_JSON);
      if (fs.existsSync(packageJsonPath)) {
        return readPackage(fs.realpathSync(packageJsonPath));
      }
      const parentDir = path.dirname(dir);
      if (parentDir === dir) {
        return undefined;
      }
      dir = parentDir;
    }
  }

  /**
   * @param {{path: string, packageJson: object}} pkg
   * @returns {Models.Component}
   */
  _createComponent(pkg, componentBuilder, logger) {
    const packageJson = structuredClone(pkg.packageJson);
    try {
      normalizePackageManifest(packageJson);
    } catch (error) {
      logger.warn(`⚠️ Normalizing ${pkg.path} failed: ${error.message}`);
    }
    removeUrlCredentials(packageJson);
    const component = componentBuilder.makeComponent(packageJson);
    if (!component) {
      throw new Error(`Failed building component of ${pkg.path}`);
    }
    component.licenses.forEach(license => {
      license.acknowledgement = LicenseAcknowledgement.Declared;
    });
    const licenseEvidence = new Models.LicenseRepository(this._getLicenseEvidence(path.dirname(pkg.path), logger));
    if (licenseEvidence.size) {
      component.evidence = new Models.ComponentEvidence({licenses: licenseEvidence});
    }
    component.purl = createPackageUrl(packageJson)?.toString();
    component.bomRef.value = `${packageJson.name}@${packageJson.version ?? '*'}`;
    return component;
  }

  * _getLicenseEvidence(packageDir, logger) {
    const files = new LicenseUtils.LicenseEvidenceGatherer().getFileAttachments(packageDir, error => logger.debug(`⚠️ ${error.message}`));
    for (const {file, text} of files) {
      yield new Models.NamedLicense(`file: ${file}`, {text});
    }
  }

  /**
   * Finds the package.json of the package containing the given directory.
   * Inside node_modules, it is the package.json in the folder of the package (node_modules/name or node_modules/@scope/name).
   * package.json files of its sub folders (e.g. dist/browser/package.json declaring the module type) are ignored.
   * @returns {{path: string, packageJson: object}|undefined}
   */
  _getPackage(dir) {
    if (this._packagesByDir.has(dir)) {
      return this._packagesByDir.get(dir);
    }
    const pkg = this._findPackage(dir);
    this._packagesByDir.set(dir, pkg);
    return pkg;
  }

  _findPackage(dir) {
    const nodeModulesPackageDir = getNodeModulesPackageDir(dir);
    if (nodeModulesPackageDir) {
      const pkg = readPackage(path.join(nodeModulesPackageDir, PACKAGE_JSON));
      return typeof pkg?.packageJson.name === 'string' && typeof pkg.packageJson.version === 'string' ? pkg : undefined;
    }
    while (path.isAbsolute(dir)) {
      const packageJsonPath = path.join(dir, PACKAGE_JSON);
      if (fs.existsSync(packageJsonPath)) {
        return readPackage(packageJsonPath);
      }
      const parentDir = path.dirname(dir);
      if (parentDir === dir) {
        return undefined;
      }
      dir = parentDir;
    }
    return undefined;
  }

  * _createToolComponents(componentBuilder) {
    const packageJsonPaths = [path.resolve(__dirname, '..', '..', PACKAGE_JSON), require.resolve(`@cyclonedx/cyclonedx-library/${PACKAGE_JSON}`)];
    for (const packageJsonPath of packageJsonPaths) {
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      normalizePackageManifest(packageJson);
      removeUrlCredentials(packageJson);
      const tool = componentBuilder.makeComponent(packageJson, ComponentType.Library);
      if (tool) {
        yield tool;
      }
    }
  }
};

/**
 * @returns {Generator<object>} the dependencies of the given module including the ones of its blocks (e.g. dynamic imports), recursively
 */
function* getAllDependencies(module) {
  yield* module.dependencies;
  const blocks = [...module.blocks || []];
  while (blocks.length) {
    const block = blocks.pop();
    yield* block.dependencies;
    blocks.push(...block.blocks || []);
  }
}

/**
 * @returns {Record<string, string>} the version ranges of the runtime dependencies (dependencies, optionalDependencies and peerDependencies) by name
 */
function getRuntimeDependencies(packageJson) {
  return {...packageJson.peerDependencies, ...packageJson.optionalDependencies, ...packageJson.dependencies};
}

/**
 * @returns {string|undefined} the folder of the package (node_modules/name or node_modules/@scope/name) if the given directory is inside a node_modules folder
 */
function getNodeModulesPackageDir(dir) {
  const nodeModulesSegment = `${path.sep}${NODE_MODULES}${path.sep}`;
  const index = dir.lastIndexOf(nodeModulesSegment);
  if (index < 0) {
    return undefined;
  }
  const nodeModulesDir = dir.slice(0, index + nodeModulesSegment.length);
  const segments = dir.slice(nodeModulesDir.length).split(path.sep);
  const nameSegmentCount = segments[0].startsWith('@') ? 2 : 1;
  if (segments.length < nameSegmentCount || !segments[0]) {
    return undefined;
  }
  return path.join(nodeModulesDir, ...segments.slice(0, nameSegmentCount));
}

/**
 * @returns {{path: string, packageJson: object}|undefined}
 */
function readPackage(packageJsonPath) {
  try {
    return {path: packageJsonPath, packageJson: JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))};
  } catch {
    return undefined;
  }
}

function normalizePackageManifest(packageJson) {
  const version = packageJson.version;
  normalizePackageData(packageJson);
  if (typeof version === 'string') {
    packageJson.version = version.trim();
  }
}

/**
 * Removes credentials from the URLs of the given package.json used in the SBOM (`repository`, `homepage`, `bugs` and `dist.tarball`).
 * The password is always removed. The username is kept for SSH URLs only (e.g. git+ssh://git@github.com/...), as it may be a token otherwise.
 */
function removeUrlCredentials(packageJson) {
  for (const [parent, key] of [[packageJson, 'repository'], [packageJson.repository, 'url'], [packageJson, 'homepage'], [packageJson, 'bugs'], [packageJson.bugs, 'url'], [packageJson.dist, 'tarball']]) {
    if (parent && typeof parent === 'object' && typeof parent[key] === 'string') {
      parent[key] = withoutCredentials(parent[key]);
    }
  }
}

/**
 * @returns {string} the given URL without credentials. Values which are no URLs are returned unchanged.
 */
function withoutCredentials(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  if (!url.username && !url.password) {
    return value;
  }
  url.password = '';
  if (!url.protocol.endsWith('ssh:')) {
    url.username = '';
  }
  return url.toString();
}

/**
 * @returns {PackageURL|undefined} the package URL (purl) of the given package.json, see https://github.com/package-url/purl-spec
 */
function createPackageUrl(packageJson) {
  const [namespace, name] = packageJson.name.startsWith('@') ? packageJson.name.split('/', 2) : [undefined, packageJson.name];
  const qualifiers = {};
  const tarball = packageJson.dist?.tarball;
  if (typeof tarball === 'string' && tarball.length > 5) {
    if (!PackageJsonUtils.defaultRegistryMatcher.test(tarball)) {
      qualifiers[PurlQualifierNames.DownloadUrl] = tarball;
    }
  } else if (typeof packageJson.repository === 'object') {
    try {
      const url = new URL(packageJson.repository.url);
      if (typeof packageJson.repository.directory === 'string') {
        url.hash = packageJson.repository.directory;
      }
      qualifiers[PurlQualifierNames.VcsUrl] = url.toString();
    } catch {
      // no valid repository URL
    }
  }
  try {
    return new PackageURL('npm', namespace, name, packageJson.version, qualifiers, undefined);
  } catch {
    return undefined;
  }
}
