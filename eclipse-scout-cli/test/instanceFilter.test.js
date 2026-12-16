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
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

describe('instanceFilter', () => {
  const source = fs.readFileSync(path.join(__dirname, '../scripts/test-support/resources/instanceFilter.js'), 'utf8');

  /**
   * Runs the instance filter in a fake browser.
   * @param {string} instance the URL parameter scoutInstance, e.g. '0/2'
   * @param {object[]} topLevelNodes the top-level suites ({id, description, children}) and specs ({id, description})
   * @returns {{specFilter: function(object): boolean, reported: string[], batchReporter: object}} the configured spec filter and the ids reported to the batch reporter
   */
  function runInstanceFilter(instance, topLevelNodes, urlFilter = () => true) {
    let specFilter = urlFilter;
    const env = {
      configuration: () => ({specFilter}),
      configure: config => {
        specFilter = config.specFilter;
      },
      topSuite: () => ({children: topLevelNodes})
    };
    const reported = [];
    const record = result => reported.push(result.id);
    const batchReporter = {suiteStarted: record, suiteDone: record, specStarted: record, specDone: record};
    const window = {location: {search: instance ? `?random=false&scoutInstance=${instance}` : '?random=false'}, batchReporter};
    vm.runInNewContext(source, {window, jasmine: {getEnv: () => env}, URLSearchParams});
    return {specFilter: spec => specFilter(spec), reported, batchReporter};
  }

  function suite(description, specCount) {
    return {id: description, description, children: Array.from({length: specCount}, (v, i) => ({id: `${description}-${i}`, description: `spec ${i}`}))};
  }

  function instancesOf(topLevelNodes, instanceCount) {
    const filters = Array.from({length: instanceCount}, (v, index) => runInstanceFilter(`${index}/${instanceCount}`, topLevelNodes).specFilter);
    return Object.fromEntries(topLevelNodes.map(node => [node.description, filters.findIndex(filter => filter(node.children ? node.children[0] : node))]));
  }

  it('distributes the top-level suites by their number of specs, the largest first', () => {
    const nodes = [suite('C', 4), suite('A', 9), suite('D', 3), suite('B', 5)];
    // A (9) -> 0, B (5) -> 1, C (4) -> 1, D (3) -> 0
    assert.deepEqual(instancesOf(nodes, 2), {C: 1, A: 0, D: 0, B: 1});
  });

  it('distributes top-level suites with the same description together', () => {
    const nodes = [suite('A', 3), suite('B', 4), {...suite('A', 2), id: 'A2'}];
    // A (5) -> 0, B (4) -> 1
    assert.deepEqual(instancesOf(nodes, 2), {A: 0, B: 1});
  });

  it('runs each spec in exactly one instance and keeps the filter of the URL', () => {
    const nodes = [suite('A', 2), suite('B', 3), {id: 'top', description: 'top-level spec'}];
    const urlFilter = spec => spec.id !== 'B-1';
    const filters = Array.from({length: 3}, (v, index) => runInstanceFilter(`${index}/3`, nodes, urlFilter).specFilter);
    for (const id of ['A-0', 'B-2', 'top']) {
      assert.equal(filters.filter(filter => filter({id})).length, 1, id);
    }
    assert.equal(filters.filter(filter => filter({id: 'B-1'})).length, 0);
  });

  it('reports only the suites and specs of the instance, also if excluded by the filter of the URL', () => {
    const nodes = [suite('A', 2), suite('B', 1)];
    const reportedByInstance = Array.from({length: 2}, (v, index) => {
      const {reported, batchReporter} = runInstanceFilter(`${index}/2`, nodes, () => false);
      for (const id of ['A', 'A-0', 'A-1', 'B', 'B-0']) {
        batchReporter.suiteStarted({id});
        batchReporter.specDone({id});
      }
      return reported;
    });
    assert.deepEqual(reportedByInstance, [
      ['A', 'A', 'A-0', 'A-0', 'A-1', 'A-1'],
      ['B', 'B', 'B-0', 'B-0']
    ]);
  });

  it('does not change the filter and the reporter without instance parameter', () => {
    const {specFilter, reported, batchReporter} = runInstanceFilter(null, [suite('A', 1)], () => false);
    assert.equal(specFilter({id: 'A-0'}), false);
    batchReporter.specDone({id: 'A-0'});
    assert.deepEqual(reported, ['A-0']);
  });
});
