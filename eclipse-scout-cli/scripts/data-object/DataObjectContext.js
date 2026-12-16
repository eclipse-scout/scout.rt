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

const TypeScriptApi = require('./TypeScriptApi');
const ModuleResolver = require('./ModuleResolver');
const PLUGIN_NAME = 'DataObjectContextPlugin';

// Each build config has its own context (tsconfig, TypeScript API process, module resolver caches, own module namespace), and several configs can be built in the same process.
// The loader only receives its options. These must be JSON serializable (loader cache key, Rule.use.parallel), so they contain the id and the loader looks up the context here.
const contextsById = new Map();
let nextId = 1;

/**
 * State shared by all data object loader calls of a build: the TypeScript API process and the caches of the module resolver.
 */
class DataObjectContext {

  /**
   * @param configFile {string} The tsconfig file providing the compiler options used to resolve modules.
   */
  constructor(configFile) {
    this.id = 'scout-do-' + nextId++;
    this.tsApi = new TypeScriptApi(configFile);
    this.moduleResolver = new ModuleResolver(this.tsApi);
    this._compilers = new Set();
    this._runningCompilers = new Set();
    contextsById.set(this.id, this);
  }

  /**
   * @returns {DataObjectContext}
   */
  static get(id) {
    const context = contextsById.get(id);
    if (!context) {
      throw new Error(`Unknown data object context '${id}'.`);
    }
    return context;
  }

  /**
   * Stops the TypeScript API processes and unregisters the context. It cannot be used anymore afterward.
   */
  dispose() {
    contextsById.delete(this.id);
    return this.tsApi.close();
  }
}

/**
 * Lets the module resolver check the files for changes before each compilation. Reports an invalid tsconfig as error of the compilation.
 * Stops the TypeScript API processes of the data object context when no compiler using the context runs anymore: when a build is done (except in watch mode) or when watching stops.
 * Disposes the context when the last compiler using it is closed.
 */
class DataObjectContextPlugin {

  /**
   * @param context {DataObjectContext}
   */
  constructor(context) {
    this.context = context;
  }

  apply(compiler) {
    const context = this.context;
    context._compilers.add(compiler);
    const stop = () => {
      context._runningCompilers.delete(compiler);
      return context._runningCompilers.size ? Promise.resolve() : context.tsApi.close();
    };
    compiler.hooks.run.tap(PLUGIN_NAME, () => {
      context._runningCompilers.add(compiler);
      context.moduleResolver.invalidateFiles();
    });
    compiler.hooks.watchRun.tap(PLUGIN_NAME, () => {
      context._runningCompilers.add(compiler);
      const {modifiedFiles, removedFiles} = compiler;
      context.moduleResolver.invalidateFiles(modifiedFiles ? [...modifiedFiles, ...(removedFiles || [])] : null);
    });
    compiler.hooks.afterCompile.tap(PLUGIN_NAME, compilation => {
      const configError = context.tsApi.configError;
      if (configError && !compilation.compiler.isChild()) {
        const error = new compiler.rspack.WebpackError(`The data objects are not transformed: ${configError.message}`);
        error.name = 'DataObjectTransformError';
        error.hideStack = true;
        compilation.errors.push(error);
      }
    });
    compiler.hooks.done.tapPromise(PLUGIN_NAME, async () => {
      if (!compiler.watchMode) {
        await stop();
      }
    });
    compiler.hooks.watchClose.tap(PLUGIN_NAME, () => {
      stop().catch(() => undefined);
    });
    compiler.hooks.shutdown.tapPromise(PLUGIN_NAME, async () => {
      context._compilers.delete(compiler);
      context._runningCompilers.delete(compiler);
      if (!context._compilers.size) {
        await context.dispose();
      }
    });
  }
}

module.exports = {DataObjectContext, DataObjectContextPlugin};
