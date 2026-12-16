/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const fs = require('node:fs');
const path = require('node:path');
const {listFiles} = require('../files');
const scoutBuildConstants = require('../constants');

const pluginName = 'FileListPlugin';

/**
 * Writes the relative paths of the files in the output directory (output.path) to the file list after the files are emitted. The UI server reads the entry points from it.
 * Declarations and licenses are not listed. The file list is deleted if there are no files to list.
 */
module.exports = class FileListPlugin {
  // noinspection JSUnusedGlobalSymbols
  apply(compiler) {
    compiler.hooks.afterEmit.tap(pluginName, () => this._createFileList(compiler.outputPath));
  }

  _createFileList(dir) {
    const content = listFiles(dir)
      .filter(fileName => this._isListed(fileName))
      .map(file => path.relative(dir, file).replaceAll('\\', '/'))
      .map(fileName => `${fileName}\n`)
      .join('');
    const fileListPath = path.join(dir, scoutBuildConstants.fileListName);
    if (content.length < 1) {
      fs.rmSync(fileListPath, {force: true});
      return;
    }
    fs.writeFileSync(fileListPath, content);
  }

  _isListed(fileName) {
    return path.basename(fileName) !== scoutBuildConstants.fileListName
      && !fileName.endsWith('.LICENSE')
      && !fileName.endsWith('.d.ts')
      && !fileName.endsWith('.d.ts.map');
  }
};
