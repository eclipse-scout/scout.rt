/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const fs = require('node:fs');
const path = require('node:path');
const scoutBuildConstants = require('./constants');
const {DataObjectContext, DataObjectContextPlugin} = require('./data-object/DataObjectContext');
const CycloneDxRspackPlugin = require('./build/CycloneDxRspackPlugin');
const FileListPlugin = require('./build/FileListPlugin');
const TypeScriptCheckPlugin = require('./build/TypeScriptCheckPlugin');
const {CopyRspackPlugin, LightningCssMinimizerRspackPlugin, ProgressPlugin, setGlobalOptions, SourceMapDevToolPlugin, SwcJsMinimizerRspackPlugin} = require('@rspack/core');
const DEFAULT_TS_CONFIG_FILE = require.resolve('@eclipse-scout/tsconfig');

/**
 * @param {string} args.mode development or production
 * @param {boolean} args.clean true, to clean the dist folder before each build. Default is false.
 * @param {boolean} args.progress true, to show build progress in percentage. Default is true if the output is a terminal.
 * @param {boolean} args.profile true, to show timing information for each build step. Requires args.progress. Default is false.
 * @param {boolean} args.watch true, if build runs in watch mode. Default is false.
 * @param {boolean} args.cyclonedxSkip true, if no CycloneDX SBOM should be created. Default is false. The SBOM is only created in production builds by the default run.
 * @param {string} args.cyclonedxVersion CycloneDX spec version to use. Default is '1.6'.
 * @param {[]} args.resDirArray an array containing directories which should be copied to dist/res. Default is none.
 * @param {object} args.tsOptions TypeScript options: configFile (the tsconfig used to check the types and to resolve modules, default is tsconfig.json of the module)
 * @param {object} args.swcOptions options merged into the options of the builtin:swc-loader which transpiles the TypeScript code
 * @param {boolean|'fork'|'auto'} args.typeCheck
 *    true: let the TypeScript compiler check the types. The build fails on type errors. Libraries emit their declaration files (if enabled in the tsconfig).
 *    false: only transpile the TypeScript code without checking types, which makes it faster.
 *    fork: check the types in the background so that the build won't be blocked until type check completes. Type errors are logged only.
 *    auto:
 *    - In prod mode, types won't be checked (typeCheck is false).
 *    - In additional runs (args.run other than 'default'), types won't be checked (typeCheck is false): the default run checks all files of the module.
 *    - In dev mode, types will be checked (typeCheck is true).
 *    - In watch mode: types will be checked in the background (typeCheck is fork).
 * @param {string} [args.run] the name of the build run, e.g. 'default', 'global' or 'testing'. Default is 'default'.
 */
module.exports = (env, args) => {
  const buildMode = args.mode;
  const {devMode, cssFilename, jsFilename} = scoutBuildConstants.getConstantsForMode(buildMode);
  const isMavenModule = scoutBuildConstants.isMavenModule();
  const sourceDirs = isMavenModule ? scoutBuildConstants.sourceDir.maven : scoutBuildConstants.sourceDir.plain;
  const isWatchMode = nvl(args.watch, false);
  const outDir = scoutBuildConstants.getOutputDir(buildMode);
  const resDirArray = args.resDirArray || [];
  const typeCheck = computeTypeCheck(args.typeCheck, devMode, isWatchMode, args.run);
  console.log(`📦 Scout build mode: ${buildMode}`);
  if (isWatchMode) {
    console.log('👀 File watching enabled');
  }
  console.log(`🔍 Type check: ${typeCheck}`);

  // # Copy static web-resources delivered by the modules
  const copyPluginConfig = [];
  const copyTarget = isMavenModule ? '../res' : '.';
  for (const resDir of resDirArray) {
    copyPluginConfig.push(
      {
        from: resDir,
        to: copyTarget,
        info: {minimized: true} // the minimizers skip the static resources
      });
  }

  // worker threads of the loaders running in parallel (Less only): a module has only a few Less entry points (one per theme), so few threads suffice
  setGlobalOptions({workerPool: {maxWorkers: 2}});

  const tsConfigFile = path.resolve(args.tsOptions?.configFile || 'tsconfig.json');
  const dataObjectContext = new DataObjectContext(fs.existsSync(tsConfigFile) ? tsConfigFile : DEFAULT_TS_CONFIG_FILE);
  // TypeScript code is transpiled file by file (like isolatedModules) for the browsers of the target. The types are checked by the TypeScriptCheckPlugin.
  const swcOptions = {
    ...args.swcOptions,
    jsc: {
      externalHelpers: true, // import the helpers (e.g. for decorators) from @swc/helpers instead of inlining them in each file (reduces package size)
      ...args.swcOptions?.jsc,
      parser: {
        syntax: 'typescript',
        decorators: true,
        ...args.swcOptions?.jsc?.parser
      },
      transform: {
        decoratorVersion: '2023-11', // standard decorators including decorator metadata (context.metadata)
        ...args.swcOptions?.jsc?.transform
      }
    }
  };

  const config = {
    mode: buildMode,
    // browser min. requirements for full ES2023 feature set. Used by the swc loader, the CSS minimizer and the rspack runtime code. Must match the lib in tsconfig.json.
    target: 'browserslist:firefox >= 146, chrome >= 110, safari >= 16.4',
    devtool: false, // disabled because SourceMapDevToolPlugin is used (see below)
    resolve: {
      // no automatic polyfills. clients must add the desired polyfills themselves.
      fallback: {
        assert: false,
        buffer: false,
        canvas: false,
        console: false,
        constants: false,
        domain: false,
        events: false,
        fs: false,
        http: false,
        https: false,
        os: false,
        path: false,
        punycode: false,
        process: false,
        querystring: false,
        stream: false,
        string_decoder: false,
        sys: false,
        timers: false,
        tty: false,
        url: false,
        util: false,
        vm: false,
        zlib: false
      },
      extensions: ['.ts', '.js', '.json'],
      alias: {
        // the helpers imported by the transpiled TypeScript code, also for modules not depending on @swc/helpers themselves
        '@swc/helpers': path.dirname(require.resolve('@swc/helpers/package.json'))
      }
    },
    externals: {
      // Web Crypto API of the browser
      'crypto': 'crypto'
    },
    output: {
      filename: jsFilename,
      cssFilename: cssFilename,
      cssChunkFilename: cssFilename,
      path: outDir,
      // the declaration files are written by tsc (see TypeScriptCheckPlugin)
      clean: nvl(args.clean, false) ? {keep: /\.d\.[cm]?ts(\.map)?$/} : false
    },
    performance: {
      hints: false
    },
    module: {
      rules: [{
        // LESS
        // The compiled CSS is processed and extracted into separate files by rspack (native CSS, global scope, no CSS modules).
        // see: https://rspack.rs/guide/tech/css
        test: /\.less$/,
        type: 'css',
        use: [{
          // Compiles Less to CSS.
          // see: https://rspack.rs/guide/languages/css#less
          loader: require.resolve('less-loader'),
          // runs in worker threads instead of blocking the main thread (see setGlobalOptions above)
          parallel: true,
          options: {
            sourceMap: devMode,
            lessOptions: {
              relativeUrls: false // keep the URLs as written in the Less files
            }
          }
        }]
      }, {
        // Typescript
        test: /\.[cm]?tsx?$/,
        exclude: /node_modules/,
        use: [{
          loader: 'builtin:swc-loader',
          options: swcOptions
        }, {
          loader: require.resolve('./data-object/data-object-loader'),
          options: {context: dataObjectContext.id}
        }]
      }, {
        // Includes the source maps of prebuilt JavaScript files (e.g. the ES modules of @eclipse-scout/core, also if linked) in the source maps of the bundle.
        test: /\.[cm]?js$/,
        extractSourceMap: true
      }],
      // Use 'fetchpriority=high' for dynamic imports
      // https://rspack.rs/config/module-parser#javascriptdynamicimportfetchpriority
      parser: {
        javascript: {
          dynamicImportFetchPriority: 'high'
        },
        css: {
          url: false // Don't resolve URLs in LESS, because relative path does not match /res/fonts
        }
      }
    },
    plugins: [
      new FileListPlugin(),
      new DataObjectContextPlugin(dataObjectContext),
      new SourceMapDevToolPlugin(sourceMapOptions(devMode))
    ],
    optimization: {
      splitChunks: {
        chunks: 'all',
        name: (module, chunks, cacheGroupKey) => computeChunkName(module, chunks, cacheGroupKey)
      }
    }
  };

  // the plugin fails without patterns
  if (copyPluginConfig.length > 0) {
    config.plugins.push(new CopyRspackPlugin({patterns: copyPluginConfig}));
  }

  // Shows progress information in the console in dev mode
  if (nvl(args.progress, !!process.stdout.isTTY)) {
    config.plugins.push(new ProgressPlugin({profile: args.profile}));
  }

  if (typeCheck) {
    config.plugins.push(new TypeScriptCheckPlugin({
      configFile: tsConfigFile,
      defaultConfigFile: DEFAULT_TS_CONFIG_FILE,
      defaultInclude: [sourceDirs.main, sourceDirs.test].flatMap(dir => [`./${dir}/**/*.ts`, `./${dir}/**/*.js`]),
      // the specs are checked but have no declarations
      declarationExcludeDirs: [sourceDirs.test],
      async: typeCheck === scoutBuildConstants.typeCheck.fork,
      emitDeclarations: false // only libraries emit declarations (see libraryConfig)
    }));
  }

  if (!devMode) {
    config.optimization.minimizer = [
      new LightningCssMinimizerRspackPlugin({
        test: /\.min\.css$/i // only minimize required files
      }),
      new SwcJsMinimizerRspackPlugin({
        test: /\.min\.js$/i // only minimize required files
      })
    ];

    const cyclonedxSkip = ('' + nvl(args.cyclonedxSkip, 'false')) === 'true';
    const isDefaultRun = nvl(args.run, scoutBuildConstants.run.default) === scoutBuildConstants.run.default;
    // one SBOM per module, created by the default run
    if (!cyclonedxSkip && isDefaultRun) {
      config.plugins.push(new CycloneDxRspackPlugin({
        specVersion: nvl(args.cyclonedxVersion, '1.6'),
        // outside the output folder: not part of the jar, the npm package or the file list
        outputLocation: path.resolve(scoutBuildConstants.outDir.target, 'cyclonedx')
      }));
    }
  }

  return config;
};

/**
 * Adds an entry for each dependency to dest. The dependencies are the keys of the given object or the elements of the given array.
 * So the resulting object looks like: {key1: key1, key2: key2}.
 */
function toExternals(src, dest) {
  if (!src || typeof src !== 'object') {
    return;
  }
  const names = Array.isArray(src) ? src : Object.keys(src);
  for (const name of names) {
    dest[name] = name;
  }
}

/**
 * Sets the Scout JS module namespace for the root module currently built.
 * The namespace is used for the modules of all transformed data object files: the dependencies of the module have to be externals, so that only the files of the module itself are transformed.
 * @param config The build config to modify.
 * @param namespace The namespace of this module.
 */
function setDoTransformerOwnModuleNamespace(config, namespace) {
  const plugin = config.plugins.find(plugin => plugin instanceof DataObjectContextPlugin);
  plugin.context.moduleResolver.ownModuleNamespace = namespace;
}

/**
 * @returns {TypeScriptCheckPlugin|undefined} the plugin checking the types (exists if types are checked)
 */
function findTypeScriptCheckPlugin(config) {
  return config.plugins?.find(plugin => plugin instanceof TypeScriptCheckPlugin);
}

/**
 * @returns {object} a copy of the given TypeScriptCheckPlugin with the given emitDeclarations option. Other plugins are returned unchanged.
 */
function withEmitDeclarations(plugin, emitDeclarations) {
  if (!(plugin instanceof TypeScriptCheckPlugin)) {
    return plugin;
  }
  return new TypeScriptCheckPlugin({...plugin.options, emitDeclarations});
}

/**
 * @returns {object} a copy of the given CycloneDxRspackPlugin for libraries: the dependencies are externals, so they and their runtime dependencies are added to the SBOM. Other plugins are returned unchanged.
 */
function toLibrarySbomPlugin(plugin) {
  if (!(plugin instanceof CycloneDxRspackPlugin)) {
    return plugin;
  }
  return new CycloneDxRspackPlugin({...plugin.options, rootComponentType: 'library', externalDependencies: true});
}

/**
 * @param {object} plugin
 * @param {string} packageName the name of the library package
 * @returns {object} a copy of the given SourceMapDevToolPlugin naming the sources of the library after its package (see libraryModuleFilenameTemplate). Other plugins are returned unchanged.
 */
function toLibrarySourceMapPlugin(plugin, packageName) {
  if (!(plugin instanceof SourceMapDevToolPlugin) || !packageName) {
    return plugin;
  }
  if (!Array.isArray(plugin._args)) {
    throw new Error('The options of the SourceMapDevToolPlugin are not accessible.');
  }
  // the options are only accessible through the internal _args of the rspack plugin
  const options = plugin._args[0] || {};
  return new SourceMapDevToolPlugin({...options, moduleFilenameTemplate: libraryModuleFilenameTemplate(packageName, options.moduleFilenameTemplate)});
}

/**
 * Names the sources of a library after its package, e.g. 'webpack://@eclipse-scout/core/src/App.ts'.
 * Builds of other modules include the source maps of the library (see the rule using extractSourceMap). These names keep the sources of the library distinguishable from their own sources.
 * @param {string} packageName the name of the library package
 * @param {function|string} [fallbackTemplate] the template for files outside the module directory or in its node_modules. Default: the default template of rspack.
 * @returns {function} the moduleFilenameTemplate of the SourceMapDevToolPlugin
 */
function libraryModuleFilenameTemplate(packageName, fallbackTemplate) {
  const moduleDir = process.cwd();
  return info => {
    // modules without file (e.g. the runtime modules 'webpack/bootstrap') have no absolute path
    const relativePath = info.absoluteResourcePath && path.isAbsolute(info.absoluteResourcePath) ? path.relative(moduleDir, info.absoluteResourcePath) : '';
    if (isOwnModuleFile(relativePath)) {
      return `webpack://${packageName}/${relativePath.replaceAll('\\', '/')}`;
    }
    if (typeof fallbackTemplate === 'function') {
      return fallbackTemplate(info);
    }
    return `webpack://${info.namespace || ''}/${info.resourcePath}`;
  };
}

/**
 * @param {string} relativePath a path relative to the module directory
 * @returns {boolean} true if the path points to a file of the module itself: inside the module directory but not in its node_modules
 */
function isOwnModuleFile(relativePath) {
  if (!relativePath || path.isAbsolute(relativePath)) {
    return false;
  }
  const firstSegment = relativePath.split(/[\\/]/)[0];
  return firstSegment !== '..' && firstSegment !== 'node_modules';
}

/**
 * Converts the given base config to a library config meaning that all dependencies declared in the package.json are externalized by default.
 *
 * @param {object} config base config to convert to a library config
 * @param {object} [options]
 * @param {object} [options.externals] object holding custom externals for the module. See https://rspack.rs/config/externals for details about supported formats and types.
 * @param {boolean} [options.externalizeDevDeps] Add devDependencies as externals. Default is true.
 * @param {boolean} [options.externalizePeerDeps] Add peerDependencies as externals. Default is true.
 * @param {boolean} [options.externalizeBundledDeps] Add bundledDependencies as externals. Default is true.
 * @param {boolean} [options.externalizeOptionalDeps] Add optionalDependencies as externals. Default is true.
 */
function libraryConfig(config, options = {}) {
  const packageJson = require(path.resolve('./package.json'));
  const packageJsonExternals = {};
  toExternals(packageJson.dependencies, packageJsonExternals);
  if (options.externalizeDevDeps ?? true) {
    toExternals(packageJson.devDependencies, packageJsonExternals);
  }
  if (options.externalizePeerDeps ?? true) {
    toExternals(packageJson.peerDependencies, packageJsonExternals);
  }
  if (options.externalizeBundledDeps ?? true) {
    toExternals(packageJson.bundledDependencies || packageJson.bundleDependencies, packageJsonExternals);
  }
  if (options.externalizeOptionalDeps ?? true) {
    toExternals(packageJson.optionalDependencies, packageJsonExternals);
  }
  packageJsonExternals.jquery = 'module jquery';
  const customExternals = options.externals || {};
  const allExternals = {...packageJsonExternals, ...config.externals, ...customExternals};

  const plugins = config.plugins
    .filter(plugin => !(plugin instanceof FileListPlugin)) // the file list is not necessary in library mode
    .map(plugin => withEmitDeclarations(plugin, true)) // Libraries emit their declarations (if enabled in the tsconfig.json) relative to the module directory.
    .map(toLibrarySbomPlugin)
    .map(plugin => toLibrarySourceMapPlugin(plugin, packageJson.name));

  return {
    ...config,
    module: {
      ...config.module,
      parser: {
        ...config.module?.parser,
        javascript: {
          ...config.module?.parser?.javascript,
          // Do NOT replace 'import.meta.rspackNonce' for libraries as it should only be replaced for browser builds.
          // Otherwise, the nonce is set to the runtime of the library instead of the runtime of the application which lets all dynamic import() statements fail.
          importMeta: {rspackNonce: false}
        }
      }
    },
    optimization: {
      ...config.optimization,
      splitChunks: false // disable splitting
    },
    output: {
      ...config.output,
      library: {
        type: 'module'
      }
    },
    plugins,
    externals: createExternalsHandler(allExternals)
  };
}

/**
 * @returns {function} rspack externals function externalizing the given externals and the files in their sub-folders
 */
function createExternalsHandler(allExternals) {
  const prefixes = toExternalPrefixes(allExternals);
  return (context, callback) => markExternals(allExternals, context, callback, prefixes);
}

/**
 * @returns {[string, string][]} the entries of the given externals with a '/' appended to the keys
 */
function toExternalPrefixes(allExternals) {
  return Object.entries(allExternals).map(([key, value]) => [key + '/', value]);
}

/**
 * @param {object} allExternals
 * @param {object} context
 * @param {function} callback
 * @param {[string, string][]} [prefixes] see toExternalPrefixes
 */
function markExternals(allExternals, context, callback, prefixes = toExternalPrefixes(allExternals)) {
  const request = context.request;
  if (request.startsWith('.')) {
    // fast check: continue without externalizing the import for relative paths
    return callback();
  }

  if (Object.hasOwn(allExternals, request)) {
    // import matches exactly a declared dependency
    return callback(null, allExternals[request]);
  }

  // check for files in sub-folders of an external
  for (const [prefix, value] of prefixes) {
    if (request.startsWith(prefix)) {
      let result = request;
      let spacePos = value.indexOf(' ');
      if (spacePos > 0) {
        result = value.substring(0, spacePos + 1) + result;
      }
      return callback(null, result);
    }
  }

  callback(); // Continue without externalizing the import
}

/**
 * @param {object} entry the rspack entry object
 * @param {object} options the options object to configure which themes should be built and how
 * @param {[string]} options.themes one or more themes of the availableThemes that should be built. Use 'all' to build all available themes, or 'none' to build no themes. Default is 'all'.
 * @param {[string]} options.availableThemes the themes that are available.
 * @param {function} options.generator a function that returns an array containing the key and value for the generated entry. The function will be called for each theme with the theme name as argument.
 */
function addThemes(entry, options = {}) {
  let themes = ensureArray(nvl(options.themes, 'all'));
  let availableThemes = options.availableThemes;
  if (!availableThemes) {
    throw new Error('Please specify the availableThemes');
  }
  let generator = options.generator;
  if (!generator) {
    throw new Error('Please specify a theme entry generator that returns an array containing the key and value of the entry to generate for each theme.');
  }
  if (themes.includes('all')) {
    themes = availableThemes;
  }
  const unknownThemes = themes.filter(theme => theme !== 'none' && !availableThemes.includes(theme));
  if (unknownThemes.length) {
    console.warn(`⚠️ Unknown themes: ${unknownThemes.join(', ')}. Available themes: ${availableThemes.join(', ')}`);
  }
  themes = themes.filter(theme => availableThemes.includes(theme));
  if (themes.length === 0) {
    return;
  }
  console.log(`🎨 Themes: ${themes}`);
  themes.forEach(theme => {
    let name = theme === 'default' ? '' : `-${theme}`;
    let [key, value] = generator(name);
    entry[key] = value;
  });
}

function computeChunkName(module, chunks, cacheGroupKey) {
  const entryPointDelim = '~';
  // entry points in alphabetical order, so that every build creates the same names
  const allChunksNames = chunks
    .map(chunk => chunk.name)
    .filter(chunkName => !!chunkName)
    .sort()
    .join(entryPointDelim);
  let fileName = cacheGroupKey === 'defaultVendors' ? 'vendors' : cacheGroupKey;

  if (allChunksNames.length < 1) {
    // there is no chunk name (e.g. lazy loaded module): derive chunk-name from filename
    const segmentDelim = '-';
    if (fileName.length > 0) {
      fileName += segmentDelim;
    }
    return fileName + computeModuleId(module);
  }

  if (fileName.length > 0) {
    fileName += entryPointDelim;
  }
  return fileName + allChunksNames;
}

function computeModuleId(module) {
  const nodeModules = 'node_modules';
  // noinspection JSUnresolvedVariable
  let id = module.userRequest || module.nameForCondition?.() || module.identifier();
  const nodeModulesPos = id.lastIndexOf(nodeModules);
  if (nodeModulesPos < 0) {
    // use file name
    id = path.basename(id, path.extname(id));
  } else {
    // use js-module name
    id = id.substring(nodeModulesPos + nodeModules.length + path.sep.length);
    let end = id.indexOf(path.sep);
    if (end >= 0) {
      if (id.startsWith('@')) {
        const next = id.indexOf(path.sep, end + 1);
        if (next >= 0) {
          end = next;
        }
      }
      id = id.substring(0, end);
    }
  }

  return id.replaceAll(/[/\\\-@:_.|]+/g, '').toLowerCase();
}

function ensureArray(array) {
  if (array === undefined || array === null) {
    return [];
  }
  if (Array.isArray(array)) {
    return array;
  }
  const isIterable = typeof array[Symbol.iterator] === 'function' && typeof array !== 'string';
  if (isIterable) {
    return Array.from(array);
  }
  return [array];
}

function nvl(arg, defaultValue) {
  if (arg === undefined || arg === null) {
    return defaultValue;
  }
  return arg;
}

/**
 * @param {boolean} devMode
 * @returns {object} the options of the SourceMapDevToolPlugin of the default config
 */
function sourceMapOptions(devMode) {
  return {
    // Use external source maps in all modes because the browser is very slow in displaying a file containing large lines which is the case if source maps are inlined
    filename: '[file].map',

    // No source maps for CSS in production mode (the minimized CSS has no source maps, see CSS minimizer below).
    test: devMode ? /\.([cm]?js|css)($|\?)/i : /\.[cm]?js($|\?)/i,

    // In production mode create external source maps without source code to map stack traces.
    // Otherwise, stack traces would point to the minified source code which makes it quite impossible to analyze productive issues.
    noSources: !devMode,
    moduleFilenameTemplate: devMode ? undefined : prodDevtoolModuleFilenameTemplate
  };
}

/**
 * Don't reveal absolute file paths in production mode -> only return the file name relative to its module.
 * Sources of prebuilt dependencies named after their package (e.g. '@eclipse-scout/core/src/App.ts', see libraryModuleFilenameTemplate) are returned unchanged.
 * @param info.absoluteResourcePath
 */
function prodDevtoolModuleFilenameTemplate(info) {
  const resourcePath = (info.absoluteResourcePath || '').replaceAll('\\', '/');
  if (isPackageSourceName(resourcePath)) {
    return resourcePath;
  }
  // the fragment starting at the parent of the last /src/
  const srcIndex = resourcePath.lastIndexOf('/src/');
  const srcParentIndex = srcIndex > 0 ? resourcePath.lastIndexOf('/', srcIndex - 1) : -1;
  if (srcParentIndex >= 0) {
    return resourcePath.slice(srcParentIndex + 1);
  }
  // everything after the last /node_modules/
  const nodeModulesDir = '/node_modules/';
  const nodeModulesIndex = resourcePath.lastIndexOf(nodeModulesDir);
  if (nodeModulesIndex >= 0) {
    return resourcePath.slice(nodeModulesIndex + nodeModulesDir.length);
  }
  // the file name (the part after the last /)
  return resourcePath.slice(resourcePath.lastIndexOf('/') + 1);
}

/**
 * @param {string} name a source name with forward slashes
 * @returns {boolean} true if the name starts with a package name and contains neither a URL scheme, a drive letter nor '..' segments, e.g. '@eclipse-scout/core/src/App.ts'
 */
function isPackageSourceName(name) {
  return /^(@[^/:]+\/)?[^/:.@][^/:]*\/[^:]+$/.test(name) && !name.split('/').includes('..');
}

/**
 * Externalize every import to the main index and replace it with newImport
 * Keep imports to the excludedFolder.
 * @param {string} newImport new name of the replaced import, typically the module name
 * @param {string} excludedFolder imports to that folder won't be replaced
 * @returns a function that should be added to the rspack externals
 */
function rewriteIndexImports(newImport, excludedFolder) {
  // If the last path segments of an import are one of these names, it is considered an index import.
  let indexImports = ['index', 'main/js'];

  return ({context, request, contextInfo}, callback) => {
    // Externalize every import to the main index and replace it with newImport
    // Keep imports pointing to excludedFolder
    if (isIndexImport(request) && !path.resolve(context, request).includes(excludedFolder)) {
      return callback(null, newImport);
    }

    // Continue without externalizing the import
    callback();
  };

  function isIndexImport(request) {
    for (let imp of indexImports) {
      if (request === imp || request.endsWith('/' + imp)) {
        return true;
      }
    }
    return false;
  }
}

function computeTypeCheck(typeCheck, devMode, watchMode, run) {
  const {auto, fork} = scoutBuildConstants.typeCheck;
  typeCheck = ('' + nvl(typeCheck, auto)).toLowerCase();
  if (typeCheck !== auto && typeCheck !== fork) {
    typeCheck = typeCheck === 'true';
  }
  if (typeCheck !== auto) {
    return typeCheck;
  }
  if (!devMode || (run && run !== scoutBuildConstants.run.default)) {
    return false;
  }
  if (watchMode) {
    return fork;
  }
  return true;
}

module.exports.addThemes = addThemes;
module.exports.libraryConfig = libraryConfig;
module.exports.markExternals = markExternals;
module.exports.setDoTransformerOwnModuleNamespace = setDoTransformerOwnModuleNamespace;
module.exports.findTypeScriptCheckPlugin = findTypeScriptCheckPlugin;
module.exports.withEmitDeclarations = withEmitDeclarations;
module.exports.sourceMapOptions = sourceMapOptions;
module.exports.libraryModuleFilenameTemplate = libraryModuleFilenameTemplate;
module.exports.rewriteIndexImports = rewriteIndexImports;
