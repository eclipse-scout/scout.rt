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
import {collectModulesInWorkspace, ensureWorkspaceRoot, release, snapshot} from '../scripts/update-version.ts';

describe('update-version', () => {

  describe('collectModulesInWorkspace', () => {

    it('returns only packages from the pnpm-workspace', async () => {
      await withTempDir(async dir => {
        await fs.writeFile(
          join(dir, 'pnpm-workspace.yaml'),
          'packages:\n' +
          '  - pkg-a\n' +
          '  - pkg-b\n' +
          '  - level1/level2/level3/pkg-d\n'
        );
        await createPackageJson(join(dir, 'pkg-a'), 'pkg-a');
        await createPackageJson(join(dir, 'pkg-b'), 'pkg-b');
        await createPackageJson(join(dir, 'pkg-c'), 'pkg-c');
        await createPackageJson(join(dir, 'level1', 'level2', 'level3', 'pkg-d'), 'pkg-d');

        const modules = await collectModulesInWorkspace(dir);
        const names = modules.map(m => m.manifest.name).sort();
        assert.deepEqual(names, ['pkg-a', 'pkg-b', 'pkg-d']);
      });
    });

    it('returns empty array when there are no packages', async () => {
      await withTempDir(async dir => {
        await fs.writeFile(
          join(dir, 'pnpm-workspace.yaml'),
          'packages:\n' +
          '  - pkg-a\n' +
          '  - pkg-b\n'
        );

        const modules = await collectModulesInWorkspace(dir);
        assert.deepEqual(modules, []);
      });
    });

    it('uses workspace root if it does not contain a workspace file', async () => {
      await withTempDir(async dir => {
        await fs.writeFile(
          join(dir, 'pnpm-workspace.yaml'),
          'packages:\n' +
          '  - pkg-a\n' +
          '  - pkg-b\n'
        );
        await createPackageJson(join(dir, 'pkg-a'), 'pkg-a');
        await createPackageJson(join(dir, 'pkg-b'), 'pkg-b');
        await createPackageJson(join(dir, 'pkg-c'), 'pkg-c');

        const level3 = join(dir, 'level1', 'level2', 'level3');
        await fs.mkdir(level3, {recursive: true});
        await createPackageJson(level3, 'pkg-d');
        await createPackageJson(join(level3, 'pkg-e'), 'pkg-e');

        const modules = await collectModulesInWorkspace(dir, level3);
        const names = modules.map(m => m.manifest.name).sort();
        assert.deepEqual(names, ['pkg-d']);
      });
    });

    it('only collects modules in the given workspace root', async () => {
      await withTempDir(async dir => {
        await fs.writeFile(
          join(dir, 'pnpm-workspace.yaml'),
          'packages:\n' +
          '  - pkg-a\n' +
          '  - pkg-b\n'
        );
        await createPackageJson(join(dir, 'pkg-a'), 'pkg-a');
        await createPackageJson(join(dir, 'pkg-b'), 'pkg-b');
        await createPackageJson(join(dir, 'pkg-c'), 'pkg-c');

        const level3 = join(dir, 'level1', 'level2', 'level3');
        await fs.mkdir(level3, {recursive: true});
        await fs.writeFile(
          join(level3, 'pnpm-workspace.yaml'),
          'packages:\n' +
          '  - .\n' +
          '  - pkg-e\n'
        );
        await createPackageJson(level3, 'pkg-d');
        await createPackageJson(join(level3, 'pkg-e'), 'pkg-e');
        await createPackageJson(join(level3, 'pkg-f'), 'pkg-f');

        const modules = await collectModulesInWorkspace(dir, level3);
        const names = modules.map(m => m.manifest.name).sort();
        assert.deepEqual(names, ['pkg-d', 'pkg-e']);
      });
    });
  });

  describe('release', () => {

    const snapshotRange = '>=1.0.0-snapshot <1.0.0';

    it('fails without --newVersion if --useRegexMap is not set, without changing a package.json', async () => {
      await withWorkspace(async (dir, readPackageJson) => {
        const original = await readPackageJson('pkg-b');
        await assert.rejects(release({mapping: {0: {regex: 'pkg-', version: '2.0.0'}}, newVersion: undefined, useRegexMap: false, verbose: false, dryrun: false, workspaceRoot: dir}),
          /Please provide arguments for --newVersion or --mapping with --useRegexMap/);
        await assert.rejects(release({mapping: undefined, newVersion: undefined, useRegexMap: true, verbose: false, dryrun: false, workspaceRoot: dir}),
          /Please provide arguments for --newVersion or --mapping with --useRegexMap/);
        assert.deepEqual(await readPackageJson('pkg-b'), original);
      });
    });

    it('sets the new version and the workspace dependencies', async () => {
      await withWorkspace(async (dir, readPackageJson) => {
        await silent(() => release({mapping: undefined, newVersion: '2.0.0', useRegexMap: false, verbose: false, dryrun: false, workspaceRoot: dir}));
        assert.deepEqual(await readPackageJson('pkg-b'), {name: 'pkg-b', version: '2.0.0', dependencies: {'pkg-a': '2.0.0', 'external': snapshotRange}});
      });
    });

    it('sets the versions and the workspace dependencies of the mapping with --useRegexMap', async () => {
      await withWorkspace(async (dir, readPackageJson) => {
        await silent(() => release({mapping: {0: {regex: 'pkg-a', version: '2.0.0'}, 1: {regex: 'pkg-', version: '3.0.0'}}, newVersion: undefined, useRegexMap: true, verbose: false, dryrun: false, workspaceRoot: dir}));
        assert.deepEqual(await readPackageJson('pkg-a'), {name: 'pkg-a', version: '2.0.0'});
        assert.deepEqual(await readPackageJson('pkg-b'), {name: 'pkg-b', version: '3.0.0', dependencies: {'pkg-a': '2.0.0', 'external': snapshotRange}});
      });
    });

    it('does not set a version for a workspace root without name or version', async () => {
      await withWorkspace(async (dir, readPackageJson) => {
        await silent(() => release({mapping: {0: {regex: 'pkg-', version: '2.0.0'}}, newVersion: undefined, useRegexMap: true, verbose: true, dryrun: false, workspaceRoot: dir}));
        assert.deepEqual(await readPackageJson('.'), {private: true, devDependencies: {'pkg-a': '2.0.0'}});
      });
    });
  });

  describe('snapshot', () => {

    it('sets a snapshot version for all modules with a version, also with a workspace root without version', async () => {
      await withWorkspace(async (dir, readPackageJson) => {
        await silent(() => snapshot({verbose: true, dryrun: false, workspaceRoot: dir}));
        assert.deepEqual(await readPackageJson('.'), {private: true, devDependencies: {'pkg-a': '>=1.0.0-snapshot <1.0.0'}});
        assert.match((await readPackageJson('pkg-a')).version, /^1\.0\.0-snapshot\.\d{14}$/);
        assert.match((await readPackageJson('pkg-b')).version, /^1\.0\.0-snapshot\.\d{14}$/);
      });
    });
  });

  describe('ensureWorkspaceRoot', () => {

    it('returns the given workspaceRoot immediately when provided', async () => {
      await withTempDir(async dir => {
        const workspaceRoot = await ensureWorkspaceRoot(dir, '/explicit/workspace/root');
        assert.equal(workspaceRoot, '/explicit/workspace/root');
      });
    });

    it('finds the workspace root via findWorkspaceFileDir when workspaceRoot is not given', async () => {
      await withTempDir(async dir => {
        const level3 = join(dir, 'level1', 'level2', 'level3');
        await fs.mkdir(level3, {recursive: true});
        await fs.writeFile(join(dir, 'pnpm-workspace.yaml'), '');
        const workspaceRoot = await ensureWorkspaceRoot(level3);
        assert.equal(workspaceRoot, dir);
      });
    });

    it('falls back to the parent directory when no pnpm-workspace.yaml is found', async () => {
      await withTempDir(async dir => {
        const level1 = join(dir, 'level1');
        const level2 = join(level1, 'level2');
        const level3 = join(level2, 'level3');
        await fs.mkdir(level3, {recursive: true});

        let workspaceRoot = await ensureWorkspaceRoot(level1);
        assert.equal(workspaceRoot, dir);

        workspaceRoot = await ensureWorkspaceRoot(level2);
        assert.equal(workspaceRoot, level1);

        workspaceRoot = await ensureWorkspaceRoot(level3);
        assert.equal(workspaceRoot, level2);
      });
    });
  });
});

async function withTempDir(callback: (dir: string) => Promise<void>): Promise<void> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'cmiw-test-'));
  try {
    await callback(dir);
  } finally {
    await fs.rm(dir, {recursive: true});
  }
}

async function createPackageJson(dir: string, name: string) {
  await fs.mkdir(dir, {recursive: true});
  await fs.writeFile(join(dir, 'package.json'), JSON.stringify({name, version: '1.0.0'}));
}

/**
 * Creates a pnpm workspace with a private root without name and version and the modules pkg-a and pkg-b (depending on pkg-a and a module outside the workspace).
 * The callback receives the workspace directory and a function reading the package.json of a module directory relative to it.
 */
async function withWorkspace(callback: (dir: string, readPackageJson: (moduleDir: string) => Promise<Record<string, any>>) => Promise<void>): Promise<void> {
  const snapshotRange = '>=1.0.0-snapshot <1.0.0';
  await withTempDir(async dir => {
    await fs.writeFile(join(dir, 'pnpm-workspace.yaml'), 'packages:\n  - pkg-a\n  - pkg-b\n');
    const writePackageJson = async (moduleDir: string, packageJson: object) => {
      await fs.mkdir(join(dir, moduleDir), {recursive: true});
      await fs.writeFile(join(dir, moduleDir, 'package.json'), JSON.stringify(packageJson));
    };
    await writePackageJson('.', {private: true, devDependencies: {'pkg-a': snapshotRange}});
    await writePackageJson('pkg-a', {name: 'pkg-a', version: '1.0.0-snapshot'});
    await writePackageJson('pkg-b', {name: 'pkg-b', version: '1.0.0-snapshot', dependencies: {'pkg-a': snapshotRange, 'external': snapshotRange}});
    await callback(dir, async moduleDir => JSON.parse(await fs.readFile(join(dir, moduleDir, 'package.json'), 'utf8')));
  });
}

/**
 * Runs the given callback without console output.
 */
async function silent(callback: () => Promise<void>): Promise<void> {
  const consoleLog = console.log;
  console.log = () => undefined;
  try {
    await callback();
  } finally {
    console.log = consoleLog;
  }
}
