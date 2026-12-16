/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {afterEach, beforeEach, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {rspack} = require('@rspack/core');
const CycloneDxRspackPlugin = require('../scripts/build/CycloneDxRspackPlugin');

describe('CycloneDxRspackPlugin', () => {
  let moduleDir;
  let outDir;

  beforeEach(() => {
    moduleDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scout-cyclonedx-')));
    outDir = path.join(moduleDir, 'dist');
    // app -> lib-a -> lib-b. lib-a contains a package.json in a sub folder declaring the module type only.
    writeFiles({
      'package.json': {name: '@scope/app', version: '1.0.0', license: 'EPL-2.0', dependencies: {'lib-a': '1.0.0'}},
      'src/index.js': 'import {a} from \'lib-a\';\nconsole.log(a);\n',
      'node_modules/lib-a/package.json': {name: 'lib-a', version: '1.0.0', license: 'MIT', main: 'dist/browser/index.js', dependencies: {'lib-b': '^2.0.0'}},
      'node_modules/lib-a/LICENSE': 'MIT License',
      'node_modules/lib-a/dist/browser/package.json': {name: 'lib-a', version: '1.0.0', type: 'module'},
      'node_modules/lib-a/dist/browser/index.js': 'import {b} from \'lib-b\';\nexport const a = \'a\' + b;\n',
      'node_modules/lib-b/package.json': {name: 'lib-b', version: '2.0.0', license: 'Apache-2.0', main: 'index.js'},
      'node_modules/lib-b/index.js': 'export const b = \'b\';\n'
    });
  });

  afterEach(() => {
    fs.rmSync(moduleDir, {recursive: true, force: true});
  });

  function writeFiles(files) {
    for (const [file, content] of Object.entries(files)) {
      const filePath = path.join(moduleDir, file);
      fs.mkdirSync(path.dirname(filePath), {recursive: true});
      fs.writeFileSync(filePath, typeof content === 'string' ? content : JSON.stringify(content));
    }
  }

  /**
   * @returns {Promise<object>} the stats of the build
   */
  function build(pluginOptions, config = {}) {
    const compiler = rspack({
      mode: 'development',
      devtool: false,
      context: moduleDir,
      entry: './src/index.js',
      output: {path: outDir},
      plugins: [new CycloneDxRspackPlugin(pluginOptions)],
      ...config
    });
    return new Promise((resolve, reject) => compiler.run((error, stats) => {
      compiler.close(() => error ? reject(error) : resolve(stats));
    }));
  }

  function readBom(file = path.join(outDir, 'cyclonedx', 'bom.json')) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  function findComponent(bom, bomRef) {
    return bom.components.find(component => component['bom-ref'] === bomRef);
  }

  function dependenciesOf(bom, bomRef) {
    return [...bom.dependencies.find(dependency => dependency.ref === bomRef)?.dependsOn || []].sort();
  }

  it('creates the SBOM of the bundled packages with the package of the module as root component', async () => {
    const stats = await build();
    assert.equal(stats.hasErrors(), false);

    const bom = readBom();
    assert.equal(bom.bomFormat, 'CycloneDX');
    assert.equal(bom.specVersion, '1.6');
    assert.deepEqual(bom.metadata.tools.components.map(tool => tool.name).sort(), ['cli', 'cyclonedx-library', 'rspack']);

    const root = bom.metadata.component;
    assert.equal(root.type, 'application');
    assert.equal(root['bom-ref'], '@scope/app@1.0.0');
    assert.equal(root.purl, 'pkg:npm/%40scope/app@1.0.0');

    assert.deepEqual(bom.components.map(component => component['bom-ref']).sort(), ['lib-a@1.0.0', 'lib-b@2.0.0']);
    assert.deepEqual(dependenciesOf(bom, '@scope/app@1.0.0'), ['lib-a@1.0.0']);
    assert.deepEqual(dependenciesOf(bom, 'lib-a@1.0.0'), ['lib-b@2.0.0']);
  });

  it('links the packages of dynamically imported modules', async () => {
    writeFiles({
      'src/index.js': 'import {a} from \'lib-a\';\nimport(\'lib-c\').then(c => console.log(a, c));\n',
      'node_modules/lib-c/package.json': {name: 'lib-c', version: '3.0.0', license: 'MIT', main: 'index.js'},
      'node_modules/lib-c/index.js': 'export const c = () => import(\'lib-d\');\n',
      'node_modules/lib-d/package.json': {name: 'lib-d', version: '4.0.0', license: 'MIT', main: 'index.js'},
      'node_modules/lib-d/index.js': 'export const d = \'d\';\n'
    });
    await build();
    const bom = readBom();
    assert.deepEqual(dependenciesOf(bom, '@scope/app@1.0.0'), ['lib-a@1.0.0', 'lib-c@3.0.0']);
    assert.deepEqual(dependenciesOf(bom, 'lib-c@3.0.0'), ['lib-d@4.0.0']);
  });

  it('takes the licenses from the package.json of the package, not from package.json files in its sub folders', async () => {
    await build();
    const bom = readBom();
    assert.deepEqual(findComponent(bom, 'lib-a@1.0.0').licenses, [{license: {id: 'MIT', acknowledgement: 'declared'}}]);
    assert.deepEqual(findComponent(bom, 'lib-b@2.0.0').licenses, [{license: {id: 'Apache-2.0', acknowledgement: 'declared'}}]);
  });

  it('adds the license files as evidence', async () => {
    await build();
    const evidence = findComponent(readBom(), 'lib-a@1.0.0').evidence.licenses;
    assert.equal(evidence.length, 1);
    assert.equal(evidence[0].license.name, 'file: LICENSE');
    assert.equal(findComponent(readBom(), 'lib-b@2.0.0').evidence, undefined);
  });

  it('adds the root component only once if its package is installed in another folder too', async () => {
    writeFiles({
      'src/index.js': 'import {a} from \'lib-a\';\nimport {app} from \'@scope/app\';\nconsole.log(a, app);\n',
      'node_modules/@scope/app/package.json': {name: '@scope/app', version: '1.0.0', license: 'EPL-2.0', main: 'index.js'},
      'node_modules/@scope/app/index.js': 'export const app = \'app\';\n'
    });
    await build();
    const bom = readBom();
    assert.equal(bom.metadata.component['bom-ref'], '@scope/app@1.0.0');
    assert.deepEqual(bom.components.map(component => component['bom-ref']).sort(), ['lib-a@1.0.0', 'lib-b@2.0.0']);
  });

  it('removes the credentials from the URLs of the packages', async () => {
    writeFiles({
      'node_modules/lib-a/package.json': {
        name: 'lib-a', version: '1.0.0', license: 'MIT', main: 'dist/browser/index.js', dependencies: {'lib-b': '^2.0.0'},
        repository: {type: 'git', url: 'git+https://user:secret@git.example.com/lib-a.git'},
        homepage: 'https://token@example.com/lib-a',
        bugs: {url: 'https://user:secret@example.com/lib-a/issues'},
        dist: {tarball: 'https://user:secret@registry.example.com/lib-a/-/lib-a-1.0.0.tgz'}
      },
      'node_modules/lib-b/package.json': {name: 'lib-b', version: '2.0.0', license: 'Apache-2.0', main: 'index.js', repository: 'git+ssh://git:secret@github.com/example/lib-b.git'}
    });
    await build();
    const bom = readBom();
    const libA = findComponent(bom, 'lib-a@1.0.0');
    assert.deepEqual(libA.externalReferences.map(ref => `${ref.type} ${ref.url}`).sort(), [
      'distribution https://registry.example.com/lib-a/-/lib-a-1.0.0.tgz',
      'issue-tracker https://example.com/lib-a/issues',
      'vcs git+https://git.example.com/lib-a.git',
      'website https://example.com/lib-a'
    ]);
    assert.equal(libA.purl, 'pkg:npm/lib-a@1.0.0?download_url=https%3A%2F%2Fregistry.example.com%2Flib-a%2F-%2Flib-a-1.0.0.tgz');
    const libB = findComponent(bom, 'lib-b@2.0.0');
    assert.equal(libB.externalReferences.find(ref => ref.type === 'vcs').url, 'git+ssh://git@github.com/example/lib-b.git');
    assert.equal(libB.purl, 'pkg:npm/lib-b@2.0.0?vcs_url=git%2Bssh%3A%2F%2Fgit%40github.com%2Fexample%2Flib-b.git');
    assert.doesNotMatch(JSON.stringify(bom), /secret|token@/);
  });

  it('finds the root component if the module is built through a symlink', async () => {
    const link = `${moduleDir}-link`;
    fs.symlinkSync(moduleDir, link, 'junction');
    try {
      await build(undefined, {context: link, output: {path: path.join(link, 'dist')}});
    } finally {
      fs.rmSync(link);
    }
    const bom = readBom();
    assert.equal(bom.metadata.component['bom-ref'], '@scope/app@1.0.0');
    assert.deepEqual(bom.components.map(component => component['bom-ref']).sort(), ['lib-a@1.0.0', 'lib-b@2.0.0']);
  });

  it('writes the SBOM to an absolute location outside the output path', async () => {
    const outputLocation = path.join(moduleDir, 'target', 'cyclonedx');
    await build({outputLocation});
    assert.equal(readBom(path.join(outputLocation, 'bom.json')).metadata.component['bom-ref'], '@scope/app@1.0.0');
    assert.equal(fs.existsSync(path.join(outDir, 'cyclonedx')), false);
  });

  it('uses the given spec version', async () => {
    await build({specVersion: '1.5'});
    assert.equal(readBom().specVersion, '1.5');
  });

  it('creates reproducible SBOMs without serial number and timestamp', async () => {
    await build();
    const first = fs.readFileSync(path.join(outDir, 'cyclonedx', 'bom.json'), 'utf8');
    const bom = JSON.parse(first);
    assert.equal(bom.serialNumber, undefined);
    assert.equal(bom.metadata.timestamp, undefined);
    assert.deepEqual(bom.components.map(component => component['bom-ref']), ['lib-a@1.0.0', 'lib-b@2.0.0']);

    await build();
    assert.equal(fs.readFileSync(path.join(outDir, 'cyclonedx', 'bom.json'), 'utf8'), first);
  });

  it('creates no SBOM for an unknown spec version and logs a warning', async () => {
    const stats = await build({specVersion: '0.9'});
    assert.equal(stats.hasErrors(), false);
    assert.equal(fs.existsSync(path.join(outDir, 'cyclonedx')), false);
    const messages = stats.toJson({all: false, logging: 'warn'}).logging.CycloneDxRspackPlugin.entries.map(entry => entry.message);
    assert.equal(messages.length, 1);
    assert.match(messages[0], /^⚠️ Skip CycloneDX SBOM generation due to unknown specVersion: 0\.9\. Expected one of: .*1\.6/);
  });

  it('adds the packages of the externals and their runtime dependencies if enabled', async () => {
    const config = {externals: {'lib-a': 'lib-a'}, externalsType: 'module', experiments: {outputModule: true}, output: {path: outDir, library: {type: 'module'}}};

    await build({rootComponentType: 'library'}, config);
    let bom = readBom();
    assert.equal(bom.metadata.component.type, 'library');
    assert.deepEqual(bom.components, []);

    await build({rootComponentType: 'library', externalDependencies: true}, config);
    bom = readBom();
    assert.deepEqual(bom.components.map(component => component['bom-ref']).sort(), ['lib-a@1.0.0', 'lib-b@2.0.0']);
    assert.deepEqual(dependenciesOf(bom, 'lib-a@1.0.0'), ['lib-b@2.0.0']);
    assert.deepEqual(findComponent(bom, 'lib-a@1.0.0').licenses, [{license: {id: 'MIT', acknowledgement: 'declared'}}]);
  });
});
