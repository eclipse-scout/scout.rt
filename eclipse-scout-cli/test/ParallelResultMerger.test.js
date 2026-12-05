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
const ParallelResultMerger = require('../scripts/test-support/ParallelResultMerger');

describe('ParallelResultMerger', () => {

  /**
   * @returns {{events: string[], reporter: object}} a reporter recording the events as '<event> <id or status>'
   */
  function recordingReporter() {
    const events = [];
    const record = event => result => events.push(`${event} ${result.id || result.overallStatus || ''}`.trim());
    return {
      events,
      reporter: {
        jasmineStarted: record('jasmineStarted'),
        suiteStarted: record('suiteStarted'),
        suiteDone: record('suiteDone'),
        specStarted: record('specStarted'),
        specDone: record('specDone'),
        jasmineDone: record('jasmineDone')
      }
    };
  }

  /**
   * Reports a suite with one spec.
   */
  function reportInstance(merger, suiteId, doneResult = {overallStatus: 'passed', totalTime: 100, failedExpectations: []}) {
    merger.jasmineStarted({totalSpecsDefined: 2});
    merger.suiteStarted({id: suiteId});
    merger.specStarted({id: `${suiteId}-spec`});
    merger.specDone({id: `${suiteId}-spec`, status: 'passed'});
    merger.suiteDone({id: suiteId});
    merger.jasmineDone(doneResult);
  }

  it('passes on the suite and spec events, jasmineStarted once and one combined jasmineDone', () => {
    const {events, reporter} = recordingReporter();
    const merger = new ParallelResultMerger([reporter], 2);
    reportInstance(merger, 'suite1', {overallStatus: 'passed', totalTime: 50});
    reportInstance(merger, 'suite2', {overallStatus: 'passed', totalTime: 100});

    assert.deepEqual(events, [
      'jasmineStarted',
      'suiteStarted suite1', 'specStarted suite1-spec', 'specDone suite1-spec', 'suiteDone suite1',
      'suiteStarted suite2', 'specStarted suite2-spec', 'specDone suite2-spec', 'suiteDone suite2',
      'jasmineDone passed'
    ]);
    assert.equal(merger.result.totalTime, 100);
    assert.equal(merger.result.numWorkers, 2);
  });

  it('combines the status and the global failures of the instances', () => {
    const {reporter} = recordingReporter();
    const merger = new ParallelResultMerger([reporter], 2);
    reportInstance(merger, 'suite1', {overallStatus: 'failed', failedExpectations: [{message: 'afterAll'}]});
    assert.equal(merger.result, null);
    reportInstance(merger, 'suite2', {overallStatus: 'incomplete', incompleteReason: 'fit() or fdescribe() was found', incompleteCode: 'focused'});
    assert.equal(merger.result.overallStatus, 'failed');
    assert.equal(merger.result.incompleteReason, undefined);
    assert.equal(merger.result.incompleteCode, undefined);
    assert.deepEqual(merger.result.failedExpectations, [{message: 'afterAll'}]);
  });

  it('passes on the result of a single instance unchanged', () => {
    const {events, reporter} = recordingReporter();
    const merger = new ParallelResultMerger([reporter], 1);
    const doneResult = {overallStatus: 'passed', totalTime: 50, failedExpectations: []};
    reportInstance(merger, 'suite1', doneResult);
    assert.equal(events.length, 6);
    assert.equal(merger.result, doneResult);
  });

  it('takes the incomplete reason of an incomplete instance', () => {
    const {reporter} = recordingReporter();
    const merger = new ParallelResultMerger([reporter], 2);
    reportInstance(merger, 'suite1');
    reportInstance(merger, 'suite2', {overallStatus: 'incomplete', incompleteReason: 'fit() or fdescribe() was found', incompleteCode: 'focused'});
    assert.equal(merger.result.overallStatus, 'incomplete');
    assert.equal(merger.result.incompleteReason, 'fit() or fdescribe() was found');
    assert.equal(merger.result.incompleteCode, 'focused');
  });
});
