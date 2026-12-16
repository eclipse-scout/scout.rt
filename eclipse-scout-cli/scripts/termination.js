/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const os = require('node:os');

/**
 * Calls the cleanup function and exits the process when SIGINT (Ctrl+C) or SIGTERM is received. A second signal exits immediately.
 * @param {function(): Promise} [cleanup] Default exits without cleanup.
 * @returns {function} removes the signal handlers
 */
function onTermination(cleanup = async () => undefined) {
  let terminating = false;
  const handler = signal => {
    const exitCode = 128 + os.constants.signals[signal];
    if (terminating) {
      process.exit(exitCode);
    }
    terminating = true;
    console.log(`🧹 Received ${signal}, cleaning up`);
    cleanup()
      .catch(err => console.error('⚠️ Cleanup failed:', err))
      .finally(() => process.exit(exitCode));
  };
  process.on('SIGINT', handler);
  process.on('SIGTERM', handler);
  return () => {
    process.off('SIGINT', handler);
    process.off('SIGTERM', handler);
  };
}

module.exports = {onTermination};
