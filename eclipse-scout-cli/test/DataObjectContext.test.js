/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {DataObjectContext, DataObjectContextPlugin} = require('../scripts/data-object/DataObjectContext');

const CONFIG_FILE = path.resolve(__dirname, '../tsconfig.json');

function createCompiler() {
  const taps = {};
  const hook = name => ({
    tap: (pluginName, fn) => {
      taps[name] = fn;
    },
    tapPromise: (pluginName, fn) => {
      taps[name] = fn;
    }
  });
  const hooks = {};
  ['run', 'watchRun', 'afterCompile', 'done', 'watchClose', 'shutdown'].forEach(name => {
    hooks[name] = hook(name);
  });
  return {hooks, watchMode: false, call: (name, ...args) => taps[name](...args)};
}

function createContext() {
  const context = new DataObjectContext(CONFIG_FILE);
  context.closeCount = 0;
  context.tsApi.close = async () => {
    context.closeCount++;
  };
  return context;
}

describe('DataObjectContextPlugin', () => {
  it('stops the TypeScript processes when the last compiler using the context is done', async () => {
    const context = createContext();
    const plugin = new DataObjectContextPlugin(context);
    const compiler1 = createCompiler();
    const compiler2 = createCompiler();
    plugin.apply(compiler1);
    plugin.apply(compiler2);
    compiler1.call('run');
    compiler2.call('run');
    await compiler1.call('done');
    assert.equal(context.closeCount, 0);
    await compiler2.call('done');
    assert.equal(context.closeCount, 1);
    await compiler1.call('shutdown');
    assert.equal(DataObjectContext.get(context.id), context);
    await compiler2.call('shutdown');
    assert.throws(() => DataObjectContext.get(context.id), /Unknown data object context/);
  });

  it('reports an invalid tsconfig once as error of the compilation', () => {
    const context = createContext();
    const compiler = createCompiler();
    compiler.rspack = {WebpackError: Error};
    new DataObjectContextPlugin(context).apply(compiler);
    const compilation = {compiler: {isChild: () => false}, errors: []};
    compiler.call('afterCompile', compilation);
    assert.deepEqual(compilation.errors, []);
    context.tsApi.configError = new Error('Invalid tsconfig.json');
    compiler.call('afterCompile', compilation);
    assert.equal(compilation.errors.length, 1);
    assert.match(compilation.errors[0].message, /The data objects are not transformed: Invalid tsconfig\.json/);
    context.dispose();
  });
});
