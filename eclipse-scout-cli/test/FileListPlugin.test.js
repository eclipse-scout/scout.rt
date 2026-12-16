/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {afterEach, beforeEach, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const FileListPlugin = require('../scripts/build/FileListPlugin');

describe('FileListPlugin', () => {
  let outDir;

  beforeEach(() => {
    outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-file-list-'));
  });

  afterEach(() => {
    fs.rmSync(outDir, {recursive: true, force: true});
  });

  function createFiles(...files) {
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(outDir, file)), {recursive: true});
      fs.writeFileSync(path.join(outDir, file), '');
    }
  }

  /**
   * Runs the plugin as after emitting the files.
   */
  function afterEmit() {
    new FileListPlugin().apply({
      outputPath: outDir,
      hooks: {afterEmit: {tap: (name, callback) => callback()}}
    });
  }

  function readFileList() {
    return fs.readFileSync(path.join(outDir, 'file-list'), 'utf-8').split('\n').filter(Boolean).sort();
  }

  it('lists all files except declarations, licenses and the file list itself', () => {
    createFiles('app.js', 'app.js.map', 'res/Grid.ts', 'res/fonts/font.woff', 'index.d.ts', 'index.d.ts.map', 'app.js.LICENSE', 'file-list');
    afterEmit();
    assert.deepEqual(readFileList(), ['app.js', 'app.js.map', 'res/Grid.ts', 'res/fonts/font.woff']);
  });

  it('deletes the file list if there are no files to list', () => {
    createFiles('index.d.ts', 'file-list');
    afterEmit();
    assert.equal(fs.existsSync(path.join(outDir, 'file-list')), false);
  });
});
