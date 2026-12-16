/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const {existsSync} = require('node:fs');
const {createRequire} = require('node:module');
const path = require('node:path');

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
      return {file: toLongPathSafe(exe), args: []};
    }
  } catch {
    // platform package not installed
  }
  return {file: process.execPath, args: [path.join(path.dirname(typescriptPackageJson), 'bin', 'tsc')]};
}

/**
 * @param {string} file absolute path of an executable
 * @param {string} [platform] the platform the path is used on. Default is process.platform.
 * @returns {string} the given path, on Windows prefixed for long paths if it exceeds MAX_PATH: '\\?\C:\...' for drive letter paths, '\\?\UNC\server\share\...' for UNC paths
 */
function toLongPathSafe(file, platform = process.platform) {
  if (platform !== 'win32' || file.length < 248) {
    return file;
  }
  return path.win32.toNamespacedPath(file);
}

module.exports = {
  resolveTsc,
  toLongPathSafe,
  // the tsc executable used by the type check and by the TypeScript API
  TSC: resolveTsc()
};
