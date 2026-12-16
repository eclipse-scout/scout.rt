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
const {after, afterEach, before, beforeEach, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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

    it('does not create a file list', () => {
      const FileListPlugin = require('../scripts/build/FileListPlugin');
      assert.equal(createLibraryConfig({name: 'test'}).plugins.some(plugin => plugin instanceof FileListPlugin), false);
    });

    it('disables chunk splitting', () => {
      assert.equal(createLibraryConfig({name: 'test'}).optimization.splitChunks, false);
    });
  });

  describe('config', () => {
    function createConfig(args) {
      return baseConfig({}, {progress: false, cyclonedxSkip: true, ...args});
    }

    it('sets the own module namespace of the data object context', () => {
      const {DataObjectContext, DataObjectContextPlugin} = require('../scripts/data-object/DataObjectContext');
      const config = createConfig({mode: 'development', typeCheck: false});
      baseConfig.setDoTransformerOwnModuleNamespace(config, 'myModule');
      const context = config.plugins.find(plugin => plugin instanceof DataObjectContextPlugin).context;
      assert.equal(context.moduleResolver.ownModuleNamespace, 'myModule');
      const contextId = config.module.rules.flatMap(rule => rule.use || []).find(use => use.loader.includes('data-object-loader')).options.context;
      assert.equal(DataObjectContext.get(contextId), context);
    });

    it('computes the type check case-insensitively', () => {
      assert.equal(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'development', typeCheck: 'FORK'})).options.async, true);
      assert.equal(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'production', typeCheck: 'True'})).options.async, false);
      assert.equal(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'development', typeCheck: 'FALSE'})), undefined);
    });

    it('checks the types automatically only in the default run', () => {
      assert.ok(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'development'})));
      assert.ok(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'development', run: 'default'})));
      assert.equal(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'development', run: 'testing'})), undefined);
      assert.ok(baseConfig.findTypeScriptCheckPlugin(createConfig({mode: 'development', run: 'testing', typeCheck: true})));
    });

    it('lets libraries emit declarations without changing the base config', () => {
      const config = createConfig({mode: 'development', typeCheck: true});
      const libraryConfig = baseConfig.libraryConfig(config);
      assert.equal(baseConfig.findTypeScriptCheckPlugin(config).options.emitDeclarations, false);
      assert.equal(baseConfig.findTypeScriptCheckPlugin(libraryConfig).options.emitDeclarations, true);
      assert.deepEqual(baseConfig.findTypeScriptCheckPlugin(libraryConfig).options.declarationExcludeDirs, ['test']);
    });

    it('names shared chunks by their sorted entry points', () => {
      const computeName = createConfig({mode: 'production', typeCheck: false}).optimization.splitChunks.name;
      const chunks = names => names.map(name => ({name}));
      assert.equal(computeName({}, chunks(['volta', 'login', 'teams']), 'default'), 'default~login~teams~volta');
      assert.equal(computeName({}, chunks(['teams', 'volta', 'login']), 'default'), 'default~login~teams~volta');
      assert.equal(computeName({}, chunks(['volta', undefined, 'office-addin']), 'defaultVendors'), 'vendors~office-addin~volta');
    });

    it('uses module relative file names in production source maps, also for Windows paths', () => {
      const template = baseConfig.sourceMapOptions(false).moduleFilenameTemplate;
      assert.equal(template({resourcePath: './src/main/js/File.ts', absoluteResourcePath: '/home/user/repo/module/src/main/js/File.ts'}), 'module/src/main/js/File.ts');
      assert.equal(template({resourcePath: './src/main/js/File.ts', absoluteResourcePath: 'C:\\repo\\module\\src\\main\\js\\File.ts'}), 'module/src/main/js/File.ts');
      assert.equal(template({resourcePath: './src/main/js/File.ts', absoluteResourcePath: 'C:\\repo\\node_modules\\lib\\index.js'}), 'lib/index.js');
      assert.equal(template({resourcePath: './src/main/js/File.ts', absoluteResourcePath: 'C:\\repo\\other\\File.js'}), 'File.js');
    });

    it('keeps the source names of prebuilt dependencies in production source maps', () => {
      const template = baseConfig.sourceMapOptions(false).moduleFilenameTemplate;
      assert.equal(template({absoluteResourcePath: '@eclipse-scout/core/src/App.ts'}), '@eclipse-scout/core/src/App.ts');
      assert.equal(template({absoluteResourcePath: 'lib/src/Lib.ts'}), 'lib/src/Lib.ts');
    });

    it('does not keep source names of prebuilt dependencies revealing paths in production source maps', () => {
      const template = baseConfig.sourceMapOptions(false).moduleFilenameTemplate;
      assert.equal(template({absoluteResourcePath: 'file:///home/user/repo/lib/src/Lib.ts'}), 'lib/src/Lib.ts');
      assert.equal(template({absoluteResourcePath: 'C:/repo/lib/dist/lib.js'}), 'lib.js');
      assert.equal(template({absoluteResourcePath: '../../home/user/lib.js'}), 'lib.js');
      assert.equal(template({absoluteResourcePath: 'lib/../../home/user/lib.js'}), 'lib.js');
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

  describe('source maps', () => {
    const {rspack} = require('@rspack/core');
    // a function, so that the minimizer keeps its code (and the mapping) in production builds
    const libSource = 'export function lib() {\n  return Date.now();\n}\n';
    let originalCwd;
    let moduleDir;

    beforeEach(() => {
      originalCwd = process.cwd();
      moduleDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scout-source-maps-')));
      process.chdir(moduleDir);
      // 'lib' is a prebuilt dependency with a source map pointing to its original source
      writeFiles({
        'package.json': {name: 'app', version: '1.0.0'},
        'src/index.js': 'import {lib} from \'lib\';\nconsole.log(lib());\n',
        'node_modules/lib/package.json': {name: 'lib', version: '1.0.0', main: 'dist/lib.esm.js'},
        'node_modules/lib/dist/lib.esm.js': libSource + '//# sourceMappingURL=lib.esm.js.map\n',
        'node_modules/lib/dist/lib.esm.js.map': {version: 3, file: 'lib.esm.js', sources: ['webpack://lib/src/Lib.ts'], sourcesContent: [libSource], names: [], mappings: 'AAAA;AACA;AACA'}
      });
    });

    afterEach(() => {
      process.chdir(originalCwd);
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
     * Builds the module and returns the source map of the bundle.
     * @param {object} args the build arguments
     * @param {function} [toConfig] converts the base config, e.g. to a library config
     */
    async function buildSourceMap(args, toConfig = config => config) {
      const config = toConfig(baseConfig({}, {progress: false, typeCheck: false, cyclonedxSkip: true, ...args}));
      const outDir = path.join(moduleDir, 'out');
      const compiler = rspack({...config, entry: {main: './src/index.js'}, output: {...config.output, path: outDir}});
      const stats = await new Promise((resolve, reject) => compiler.run((error, result) => compiler.close(() => error ? reject(error) : resolve(result))));
      assert.equal(stats.hasErrors(), false, stats.toString('errors-only'));
      assert.equal(stats.hasWarnings(), false, stats.toString('errors-warnings'));
      const mapFile = fs.readdirSync(outDir).find(file => /^main.*\.js\.map$/.test(file));
      return JSON.parse(fs.readFileSync(path.join(outDir, mapFile), 'utf8'));
    }

    it('includes the source maps of prebuilt dependencies with their sources in development builds', async () => {
      const map = await buildSourceMap({mode: 'development'});
      const index = map.sources.indexOf('webpack:///lib/src/Lib.ts');
      assert.ok(index >= 0, `original source of the dependency expected: ${map.sources}`);
      assert.equal(map.sourcesContent[index], libSource);
      assert.equal(map.sources.some(source => source.includes('lib.esm.js')), false);
    });

    it('includes the source maps of prebuilt dependencies without their sources in production builds', async () => {
      const map = await buildSourceMap({mode: 'production'});
      assert.ok(map.sources.includes('lib/src/Lib.ts'), `original source of the dependency expected: ${map.sources}`);
      assert.equal(map.sources.some(source => source.includes('lib.esm.js')), false);
      assert.equal((map.sourcesContent || []).filter(Boolean).length, 0);
    });

    it('names the sources of a library after its package', async () => {
      writeFiles({'package.json': {name: '@scope/my-lib', version: '1.0.0', dependencies: {lib: '1.0.0'}}});
      const map = await buildSourceMap({mode: 'development'}, config => baseConfig.libraryConfig(config));
      assert.ok(map.sources.includes('webpack://@scope/my-lib/src/index.js'), `source named after the package expected: ${map.sources}`);
      // the runtime modules are not files of the module
      assert.deepEqual(map.sources.filter(source => source.startsWith('webpack://@scope/my-lib/')), ['webpack://@scope/my-lib/src/index.js']);
    });

    it('includes the source maps of linked prebuilt dependencies', async () => {
      // the real path of a linked package does not contain node_modules
      fs.renameSync(path.join(moduleDir, 'node_modules', 'lib'), path.join(moduleDir, 'lib'));
      fs.symlinkSync(path.join(moduleDir, 'lib'), path.join(moduleDir, 'node_modules', 'lib'), 'junction');
      const map = await buildSourceMap({mode: 'development'});
      assert.ok(map.sources.includes('webpack:///lib/src/Lib.ts'), `original source of the dependency expected: ${map.sources}`);
      assert.equal(map.sources.some(source => source.includes('lib.esm.js')), false);
    });

    it('does not name the bundled dependencies of a library after its package', async () => {
      // 'lib' is not declared as dependency and therefore bundled
      writeFiles({'package.json': {name: '@scope/my-lib', version: '1.0.0'}});
      const map = await buildSourceMap({mode: 'development'}, config => baseConfig.libraryConfig(config));
      assert.ok(map.sources.includes('webpack:///lib/src/Lib.ts'), `original source of the dependency expected: ${map.sources}`);
      assert.deepEqual(map.sources.filter(source => source.startsWith('webpack://@scope/my-lib/')), ['webpack://@scope/my-lib/src/index.js']);
    });

    it('names the sources outside the library module with the fallback template', () => {
      const template = baseConfig.libraryModuleFilenameTemplate('my-lib');
      assert.equal(template({absoluteResourcePath: path.join(moduleDir, 'src', 'File.ts'), resourcePath: './src/File.ts'}), 'webpack://my-lib/src/File.ts');
      assert.equal(template({absoluteResourcePath: path.join(moduleDir, '..foo', 'File.ts'), resourcePath: './..foo/File.ts'}), 'webpack://my-lib/..foo/File.ts');
      assert.equal(template({absoluteResourcePath: path.join(moduleDir, 'node_modules', 'dep', 'index.js'), resourcePath: './node_modules/dep/index.js', namespace: ''}), 'webpack:///./node_modules/dep/index.js');
      assert.equal(template({absoluteResourcePath: path.join(path.dirname(moduleDir), 'other', 'File.js'), resourcePath: '../other/File.js', namespace: ''}), 'webpack:///../other/File.js');
      const prodTemplate = baseConfig.libraryModuleFilenameTemplate('my-lib', baseConfig.sourceMapOptions(false).moduleFilenameTemplate);
      assert.equal(prodTemplate({absoluteResourcePath: path.join(path.dirname(moduleDir), 'node_modules', 'dep', 'index.js')}), 'dep/index.js');
    });
  });

  describe('CycloneDX SBOM', () => {
    const CycloneDxRspackPlugin = require('../scripts/build/CycloneDxRspackPlugin');

    function findSbomPlugin(config) {
      return config.plugins.find(plugin => plugin instanceof CycloneDxRspackPlugin);
    }

    function createConfig(args) {
      return baseConfig({}, {mode: 'production', progress: false, typeCheck: false, ...args});
    }

    it('creates the SBOM of an application in target/cyclonedx of the module in production builds', () => {
      const plugin = findSbomPlugin(createConfig());
      assert.equal(plugin.options.rootComponentType, 'application');
      assert.equal(plugin.options.externalDependencies, false);
      assert.equal(plugin.options.outputLocation, path.resolve('target', 'cyclonedx'));
      assert.equal(plugin.options.specVersion, '1.6');
    });

    it('uses the given spec version', () => {
      assert.equal(findSbomPlugin(createConfig({cyclonedxVersion: '1.5'})).options.specVersion, '1.5');
    });

    it('creates the SBOM in the default run only', () => {
      assert.ok(findSbomPlugin(createConfig({run: 'default'})));
      assert.equal(findSbomPlugin(createConfig({run: 'global'})), undefined);
      assert.equal(findSbomPlugin(createConfig({run: 'testing'})), undefined);
    });

    it('creates no SBOM in development builds or if skipped', () => {
      assert.equal(findSbomPlugin(createConfig({mode: 'development'})), undefined);
      assert.equal(findSbomPlugin(createConfig({cyclonedxSkip: true})), undefined);
      assert.equal(findSbomPlugin(createConfig({cyclonedxSkip: 'true'})), undefined);
      assert.ok(findSbomPlugin(createConfig({cyclonedxSkip: 'false'})));
    });

    it('creates the SBOM of a library including its externals without changing the base config', () => {
      const config = createConfig();
      const libraryPlugin = findSbomPlugin(baseConfig.libraryConfig(config));
      assert.equal(libraryPlugin.options.rootComponentType, 'library');
      assert.equal(libraryPlugin.options.externalDependencies, true);
      assert.equal(libraryPlugin.options.outputLocation, path.resolve('target', 'cyclonedx'));
      assert.equal(findSbomPlugin(config).options.rootComponentType, 'application');
    });
  });
});
