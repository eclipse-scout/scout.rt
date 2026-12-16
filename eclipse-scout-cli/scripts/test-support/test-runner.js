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
const os = require('node:os');
const path = require('node:path');
const scoutBuildConstants = require('../constants');
const CdpDriver = require('./CdpDriver');
const JasmineJUnitReporter = require('./JasmineJUnitReporter');
const ParallelResultMerger = require('./ParallelResultMerger');
const {onTermination} = require('../termination');

const STOP_PATH = '/__scout__/stop';
// request header required by the stop endpoint
const STOP_HEADER = 'x-scout-stop-test-server';
// IPv4 address the test server listens on and receives its requests at
const HOST = '127.0.0.1';
// files of the resources directory loaded before jasmine-core
const PRELOAD_FILES = ['unhandledRejectionFilter.js'];
// subdirectory of the URL path of jasmine-core ('/__jasmine__') serving the PRELOAD_FILES
const PRELOAD_DIR = 'scout';
// helper making each browser run a part of the specs if they are run in several browsers in parallel
const INSTANCE_FILTER = path.join(__dirname, 'resources', 'instanceFilter.js');
// memory reserved per browser running a part of the specs in parallel: the loaded spec bundle and its part of the objects created by the specs
const MEMORY_PER_INSTANCE = 1024 ** 3;
// memory reserved once for the objects created by the specs: they are split among the instances, so fewer instances need more memory each
const MEMORY_FOR_SPECS = 1024 ** 3;
// default maximum number of instances: more hardly reduce the duration (measured with the specs of @eclipse-scout/core), but cost memory
const MAX_DEFAULT_PARALLEL = 4;

const exitCodes = {
  success: 0,
  error: 3,
  testFailures: 4,
  buildError: 10
};

/**
 * Builds the specs of the module in the current working directory, runs them once in the browser and writes a JUnit report.
 * Logs the result and sets the exit code of the process: 0 if the tests could be executed (even if some failed), otherwise one of the exitCodes.
 *
 * @param {object} args command line arguments (see test-defaults.js for the available properties)
 */
async function runTests(args) {
  let exitCode;
  try {
    exitCode = await executeTests(args);
  } catch (err) {
    console.error('💥 Test execution failed:', err);
    exitCode = exitCodes.error;
  }
  if (exitCode === null) {
    return;
  }
  if (exitCode === exitCodes.success) {
    console.log('🏆 All tests passed.');
  } else if (exitCode === exitCodes.testFailures) {
    console.log('❌ There are test failures.');
    // the tests could be executed: the build continues even if tests fail
    process.exitCode = exitCodes.success;
  } else if (exitCode === exitCodes.buildError) {
    console.log('💥 Build of the spec bundle failed. See the build output for details.');
    process.exitCode = exitCode;
  } else {
    console.log(`💥 Error in test execution. Exit code: ${exitCode}.`);
    process.exitCode = exitCode;
  }
}

/**
 * @returns {Promise<number|null>} one of the exitCodes, null if the module has no test config
 */
async function executeTests(args) {
  const config = loadConfig(args);
  if (!config) {
    console.log(`⏭️ Skipping tests (config file ${scoutBuildConstants.testConfigFileName} not found)`);
    return null;
  }
  const configuredParallel = getConfiguredParallel(config);
  const removeTerminationHandler = onTermination(); // exits the process on SIGINT or SIGTERM, which stops the child processes (e.g. tsc)
  try {
    await build(config);
  } catch (err) {
    return exitCodes.buildError;
  } finally {
    removeTerminationHandler();
  }

  const instances = configuredParallel ?? (config.headless ? defaultParallelCount() : 1);
  const helperFiles = copyHelpers(instances > 1 ? [INSTANCE_FILTER, ...config.helpers] : config.helpers);
  const runnerConfig = createRunnerConfig(config, helperFiles);
  if (instances > 1 && (config.jasmine?.random ?? true) && config.jasmine?.seed == null) {
    // the same seed for all instances
    runnerConfig.seed = String(Math.random()).slice(-5);
  }
  const jbr = require('jasmine-browser-runner');
  let junitReporter = null;
  const createReporters = browserName => {
    junitReporter = new JasmineJUnitReporter(path.resolve(config.junitReportDir), browserName);
    return [createConsoleReporter(), junitReporter];
  };
  const result = await runWithChrome(jbr, runnerConfig, createReporters, config.headless, instances);
  console.log(`📊 JUnit report: ${junitReporter.file}`);
  return computeExitCode(result, junitReporter);
}

/**
 * @param {object} config the test config
 * @returns {number|null} the configured number of browsers running the specs in parallel, null if not configured
 */
function getConfiguredParallel(config) {
  if (config.parallel == null) {
    return null;
  }
  if (!Number.isInteger(config.parallel) || config.parallel < 1) {
    throw new Error(`Invalid value of parallel: ${config.parallel}. Must be a positive integer.`);
  }
  return config.parallel;
}

/**
 * @param {object} [resources] the available resources, determined by default
 * @param {number} [resources.cpus] the number of CPUs available to the process
 * @param {number} [resources.memory] the free memory in bytes, i.e. not used by other processes like the build, within the limit of a container if there is one
 * @returns {number} the number of browsers running a part of the specs in parallel: one per two CPUs, limited by the free memory
 * ({@link MEMORY_FOR_SPECS} plus {@link MEMORY_PER_INSTANCE} each) and by {@link MAX_DEFAULT_PARALLEL}
 */
function defaultParallelCount({cpus = os.availableParallelism(), memory = process.availableMemory()} = {}) {
  return Math.max(1, Math.min(MAX_DEFAULT_PARALLEL, Math.floor(cpus / 2), Math.floor((memory - MEMORY_FOR_SPECS) / MEMORY_PER_INSTANCE)));
}

/**
 * Builds the specs in watch mode, starts the test server and opens Chrome. The server is started after the first successful build,
 * the specs are executed again after every rebuild. Use the argument --openBrowser=false to start the server only.
 */
async function startTestServer(args) {
  const config = loadConfig({...args, webpackArgs: {...args.webpackArgs, watch: true}});
  if (!config) {
    console.log(`⏭️ Test server not started (config file ${scoutBuildConstants.testConfigFileName} not found)`);
    return;
  }
  const jbr = require('jasmine-browser-runner');
  let server = null;
  let driver = null;
  let watching = null;
  let runnerConfig = null;

  let stopping = null;
  const stop = () => {
    stopping ||= (async () => {
      console.log('🛑 Stopping test server');
      if (watching) {
        require('../build/TypeScriptCheckPlugin').stopAll();
        await new Promise(resolve => watching.close(resolve));
      }
      if (driver) {
        await driver.close();
      }
      if (server) {
        await server.stop();
      }
    })();
    return stopping;
  };
  onTermination(stop);

  let runQueue = Promise.resolve();
  const runSpecs = () => {
    runQueue = runQueue.then(async () => {
      if (!driver) {
        return;
      }
      try {
        const runner = new jbr.Runner({webdriver: driver, reporters: [createConsoleReporter()], host: serverUrl(server)});
        await runner.run(runnerConfig);
      } catch (err) {
        if (stopping) {
          return;
        }
        if (!driver.connectionClosed) {
          console.error('❌ Test run failed', err);
          return;
        }
        console.log(`🌐 The browser has been closed. Open ${serverUrl(server)}/ in a browser to run the specs.`);
        const closedDriver = driver;
        driver = null;
        await closedDriver.close();
      }
    });
  };

  const helperFiles = copyHelpers(config.helpers);
  await build(config, () => runSpecs(), startedWatching => {
    watching = startedWatching;
  });
  runnerConfig = createRunnerConfig(config, helperFiles, {
    [STOP_PATH]: (req, res) => {
      if (req.method !== 'POST' || req.headers[STOP_HEADER] !== 'true') {
        res.statusCode = 403;
        res.end();
        return;
      }
      res.end('Stopping test server');
      stop()
        .then(() => process.exit(exitCodes.success))
        .catch(err => {
          console.error('💥 Unable to stop the test server:', err);
          process.exit(exitCodes.error);
        });
    }
  }, config.port);
  server = new jbr.Server(runnerConfig);
  await server.start();
  console.log(`🧪 Test server running at ${serverUrl(server)}/ (append ?spec=<text> to run selected specs only)`);

  if (config.openBrowser) {
    try {
      driver = await CdpDriver.launch({headless: false});
    } catch (err) {
      console.warn(`⚠️ Unable to start Chrome, open ${serverUrl(server)}/ in a browser manually.`, err.message);
    }
  }
  runSpecs();
}

/**
 * Stops a test server started with startTestServer. The port is the argument --port or, if it is not set, read from the test config of the module in the current working directory.
 */
async function stopTestServer(args) {
  let port = args.port;
  if (port === undefined) {
    const config = loadConfig(args);
    if (!config) {
      console.log(`⏭️ No test server stopped (config file ${scoutBuildConstants.testConfigFileName} not found)`);
      return;
    }
    port = config.port;
  }
  try {
    // noinspection HttpUrlsUsage
    const response = await fetch(`http://${HOST}:${port}${STOP_PATH}`, {method: 'POST', headers: {[STOP_HEADER]: 'true'}});
    if (!response.ok) {
      console.log(`⚠️ Unable to stop the test server on port ${port}: HTTP ${response.status}`);
      process.exitCode = exitCodes.error;
      return;
    }
    console.log(`🛑 ${await response.text()}`);
  } catch (err) {
    if (err.cause?.code === 'ECONNREFUSED') {
      console.log(`💤 No test server running on port ${port}`);
      return;
    }
    console.log(`⚠️ Unable to stop the test server on port ${port}: ${err.cause?.message || err.message}`);
    process.exitCode = exitCodes.error;
  }
}

/**
 * Calls the function and sets the exit code of the process to {@link exitCodes.error} if it fails.
 */
async function withErrorExitCode(fn) {
  try {
    await fn();
  } catch (err) {
    console.error('💥', err);
    process.exitCode = exitCodes.error;
  }
}

/**
 * @returns {object|null} the test config of the module in the current working directory, null if there is no config file
 */
function loadConfig(args) {
  const configFile = path.resolve(scoutBuildConstants.testConfigFileName);
  if (!fs.existsSync(configFile)) {
    return null;
  }
  const config = {webpackArgs: args.webpackArgs || {}};
  require(configFile)(config);
  // command line arguments override the values of the config file
  for (const key of Object.values(scoutBuildConstants.testArgs).flat()) {
    if (args[key] !== undefined) {
      config[key] = args[key];
    }
  }
  return config;
}

/**
 * Builds the spec bundle. In watch mode, the returned promise is resolved after the first successful build, errors are logged only.
 * @param {object} config
 * @param {function} [onRebuild] called after each successful rebuild in watch mode
 * @param {function(object)} [onWatchStart] called with the rspack Watching instance as soon as watching starts, before the first build completes
 * @returns {Promise}
 */
function build(config, onRebuild, onWatchStart) {
  const {rspack} = require('@rspack/core');
  // watch mode is started with compiler.watch()
  const {watch, ...rspackConfig} = config.webpack;
  const compiler = rspack(rspackConfig);
  return new Promise((resolve, reject) => {
    let firstBuild = true;
    const done = (err, stats) => {
      if (err || stats.hasErrors()) {
        console.error('❌ Spec bundle errors:', err || '\n' + stats.toString({all: false, errors: true, colors: true}));
        if (watch) {
          console.log('👀 Waiting for file changes');
        } else {
          reject(new Error('Build of the spec bundle failed'));
        }
        return;
      }
      console.log(`🔨 Spec bundle built in ${stats.endTime - stats.startTime} ms`);
      if (firstBuild) {
        firstBuild = false;
        resolve();
      } else if (onRebuild) {
        onRebuild();
      }
    };
    if (watch) {
      onWatchStart?.(compiler.watch({}, done));
    } else {
      compiler.run((err, stats) => compiler.close(() => done(err, stats)));
    }
  });
}

/**
 * Copies each helper file and its source map to a separate subdirectory of the helpers directory of the test output, named after its index.
 * @returns {string[]} the paths of the copied helper files relative to the helpers directory, in the order of loading
 */
function copyHelpers(helpers) {
  const helpersDir = path.resolve(scoutBuildConstants.outDir.target, scoutBuildConstants.outDir.distTest, scoutBuildConstants.outSubDir.testHelpers);
  fs.rmSync(helpersDir, {recursive: true, force: true});
  return helpers.map((file, index) => {
    const subDir = String(index).padStart(2, '0');
    const fileName = path.basename(file);
    const targetDir = path.join(helpersDir, subDir);
    fs.mkdirSync(targetDir, {recursive: true});
    fs.copyFileSync(file, path.join(targetDir, fileName));
    if (fs.existsSync(file + '.map')) {
      fs.copyFileSync(file + '.map', path.join(targetDir, fileName + '.map'));
    }
    return `${subDir}/${fileName}`;
  });
}

/**
 * @param {object} config the test config
 * @param {string[]} helperFiles names of the helper files in the order of loading
 * @param {object} [additionalMiddleware] map of URL paths to middleware functions
 * @param {number} [port] port of the server, 0 to use a free port
 */
function createRunnerConfig(config, helperFiles, additionalMiddleware = {}, port = 0) {
  const serveStatic = require('serve-static');
  const distTestDir = path.resolve(scoutBuildConstants.outDir.target, scoutBuildConstants.outDir.distTest);
  const middleware = {
    ...additionalMiddleware,
    [`/__jasmine__/${PRELOAD_DIR}`]: serveStatic(path.join(__dirname, 'resources'))
  };
  for (const [url, dir] of Object.entries(config.resources)) {
    // the middleware paths of jasmine-browser-runner must not end with a slash
    middleware[removeTrailingSlashes(url)] = serveStatic(dir);
  }
  return {
    jasmineCore: createJasmineCore(),
    projectBaseDir: distTestDir,
    srcDir: scoutBuildConstants.outSubDir.testHelpers,
    srcFiles: helperFiles.filter(f => f.endsWith('.js')),
    cssFiles: helperFiles.filter(f => f.endsWith('.css')),
    specDir: scoutBuildConstants.outSubDir.testSpec,
    specFiles: [`${scoutBuildConstants.testBundleName}.js`],
    env: config.jasmine,
    middleware,
    listenAddress: HOST,
    hostname: HOST,
    port,
    filter: config.filter
  };
}

/**
 * Returns the jasmine-core used by jasmine-browser-runner with the files of {@link PRELOAD_FILES} prepended to its scripts.
 * The server serves the scripts of jasmine-core below '/__jasmine__', the preload files are served by the middleware at '/__jasmine__/{@link PRELOAD_DIR}'.
 */
function createJasmineCore() {
  const jbrDir = path.dirname(require.resolve('jasmine-browser-runner'));
  const jasmineCore = require(require.resolve('jasmine-core', {paths: [jbrDir]}));
  return {
    ...jasmineCore,
    files: {
      ...jasmineCore.files,
      jsFiles: [...PRELOAD_FILES.map(file => `${PRELOAD_DIR}/${file}`), ...jasmineCore.files.jsFiles]
    }
  };
}

/**
 * @returns {string} the URL without trailing slashes, except a URL consisting of slashes only, which is reduced to its first character, e.g. '/a//' -> '/a', '//' -> '/'
 */
function removeTrailingSlashes(url) {
  let end = url.length;
  while (end > 1 && url[end - 1] === '/') {
    end--;
  }
  return url.slice(0, end);
}

/**
 * Runs the specs in the given number of Chrome instances in parallel, each running a part of the specs.
 * @param {function(string): object[]} createReporters creates the Jasmine reporters for the browser name (see {@link CdpDriver.browserName})
 * @returns {Promise<object>} the result of the run (see jasmineDone), combined of all instances
 */
async function runWithChrome(jbr, runnerConfig, createReporters, headless, instances = 1) {
  const server = new jbr.Server(runnerConfig);
  await server.start();
  const launches = Array.from({length: instances}, () => CdpDriver.launch({headless}));
  // waits for the launches in progress, so that every launched instance is closed
  const closeDrivers = async () => {
    const results = await Promise.allSettled(launches);
    await Promise.all(results.filter(r => r.status === 'fulfilled').map(r => r.value.close()));
  };
  const removeTerminationHandler = onTermination(closeDrivers);
  try {
    const drivers = await Promise.all(launches);
    const host = serverUrl(server);
    const browserName = await drivers[0].browserName();
    const merger = new ParallelResultMerger(createReporters(browserName), instances);
    console.log(instances > 1 ? `🧪 Running tests in ${instances} instances of ${browserName}...` : `🧪 Running tests in ${browserName}...`);
    await Promise.all(drivers.map((driver, index) => {
      const webdriver = instances > 1 ? createInstanceDriver(driver, `${index}/${instances}`) : driver;
      return new jbr.Runner({webdriver, reporters: [merger], host}).run(runnerConfig).catch(err => {
        throw new Error(`Test run of instance ${index + 1}/${instances} failed: ${err.message}`, {cause: err});
      });
    }));
    return merger.result;
  } finally {
    removeTerminationHandler();
    await closeDrivers();
    await server.stop();
  }
}

/**
 * @param {string} instance the value of the URL parameter scoutInstance: '<index>/<count>' (see resources/instanceFilter.js)
 * @returns {object} the webdriver for the jasmine-browser-runner Runner of an instance: it adds the instance to the URL of the test page
 */
function createInstanceDriver(driver, instance) {
  return {
    get: url => {
      const instanceUrl = new URL(url);
      instanceUrl.searchParams.set('scoutInstance', instance);
      return driver.get(instanceUrl.href);
    },
    executeScript: script => driver.executeScript(script)
  };
}

function createConsoleReporter() {
  const SpecListConsoleReporter = require('./SpecListConsoleReporter');
  return new SpecListConsoleReporter();
}

function serverUrl(server) {
  return `${server.scheme()}://${HOST}:${server.port()}`;
}

function computeExitCode(result, junitReporter) {
  if (result.overallStatus === 'passed') {
    return exitCodes.success;
  }
  const loadError = (result.failedExpectations || []).some(f => f.globalErrorType === 'load');
  if (result.overallStatus === 'failed' && !loadError && junitReporter.stats.specs > 0) {
    return exitCodes.testFailures;
  }
  return exitCodes.error;
}

module.exports = {
  exitCodes,
  computeExitCode,
  defaultParallelCount,
  runTests,
  startTestServer: args => withErrorExitCode(() => startTestServer(args)),
  stopTestServer: args => withErrorExitCode(() => stopTestServer(args))
};
