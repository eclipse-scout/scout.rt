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
const {after, before, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const baseConfig = require('../scripts/webpack-defaults');

/**
 * @returns {Promise<string|undefined>} the external the request is mapped to, undefined if it is not externalized
 */
function resolveExternal(externals, request) {
  return new Promise((resolve, reject) => externals({request}, (err, result) => err ? reject(err) : resolve(result)));
}

describe('webpack-defaults', () => {

  describe('markExternals', () => {
    const allExternals = {lib: 'lib', jquery: 'module jquery'};
    const markExternals = request => resolveExternal((context, callback) => baseConfig.markExternals(allExternals, context, callback), request);

    it('externalizes declared dependencies and files in their sub-folders', async () => {
      assert.equal(await markExternals('lib'), 'lib');
      assert.equal(await markExternals('lib/sub/file'), 'lib/sub/file');
      assert.equal(await markExternals('jquery/dist/jquery'), 'module jquery/dist/jquery');
    });

    it('does not externalize relative imports, other modules or names of object properties', async () => {
      assert.equal(await markExternals('./lib'), undefined);
      assert.equal(await markExternals('library'), undefined);
      assert.equal(await markExternals('constructor'), undefined);
      assert.equal(await markExternals('toString'), undefined);
    });
  });

  describe('libraryConfig', () => {
    let originalCwd;
    let tempDir;

    before(() => {
      originalCwd = process.cwd();
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-webpack-defaults-'));
      process.chdir(tempDir);
    });

    after(() => {
      process.chdir(originalCwd);
      fs.rmSync(tempDir, {recursive: true, force: true});
    });

    function createLibraryConfig(packageJson, options) {
      fs.writeFileSync(path.join(tempDir, 'package.json'), JSON.stringify(packageJson));
      delete require.cache[path.join(tempDir, 'package.json')];
      const config = baseConfig({}, {mode: 'development', progress: false, typeCheck: false});
      return baseConfig.libraryConfig(config, options);
    }

    it('externalizes the bundled dependencies declared as array', async () => {
      const {externals} = createLibraryConfig({name: 'test', dependencies: {dep: '1.0.0'}, bundledDependencies: ['bundled1', 'bundled2']});
      assert.equal(await resolveExternal(externals, 'dep'), 'dep');
      assert.equal(await resolveExternal(externals, 'bundled1'), 'bundled1');
      assert.equal(await resolveExternal(externals, 'bundled2/sub'), 'bundled2/sub');
      assert.equal(await resolveExternal(externals, '0'), undefined);
    });

    it('externalizes the bundled dependencies declared with the alias bundleDependencies', async () => {
      const {externals} = createLibraryConfig({name: 'test', bundleDependencies: ['bundled']});
      assert.equal(await resolveExternal(externals, 'bundled'), 'bundled');
    });

    it('does not externalize the bundled dependencies if disabled', async () => {
      const {externals} = createLibraryConfig({name: 'test', bundledDependencies: ['bundled']}, {externalizeBundledDeps: false});
      assert.equal(await resolveExternal(externals, 'bundled'), undefined);
    });
  });

  describe('config', () => {
    const {SourceMapDevToolPlugin} = require('webpack');
    const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');

    function createConfig(args) {
      return baseConfig({}, {progress: false, cyclonedxSkip: true, ...args});
    }

    it('computes the type check case-insensitively', () => {
      const forkConfig = createConfig({mode: 'development', typeCheck: 'FORK'});
      assert.ok(forkConfig.plugins.some(p => p instanceof ForkTsCheckerWebpackPlugin));
      assert.equal(baseConfig.findTsLoaderOptions(forkConfig).transpileOnly, true);
      assert.equal(baseConfig.findTsLoaderOptions(createConfig({mode: 'production', typeCheck: 'True'})).transpileOnly, false);
      assert.equal(baseConfig.findTsLoaderOptions(createConfig({mode: 'development', typeCheck: 'FALSE'})).transpileOnly, true);
    });

    it('uses module relative file names in production source maps, also for Windows paths', () => {
      const plugin = createConfig({mode: 'production', typeCheck: false}).plugins.find(p => p instanceof SourceMapDevToolPlugin);
      const template = plugin.moduleFilenameTemplate;
      assert.equal(template({resourcePath: '/home/user/repo/module/src/main/js/File.ts'}), 'module/src/main/js/File.ts');
      assert.equal(template({resourcePath: 'C:\\repo\\module\\src\\main\\js\\File.ts'}), 'module/src/main/js/File.ts');
      assert.equal(template({resourcePath: 'C:\\repo\\node_modules\\lib\\index.js'}), 'lib/index.js');
      assert.equal(template({resourcePath: 'C:\\repo\\other\\File.js'}), 'File.js');
    });

    describe('chunk names', () => {
      const chunkName = (module, chunkNames, cacheGroupKey = 'defaultVendors') => createConfig({mode: 'development', typeCheck: false})
        .optimization.splitChunks.name(module, chunkNames.map(name => ({name})), cacheGroupKey);

      it('joins the names of the chunks', () => {
        assert.equal(chunkName({userRequest: '/repo/src/File.ts'}, ['app', 'login']), 'vendors~app~login');
      });

      it('uses the file name without extension or the node module name for chunks without name', () => {
        assert.equal(chunkName({userRequest: path.join(path.sep, 'repo', 'src', 'My-File.ts')}, []), 'vendors-myfile');
        assert.equal(chunkName({userRequest: path.join(path.sep, 'repo', 'node_modules', '@scope', 'lib', 'dist', 'index.js')}, []), 'vendors-scopelib');
      });

      it('falls back to the module identifier if the module has no user request', () => {
        assert.equal(chunkName({identifier: () => path.join(path.sep, 'repo', 'src', 'Concatenated.js')}, [], 'default'), 'default-concatenated');
      });
    });
  });

  describe('rewriteIndexImports', () => {
    const rewrite = request => new Promise(resolve => baseConfig.rewriteIndexImports('@scope/module', 'excluded')({context: path.join(path.sep, 'repo', 'src'), request}, (err, result) => resolve(result)));

    it('replaces imports of an index', async () => {
      assert.equal(await rewrite('./index'), '@scope/module');
      assert.equal(await rewrite('../../main/js'), '@scope/module');
      assert.equal(await rewrite('index'), '@scope/module');
    });

    it('keeps other imports and imports of the excluded folder', async () => {
      assert.equal(await rewrite('./reindex'), undefined);
      assert.equal(await rewrite('./domain/js'), undefined);
      assert.equal(await rewrite('./excluded/index'), undefined);
    });
  });

  describe('addThemes', () => {
    it('throws an error if the available themes or the generator are missing', () => {
      assert.throws(() => baseConfig.addThemes({}, {generator: () => []}), {name: 'Error', message: /availableThemes/});
      assert.throws(() => baseConfig.addThemes({}, {availableThemes: ['default']}), {name: 'Error', message: /generator/});
    });

    it('warns about unknown themes', t => {
      const warn = t.mock.method(console, 'warn', () => {});
      const entry = {};
      baseConfig.addThemes(entry, {themes: ['dark', 'drak'], availableThemes: ['default', 'dark'], generator: name => [`theme${name}`, `./theme${name}.less`]});
      assert.deepEqual(entry, {'theme-dark': './theme-dark.less'});
      assert.equal(warn.mock.callCount(), 1);
      assert.match(warn.mock.calls[0].arguments[0], /Unknown themes: drak\. Available themes: default, dark/);
    });

    it('does not warn if no themes are built', t => {
      const warn = t.mock.method(console, 'warn', () => {});
      const entry = {};
      baseConfig.addThemes(entry, {themes: 'none', availableThemes: ['default'], generator: name => [name, name]});
      assert.deepEqual(entry, {});
      assert.equal(warn.mock.callCount(), 0);
    });

    it('adds an entry for each theme', () => {
      const entry = {};
      baseConfig.addThemes(entry, {themes: 'all', availableThemes: ['default', 'dark'], generator: name => [`theme${name}`, `./theme${name}.less`]});
      assert.deepEqual(entry, {'theme': './theme.less', 'theme-dark': './theme-dark.less'});
    });
  });
});
