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
const {afterEach, beforeEach, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const testDefaults = require('../scripts/test-defaults');

describe('test-defaults', () => {
  let originalCwd;
  let moduleDir;

  beforeEach(() => {
    originalCwd = process.cwd();
    moduleDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scout-test-defaults-')));
    process.chdir(moduleDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(moduleDir, {recursive: true, force: true});
  });

  function writeFile(file, content) {
    fs.mkdirSync(path.dirname(path.join(moduleDir, file)), {recursive: true});
    fs.writeFileSync(path.join(moduleDir, file), content);
  }

  /**
   * Creates a fake @eclipse-scout/core with browser builds next to the ES modules.
   * @param {object} exportsMap the exports of the package.json
   */
  function createScoutCore(exportsMap) {
    writeFile('node_modules/@eclipse-scout/core/package.json', JSON.stringify({name: '@eclipse-scout/core', exports: exportsMap}));
    for (const file of ['core.esm.js', 'core.js', 'testing.esm.js', 'testing.js']) {
      writeFile(`node_modules/@eclipse-scout/core/dist/${file}`, '');
    }
  }

  function createConfig() {
    const config = {};
    testDefaults(config, 'test/test-index.js');
    return config;
  }

  it('supports webpack configs without plugins', () => {
    writeFile('webpack.config.js', 'module.exports = () => ({mode: \'development\'});');
    const config = createConfig();
    assert.deepEqual(config.webpack.plugins, []);
    assert.equal(config.specEntryPoint, path.join(moduleDir, 'test', 'test-index.js'));
  });

  it('checks the types only in watch mode unless requested', () => {
    writeFile('webpack.config.js', 'module.exports = (env, args) => ({typeCheck: args.typeCheck});');
    const typeCheck = webpackArgs => {
      const config = {webpackArgs};
      testDefaults(config, 'test/test-index.js');
      return config.webpack.typeCheck;
    };
    assert.equal(typeCheck({}), false);
    assert.equal(typeCheck({typeCheck: true}), true);
    assert.equal(typeCheck({watch: true}), undefined);
  });

  it('creates no declarations', () => {
    writeFile('webpack.config.js', `const TypeScriptCheckPlugin = require(${JSON.stringify(require.resolve('../scripts/build/TypeScriptCheckPlugin'))});
module.exports = () => ({plugins: [new TypeScriptCheckPlugin({emitDeclarations: true})]});`);
    const plugins = createConfig().webpack.plugins;
    assert.equal(plugins.length, 1);
    assert.equal(plugins[0].options.emitDeclarations, false);
  });

  it('creates inline source maps with the other options of the module', () => {
    writeFile('webpack.config.js', `const {SourceMapDevToolPlugin} = require(${JSON.stringify(require.resolve('@rspack/core'))});
module.exports = () => ({plugins: [new SourceMapDevToolPlugin({filename: '[file].map', moduleFilenameTemplate: 'x'})]});`);
    const {SourceMapDevToolPlugin} = require('@rspack/core');
    const plugins = createConfig().webpack.plugins;
    assert.equal(plugins.length, 1);
    assert.ok(plugins[0] instanceof SourceMapDevToolPlugin);
    // the options are only accessible through the internal _args of the rspack plugin
    assert.deepEqual(plugins[0]._args[0], {moduleFilenameTemplate: 'x'});
  });

  it('removes the rspackNonce option of import.meta', () => {
    writeFile('webpack.config.js', 'module.exports = () => ({module: {parser: {javascript: {importMeta: {rspackNonce: false}, dynamicImportFetchPriority: \'high\'}}}});');
    assert.deepEqual(createConfig().webpack.module.parser.javascript, {dynamicImportFetchPriority: 'high'});
  });

  it('keeps the other options of import.meta', () => {
    writeFile('webpack.config.js', 'module.exports = () => ({module: {parser: {javascript: {importMeta: {rspackNonce: false, other: true}}}}});');
    assert.deepEqual(createConfig().webpack.module.parser.javascript.importMeta, {other: true});
  });

  it('supports webpack config files exporting a config object', () => {
    writeFile('webpack.config.js', 'module.exports = {mode: \'production\', devtool: \'source-map\'};');
    const config = createConfig();
    assert.equal(config.webpack.devtool, 'source-map');
    assert.deepEqual(config.webpack.entry, {'spec-bundle': path.join(moduleDir, 'test', 'test-index.js')});
  });

  it('uses the first config of webpack config files exporting an array', () => {
    writeFile('webpack.config.js', 'module.exports = [{name: \'first\'}, {name: \'second\'}];');
    assert.equal(createConfig().webpack.name, 'first');
  });

  it('loads the browser builds of the Scout core of the module as helpers', () => {
    writeFile('webpack.config.js', 'module.exports = () => ({});');
    createScoutCore({'.': './dist/core.esm.js', './testing': './dist/testing.esm.js'});
    const config = createConfig();
    const coreDir = path.join(moduleDir, 'node_modules', '@eclipse-scout', 'core', 'dist');
    assert.deepEqual(config.helpers.slice(-2), [path.join(coreDir, 'core.js'), path.join(coreDir, 'testing.js')]);
    assert.deepEqual(config.webpack.externals, {'@eclipse-scout/core': 'scout', '@eclipse-scout/core/testing': 'scout'});
  });

  it('does not load browser builds if the Scout core does not export the testing module', () => {
    writeFile('webpack.config.js', 'module.exports = () => ({});');
    createScoutCore({'.': './dist/core.esm.js'});
    const config = createConfig();
    assert.equal(config.helpers.some(helper => helper.includes(path.join('@eclipse-scout', 'core'))), false);
  });

  it('does not load browser builds if the module does not depend on the Scout core', () => {
    writeFile('webpack.config.js', 'module.exports = () => ({});');
    const config = createConfig();
    assert.equal(config.helpers.some(helper => helper.includes(path.join('@eclipse-scout', 'core'))), false);
  });
});
