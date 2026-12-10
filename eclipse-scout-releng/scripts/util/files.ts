/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {promises as fs} from 'node:fs';
import path from 'node:path';

/**
 * Checks whether a file exists for the given path.
 * @returns true if it exists and can be read, false otherwise.
 */
async function exists(filePath: string): Promise<boolean> {
  return await fs.access(filePath, fs.constants.R_OK).then(() => true).catch(() => false);
}

/**
 * Resolves symbolic links and junctions of the given path. On Windows, the casing of the file system is used.
 * @returns the real path, or the given path resolved to an absolute path if it does not exist.
 */
async function realPath(filePath: string): Promise<string> {
  try {
    return await fs.realpath(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return path.resolve(filePath);
    }
    throw error;
  }
}

export default {exists, realPath};
