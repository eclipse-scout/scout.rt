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
const {resolveTsc, toLongPathSafe} = require('../scripts/tsc');

describe('tsc', () => {
  it('resolves the native tsc executable of the platform', () => {
    const tsc = resolveTsc();
    assert.deepEqual(tsc.args, []);
    assert.match(path.basename(tsc.file), /^tsc(\.exe)?$/);
    assert.ok(tsc.file.includes(`typescript-${process.platform}-${process.arch}`));
  });

  describe('toLongPathSafe', () => {
    const longDir = 'a'.repeat(250);

    it('keeps short paths', () => {
      assert.equal(toLongPathSafe('C:\\dev\\tsc.exe', 'win32'), 'C:\\dev\\tsc.exe');
      assert.equal(toLongPathSafe('\\\\server\\share\\tsc.exe', 'win32'), '\\\\server\\share\\tsc.exe');
    });

    it('prefixes long drive letter paths', () => {
      assert.equal(toLongPathSafe(`C:\\${longDir}\\tsc.exe`, 'win32'), `\\\\?\\C:\\${longDir}\\tsc.exe`);
    });

    it('prefixes long UNC paths', () => {
      assert.equal(toLongPathSafe(`\\\\server\\share\\${longDir}\\tsc.exe`, 'win32'), `\\\\?\\UNC\\server\\share\\${longDir}\\tsc.exe`);
    });

    it('keeps long paths on other platforms', () => {
      assert.equal(toLongPathSafe(`/${longDir}/tsc`, 'linux'), `/${longDir}/tsc`);
    });
  });
});
