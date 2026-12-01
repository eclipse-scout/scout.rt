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
const fs = require('fs');
const os = require('os');
const path = require('path');
const postBuild = require('../scripts/webpack-build/post-build');

describe('post-build', () => {
  let outDir;

  beforeEach(() => {
    outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-post-build-'));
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

  describe('createFileList', () => {
    it('lists all files except declarations, licenses and the file list itself', () => {
      createFiles('app.js', 'app.js.map', 'res/Grid.ts', 'res/fonts/font.woff', 'index.d.ts', 'index.d.ts.map', 'app.js.LICENSE', 'file-list');
      postBuild.createFileList(outDir);
      const fileList = fs.readFileSync(path.join(outDir, 'file-list'), 'utf-8').split('\n').filter(Boolean).sort();
      assert.deepEqual(fileList, ['app.js', 'app.js.map', 'res/Grid.ts', 'res/fonts/font.woff']);
    });

    it('deletes the file list if there are no files to list', () => {
      createFiles('index.d.ts', 'file-list');
      postBuild.createFileList(outDir);
      assert.equal(fs.existsSync(path.join(outDir, 'file-list')), false);
    });
  });
});
