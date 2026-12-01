/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const fs = require('fs');
const path = require('path');
const scoutBuildConstants = require('./constants');
const DataObjectTransformer = require('./data-object/DataObjectTransformer');
const ModuleResolver = require('./data-object/ModuleResolver');
const {CycloneDxWebpackPlugin} = require('@cyclonedx/webpack-plugin');
const AfterEmitWebpackPlugin = require('./webpack-build/AfterEmitWebpackPlugin');
const KeepNonceVariablePlugin = require('./webpack-build/KeepNonceVariablePlugin');
const {CopyPlugin, SourceMapDevToolPlugin, WatchIgnorePlugin, ProgressPlugin} = require('webpack');
const ts = require('typescript');

/**
 * @param {string} args.mode development or production
 * @param {boolean} args.clean true, to clean the dist folder before each build. Default is false.
 * @param {boolean} args.progress true, to show build progress in percentage. Default is true if the output is a terminal.
 * @param {boolean} args.profile true, to show timing information for each build step. Default is false.
 * @param {boolean} args.watch true, if webpack runs in watch mode. Default is false.
 * @param {boolean} args.cyclonedxSkip true, if no CycloneDX SBOM should be created. Default is false.
 * @param {string} args.cyclonedxVersion CycloneDX version to use. Default is '1.6'.
 * @param {[]} args.resDirArray an array containing directories which should be copied to dist/res
 * @param {object} args.tsOptions a config object to be passed to the ts-loader
 * @param {object} args.forkTypeCheckOptions a config object to be passed to the ForkTsCheckerWebpackPlugin
 * @param {boolean|'fork'|'auto'} args.typeCheck
 *    true: let the TypeScript compiler check the types.
 *    false: let the TypeScript compiler only transpile the TypeScript code without checking types, which makes it faster.
 *    fork: starts a separate process to run the type checks so that the build won't be blocked until type check completes.
 *          This mode needs more memory.
 *    auto:
 *    - In prod mode, types won't be checked (typeCheck is false).
 *    - In dev mode, types will be checked (typeCheck is true).
 *    - In watch mode: types will be checked in a separate process (typeCheck is fork).
 */
module.exports = (env, args) => {
  const buildMode = args.mode;
  const {devMode, cssFilename, jsFilename} = scoutBuildConstants.getConstantsForMode(buildMode);
  const isMavenModule = scoutBuildConstants.isMavenModule();
  const isWatchMode = nvl(args.watch, false);
  const outDir = scoutBuildConstants.getOutputDir(buildMode);
  const resDirArray = args.resDirArray || ['res'];
  let typeCheck = computeTypeCheck(args.typeCheck, devMode, isWatchMode);
  console.log(`📦 Webpack mode: ${buildMode}`);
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

  // browser min. requirements for full ES2023 feature set
  const minimizerTarget = ['firefox146', 'chrome110', 'safari16.4'];
  const transpileOnly = typeCheck === 'fork' ? true : !typeCheck;
  const moduleResolver = new ModuleResolver();
  const getCustomTransformers = program => ({
    before: [ctx => {
      const doTransformer = new DataObjectTransformer(program, ctx, moduleResolver);
      return node => ts.visitNode(node, node => doTransformer.transform(node));
    }]
  });
  getCustomTransformers.moduleResolver = moduleResolver; // for setDoTransformerOwnModuleNamespace below
  const tsOptions = {
    ...args.tsOptions,
    transpileOnly: transpileOnly,
    compilerOptions: {
      noEmit: false,
      // Applications may bundle the TypeScript sources of linked packages: the file system root contains all of them.
      // Declarations are only emitted by library builds (see libraryConfig).
      rootDir: path.parse(process.cwd()).root,
      declaration: false,
      declarationMap: false,
      ...args.tsOptions?.compilerOptions
    },
    getCustomTransformers
  };

  const config = {
    mode: buildMode,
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
      extensions: ['.ts', '.js', '.json']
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
      // Maven modules copy their resources next to the output folder. Declaration files of linked modules are written outside as well.
      allowOutside: isMavenModule ? true : undefined,
      clean: nvl(args.clean, false)
    },
    performance: {
      hints: false
    },
    profile: args.profile,
    module: {
      rules: [{
        // LESS
        // The compiled CSS is processed and extracted into separate files by webpack (native CSS, global scope, no CSS modules).
        // see: https://webpack.js.org/guides/native-css/
        test: /\.less$/,
        type: 'css',
        use: [{
          // Compiles Less to CSS.
          // see: https://webpack.js.org/loaders/less-loader/
          loader: require.resolve('less-loader'),
          options: {
            sourceMap: devMode,
            lessOptions: {
              relativeUrls: false,
              rewriteUrls: 'off'
            }
          }
        }]
      }, {
        test: /\.[cm]?tsx?$/,
        exclude: /node_modules/,
        use: [{
          loader: require.resolve('ts-loader'),
          options: tsOptions
        }]
      }],
      // Use 'fetchpriority=high' for dynamic imports
      // https://webpack.js.org/configuration/module/#moduleparserjavascriptdynamicimportfetchpriority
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
      new WatchIgnorePlugin({paths: [/\.d\.ts$/]}),
      // files read by the DataObjectTransformer are checked for changes once per compilation
      {apply: compiler => compiler.hooks.watchRun.tap('ModuleResolver', () => moduleResolver.invalidateFiles())},
      // run post-build script hook
      new AfterEmitWebpackPlugin({outDir: outDir}),
      new SourceMapDevToolPlugin({
        // Use external source maps in all modes because the browser is very slow in displaying a file containing large lines which is the case if source maps are inlined
        filename: '[file].map',

        // No source maps for CSS in production mode (the minimized CSS has no source maps, see CSS minimizer below).
        test: devMode ? /\.([cm]?js|css)($|\?)/i : /\.[cm]?js($|\?)/i,

        // In production mode create external source maps without source code to map stack traces.
        // Otherwise, stack traces would point to the minified source code which makes it quite impossible to analyze productive issues.
        noSources: !devMode,
        moduleFilenameTemplate: devMode ? undefined : prodDevtoolModuleFilenameTemplate
      })
    ],
    optimization: {
      splitChunks: {
        chunks: 'all',
        name: (module, chunks, cacheGroupKey) => computeChunkName(module, chunks, cacheGroupKey)
      }
    }
  };

  // Copy resources only add the plugin if there are resources to copy. Otherwise, the plugin fails.
  if (copyPluginConfig.length > 0) {
    config.plugins.push(new CopyPlugin({patterns: copyPluginConfig}));
  }

  // Shows progress information in the console in dev mode
  if (nvl(args.progress, !!process.stdout.isTTY)) {
    config.plugins.push(new ProgressPlugin({profile: args.profile}));
  }

  if (typeCheck === 'fork') {
    // perform type checks asynchronously in a separate process
    const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');

    let forkTsCheckerConfig = {
      ...args.forkTypeCheckOptions,
      typescript: {
        memoryLimit: 4096,
        ...args.forkTypeCheckOptions?.typescript
      }
    };
    if (!fs.existsSync('./tsconfig.json')) {
      // if the module has no tsconfig: use default from Scout.
      // Otherwise, each module would need to provide a tsconfig even if there is no typescript code in the module.
      forkTsCheckerConfig = {
        ...forkTsCheckerConfig,
        typescript: {
          ...forkTsCheckerConfig.typescript,
          configFile: require.resolve('@eclipse-scout/tsconfig'),
          context: process.cwd(),
          configOverwrite: {
            compilerOptions: {skipLibCheck: true, sourceMap: false, inlineSourceMap: false, declarationMap: false, allowJs: true},
            include: isMavenModule ? ['./src/main/js/**/*.ts', './src/main/js/**/*.js', './src/test/js/**/*.ts', './src/test/js/**/*.js']
              : ['./src/**/*.ts', './src/**/*.js', './test/**/*.ts', './test/**/*.js']
          }
        }
      };
    }
    config.plugins.push(new ForkTsCheckerWebpackPlugin(forkTsCheckerConfig));
  }

  if (!devMode) {
    const MinimizerPlugin = require('minimizer-webpack-plugin');
    // CSS is minified by esbuild (see below) instead of the built-in CSS minimizer of webpack
    config.optimization.minimize = {css: false};
    config.optimization.minimizer = [
      // minify css
      new MinimizerPlugin({
        test: /\.min\.css$/i, // only minimize required files
        parallel: 4, // best ratio between memory consumption and performance on most systems
        minify: {
          implementation: MinimizerPlugin.esbuildMinifyCss,
          options: {
            sourcemap: false, // no sourcemaps for css in prod build (needs more heap memory instead)
            charset: 'utf8', // default is ASCII which requires more escaping. UTF-8 allows for more compact code.
            target: minimizerTarget
          }
        }
      }),
      // minify js
      new MinimizerPlugin({
        test: /\.min\.js$/i, // only minimize required files
        parallel: 4, // best ratio between memory consumption and performance on most systems
        minify: {
          implementation: MinimizerPlugin.esbuildMinify,
          options: {
            legalComments: 'none',
            charset: 'utf8', // default is ASCII which requires more escaping. UTF-8 allows for more compact code.
            target: minimizerTarget
          }
        }
      })
    ];

    const cyclonedxSkip = ('' + nvl(args.cyclonedxSkip, 'false')) === 'true';
    if (!cyclonedxSkip) {
      /** @type {import('@cyclonedx/webpack-plugin').CycloneDxWebpackPluginOptions} */
      const cycloneDxWebpackPluginOptions = {
        specVersion: nvl(args.cyclonedxVersion, '1.6'),
        collectEvidence: true,
        rootComponentType: 'application',
        validateResults: false,
        includeWellknown: false
      };
      config.plugins.push(new CycloneDxWebpackPlugin(cycloneDxWebpackPluginOptions));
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
 * @param config The build config to modify.
 * @param namespace The namespace of this module.
 */
function setDoTransformerOwnModuleNamespace(config, namespace) {
  findTsLoaderOptions(config).getCustomTransformers.moduleResolver.ownModuleNamespace = namespace;
}

function findTsLoaderOptions(config) {
  return (config.module?.rules || [])
    .flatMap(r => r.use || [])
    .find(l => l.loader?.indexOf('ts-loader') >= 0)
    ?.options;
}

/**
 * Converts the given base config to a library config meaning that all dependencies declared in the package.json are externalized by default.
 *
 * @param {object} config base config to convert to a library config
 * @param {object} [options]
 * @param {object} [options.externals] object holding custom externals for the module. See https://webpack.js.org/configuration/externals/ for details about supported formats and types.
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

  // Remove CycloneDxWebpackPlugin for libraries as dependencies are marked as externals anyway and are therefore not part of the build.
  // The SBOM will be created for application level builds only.
  config.plugins = config.plugins.filter(p => !(p instanceof CycloneDxWebpackPlugin));

  // FileList is not necessary in library mode
  let plugins = config.plugins.map(plugin => {
    if (plugin instanceof AfterEmitWebpackPlugin) {
      return new AfterEmitWebpackPlugin({outDir: plugin.options.outDir, createFileList: false});
    }
    return plugin;
  });

  // Do NOT replace '__webpack_nonce__' for libraries as it should only be replaced for browser builds.
  // Otherwise, the final build targeting the browser cannot find '__webpack_nonce__' (as it has already been replaced in the first run).
  // If it is not replaced in the final build, the nonce is set to the wrong '__webpack_require__' instance which lets all dynamic import() statements fail.
  plugins.push(new KeepNonceVariablePlugin());

  // Libraries only compile their own sources. The declarations (if enabled in the tsconfig.json) are emitted relative to the module directory.
  const tsLoaderOptions = findTsLoaderOptions(config);
  if (tsLoaderOptions) {
    const compilerOptions = {...tsLoaderOptions.compilerOptions, rootDir: process.cwd()};
    delete compilerOptions.declaration;
    delete compilerOptions.declarationMap;
    tsLoaderOptions.compilerOptions = compilerOptions;
  }

  return {
    ...config,
    optimization: {
      ...config.optimization,
      splitChunks: undefined // disable splitting
    },
    output: {
      ...config.output,
      library: {
        type: 'module'
      }
    },
    experiments: {
      // required for library.type = 'module'
      outputModule: true
    },
    plugins,
    externals: createExternalsHandler(allExternals)
  };
}

/**
 * @returns {function} webpack externals function externalizing the given externals and the files in their sub-folders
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
 * @param {object} entry the webpack entry object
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
  const allChunksNames = chunks
    .map(chunk => chunk.name)
    .filter(chunkName => !!chunkName)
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

  return id.replace(/[/\\\-@:_.|]+/g, '').toLowerCase();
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
 * Don't reveal absolute file paths in production mode -> only return the file name relative to its module.
 * @param info.resourcePath
 */
function prodDevtoolModuleFilenameTemplate(info) {
  let resourcePath = (info.resourcePath || '').replaceAll('\\', '/');
  // Search for the last /src/ in the path and return the fragment starting from its parent
  let result = resourcePath.match(/.*\/(.*\/src\/.*)/);
  if (result) {
    return result[1];
  }
  // Match everything after the /last node_modules/ in the path
  result = resourcePath.match(/.*\/node_modules\/(.*)/);
  if (result) {
    return result[1];
  }
  // Return only the file name (the part after the last /)
  result = resourcePath.match(/([^/]*)$/);
  if (result) {
    return result[1];
  }
}

/**
 * Externalize every import to the main index and replace it with newImport
 * Keep imports to the excludedFolder.
 * @param {string} newImport new name of the replaced import, typically the module name
 * @param {string} excludedFolder imports to that folder won't be replaced
 * @returns a function that should be added to the webpack externals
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

function computeTypeCheck(typeCheck, devMode, watchMode) {
  typeCheck = ('' + nvl(typeCheck, 'auto')).toLowerCase();
  if (typeCheck !== 'auto' && typeCheck !== 'fork') {
    typeCheck = typeCheck === 'true';
  }
  if (typeCheck !== 'auto') {
    return typeCheck;
  }
  if (!devMode) {
    return false;
  }
  if (watchMode) {
    return 'fork';
  }
  return true;
}

module.exports.addThemes = addThemes;
module.exports.libraryConfig = libraryConfig;
module.exports.markExternals = markExternals;
module.exports.setDoTransformerOwnModuleNamespace = setDoTransformerOwnModuleNamespace;
module.exports.findTsLoaderOptions = findTsLoaderOptions;
module.exports.rewriteIndexImports = rewriteIndexImports;
