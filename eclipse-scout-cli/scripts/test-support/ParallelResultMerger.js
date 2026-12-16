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

/**
 * Jasmine reporter receiving the events of several instances and combining them into the events of one test run: each instance runs the same
 * spec bundle in its own browser, but only reports the suites and specs it runs (see resources/instanceFilter.js).
 *
 * The suite and spec events are passed on as received. jasmineStarted is reported once, jasmineDone once with the combined result of all instances.
 * With one instance, the events are passed on unchanged.
 */
module.exports = class ParallelResultMerger {

  /**
   * @param {object[]} reporters the Jasmine reporters receiving the combined events
   * @param {number} instanceCount the number of instances
   */
  constructor(reporters, instanceCount) {
    this.reporters = reporters;
    this.instanceCount = instanceCount;
    /** the combined result passed to jasmineDone, null until all instances are done */
    this.result = null;
    this._started = false;
    this._doneResults = [];
  }

  jasmineStarted(info) {
    if (!this._started) {
      this._started = true;
      this._report('jasmineStarted', info);
    }
  }

  suiteStarted(result) {
    this._report('suiteStarted', result);
  }

  suiteDone(result) {
    this._report('suiteDone', result);
  }

  specStarted(result) {
    this._report('specStarted', result);
  }

  specDone(result) {
    this._report('specDone', result);
  }

  jasmineDone(result) {
    this._doneResults.push(result);
    if (this._doneResults.length < this.instanceCount) {
      return;
    }
    this.result = this.instanceCount === 1 ? result : this._combineResults(this._doneResults);
    this._report('jasmineDone', this.result);
  }

  _report(event, result) {
    for (const reporter of this.reporters) {
      reporter[event]?.(result);
    }
  }

  _combineResults(results) {
    const statuses = results.map(r => r.overallStatus); // NOSONAR
    const overallStatus = statuses.includes('failed') ? 'failed' : statuses.includes('incomplete') ? 'incomplete' : 'passed';
    const incomplete = overallStatus === 'incomplete' ? results.find(r => r.overallStatus === 'incomplete') : null;
    return {
      ...results[0],
      overallStatus,
      incompleteReason: incomplete?.incompleteReason,
      incompleteCode: incomplete?.incompleteCode,
      totalTime: Math.max(...results.map(r => r.totalTime || 0)),
      failedExpectations: results.flatMap(r => r.failedExpectations || []),
      deprecationWarnings: results.flatMap(r => r.deprecationWarnings || []),
      numWorkers: this.instanceCount
    };
  }
};
