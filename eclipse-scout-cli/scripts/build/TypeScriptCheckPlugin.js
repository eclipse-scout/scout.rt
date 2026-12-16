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
const {execFile, spawn} = require('node:child_process');
const {existsSync} = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const {stripVTControlCharacters} = require('node:util');
const scoutBuildConstants = require('../constants');
const pluginName = 'TypeScriptCheckPlugin';
const {TSC} = require('../tsc');
// e.g. "src/App.ts(10,5): error TS2322: Type 'string' is not assignable to type 'number'." or "error TS5023: Unknown compiler option 'x'."
const DIAGNOSTIC_START_PATTERN = /^(?:\S.*\(\d+,\d+\))?\s*(?::\s*)?(?:error|warning) TS\d+:/;
// e.g. "[03:46:31 PM] Starting compilation in watch mode..." or "03:46:31 PM - File change detected. Starting incremental compilation..."
const WATCH_START_MESSAGES = ['Starting compilation in watch mode...', 'Starting incremental compilation...'];
// e.g. "[03:46:35 PM] Found 0 errors. Watching for file changes."
const WATCH_END_MESSAGE = 'Watching for file changes.';
// written by tsc --listEmittedFiles, e.g. "TSFILE: /path/to/module/dist/d.ts/src/main/js/index.d.ts"
const EMITTED_FILE_PREFIX = 'TSFILE: ';
// tsc ignores SIGTERM and SIGINT while it checks
const KILL_SIGNAL = 'SIGKILL';
// the running tsc processes of all plugins
const tscProcesses = new Set();
process.on('exit', () => tscProcesses.forEach(tscProcess => tscProcess.kill(KILL_SIGNAL)));

/**
 * @typedef {object} CheckResult
 * @property {string[]} diagnostics the type errors reported by tsc
 * @property {string} [failure] the reason why the types could not be checked (e.g. tsc could not be started)
 * @property {boolean} [cancelled] true if tsc was stopped by {@link TypeScriptCheckPlugin.stopAll}
 * @property {number} durationMs
 */

/**
 * Checks the types of the module with the TypeScript compiler (tsc) and optionally emits the declaration files.
 *
 * - Blocking (async = false): tsc runs in parallel to each build. Its errors are added to the compilation, so the build fails on type errors.
 * - Asynchronous (async = true): tsc runs in the background and logs its result to the console. In watch mode, tsc runs in its own watch mode.
 *
 * Declarations are emitted only by builds without watch mode and only if they are enabled in the tsconfig (declaration: true).
 * They are written relative to the module directory (rootDir). The declarations of the files in declarationExcludeDirs are removed after the check.
 */
class TypeScriptCheckPlugin {

  static _stopped = false; // set by stopAll

  /**
   * @param {object} options
   * @param {string} options.configFile the tsconfig file. If it does not exist, a tsconfig extending the given defaultConfigFile is created.
   * @param {string} options.defaultConfigFile the tsconfig used as base if the module has no tsconfig.
   * @param {string[]} options.defaultInclude the include patterns (relative to the module directory) used if the module has no tsconfig.
   * @param {string[]} [options.declarationExcludeDirs] the directories (relative to the module directory) whose files are checked but get no declarations, e.g. the specs. Default is none.
   * @param {boolean} [options.async] true to check the types in the background without failing the build. Default is false.
   * @param {boolean} [options.emitDeclarations] true to emit the declarations if enabled in the tsconfig (except in watch mode). Default is false.
   */
  constructor(options) {
    this.options = {async: false, emitDeclarations: false, declarationExcludeDirs: [], ...options};
    this._checkProcess = null;
    this._watchProcess = null;
    this._watchStarted = false;
    this._watchOutput = [];
    this._pendingLogs = [];
    this._compiling = false;
    this._result = null;
  }

  /**
   * Stops the tsc processes of all plugins and prevents new ones, e.g. before closing the watching on termination.
   * A compilation waiting for a stopped check is completed without its result.
   */
  static stopAll() {
    TypeScriptCheckPlugin._stopped = true;
    tscProcesses.forEach(tscProcess => {
      tscProcess.cancelled = true;
      tscProcess.kill(KILL_SIGNAL);
    });
  }

  /**
   * Starts a tsc process. It is killed when the build process exits.
   * @param {function(): ChildProcess} start
   * @returns {ChildProcess}
   */
  static _startTsc(start) {
    if (TypeScriptCheckPlugin._stopped) {
      throw cancelledError();
    }
    const tscProcess = start();
    tscProcesses.add(tscProcess);
    const remove = () => tscProcesses.delete(tscProcess);
    tscProcess.once('exit', remove);
    tscProcess.once('error', remove);
    return tscProcess;
  }

  apply(compiler) {
    if (this.options.async) {
      compiler.hooks.run.tap(pluginName, () => {
        this._compiling = true;
        this._logAfterCompilation(() => console.log('⏳ Type check started'));
        this._check(this.options.emitDeclarations).then(result => this._logAfterCompilation(() => this._log(result)));
      });
      compiler.hooks.watchRun.tap(pluginName, () => {
        this._compiling = true;
        this._startWatch().catch(error => {
          this._stopWatch();
          if (!error.cancelled) {
            this._logAfterCompilation(() => this._logFailure(error.message));
          }
        });
      });
      // the result of the check is written after the compilation, so it does not interrupt the progress and the stats
      const writePendingLogs = () => setImmediate(() => {
        this._compiling = false;
        this._pendingLogs.splice(0).forEach(log => log());
      });
      compiler.hooks.done.tap(pluginName, writePendingLogs);
      compiler.hooks.failed.tap(pluginName, writePendingLogs);
      compiler.hooks.watchClose.tap(pluginName, () => this._stopWatch());
      compiler.hooks.shutdown.tap(pluginName, () => this._stopWatch());
      return;
    }

    // async = false: tsc runs in parallel to the module build and build waits for the result
    const start = emitDeclarations => {
      this._cancelCheck();
      this._result = this._check(emitDeclarations);
    };
    compiler.hooks.run.tap(pluginName, () => start(this.options.emitDeclarations));
    compiler.hooks.watchRun.tap(pluginName, () => start(false));
    compiler.hooks.afterCompile.tapPromise(pluginName, async compilation => {
      if (compilation.compiler.isChild()) {
        return;
      }
      const result = await this._result;
      if (result.cancelled) {
        return;
      }
      if (result.failure) {
        const error = new compiler.rspack.WebpackError(`Type check failed: ${result.failure}`);
        error.name = 'TypeScriptCheckError';
        error.hideStack = true;
        compilation.errors.push(error);
      }
      for (const diagnostic of result.diagnostics) {
        const error = new compiler.rspack.WebpackError(diagnostic);
        error.name = 'TypeScriptError';
        error.hideStack = true;
        compilation.errors.push(error);
      }
    });
  }

  /**
   * @param {boolean} [emitDeclarations] true to emit the declarations if enabled in the tsconfig
   * @returns {Promise<CheckResult>} the result of tsc. Never rejected.
   */
  _check(emitDeclarations = false) {
    return this._createCommand(emitDeclarations)
      .then(command => this._runTsc(command))
      .catch(error => error.cancelled ? {diagnostics: [], cancelled: true, durationMs: 0} : this._failureResult(error.message, 0));
  }

  /**
   * @param {string} failure the reason why the types could not be checked
   * @param {number} durationMs
   * @returns {CheckResult}
   */
  _failureResult(failure, durationMs) {
    return {diagnostics: [], failure, durationMs};
  }

  /**
   * @typedef {object} TscCommand
   * @property {string[]} args the command line arguments for tsc
   * @property {string[]} excludedDeclarationDirs the absolute paths of the directories whose emitted declarations are removed after the check
   */

  /**
   * @param {boolean} emitDeclarations true to emit the declarations if enabled in the tsconfig
   * @returns {Promise<TscCommand>}
   */
  async _createCommand(emitDeclarations) {
    const configFile = await this._ensureConfigFile();
    const args = ['--project', configFile];
    const compilerOptions = emitDeclarations ? await this._readCompilerOptions(configFile) : {};
    if (!compilerOptions.declaration && !compilerOptions.composite) {
      args.push('--noEmit');
      return {args, excludedDeclarationDirs: []};
    }
    args.push('--noEmit', 'false', '--emitDeclarationOnly', '--rootDir', process.cwd(), '--listEmittedFiles');
    return {args, excludedDeclarationDirs: this._computeExcludedDeclarationDirs(configFile, compilerOptions)};
  }

  /**
   * @returns {string[]} the directories the declarations of the declarationExcludeDirs are written to.
   */
  _computeExcludedDeclarationDirs(configFile, compilerOptions) {
    const declarationDir = compilerOptions.declarationDir || compilerOptions.outDir;
    // tsc --showConfig writes the paths relative to the tsconfig. Without declarationDir and outDir, the declarations are written next to the source files (rootDir).
    const declarationRoot = declarationDir ? path.resolve(path.dirname(configFile), declarationDir) : process.cwd();
    return this.options.declarationExcludeDirs.map(dir => path.resolve(declarationRoot, dir));
  }

  /**
   * Removes the emitted files located in one of the given directories.
   * @param {string[]} emittedFiles
   * @param {string[]} dirs
   * @returns {Promise}
   */
  _removeExcludedDeclarations(emittedFiles, dirs) {
    const excludedFiles = emittedFiles.filter(file => dirs.some(dir => !path.relative(dir, file).startsWith('..')));
    return Promise.all(excludedFiles.map(file => fs.rm(file, {force: true})));
  }

  /**
   * @returns {Promise<string>} the tsconfig of the module. Creates one in the target folder if the module has none.
   */
  async _ensureConfigFile() {
    const configFile = path.resolve(this.options.configFile);
    if (existsSync(configFile)) {
      return configFile;
    }
    const generatedConfigFile = path.resolve(scoutBuildConstants.outDir.target, 'tsconfig.type-check.json');
    const config = {
      extends: this.options.defaultConfigFile,
      include: this.options.defaultInclude.map(pattern => path.resolve(pattern).replaceAll('\\', '/'))
    };
    await fs.mkdir(path.dirname(generatedConfigFile), {recursive: true});
    await fs.writeFile(generatedConfigFile, JSON.stringify(config, null, 2));
    return generatedConfigFile;
  }

  /**
   * @returns {Promise<object>} the resolved compiler options of the given tsconfig
   */
  async _readCompilerOptions(configFile) {
    const {stdout} = await this._execTsc(['--showConfig', '--project', configFile]);
    return JSON.parse(stdout).compilerOptions || {};
  }

  /**
   * Runs tsc. It is killed if the build process exits before tsc is done.
   * @param {string[]} args
   * @param {function(ChildProcess)} [onStart] called with the started tsc process
   * @returns {Promise<{stdout: string, exitCode: number|string}>} exitCode: the signal or error code if tsc was terminated. Rejected with an error with cancelled = true if tsc was stopped by {@link stopAll} or {@link _cancelCheck}.
   */
  _execTsc(args, onStart) {
    return new Promise((resolve, reject) => {
      const checkProcess = TypeScriptCheckPlugin._startTsc(() => execFile(TSC.file, [...TSC.args, ...args], {maxBuffer: 64 * 1024 * 1024, killSignal: KILL_SIGNAL}, (error, stdout, stderr) => {
        if (checkProcess.cancelled) {
          reject(cancelledError());
          return;
        }
        if (error && !stdout) {
          reject(new Error(`tsc ${args.join(' ')} failed: ${stderr || error.message}`));
          return;
        }
        // the exit code is a string if tsc was terminated: the signal (e.g. SIGKILL) or the error code of execFile (e.g. ERR_CHILD_PROCESS_STDIO_MAXBUFFER)
        resolve({stdout, exitCode: error ? (error.code ?? error.signal ?? 1) : 0});
      }));
      onStart?.(checkProcess);
    });
  }

  /**
   * Stops the running check of the blocking mode, whose result is no longer needed.
   */
  _cancelCheck() {
    if (this._checkProcess) {
      this._checkProcess.cancelled = true;
      this._checkProcess.kill(KILL_SIGNAL);
      this._checkProcess = null;
    }
  }

  /**
   * @param {TscCommand} command
   * @returns {Promise<CheckResult>}
   */
  async _runTsc({args, excludedDeclarationDirs}) {
    const start = Date.now();
    let checkProcess;
    try {
      // plain output without colors and code frames, parsed by _parseOutput
      const {stdout, exitCode} = await this._execTsc([...args, '--pretty', 'false'], startedProcess => {
        checkProcess = startedProcess;
        this._checkProcess = startedProcess;
      });
      const {diagnostics, emittedFiles, messages} = this._parseOutput(stdout);
      await this._removeExcludedDeclarations(emittedFiles, excludedDeclarationDirs);
      if (typeof exitCode === 'string') {
        return this._failureResult(`tsc was terminated (${exitCode})`, Date.now() - start); // the diagnostics might be incomplete
      }
      if (exitCode && !diagnostics.length) {
        return this._failureResult(`tsc exited with code ${exitCode}: ${messages}`, Date.now() - start);
      }
      return {diagnostics, durationMs: Date.now() - start};
    } finally {
      if (this._checkProcess === checkProcess) {
        this._checkProcess = null;
      }
    }
  }

  /**
   * Splits the output of tsc (pretty = false) into the diagnostics and the emitted files. Lines not starting a diagnostic belong to the previous one.
   * @returns {{diagnostics: string[], emittedFiles: string[], messages: string}} messages: the output without the emitted files.
   */
  _parseOutput(output) {
    const diagnostics = [];
    const emittedFiles = [];
    const messages = [];
    for (const line of output.split(/\r?\n/)) {
      if (line.startsWith(EMITTED_FILE_PREFIX)) {
        emittedFiles.push(path.resolve(line.slice(EMITTED_FILE_PREFIX.length)));
        continue;
      }
      messages.push(line);
      if (DIAGNOSTIC_START_PATTERN.test(line)) {
        diagnostics.push(line);
      } else if (diagnostics.length && line.trim()) {
        diagnostics[diagnostics.length - 1] += '\n' + line;
      }
    }
    return {diagnostics, emittedFiles, messages: messages.join('\n').trim()};
  }

  /**
   * @param {CheckResult} result
   */
  _log(result) {
    if (result.cancelled) {
      return;
    }
    if (result.failure) {
      this._logFailure(result.failure);
    } else if (result.diagnostics.length) {
      console.error(`❌ Type check found ${result.diagnostics.length} error(s) in ${result.durationMs} ms:\n${result.diagnostics.join('\n')}`);
    } else {
      console.log(`🎉 Type check completed without errors in ${result.durationMs} ms`);
    }
  }

  /**
   * @param {string} failure the reason why the types could not be checked
   */
  _logFailure(failure) {
    console.error(`💥 Type check failed: ${failure}`);
  }

  async _startWatch() {
    if (this._watchStarted) {
      return;
    }
    this._watchStarted = true;
    const {args} = await this._createCommand(false);
    if (!this._watchStarted) {
      return; // stopped in the meantime
    }
    const prettyArgs = process.stdout.isTTY ? ['--pretty'] : [];
    const watchProcess = TypeScriptCheckPlugin._startTsc(() => spawn(TSC.file, [...TSC.args, ...args, ...prettyArgs, '--watch', '--preserveWatchOutput'], {stdio: ['ignore', 'pipe', 'inherit']}));
    this._watchProcess = watchProcess;
    readline.createInterface({input: watchProcess.stdout, crlfDelay: Infinity}).on('line', line => watchProcess.cancelled || this._onWatchOutput(line));
    watchProcess.on('error', error => {
      this._onWatchProcessEnd(watchProcess);
      this._logAfterCompilation(() => this._logFailure(error.message));
    });
    // emitted after the output has been read
    watchProcess.on('close', (code, signal) => {
      if (!watchProcess.cancelled) {
        this._writeWatchOutput();
      }
      if (this._onWatchProcessEnd(watchProcess) && !watchProcess.cancelled) {
        this._logAfterCompilation(() => this._logFailure(`tsc --watch exited unexpectedly (${signal || 'exit code ' + code}). It is restarted on the next build.`));
      }
    });
  }

  /**
   * Collects the lines written by tsc --watch. The output of a check is written as a whole after its last line.
   * The message announcing a check is written on its own.
   */
  _onWatchOutput(line) {
    const text = stripVTControlCharacters(line).trim();
    if (WATCH_START_MESSAGES.some(message => text.endsWith(message))) {
      this._logAfterCompilation(() => console.log(line));
      return;
    }
    this._watchOutput.push(line);
    if (text.endsWith(WATCH_END_MESSAGE)) {
      this._writeWatchOutput();
    }
  }

  /**
   * Writes the collected lines without leading and trailing blank lines.
   */
  _writeWatchOutput() {
    const lines = this._watchOutput;
    this._watchOutput = [];
    let start = 0;
    let end = lines.length;
    while (start < end && !lines[start].trim()) {
      start++;
    }
    while (end > start && !lines[end - 1].trim()) {
      end--;
    }
    const output = lines.slice(start, end).join('\n');
    if (output.trim()) {
      this._logAfterCompilation(() => console.log(output));
    }
  }

  /**
   * Logs immediately if no compilation is running. Otherwise, the log is written when the compilation is done.
   * @param {function()} log
   */
  _logAfterCompilation(log) {
    if (this._compiling) {
      this._pendingLogs.push(log);
    } else {
      log();
    }
  }

  /**
   * Resets the watch state if the given process is the current watch process: the next compilation starts a new one.
   * @returns {boolean} false if the given process has been stopped by _stopWatch or replaced by a new watch process.
   */
  _onWatchProcessEnd(watchProcess) {
    if (this._watchProcess !== watchProcess) {
      return false;
    }
    this._watchProcess = null;
    this._watchStarted = false;
    return true;
  }

  _stopWatch() {
    this._watchStarted = false;
    if (this._watchProcess) {
      this._watchProcess.cancelled = true;
      this._watchProcess.kill(KILL_SIGNAL);
      this._watchProcess = null;
    }
    this._watchOutput = [];
  }
}

module.exports = TypeScriptCheckPlugin;

function cancelledError() {
  return Object.assign(new Error('Type check cancelled'), {cancelled: true});
}

