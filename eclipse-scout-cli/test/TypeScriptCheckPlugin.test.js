/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {after, afterEach, before, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const scoutBuildConstants = require('../scripts/constants');
const TypeScriptCheckPlugin = require('../scripts/build/TypeScriptCheckPlugin');

/**
 * @returns {object} a compiler providing the hooks used by the plugin. call(name) runs the callbacks tapped to the hook with the given name.
 */
function createCompiler() {
  const tapsByHook = new Map();
  const hook = name => ({
    tap: (pluginName, callback) => tapsByHook.set(name, [...(tapsByHook.get(name) || []), callback]),
    tapPromise: (pluginName, callback) => tapsByHook.set(name, [...(tapsByHook.get(name) || []), callback])
  });
  return {
    hooks: {
      run: hook('run'),
      watchRun: hook('watchRun'),
      watchClose: hook('watchClose'),
      done: hook('done'),
      failed: hook('failed'),
      shutdown: hook('shutdown'),
      afterCompile: hook('afterCompile')
    },
    call: name => Promise.all((tapsByHook.get(name) || []).map(callback => callback())),
    callWith: (name, ...args) => Promise.all((tapsByHook.get(name) || []).map(callback => callback(...args)))
  };
}

/**
 * @returns {Promise<ChildProcess>} the watch process once it has been started by the plugin.
 */
async function waitForWatchProcess(plugin) {
  for (let i = 0; i < 200 && !plugin._watchProcess; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.ok(plugin._watchProcess, 'tsc --watch has not been started');
  return plugin._watchProcess;
}

describe('TypeScriptCheckPlugin', () => {
  let tempDir;
  let plugin;
  let compiler;
  let logs;
  let failures;

  before(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-type-check-'));
    fs.writeFileSync(path.join(tempDir, 'index.ts'), 'export const value: number = 1;\n');
    fs.writeFileSync(path.join(tempDir, 'tsconfig.json'), JSON.stringify({compilerOptions: {noEmit: true}, files: ['index.ts']}));
  });

  after(() => {
    fs.rmSync(tempDir, {recursive: true, force: true});
  });

  function createPlugin() {
    plugin = new TypeScriptCheckPlugin({async: true});
    plugin._createCommand = async () => ({args: ['--project', path.join(tempDir, 'tsconfig.json'), '--noEmit'], excludedDeclarationDirs: []});
    logs = [];
    failures = [];
    plugin._log = result => logs.push(result);
    plugin._logFailure = failure => failures.push(failure);
    compiler = createCompiler();
    plugin.apply(compiler);
  }

  afterEach(() => plugin?._stopWatch());

  describe('_ensureConfigFile', () => {
    let cwd;

    before(() => {
      cwd = process.cwd();
      process.chdir(tempDir);
    });

    after(() => process.chdir(cwd));

    it('returns the tsconfig of the module if it exists', async () => {
      const configFile = path.join(tempDir, 'tsconfig.json');
      const checkPlugin = new TypeScriptCheckPlugin({configFile});
      assert.equal(await checkPlugin._ensureConfigFile(), configFile);
      assert.equal(fs.existsSync(path.join(tempDir, scoutBuildConstants.outDir.target)), false);
    });

    it('generates a tsconfig if the module has none', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({
        configFile: path.join(tempDir, 'missing', 'tsconfig.json'),
        defaultConfigFile: '@eclipse-scout/tsconfig',
        defaultInclude: ['./src/**/*.ts']
      });
      const configFile = await checkPlugin._ensureConfigFile();
      assert.equal(configFile, path.join(fs.realpathSync(tempDir), scoutBuildConstants.outDir.target, 'tsconfig.type-check.json'));
      const config = JSON.parse(fs.readFileSync(configFile, 'utf-8'));
      assert.equal(config.extends, '@eclipse-scout/tsconfig');
      assert.deepEqual(config.include, [path.join(fs.realpathSync(tempDir), 'src', '**', '*.ts').replaceAll('\\', '/')]);
    });
  });

  describe('_runTsc', () => {
    it('reports each type error as one diagnostic', async () => {
      const projectDir = fs.mkdtempSync(path.join(tempDir, 'errors-'));
      fs.writeFileSync(path.join(projectDir, 'index.ts'), 'export const a: number = \'a\';\nexport const b: string = 1;\n');
      fs.writeFileSync(path.join(projectDir, 'tsconfig.json'), JSON.stringify({compilerOptions: {noEmit: true}, files: ['index.ts']}));
      const result = await new TypeScriptCheckPlugin({})._runTsc({args: ['--project', path.join(projectDir, 'tsconfig.json'), '--noEmit'], excludedDeclarationDirs: []});
      assert.equal(result.diagnostics.length, 2);
      assert.match(result.diagnostics[0], /index\.ts\(1,14\): error TS2322: Type 'string' is not assignable to type 'number'\.$/);
      assert.match(result.diagnostics[1], /index\.ts\(2,14\): error TS2322: Type 'number' is not assignable to type 'string'\.$/);
    });
  });

  describe('declarations', () => {
    it('checks the files of the excluded directories but removes their declarations', async () => {
      const projectDir = fs.realpathSync(fs.mkdtempSync(path.join(tempDir, 'declarations-')));
      fs.mkdirSync(path.join(projectDir, 'src', 'main', 'js'), {recursive: true});
      fs.mkdirSync(path.join(projectDir, 'src', 'test', 'js'), {recursive: true});
      fs.writeFileSync(path.join(projectDir, 'src', 'main', 'js', 'a.ts'), 'export const a: number = 1;\n');
      fs.writeFileSync(path.join(projectDir, 'src', 'test', 'js', 'b.ts'), 'import {a} from \'../../main/js/a\';\nexport const b: string = a;\n');
      fs.writeFileSync(path.join(projectDir, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {declaration: true, outDir: 'target/dist/d.ts', noEmit: true},
        include: ['./src/main/js/**/*', './src/test/js/**/*']
      }));
      const checkPlugin = new TypeScriptCheckPlugin({configFile: path.join(projectDir, 'tsconfig.json'), emitDeclarations: true, declarationExcludeDirs: ['src/test/js']});
      const cwd = process.cwd();
      process.chdir(projectDir);
      try {
        const result = await checkPlugin._check(true);
        assert.equal(result.diagnostics.length, 1);
        assert.match(result.diagnostics[0], /b\.ts\(2,14\): error TS2322/);
      } finally {
        process.chdir(cwd);
      }
      const declarationDir = path.join(projectDir, 'target', 'dist', 'd.ts', 'src');
      assert.equal(fs.existsSync(path.join(declarationDir, 'main', 'js', 'a.d.ts')), true);
      assert.deepEqual(fs.readdirSync(path.join(declarationDir, 'test', 'js')), []);
    });

    it('removes the declarations of the excluded directories if they are written next to the source files', async () => {
      const projectDir = fs.realpathSync(fs.mkdtempSync(path.join(tempDir, 'declarations-')));
      fs.mkdirSync(path.join(projectDir, 'src', 'main', 'js'), {recursive: true});
      fs.mkdirSync(path.join(projectDir, 'src', 'test', 'js'), {recursive: true});
      fs.writeFileSync(path.join(projectDir, 'src', 'main', 'js', 'a.ts'), 'export const a: number = 1;\n');
      fs.writeFileSync(path.join(projectDir, 'src', 'test', 'js', 'b.ts'), 'export const b: number = 2;\n');
      fs.writeFileSync(path.join(projectDir, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {declaration: true, noEmit: true},
        include: ['./src/main/js/**/*', './src/test/js/**/*']
      }));
      const checkPlugin = new TypeScriptCheckPlugin({configFile: path.join(projectDir, 'tsconfig.json'), emitDeclarations: true, declarationExcludeDirs: ['src/test/js']});
      const cwd = process.cwd();
      process.chdir(projectDir);
      try {
        const result = await checkPlugin._check(true);
        assert.deepEqual(result.diagnostics, []);
        assert.equal(result.failure, undefined);
      } finally {
        process.chdir(cwd);
      }
      assert.equal(fs.existsSync(path.join(projectDir, 'src', 'main', 'js', 'a.d.ts')), true);
      assert.deepEqual(fs.readdirSync(path.join(projectDir, 'src', 'test', 'js')), ['b.ts']);
    });

    it('computes the declaration directories of the excluded directories', () => {
      const checkPlugin = new TypeScriptCheckPlugin({declarationExcludeDirs: ['test']});
      assert.deepEqual(checkPlugin._computeExcludedDeclarationDirs(path.join(tempDir, 'tsconfig.json'), {declaration: true}), [path.resolve('test')]);
      assert.deepEqual(checkPlugin._computeExcludedDeclarationDirs(path.join(tempDir, 'tsconfig.json'), {declaration: true, outDir: './dist/d.ts', declarationDir: './types'}),
        [path.join(tempDir, 'types', 'test')]);
    });

    it('emits the declarations only in builds without watch mode', async () => {
      const emitted = [];
      const checkPlugin = new TypeScriptCheckPlugin({async: false, emitDeclarations: true});
      checkPlugin._check = async emitDeclarations => {
        emitted.push(emitDeclarations);
        return {diagnostics: [], durationMs: 0};
      };
      const blockingCompiler = createCompiler();
      checkPlugin.apply(blockingCompiler);
      await blockingCompiler.call('run');
      await blockingCompiler.call('watchRun');
      assert.deepEqual(emitted, [true, false]);
    });

    it('runs tsc --watch without emitting declarations', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({async: true, emitDeclarations: true, configFile: path.join(tempDir, 'tsconfig.json')});
      checkPlugin._readCompilerOptions = async () => ({declaration: true, outDir: 'dist/d.ts'});
      const watchCompiler = createCompiler();
      checkPlugin.apply(watchCompiler);
      try {
        await watchCompiler.call('watchRun');
        const watchProcess = await waitForWatchProcess(checkPlugin);
        assert.ok(watchProcess.spawnargs.includes('--noEmit'));
        assert.equal(watchProcess.spawnargs.includes('--emitDeclarationOnly'), false);
      } finally {
        checkPlugin._stopWatch();
      }
    });
  });

  describe('failures', () => {
    it('reports a tsc exit without diagnostics as failure', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({});
      checkPlugin._execTsc = async () => ({stdout: 'panic: out of memory', exitCode: 2});
      const result = await checkPlugin._runTsc({args: ['--project', 'tsconfig.json'], excludedDeclarationDirs: []});
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.failure, 'tsc exited with code 2: panic: out of memory');
    });

    it('reports a tsc which could not be executed as failure', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({});
      checkPlugin._execTsc = async () => {
        throw new Error('spawn ENOMEM');
      };
      checkPlugin._createCommand = async () => ({args: ['--project', 'tsconfig.json'], excludedDeclarationDirs: []});
      const result = await checkPlugin._check();
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.failure, 'spawn ENOMEM');
    });

    it('reports a failure to create the tsc arguments', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({});
      checkPlugin._createCommand = async () => {
        throw new Error('invalid tsconfig');
      };
      assert.deepEqual(await checkPlugin._check(), {diagnostics: [], failure: 'invalid tsconfig', durationMs: 0});
    });

    it('logs failures with their own message', () => {
      const checkPlugin = new TypeScriptCheckPlugin({});
      const messages = [];
      const consoleError = console.error;
      console.error = message => messages.push(message);
      try {
        checkPlugin._log({diagnostics: [], failure: 'tsc could not be started', durationMs: 0});
        checkPlugin._log({diagnostics: ['index.ts(1,1): error TS1: x'], durationMs: 5});
      } finally {
        console.error = consoleError;
      }
      assert.deepEqual(messages, [
        '💥 Type check failed: tsc could not be started',
        '❌ Type check found 1 error(s) in 5 ms:\nindex.ts(1,1): error TS1: x'
      ]);
    });

    it('reports a tsc killed by a signal as failure even if it reported diagnostics', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({});
      checkPlugin._execTsc = async () => ({stdout: 'index.ts(1,1): error TS1: x', exitCode: 'SIGKILL'});
      const result = await checkPlugin._runTsc({args: ['--project', 'tsconfig.json'], excludedDeclarationDirs: []});
      assert.equal(result.failure, 'tsc was terminated (SIGKILL)');
    });

    it('reports the output of a failed tsc without the emitted files', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({});
      checkPlugin._execTsc = async () => ({stdout: 'TSFILE: /x/a.d.ts\npanic: out of memory\n', exitCode: 2});
      const result = await checkPlugin._runTsc({args: ['--project', 'tsconfig.json'], excludedDeclarationDirs: []});
      assert.equal(result.failure, 'tsc exited with code 2: panic: out of memory');
    });
  });

  describe('blocking mode', () => {
    it('skips child compilations', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({async: false});
      checkPlugin._check = async () => ({diagnostics: ['index.ts(1,1): error TS1: x'], durationMs: 1});
      const blockingCompiler = createCompiler();
      blockingCompiler.rspack = {WebpackError: Error};
      checkPlugin.apply(blockingCompiler);
      await blockingCompiler.call('run');
      const childCompilation = {errors: [], compiler: {isChild: () => true}};
      const compilation = {errors: [], compiler: {isChild: () => false}};
      await blockingCompiler.callWith('afterCompile', childCompilation);
      await blockingCompiler.callWith('afterCompile', compilation);
      assert.equal(childCompilation.errors.length, 0);
      assert.equal(compilation.errors.length, 1);
    });

    it('fails the build on a failure', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({async: false});
      checkPlugin._createCommand = async () => {
        throw new Error('invalid tsconfig');
      };
      const blockingCompiler = createCompiler();
      class WebpackError extends Error {
      }

      blockingCompiler.rspack = {WebpackError};
      checkPlugin.apply(blockingCompiler);
      const compilation = {errors: [], compiler: {isChild: () => false}};
      await blockingCompiler.call('run');
      await blockingCompiler.callWith('afterCompile', compilation);
      assert.equal(compilation.errors.length, 1);
      assert.equal(compilation.errors[0].name, 'TypeScriptCheckError');
      assert.equal(compilation.errors[0].message, 'Type check failed: invalid tsconfig');
    });

    it('completes the compilation without result if the check is stopped', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({async: false});
      checkPlugin._createCommand = async () => ({args: ['--project', path.resolve(__dirname, '../tsconfig.json'), '--noEmit'], excludedDeclarationDirs: []});
      const blockingCompiler = createCompiler();
      blockingCompiler.rspack = {WebpackError: Error};
      checkPlugin.apply(blockingCompiler);
      let checkProcess;
      const startTsc = TypeScriptCheckPlugin._startTsc;
      const started = new Promise(resolve => {
        TypeScriptCheckPlugin._startTsc = start => {
          checkProcess = startTsc(start);
          resolve();
          return checkProcess;
        };
      });
      try {
        await blockingCompiler.call('run');
        await started;
        TypeScriptCheckPlugin.stopAll();
        const compilation = {errors: [], compiler: {isChild: () => false}};
        await blockingCompiler.callWith('afterCompile', compilation);
        assert.deepEqual(compilation.errors, []);
        assert.equal(checkProcess.signalCode, 'SIGKILL');
      } finally {
        TypeScriptCheckPlugin._startTsc = startTsc;
        TypeScriptCheckPlugin._stopped = false;
      }
    });

    it('cancels the running check when the next compilation starts', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({async: false});
      checkPlugin._check = async () => ({diagnostics: [], durationMs: 0});
      const blockingCompiler = createCompiler();
      checkPlugin.apply(blockingCompiler);
      const killed = [];
      const runningProcess = {kill: signal => killed.push(signal)};
      checkPlugin._checkProcess = runningProcess;
      await blockingCompiler.call('watchRun');
      assert.equal(runningProcess.cancelled, true);
      assert.deepEqual(killed, ['SIGKILL']);
      assert.equal(checkPlugin._checkProcess, null);
    });

    it('does not start a check after all checks are stopped', async () => {
      const checkPlugin = new TypeScriptCheckPlugin({async: false});
      checkPlugin._createCommand = async () => ({args: ['--project', path.resolve(__dirname, '../tsconfig.json'), '--noEmit'], excludedDeclarationDirs: []});
      const blockingCompiler = createCompiler();
      blockingCompiler.rspack = {WebpackError: Error};
      checkPlugin.apply(blockingCompiler);
      TypeScriptCheckPlugin.stopAll();
      try {
        await blockingCompiler.call('run');
        const compilation = {errors: [], compiler: {isChild: () => false}};
        await blockingCompiler.callWith('afterCompile', compilation);
        assert.deepEqual(compilation.errors, []);
        assert.equal((await checkPlugin._result).cancelled, true);
      } finally {
        TypeScriptCheckPlugin._stopped = false;
      }
    });
  });

  describe('watch mode (async)', () => {
    it('stops tsc --watch without logging a failure when all checks are stopped', async () => {
      createPlugin();
      await compiler.call('watchRun');
      const watchProcess = await waitForWatchProcess(plugin);
      const exited = once(watchProcess, 'close');
      try {
        TypeScriptCheckPlugin.stopAll();
        await exited;
        assert.equal(watchProcess.signalCode, 'SIGKILL');
        assert.equal(plugin._watchStarted, false);
        assert.deepEqual(failures, []);

        await compiler.call('watchRun');
        await new Promise(resolve => setTimeout(resolve, 50));
        assert.equal(plugin._watchProcess, null);
        assert.deepEqual(failures, []);
      } finally {
        TypeScriptCheckPlugin._stopped = false;
      }
    });

    it('lets tsc --watch write colors only to a terminal', async () => {
      createPlugin();
      await compiler.call('watchRun');
      const watchProcess = await waitForWatchProcess(plugin);
      assert.ok(watchProcess.spawnargs.includes('--watch'));
      assert.equal(watchProcess.spawnargs.includes('--pretty'), !!process.stdout.isTTY);
    });

    it('writes the start message of tsc --watch immediately and the output of a check as a whole', async t => {
      const log = t.mock.method(console, 'log', () => undefined);
      createPlugin();
      plugin._onWatchOutput('03:46:48 PM - File change detected. Starting incremental compilation...');
      plugin._onWatchOutput('');
      plugin._onWatchOutput('a.ts:1:7 - error TS2322: X');
      plugin._onWatchOutput('');
      plugin._onWatchOutput('b.ts:2:7 - error TS2322: Y');
      plugin._onWatchOutput('');
      assert.deepEqual(log.mock.calls.map(call => call.arguments), [
        ['03:46:48 PM - File change detected. Starting incremental compilation...']
      ]);
      plugin._onWatchOutput('03:46:49 PM - Found 2 errors. Watching for file changes.');
      plugin._onWatchOutput('');
      assert.deepEqual(log.mock.calls.map(call => call.arguments), [
        ['03:46:48 PM - File change detected. Starting incremental compilation...'],
        ['a.ts:1:7 - error TS2322: X\n\nb.ts:2:7 - error TS2322: Y\n\n03:46:49 PM - Found 2 errors. Watching for file changes.']
      ]);
    });

    it('logs the result of a check without watch mode after the compilation', async () => {
      createPlugin();
      let resolveCheck;
      plugin._check = () => new Promise(resolve => {
        resolveCheck = resolve;
      });
      await compiler.call('run');
      resolveCheck({diagnostics: [], durationMs: 1});
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(logs, []);
      await compiler.call('done');
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(logs, [{diagnostics: [], durationMs: 1}]);
    });

    it('logs the failure of tsc --watch after the compilation', async () => {
      createPlugin();
      plugin._startWatch = async () => undefined;
      await compiler.call('watchRun');
      plugin._logAfterCompilation(() => plugin._logFailure('crashed'));
      assert.deepEqual(failures, []);
      await compiler.call('failed');
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(failures, ['crashed']);
    });

    it('writes the output of tsc --watch after the compilation', async t => {
      const log = t.mock.method(console, 'log', () => undefined);
      createPlugin();
      plugin._startWatch = async () => undefined;
      await compiler.call('watchRun');
      plugin._onWatchOutput('[\x1b[90m03:46:43 PM\x1b[0m] Starting compilation in watch mode...');
      plugin._onWatchOutput('');
      plugin._onWatchOutput('03:46:48 PM - File change detected. Starting incremental compilation...');
      plugin._onWatchOutput('index.ts(1,14): error TS2322: Type \'string\' is not assignable to type \'number\'.');
      plugin._onWatchOutput('');
      plugin._onWatchOutput('03:46:48 PM - Found 1 error. Watching for file changes.');
      plugin._onWatchOutput('');
      assert.equal(log.mock.callCount(), 0);

      await compiler.call('done');
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(log.mock.calls.map(call => call.arguments), [
        ['[\x1b[90m03:46:43 PM\x1b[0m] Starting compilation in watch mode...'],
        ['03:46:48 PM - File change detected. Starting incremental compilation...'],
        ['index.ts(1,14): error TS2322: Type \'string\' is not assignable to type \'number\'.\n\n03:46:48 PM - Found 1 error. Watching for file changes.']
      ]);

      plugin._onWatchOutput('03:46:50 PM - Found 0 errors. Watching for file changes.');
      assert.equal(log.mock.callCount(), 4);
      assert.deepEqual(log.mock.calls[3].arguments, ['03:46:50 PM - Found 0 errors. Watching for file changes.']);
    });

    it('starts tsc --watch only once', async () => {
      createPlugin();
      await compiler.call('watchRun');
      const watchProcess = await waitForWatchProcess(plugin);
      await compiler.call('watchRun');
      assert.equal(plugin._watchProcess, watchProcess);
    });

    it('restarts tsc --watch on the next build after it exited unexpectedly', async () => {
      createPlugin();
      await compiler.call('watchRun');
      const watchProcess = await waitForWatchProcess(plugin);
      await compiler.call('done');
      await new Promise(resolve => setImmediate(resolve));

      const exited = once(watchProcess, 'close');
      watchProcess.kill();
      await exited;
      assert.equal(plugin._watchProcess, null);
      assert.equal(plugin._watchStarted, false);
      assert.deepEqual(logs, []);
      assert.equal(failures.length, 1);
      assert.match(failures[0], /^tsc --watch exited unexpectedly .* It is restarted on the next build\.$/);

      await compiler.call('watchRun');
      const restartedProcess = await waitForWatchProcess(plugin);
      assert.notEqual(restartedProcess, watchProcess);
      assert.equal(restartedProcess.exitCode, null);
    });

    it('does not restart or log if the watch is stopped', async () => {
      createPlugin();
      await compiler.call('watchRun');
      const watchProcess = await waitForWatchProcess(plugin);

      const exited = once(watchProcess, 'close');
      await compiler.call('watchClose');
      await exited;
      assert.equal(plugin._watchProcess, null);
      assert.equal(plugin._watchStarted, false);
      assert.deepEqual(logs, []);
      assert.deepEqual(failures, []);
    });

    it('ignores the exit of a stopped process after a new one has been started', async () => {
      createPlugin();
      await compiler.call('watchRun');
      const watchProcess = await waitForWatchProcess(plugin);

      const exited = once(watchProcess, 'close');
      plugin._stopWatch();
      await compiler.call('watchRun');
      const newProcess = await waitForWatchProcess(plugin);
      await exited;
      assert.equal(plugin._watchProcess, newProcess);
      assert.equal(plugin._watchStarted, true);
      assert.deepEqual(logs, []);
      assert.deepEqual(failures, []);
    });
  });
});
