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
const path = require('path');
const {resolveTsc} = require('../scripts/tsc');

describe('tsc', () => {
  it('resolves the native tsc executable of the platform', () => {
    const tsc = resolveTsc();
    assert.deepEqual(tsc.args, []);
    assert.match(path.basename(tsc.file), /^tsc(\.exe)?$/);
    assert.ok(tsc.file.includes(`typescript-${process.platform}-${process.arch}`));
  });
});
