/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {existsSync} = require('fs');
const {createRequire} = require('module');
const path = require('path');

/**
 * Resolves the native tsc executable like getExePath in typescript/lib/getExePath.js, which is not exported by the typescript package.
 * typescript/bin/tsc is a node wrapper which, on Windows and node < 22.15, runs the executable as child process: killing the wrapper would not stop tsc.
 * Starting the executable directly also saves the startup of node.
 * @returns {{file: string, args: string[]}} the native tsc executable of the platform, with the prefix for long paths on Windows. Falls back to typescript/bin/tsc run by node if it cannot be resolved.
 */
function resolveTsc() {
  const typescriptPackageJson = require.resolve('typescript/package.json');
  try {
    const platformPackageJson = createRequire(typescriptPackageJson).resolve(`@typescript/typescript-${process.platform}-${process.arch}/package.json`);
    const exe = path.join(path.dirname(platformPackageJson), 'lib', process.platform === 'win32' ? 'tsc.exe' : 'tsc');
    if (existsSync(exe)) {
      return {file: process.platform === 'win32' && exe.length >= 248 ? '\\\\?\\' + exe : exe, args: []};
    }
  } catch {
    // platform package not installed
  }
  return {file: process.execPath, args: [path.join(path.dirname(typescriptPackageJson), 'bin', 'tsc')]};
}

module.exports = {
  resolveTsc,
  // the tsc executable used by the type check and by the TypeScript API
  TSC: resolveTsc()
};
