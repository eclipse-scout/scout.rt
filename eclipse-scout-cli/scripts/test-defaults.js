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
const {withEmitDeclarations} = require('./webpack-defaults');
const {SourceMapDevToolPlugin} = require('@rspack/core');

/**
 * Default test configuration of a Scout module. Call it from the 'test.config.js' of the module:
 *
 * <pre>
 * const baseConfig = require('@eclipse-scout/cli/scripts/test-defaults');
 * module.exports = config => {
 *   baseConfig(config, './src/test/js/test-index.ts');
 *   config.resources['/_res/'] = path.resolve('src/test/resources/_res'); // optional: serve static test resources
 * };
 * </pre>
 *
 * Properties of the config object:
 * <ul>
 *   <li>webpackArgs: build arguments (input, may be passed on the command line using --webpackArgs.xy)</li>
 *   <li>webpack: rspack configuration used to build the spec bundle</li>
 *   <li>specEntryPoint: absolute path of the spec entry point (e.g. test-index.ts)</li>
 *   <li>helpers: absolute paths of JS and CSS files loaded in the browser before the spec bundle</li>
 *   <li>resources: map of URL path prefixes to directories served by the test server</li>
 *   <li>jasmine: Jasmine environment configuration</li>
 *   <li>headless: whether Chrome is started headless by test:ci</li>
 *   <li>openBrowser: whether test-server:start opens Chrome</li>
 *   <li>port: port of the test server for test-server:start/stop</li>
 *   <li>junitReportDir: directory of the JUnit reports. The report of each browser is written to a subdirectory named after the browser,
 *   e.g. test-results/Chrome_Headless_157.0.0.0/test-results.xml</li>
 *   <li>parallel: number of Chrome instances test:ci runs the specs in, each running a part of the specs (top-level suites). Default (null): if headless,
 *   one per two CPUs, limited by the free memory after the build (1 GB each plus 1 GB) and at most 4, otherwise 1.
 *   The top-level suites are distributed by their number of specs.</li>
 * </ul>
 *
 * @param {object} config the config object to fill
 * @param {string} [specEntryPoint] path of the spec entry point. Default: test/test-index.ts or test/test-index.js
 */
module.exports = (config, specEntryPoint) => {
  const webpackConfigFilePath = path.resolve('webpack.config.js');
  if (!fs.existsSync(webpackConfigFilePath)) {
    const message = 'Tests require a build config file at location "' + webpackConfigFilePath + '" but it could not be found.';
    console.error(`❌ ${message}`);
    throw new Error(message);
  }

  const webpackArgs = Object.assign({
    mode: scoutBuildConstants.mode.development,
    watch: false
  }, config.webpackArgs);
  if (!webpackArgs.watch) {
    // the build of the module checks the types of the specs
    webpackArgs.typeCheck ??= false;
  }
  const webpackConfigProvider = require(webpackConfigFilePath);
  // the config file exports a function returning the config, a config object or an array of configs
  let webpackConfig = typeof webpackConfigProvider === 'function' ? webpackConfigProvider(null, webpackArgs) : webpackConfigProvider;
  if (Array.isArray(webpackConfig)) {
    webpackConfig = webpackConfig[0];
  }

  // No need to create declarations for tests
  webpackConfig.plugins = webpackConfig.plugins?.map(plugin => withEmitDeclarations(plugin, false));

  if (webpackConfig.optimization) {
    // create a single spec bundle
    delete webpackConfig.optimization.splitChunks;
    delete webpackConfig.optimization.runtimeChunk;
  }

  // Don't create a library, it would create an error during test run (module not found)
  delete webpackConfig.output?.library;

  if (webpackConfig.externals) {
    // Remove externals, so they don't have to be provided.
    webpackConfig.externals = {};
  }

  // jquery is loaded as helper. Resolve imports of jquery to an ES module exporting the global jQuery, so that default and namespace imports work in every module.
  webpackConfig.resolve ||= {};
  webpackConfig.resolve.alias = {
    ...webpackConfig.resolve.alias,
    'jquery$': path.join(__dirname, 'test-support', 'jquery-global.mjs')
  };

  const resolvedSpecEntryPoint = searchSpecEntryPoint(specEntryPoint);
  webpackConfig.entry = {[scoutBuildConstants.testBundleName]: resolvedSpecEntryPoint};

  // use a separate output directory so that the regular output directories are not polluted with test artifacts
  webpackConfig.output = webpackConfig.output || {};
  webpackConfig.output.path = path.resolve(scoutBuildConstants.outDir.target, scoutBuildConstants.outDir.distTest, scoutBuildConstants.outSubDir.testSpec);
  webpackConfig.output.filename = scoutBuildConstants.jsFilename.development;
  webpackConfig.output.clean = true;
  webpackConfig.watch = !!webpackArgs.watch;

  webpackConfig.plugins ||= [];
  // inline source maps (no filename), used by stackTraceMapper.js. The other options of the module are kept (_args: the options passed to the constructor of a Rspack plugin).
  webpackConfig.plugins = webpackConfig.plugins.map(plugin => {
    if (!(plugin instanceof SourceMapDevToolPlugin)) {
      return plugin;
    }
    if (!Array.isArray(plugin._args)) {
      throw new Error('The options of the SourceMapDevToolPlugin are not accessible.');
    }
    const {filename, ...options} = plugin._args[0] || {};
    return new SourceMapDevToolPlugin(options);
  });

  // nonce-variable must always be processed as the build-output is used in the browser
  const importMeta = webpackConfig.module?.parser?.javascript?.importMeta;
  if (importMeta && typeof importMeta === 'object') {
    delete importMeta.rspackNonce;
    if (!Object.keys(importMeta).length) {
      delete webpackConfig.module.parser.javascript.importMeta;
    }
  }

  const helpers = [
    require.resolve('jasmine-ajax'),
    require.resolve('jquery'),
    require.resolve('sourcemapped-stacktrace'),
    path.join(__dirname, 'test-support', 'resources', 'stackTraceMapper.js'),
    path.join(__dirname, 'test-support', 'resources', 'JasmineScout.css')
  ];

  const scoutExternals = findScoutExternals();
  if (scoutExternals.length) {
    for (const external of scoutExternals) {
      // mark scout external as external and load the prebuilt file as helper
      webpackConfig.externals ||= {};
      webpackConfig.externals[external.moduleName] = scoutBuildConstants.scoutNamespace;
      helpers.push(external.path);
    }
  }

  Object.assign(config, {
    webpack: webpackConfig,
    specEntryPoint: resolvedSpecEntryPoint,
    helpers,
    resources: {},
    jasmine: {
      random: false
    },
    headless: true,
    parallel: null,
    openBrowser: true,
    port: 9876,
    junitReportDir: 'test-results'
  });
};

function searchSpecEntryPoint(specEntryPoint) {
  if (specEntryPoint) {
    return path.resolve(specEntryPoint);
  }
  let defaultTypescriptIndex = path.resolve(scoutBuildConstants.sourceDir.plain.test, 'test-index.ts');
  if (fs.existsSync(defaultTypescriptIndex)) {
    return defaultTypescriptIndex;
  }
  return path.resolve(scoutBuildConstants.sourceDir.plain.test, 'test-index.js');
}

function findScoutExternals() {
  const esmJsFileExtension = '.esm.js';
  const jsFileExtension = '.js';

  // check whether scout browser build exists
  const scoutEsmPath = resolveFromModule('@eclipse-scout/core');
  if (!scoutEsmPath?.endsWith(esmJsFileExtension)) {
    return [];
  }
  const scoutExternalPath = scoutEsmPath.substring(0, scoutEsmPath.length - esmJsFileExtension.length) + jsFileExtension;
  if (!fs.existsSync(scoutExternalPath)) {
    return [];
  }

  // check whether testing browser build exists
  const testingEsmPath = resolveFromModule('@eclipse-scout/core/testing');
  if (!testingEsmPath?.endsWith(esmJsFileExtension)) {
    return [];
  }
  const testingExternalPath = testingEsmPath.substring(0, testingEsmPath.length - esmJsFileExtension.length) + jsFileExtension;
  if (!fs.existsSync(testingExternalPath)) {
    return [];
  }

  return [
    {path: scoutExternalPath, moduleName: '@eclipse-scout/core'},
    {path: testingExternalPath, moduleName: '@eclipse-scout/core/testing'}
  ];
}

/**
 * @returns {string|null} the path of the given dependency of the module in the current working directory, null if it is not available
 */
function resolveFromModule(request) {
  try {
    return require.resolve(request, {paths: [process.cwd()]});
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND' || err.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED') {
      return null;
    }
    throw err;
  }
}
