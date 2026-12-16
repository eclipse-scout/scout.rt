#!/usr/bin/env node
/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

// argv[0] path to node
// argv[1] path to js file
// argv[2] name of called script
// argv[3..n] arguments for the script
const script = process.argv[2];
const argv = process.argv.slice(3);
const parser = require('yargs-parser');
const fs = require('node:fs');
const path = require('node:path');
const scoutBuildConstants = require('./../scripts/constants');
const {onTermination} = require('./../scripts/termination');
const webpackConfigFileName = './webpack.config.js';
const webpackCustomConfigFileName = './webpack.config.custom.js';
const webpackYargsOptions = {
  boolean: ['progress', 'profile', 'clean', 'watch', 'cyclonedxSkip'],
  string: ['cyclonedxVersion'],
  array: ['resDirArray', 'themes']
};
const buildYargsOptions = {
  array: ['run'],
  default: {run: []}
};
const testYargsOptions = prepareTestYargsOptions();

const buildArgs = parser(argv, buildYargsOptions);
if (buildArgs.run.length > 1) {
  runBuilds(buildArgs);
  return;
}

switch (script) {
  case 'test-server:start': {
    require('../scripts/test-support/test-runner').startTestServer(parser(argv, testYargsOptions));
    break;
  }
  case 'test-server:stop': {
    require('../scripts/test-support/test-runner').stopTestServer(parser(argv, testYargsOptions));
    break;
  }
  case 'test:ci': {
    const args = parser(argv, testYargsOptions);
    args.webpackArgs = {progress: false, ...args.webpackArgs, watch: false};
    require('../scripts/test-support/test-runner').runTests(args);
    break;
  }
  case 'build:dev': {
    const args = parser(argv, webpackYargsOptions);
    args.mode = scoutBuildConstants.mode.development;
    runBuild(args);
    break;
  }
  case 'build:prod': {
    const args = parser(argv, webpackYargsOptions);
    args.mode = scoutBuildConstants.mode.production;
    runBuild(args);
    break;
  }
  case 'build:dev:watch': {
    const args = parser(argv, webpackYargsOptions);
    args.mode = scoutBuildConstants.mode.development;
    args.watch = true;
    args.clean = true; // prevents errors because of old output folders in the development environment
    runBuild(args);
    break;
  }
  default:
    console.log(`❓ Unknown script "${script}"`);
    process.exitCode = 1;
    break;
}

function runBuilds(args) {
  const {execFileSync} = require('node:child_process');
  const defaultRunArgs = removeArgs(argv, ['run'], true);
  // the default run checks all files of the module
  const additionalRunArgs = args.run.includes(scoutBuildConstants.run.default) ? removeArgs(defaultRunArgs, ['typeCheck', 'type-check']) : defaultRunArgs;
  for (let type of args.run) {
    const forwardedArgs = type === scoutBuildConstants.run.default ? defaultRunArgs : additionalRunArgs;
    console.log(`🚀 Starting ${type} build` + (forwardedArgs.length ? ` with args ${forwardedArgs.join(' ')}` : ''));
    try {
      execFileSync(process.execPath, [__filename, script, '--run', type, ...forwardedArgs], {stdio: 'inherit'});
    } catch (err) {
      // the output of the failed build is already printed
      console.error(`💥 ${type} build failed` + (err.status ? ` with exit code ${err.status}` : `: ${err.message}`));
      process.exitCode = err.status || 1;
      return;
    }
  }
}

/**
 * @param {string[]} args
 * @param {string[]} names the names of the argument, e.g. its camel case and kebab case name
 * @param {boolean} [multipleValues] true if the argument may have multiple values. Default is false.
 * @returns {string[]} the given command line arguments without the argument and its values
 */
function removeArgs(args, names, multipleValues = false) {
  const result = [];
  let isValue = false;
  for (const arg of args) {
    if (names.some(name => arg === '--' + name)) {
      isValue = true;
      continue;
    }
    if (names.some(name => arg.startsWith(`--${name}=`))) {
      isValue = multipleValues; // e.g. --run=default global
      continue;
    }
    if (isValue && !arg.startsWith('-')) {
      isValue = multipleValues;
      continue;
    }
    isValue = false;
    result.push(arg);
  }
  return result;
}

function runBuild(args) {
  const configFilePath = readWebpackConfig();
  if (!configFilePath) {
    return;
  }
  const {compiler, statsConfig} = createCompiler(configFilePath, args);
  if (args.watch) {
    const watching = compiler.watch({}, (err, stats) => logStats(err, stats, statsConfig));
    onTermination(() => {
      require('./../scripts/build/TypeScriptCheckPlugin').stopAll(); // a running compilation waits for its type check, the watching closes after it
      return new Promise((resolve, reject) => watching.close(err => err ? reject(err) : resolve()));
    });
  } else {
    onTermination(); // exits the process on SIGINT or SIGTERM, which stops the child processes (e.g. tsc)
    compiler.run((err, stats) => {
      logStats(err, stats, statsConfig);
      compiler.close(closeErr => {
        if (closeErr) {
          console.error('💥 Unable to close the compiler:', closeErr);
          process.exitCode = 2;
        }
      });
    });
  }
}

function readWebpackConfig() {
  let configFilePath;
  const devConfigFilePath = path.resolve(webpackCustomConfigFileName);
  if (fs.existsSync(devConfigFilePath)) {
    console.log(`📄 Reading config from ${webpackCustomConfigFileName}`);
    configFilePath = devConfigFilePath;
  } else {
    configFilePath = path.resolve(webpackConfigFileName);
  }
  if (!fs.existsSync(configFilePath)) {
    // No config file found -> abort
    console.log(`⏭️ Skipping build (config file ${webpackConfigFileName} not found)`);
    return;
  }
  return configFilePath;
}

function createCompiler(configFilePath, args) {
  const {rspack} = require('@rspack/core');
  const conf = require(configFilePath);
  // the config file exports a function returning the config, a config object or an array of configs
  const config = typeof conf === 'function' ? conf(args.env, args) : conf;
  const statsConfig = args.stats || config.stats;
  const compiler = rspack(config);
  return {compiler, statsConfig};
}

function logStats(err, stats, statsConfig) {
  if (err) {
    console.error('💥 Build failed:', err);
    process.exitCode = 2; // let the build fail on errors
    return;
  }
  if (stats.hasErrors()) {
    process.exitCode = 1; // let the build fail on errors
  }
  console.log(stats.toString(toStatsOptions(statsConfig)) + '\n\n');
}

/**
 * @returns {object} the stats options for the given stats config (preset, boolean or options object). Errors are always shown.
 */
function toStatsOptions(statsConfig) {
  let options = statsConfig;
  if (typeof options === 'string') {
    options = {preset: options};
  } else if (typeof options === 'boolean') {
    options = {preset: options ? 'normal' : 'none'};
  }
  return {...options, errors: true, colors: true};
}

/**
 * Options of the test arguments: the webpack arguments prefixed with webpackArgs and the test arguments (see test-defaults.js).
 */
function prepareTestYargsOptions() {
  const result = {...scoutBuildConstants.testArgs};
  for (let [key, value] of Object.entries(webpackYargsOptions)) {
    value = value.map(elem => 'webpackArgs.' + elem);
    result[key] = [...(result[key] || []), ...value];
  }
  return result;
}
