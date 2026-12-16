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
const {afterEach, beforeEach, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {computeExitCode, defaultParallelCount, exitCodes, stopTestServer} = require('../scripts/test-support/test-runner');

describe('test-runner', () => {

  describe('computeExitCode', () => {
    function reporter(specs) {
      return {stats: {specs}};
    }

    it('returns success if all specs passed', () => {
      assert.equal(computeExitCode({overallStatus: 'passed'}, reporter(3)), exitCodes.success);
    });

    it('returns testFailures if specs have been executed and failed', () => {
      assert.equal(computeExitCode({overallStatus: 'failed', failedExpectations: []}, reporter(3)), exitCodes.testFailures);
    });

    it('returns error if no spec has been executed, even if there are suite or global errors', () => {
      assert.equal(computeExitCode({overallStatus: 'failed', failedExpectations: [{message: 'afterAll failed'}]}, reporter(0)), exitCodes.error);
    });

    it('returns error if the spec bundle could not be loaded', () => {
      assert.equal(computeExitCode({overallStatus: 'failed', failedExpectations: [{globalErrorType: 'load'}]}, reporter(3)), exitCodes.error);
    });

    it('returns error if the run is incomplete', () => {
      assert.equal(computeExitCode({overallStatus: 'incomplete'}, reporter(0)), exitCodes.error);
    });
  });

  describe('defaultParallelCount', () => {
    const GiB = 1024 ** 3;

    it('uses one instance per two CPUs, at most 4', () => {
      assert.equal(defaultParallelCount({cpus: 4, memory: 64 * GiB}), 2);
      assert.equal(defaultParallelCount({cpus: 7, memory: 64 * GiB}), 3);
      assert.equal(defaultParallelCount({cpus: 32, memory: 64 * GiB}), 4);
    });

    it('is limited by the free memory: 1 GiB per instance plus 1 GiB', () => {
      assert.equal(defaultParallelCount({cpus: 16, memory: 3.5 * GiB}), 2);
      assert.equal(defaultParallelCount({cpus: 16, memory: 5 * GiB - 1}), 3);
    });

    it('is at least 1', () => {
      assert.equal(defaultParallelCount({cpus: 1, memory: 64 * GiB}), 1);
      assert.equal(defaultParallelCount({cpus: 16, memory: 0}), 1);
      assert.equal(defaultParallelCount({cpus: 16, memory: GiB}), 1);
    });
  });

  describe('stopTestServer', () => {
    let originalCwd;
    let moduleDir;
    let server;
    let port;
    let stopRequests;

    beforeEach(async () => {
      originalCwd = process.cwd();
      moduleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-test-runner-'));
      process.chdir(moduleDir);
      stopRequests = [];
      server = http.createServer((req, res) => {
        stopRequests.push({method: req.method, url: req.url, header: req.headers['x-scout-stop-test-server']});
        res.end('Stopping test server');
      });
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      port = server.address().port;
    });

    afterEach(async () => {
      process.chdir(originalCwd);
      fs.rmSync(moduleDir, {recursive: true, force: true});
      await new Promise(resolve => server.close(resolve));
    });

    it('sends the stop request to the port given as argument without loading the test config', async () => {
      fs.writeFileSync(path.join(moduleDir, 'test.config.js'), 'throw new Error(\'test config loaded\');');
      await stopTestServer({port});
      assert.deepEqual(stopRequests, [{method: 'POST', url: '/__scout__/stop', header: 'true'}]);
    });

    it('reads the port from the test config if it is not given as argument', async () => {
      fs.writeFileSync(path.join(moduleDir, 'test.config.js'), `module.exports = config => { config.port = ${port}; };`);
      await stopTestServer({});
      assert.equal(stopRequests.length, 1);
    });

    it('sends no request if neither the port nor a test config is available', async () => {
      await stopTestServer({});
      assert.equal(stopRequests.length, 0);
    });

    describe('failures', () => {
      let originalExitCode;

      beforeEach(() => {
        originalExitCode = process.exitCode;
      });

      afterEach(() => {
        process.exitCode = originalExitCode;
      });

      it('reports no running test server without failing if the connection is refused', async t => {
        const log = t.mock.method(console, 'log', () => undefined);
        await new Promise(resolve => server.close(resolve));
        server = http.createServer();
        await stopTestServer({port});
        assert.deepEqual(log.mock.calls.map(call => call.arguments), [[`💤 No test server running on port ${port}`]]);
        assert.equal(process.exitCode, originalExitCode);
      });

      it('fails if the stop request cannot be sent for another reason', async t => {
        const log = t.mock.method(console, 'log', () => undefined);
        await stopTestServer({port: 99999});
        assert.equal(log.mock.callCount(), 1);
        assert.match(log.mock.calls[0].arguments[0], /^⚠️ Unable to stop the test server on port 99999: \S/);
        assert.equal(process.exitCode, exitCodes.error);
      });
    });
  });
});
