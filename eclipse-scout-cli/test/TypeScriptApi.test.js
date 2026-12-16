/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {afterEach, beforeEach, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const TypeScriptApi = require('../scripts/data-object/TypeScriptApi');
const {TSC} = require('../scripts/tsc');

const CONFIG_FILE = path.resolve(__dirname, '../tsconfig.json');

// parsing it takes the TypeScript process long enough to kill it while the request is pending
const LARGE_SOURCE = 'class A { x: string; }\n'.repeat(400000);

/**
 * @returns {Promise<void>} resolved when a request containing LARGE_SOURCE has been written to the given TypeScript process.
 */
function whenLargeRequestWritten(childProcess) {
  return new Promise(resolve => {
    const stdin = childProcess.stdin;
    const write = stdin.write;
    stdin.write = function(chunk, ...args) {
      const result = write.call(this, chunk, ...args);
      if (chunk.length >= LARGE_SOURCE.length) {
        stdin.write = write;
        const drained = () => setImmediate(resolve);
        result ? drained() : stdin.once('drain', drained);
      }
      return result;
    };
  });
}

describe('TypeScriptApi', () => {
  let tsApi;

  beforeEach(() => {
    tsApi = new TypeScriptApi(CONFIG_FILE, 1);
  });

  afterEach(() => tsApi.close());

  it('rejects the requests if the tsconfig is invalid', async () => {
    const invalidApi = new TypeScriptApi(path.join(__dirname, 'fixtures', 'invalid-tsconfig', 'tsconfig.json'), 1);
    try {
      await assert.rejects(invalidApi.resolveModuleName('./a', __dirname), /TS5083: Cannot read file/);
      await assert.rejects(invalidApi.parse(path.join(__dirname, 'A.ts'), 'class A {}'), error => error === invalidApi.configError);
      assert.deepEqual(invalidApi._sessions, [null]);
    } finally {
      await invalidApi.close();
    }
  });

  it('starts the native tsc executable', async () => {
    await tsApi.parse(path.join(__dirname, 'A.ts'), 'class A {}');
    assert.equal(tsApi._sessions[0].api.client.process.spawnfile, TSC.file);
  });

  it('rejects the requests of all processes with the same error if the tsconfig is invalid', async () => {
    const invalidApi = new TypeScriptApi(path.join(__dirname, 'fixtures', 'invalid-tsconfig', 'tsconfig.json'), 3);
    try {
      const results = await Promise.allSettled(['A', 'B', 'C'].map(name => invalidApi.parse(path.join(__dirname, name + '.ts'), `class ${name} {}`)));
      assert.ok(invalidApi.configError);
      assert.deepEqual(results.map(result => result.reason === invalidApi.configError), [true, true, true]);
    } finally {
      await invalidApi.close();
    }
  });

  it('keeps the process if a request is rejected', async () => {
    await tsApi.parse(path.join(__dirname, 'A.ts'), 'class A {}');
    const session = tsApi._sessions[0];
    await assert.rejects(tsApi.resolveModuleName('', __dirname), /^Error: api: /);
    assert.equal(tsApi._sessions[0], session);
    const sourceFile = await tsApi.parse(path.join(__dirname, 'B.ts'), 'class B {}');
    assert.equal(sourceFile.statements.length, 1);
  });

  it('rejects the pending requests and starts a new process if the process exits', async () => {
    await tsApi.parse(path.join(__dirname, 'A.ts'), 'class A {}');
    const session = tsApi._sessions[0];
    const childProcess = session.api.client.process;
    const exited = new Promise(resolve => childProcess.once('close', resolve));
    const written = whenLargeRequestWritten(childProcess);
    const pending = tsApi.parse(path.join(__dirname, 'B.ts'), LARGE_SOURCE);
    await written;
    childProcess.kill('SIGKILL');
    await assert.rejects(pending);
    await exited;
    assert.equal(tsApi._sessions[0], null);
    const sourceFile = await tsApi.parse(path.join(__dirname, 'C.ts'), 'class C {}');
    assert.equal(sourceFile.statements.length, 1);
    assert.notEqual(tsApi._sessions[0], session);
  });

  it('kills a process which is still starting on close', async () => {
    let onStarting;
    const written = new Promise(resolve => {
      onStarting = resolve;
    });
    tsApi._createSession = async (api, onExit) => {
      await tsApi._connect(api, onExit);
      onStarting(whenLargeRequestWritten(api.client.process));
      await api.createSourceFile(path.join(__dirname, 'Slow.ts'), LARGE_SOURCE);
      assert.fail('the process has been killed');
    };
    const promise = tsApi._getSession();
    const {api} = tsApi._sessions[0];
    await written;
    const childProcess = api.client.process;
    await tsApi.close();
    assert.equal(childProcess.signalCode, 'SIGKILL');
    await assert.rejects(promise);
  });

  it('distributes the requests to the processes in turn', async () => {
    const pool = new TypeScriptApi(CONFIG_FILE, 2);
    try {
      await Promise.all(['A', 'B', 'C'].map(name => pool.parse(path.join(__dirname, name + '.ts'), `class ${name} {}`)));
      const [api1, api2] = pool._sessions.map(session => session.api);
      assert.notEqual(api1, api2);
    } finally {
      await pool.close();
    }
    assert.deepEqual(pool._sessions, [null, null]);
  });
});
