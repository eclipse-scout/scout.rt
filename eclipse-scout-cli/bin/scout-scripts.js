#!/usr/bin/env node
/*
 * Copyright (c) 2010, 2023 BSI Business Systems Integration AG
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
const fs = require('fs');
const path = require('path');
const scoutBuildConstants = require('./../scripts/constants');
const webpackConfigFileName = './webpack.config.js';
const webpackCustomConfigFileName = './webpack.config.custom.js';
const webpackYargsOptions = {
  boolean: ['progress', 'profile', 'clean', 'watch', 'cyclonedxSkip'],
  array: ['resDirArray', 'themes']
};
const buildYargsOptions = {
  array: ['run'],
  default: {run: []}
};
const testYargsOptions = prepareTestYargsOptions();

let buildArgs = parser(argv, buildYargsOptions);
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
    runWebpack(args);
    break;
  }
  case 'build:prod': {
    const args = parser(argv, webpackYargsOptions);
    args.mode = scoutBuildConstants.mode.production;
    runWebpack(args);
    break;
  }
  case 'build:dev:watch': {
    const args = parser(argv, webpackYargsOptions);
    args.mode = scoutBuildConstants.mode.development;
    args.watch = true;
    args.clean = true; // prevents errors because of old output folders in the development environment
    runWebpack(args);
    break;
  }
  default:
    console.log(`❓ Unknown script "${script}"`);
    process.exitCode = 1;
    break;
}

function runBuilds(args) {
  const {execFileSync} = require('child_process');
  const forwardedArgs = removeRunArgs(argv);
  for (let type of args.run) {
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
 * @returns {string[]} the given command line arguments without the --run argument and its values
 */
function removeRunArgs(args) {
  const result = [];
  let isRunValue = false;
  for (const arg of args) {
    if (arg === '--run') {
      isRunValue = true;
      continue;
    }
    if (isRunValue && !arg.startsWith('-')) {
      continue;
    }
    isRunValue = false;
    if (!arg.startsWith('--run=')) {
      result.push(arg);
    }
  }
  return result;
}

function runWebpack(args) {
  const configFilePath = readWebpackConfig();
  if (!configFilePath) {
    return;
  }
  const {compiler, statsConfig} = createWebpackCompiler(configFilePath, args);
  if (args.watch) {
    compiler.watch({}, (err, stats) => logWebpack(err, stats, statsConfig));
  } else {
    compiler.run((err, stats) => {
      logWebpack(err, stats, statsConfig);
      compiler.close(closeErr => {
        if (closeErr) {
          console.error(closeErr);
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
    console.log(`⏭️ Skipping webpack build (config file ${webpackConfigFileName} not found)`);
    return;
  }
  return configFilePath;
}

function createWebpackCompiler(configFilePath, args) {
  const webpack = require('webpack');
  const conf = require(configFilePath);
  // the config file exports a function returning the config, a config object or an array of configs
  const webpackConfig = typeof conf === 'function' ? conf(args.env, args) : conf;
  const statsConfig = args.stats || webpackConfig.stats;
  const compiler = webpack(webpackConfig);
  return {compiler, statsConfig};
}

function logWebpack(err, stats, statsConfig) {
  if (err) {
    console.error(err);
    process.exitCode = 2; // let the webpack build fail on errors
    return;
  }
  if (stats.hasErrors()) {
    process.exitCode = 1; // let the webpack build fail on errors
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
  const result = {
    string: ['filter', 'junitReportDir'],
    boolean: ['headless', 'openBrowser'],
    number: ['port']
  };
  for (let [key, value] of Object.entries(webpackYargsOptions)) {
    value = value.map(elem => 'webpackArgs.' + elem);
    result[key] = [...(result[key] || []), ...value];
  }
  return result;
}
