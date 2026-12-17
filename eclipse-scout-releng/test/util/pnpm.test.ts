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

import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, it} from 'node:test';
import pnpm from '../../scripts/util/pnpm.ts';

const NESTED_WORKSPACE_WARNING = 'The settings in scout.docs/pnpm-workspace.yaml do not apply, because scout.docs is a project of this workspace. '
  + 'pnpm reads settings only from the pnpm-workspace.yaml at the workspace root. Move the settings there, or add "!scout.docs" to the root\'s "packages" '
  + 'to keep that project a separate workspace.';

describe('pnpm', () => {

  describe('isIgnoredLine', () => {

    it('returns true for the warning about a nested pnpm-workspace.yaml', () => {
      assert.equal(pnpm.isIgnoredLine(NESTED_WORKSPACE_WARNING), true);
      assert.equal(pnpm.isIgnoredLine(` WARN  ${NESTED_WORKSPACE_WARNING}`), true);
    });

    it('returns true for the warning about a nested pnpm-workspace.yaml with ANSI escape codes', () => {
      assert.equal(pnpm.isIgnoredLine(`\u001b[33m WARN \u001b[39m ${NESTED_WORKSPACE_WARNING.replace('scout.docs/pnpm-workspace.yaml', '\u001b[1mscout.docs/pnpm-workspace.yaml\u001b[22m')}`), true);
    });

    it('returns false for other lines', () => {
      assert.equal(pnpm.isIgnoredLine(''), false);
      assert.equal(pnpm.isIgnoredLine(' WARN  3 deprecated subdependencies found: glob@10.5.0, memfs@3.6.0, prebuild-install@7.1.3'), false);
      assert.equal(pnpm.isIgnoredLine('The settings in pnpm-workspace.yaml are invalid.'), false);
    });
  });

  describe('removeIgnoredLines', () => {

    it('removes the ignored lines and keeps all other lines', () => {
      const output = ` WARN  first\n WARN  ${NESTED_WORKSPACE_WARNING}\r\n WARN  second\n`;
      assert.equal(pnpm.removeIgnoredLines(output), ' WARN  first\n WARN  second\n');
    });

    it('returns an empty string for an empty output', () => {
      assert.equal(pnpm.removeIgnoredLines(''), '');
    });
  });

  describe('collectErrorCodes', () => {

    it('adds the error codes of the line, ignoring ANSI escape codes', () => {
      const errorCodes = new Set<string>();
      pnpm.collectErrorCodes('Error: ERR_PNPM_MODULES_BREAKING_CHANGE', errorCodes);
      pnpm.collectErrorCodes('  \u001b[31m×\u001b[39m \u001b[1mERR_PNPM_UNEXPECTED_STORE\u001b[22m and ERR_PNPM_NODE_LINKER_DIFF', errorCodes);
      pnpm.collectErrorCodes('  × The current version of pnpm is not compatible with the available node_modules structure', errorCodes);
      assert.deepEqual(errorCodes, new Set(['ERR_PNPM_MODULES_BREAKING_CHANGE', 'ERR_PNPM_UNEXPECTED_STORE', 'ERR_PNPM_NODE_LINKER_DIFF']));
    });
  });

  describe('findPnpm', () => {

    it('returns path to pnpm.mjs at the Linux candidate path', async () => {
      await withFakeLinuxNodeInstallation(async (nodeExec, linuxPnpmMjs) => {
        await withPatchedExecPath(nodeExec, async () => {
          const mjs = await pnpm.findPnpm();
          assert.equal(mjs, linuxPnpmMjs);
        });
      });
    });

    it('returns path to pnpm.mjs at the Windows candidate path when Linux path does not exist', async () => {
      await withFakeWindowsNodeInstallation(async (nodeExec, windowsPnpmMjs) => {
        await withPatchedExecPath(nodeExec, async () => {
          const mjs = await pnpm.findPnpm();
          assert.equal(mjs, windowsPnpmMjs);
        });
      });
    });

    it('throws with informative error when pnpm.mjs is not found', async () => {
      await withTempDir(async dir => {
        const nodeExec = join(dir, 'node');
        await fs.writeFile(nodeExec, '');

        await withPatchedExecPath(nodeExec, async () => {
          await assert.rejects(
            () => pnpm.findPnpm(),
            {message: `Cannot find 'pnpm.mjs' in node installation '${nodeExec}'.`}
          );
        });
      });
    });
  });
});

async function withFakeLinuxNodeInstallation(callback: (nodeExec: string, linuxPnpmMjs: string) => Promise<void>): Promise<void> {
  await withTempDir(async dir => {
    // typical linux node installation layout
    //   bin/node          <- node executable
    //   lib/node_modules  <- node modules directory containing pnpm
    const fakeLinuxNodeDir = join(dir, 'fake-linux-node');
    await fs.mkdir(fakeLinuxNodeDir, {recursive: true});

    const nodeExecDir = join(fakeLinuxNodeDir, 'bin');
    const nodeExec = join(nodeExecDir, 'node');
    await fs.mkdir(nodeExecDir, {recursive: true});
    await fs.writeFile(nodeExec, '');

    const linuxPnpmMjsDir = join(fakeLinuxNodeDir, 'lib', 'node_modules', 'pnpm', 'bin');
    const linuxPnpmMjs = join(linuxPnpmMjsDir, 'pnpm.mjs');
    await fs.mkdir(linuxPnpmMjsDir, {recursive: true});
    await fs.writeFile(linuxPnpmMjs, '');

    await callback(nodeExec, linuxPnpmMjs);
  });
}

async function withFakeWindowsNodeInstallation(callback: (nodeExec: string, windowsPnpmMjs: string) => Promise<void>): Promise<void> {
  await withTempDir(async dir => {
    // typical windows node installation layout
    //   node.exe          <- node executable
    //   node_modules      <- node modules directory containing pnpm
    const fakeWindowsNodeDir = join(dir, 'fake-windows-node');
    await fs.mkdir(fakeWindowsNodeDir, {recursive: true});

    const nodeExec = join(fakeWindowsNodeDir, 'node.exe');
    await fs.writeFile(nodeExec, '');

    const windowsPnpmMjsDir = join(fakeWindowsNodeDir, 'node_modules', 'pnpm', 'bin');
    const windowsPnpmMjs = join(windowsPnpmMjsDir, 'pnpm.mjs');
    await fs.mkdir(windowsPnpmMjsDir, {recursive: true});
    await fs.writeFile(windowsPnpmMjs, '');

    await callback(nodeExec, windowsPnpmMjs);
  });
}

async function withTempDir(callback: (dir: string) => Promise<void>): Promise<void> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'pnpm-test-'));
  try {
    await callback(dir);
  } finally {
    await fs.rm(dir, {recursive: true});
  }
}

async function withPatchedExecPath(execPath: string, callback: () => Promise<void>): Promise<void> {
  const originalExecPath = process.execPath;
  process.execPath = execPath;
  try {
    await callback();
  } finally {
    process.execPath = originalExecPath;
  }
}
