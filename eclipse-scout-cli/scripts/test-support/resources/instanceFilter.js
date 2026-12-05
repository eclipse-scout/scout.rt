/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

/**
 * Runs only the specs of one instance of a test run executed in several browsers in parallel (see test-runner.js).
 * The instance is given by the URL parameter scoutInstance=<index>/<count>.
 *
 * The top-level suites are distributed by their number of specs: the largest first, each to the instance with the least specs.
 * Top-level suites with the same description are distributed together.
 * The order of the specs within an instance stays the same.
 *
 * The events of the suites and specs of the other instances are not passed to the batch reporter of jasmine-browser-runner, i.e. not sent to Node.
 */
(function() {
  const instance = new URLSearchParams(window.location.search).get('scoutInstance');
  if (!instance) {
    return;
  }
  const [index, count] = instance.split('/').map(Number);
  const env = jasmine.getEnv();
  const urlFilter = env.configuration().specFilter;
  let foreignIds = null;
  const isForeign = id => (foreignIds ||= computeForeignIds(env.topSuite().children)).has(id);
  env.configure({
    specFilter: spec => urlFilter(spec) && !isForeign(spec.id)
  });

  const batchReporter = window.batchReporter;
  for (const event of ['suiteStarted', 'suiteDone', 'specStarted', 'specDone']) {
    const report = batchReporter[event];
    batchReporter[event] = result => {
      if (!isForeign(result.id)) {
        report.call(batchReporter, result);
      }
    };
  }

  function countSpecs(node) {
    return node.children ? node.children.reduce((sum, child) => sum + countSpecs(child), 0) : 1;
  }

  function addIds(node, ids) {
    ids.add(node.id);
    node.children?.forEach(child => addIds(child, ids));
  }

  /**
   * @returns {Set<string>} the ids of the suites and specs run by the other instances
   */
  function computeForeignIds(topLevelNodes) {
    const instanceByDescription = distribute(topLevelNodes);
    const ids = new Set();
    for (const node of topLevelNodes) {
      if (instanceByDescription.get(node.description) !== index) {
        addIds(node, ids);
      }
    }
    return ids;
  }

  /**
   * @returns {Map<string, number>} the index of the instance by the description of the top-level suite
   */
  function distribute(topLevelNodes) {
    const specCounts = new Map();
    for (const node of topLevelNodes) {
      specCounts.set(node.description, (specCounts.get(node.description) || 0) + countSpecs(node));
    }
    // largest first, by description if equal so that all instances compute the same distribution (descriptions are unique)
    const sorted = [...specCounts].sort(([descriptionA, specsA], [descriptionB, specsB]) => specsB - specsA || (descriptionA < descriptionB ? -1 : 1));

    const loads = new Array(count).fill(0);
    const instanceByDescription = new Map();
    for (const [description, specs] of sorted) {
      const target = loads.indexOf(Math.min(...loads));
      loads[target] += specs;
      instanceByDescription.set(description, target);
    }
    return instanceByDescription;
  }
})();
