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

const os = require('node:os');
const {API} = require('typescript/async');
const {TSC} = require('../tsc');
// the native tsc executable can be passed to the API, the fallback (typescript/bin/tsc run by node) cannot
const API_OPTIONS = TSC.args.length ? {} : {tsserverPath: TSC.file};
// one process handles the requests of a build slower than they arrive: parsing in a few processes is several times faster
const DEFAULT_PROCESS_COUNT = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 4)));
const DIAGNOSTIC_CATEGORY_ERROR = 1;
const NO_INPUTS_FOUND_CODE = 18003; // 'No inputs were found in config file', ignored

/**
 * Access to the TypeScript API processes used to parse files and to resolve modules. The requests are distributed to the processes in turn.
 * A process is started on first use and runs until close is called or it exits. It is started again on the next use.
 * The pending requests of a process that exits are rejected.
 */
module.exports = class TypeScriptApi {

  /**
   * @param configFile {string} The tsconfig file providing the compiler options used to resolve modules.
   * @param processCount {number} The number of TypeScript processes. Default is a quarter of the available CPUs, between 1 and 4.
   */
  constructor(configFile, processCount = DEFAULT_PROCESS_COUNT) {
    this.configFile = configFile;
    this.configError = null; // the error of an invalid tsconfig. The requests are rejected with it without starting a process.
    this._sessions = new Array(processCount).fill(null); // {api: API, promise: Promise<{api: API, moduleResolver: object}>, started: boolean}
    this._nextSessionIndex = 0;
  }

  /**
   * @returns {Promise<SourceFile>} The parsed file. Its nodes remain accessible after the remote file has been released.
   */
  parse(fileName, text) {
    return this._withSession(async ({api}) => {
      const retainedSourceFile = await api.createSourceFile(fileName, text);
      retainedSourceFile.dispose().catch(() => undefined);
      return retainedSourceFile.sourceFile;
    });
  }

  /**
   * @param moduleName {string} e.g. './index' or '@eclipse-scout/core'
   * @param containingDirectory {string} The directory of the file importing the module.
   * @returns {Promise<{resolvedFileName: string, extension: string}|null>}
   */
  resolveModuleName(moduleName, containingDirectory) {
    return this._withSession(async ({moduleResolver}) => {
      const result = await moduleResolver.resolveModuleName(moduleName, containingDirectory);
      return result.resolvedModule || null;
    });
  }

  /**
   * Runs the given request in the next session.
   * @param request {function({api: API, moduleResolver: object}): Promise<T>}
   * @returns {Promise<T>}
   * @template T
   */
  async _withSession(request) {
    const index = this._nextSessionIndex;
    this._nextSessionIndex = (index + 1) % this._sessions.length;
    return request(await this._getSession(index));
  }

  /**
   * @returns {Promise<{api: API, moduleResolver: object}>} The session with the given index. Started on first use.
   */
  _getSession(index = 0) {
    if (!this._sessions[index]) {
      if (this.configError) {
        return Promise.reject(this.configError);
      }
      const session = {api: new API(API_OPTIONS), started: false};
      session.promise = this._createSession(session.api, () => this._removeSession(index, session));
      session.promise.then(() => {
        session.started = true;
      }, () => this._removeSession(index, session));
      this._sessions[index] = session;
    }
    return this._sessions[index].promise;
  }

  _removeSession(index, session) {
    if (this._sessions[index] === session) {
      this._sessions[index] = null;
    }
  }

  /**
   * @param onExit {function()} Called when the process has exited and its output is read.
   */
  async _createSession(api, onExit) {
    try {
      await this._connect(api, onExit);
      const config = await api.parseConfigFile(this.configFile);
      const errors = config.errors.filter(error => error.category === DIAGNOSTIC_CATEGORY_ERROR && error.code !== NO_INPUTS_FOUND_CODE);
      if (errors.length) {
        // processes started at the same time reject their requests with the same error
        this.configError ??= new Error(`Invalid ${this.configFile}:\n${errors.map(error => `TS${error.code}: ${error.text}`).join('\n')}`); // NOSONAR
        throw this.configError;
      }
      const moduleResolver = await api.createModuleResolver(config.options);
      return {api, moduleResolver};
    } catch (e) {
      await api.close().catch(() => undefined);
      throw e;
    }
  }

  /**
   * Starts the process of the given API. When it has exited, the connection is disposed, which rejects the pending requests.
   * The client and its process are internal properties of the API.
   */
  async _connect(api, onExit) {
    const client = api.client;
    await client.connect();
    const {process: childProcess, connection} = client;
    childProcess.stdin.on('error', () => undefined); // writing to an exited process fails with EPIPE, the request is rejected by the disposed connection
    childProcess.once('close', () => {
      onExit();
      connection.dispose();
      api.close().catch(() => undefined);
    });
  }

  /**
   * Stops the TypeScript processes.
   */
  async close() {
    await Promise.all(this._sessions.map((session, index) => this._closeSession(index)));
  }

  /**
   * Closes the API of the session. The process of a session still starting is killed, as it might not respond.
   */
  async _closeSession(index) {
    const session = this._sessions[index];
    this._sessions[index] = null;
    if (!session) {
      return;
    }
    if (!session.started) {
      session.api.client.process?.kill('SIGKILL'); // the process ignores SIGTERM while it handles a request
      await session.promise.catch(() => undefined);
    }
    await session.api.close();
  }
};
