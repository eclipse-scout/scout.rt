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
const ModuleResolver = require('../scripts/data-object/ModuleResolver');

describe('ModuleResolver', () => {
  let tempDir;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-module-resolver-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, {recursive: true, force: true});
  });

  function createModule(name, files) {
    const moduleDir = path.join(tempDir, name);
    fs.mkdirSync(path.join(moduleDir, 'src'), {recursive: true});
    fs.writeFileSync(path.join(moduleDir, 'package.json'), JSON.stringify({name}));
    for (const [fileName, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(moduleDir, 'src', fileName), content);
    }
    return moduleDir;
  }

  function hasPackageJsonInAncestors(dir) {
    for (let current = dir; ; current = path.dirname(current)) {
      if (fs.existsSync(path.join(current, 'package.json'))) {
        return true;
      }
      if (path.dirname(current) === current) {
        return false;
      }
    }
  }

  describe('resolveNamespace', () => {
    it('reads the namespace registered with single or double quotes', () => {
      const singleQuoted = createModule('single', {'index.ts': 'ObjectFactory.get().registerNamespace(\'single\', {});'});
      const doubleQuoted = createModule('double', {'index.ts': 'ObjectFactory.get().registerNamespace("double", {});'});
      const resolver = new ModuleResolver();
      assert.equal(resolver.resolveNamespace(path.join(singleQuoted, 'src', 'index.ts'), __filename), 'single');
      assert.equal(resolver.resolveNamespace(path.join(doubleQuoted, 'src', 'index.ts'), __filename), 'double');
    });

    it('finds the namespace in sub-directories', () => {
      const moduleDir = createModule('nested', {'index.ts': 'export * from \'./a/b\';'});
      fs.mkdirSync(path.join(moduleDir, 'src', 'a', 'b'), {recursive: true});
      fs.writeFileSync(path.join(moduleDir, 'src', 'a', 'Other.ts'), 'export class Other {}');
      fs.writeFileSync(path.join(moduleDir, 'src', 'a', 'b', 'index.ts'), 'ObjectFactory.get().registerNamespace(\'nested\', {});');
      assert.equal(new ModuleResolver().resolveNamespace(path.join(moduleDir, 'src', 'index.ts'), __filename), 'nested');
    });

    it('ignores registrations in comments', () => {
      const moduleDir = createModule('commented', {'index.ts': '// ObjectFactory.get().registerNamespace(\'commented\', {});\n/* registerNamespace(\'x\', {}) */'});
      assert.equal(new ModuleResolver().resolveNamespace(path.join(moduleDir, 'src', 'index.ts'), __filename), null);
    });

    it('scans a module without namespace only once', () => {
      const moduleDir = createModule('nonamespace', {'index.ts': 'export class A {}'});
      const resolver = new ModuleResolver();
      let readDirCalls = 0;
      const readDir = resolver._readDir.bind(resolver);
      resolver._readDir = dir => {
        readDirCalls++;
        return readDir(dir);
      };
      const file = path.join(moduleDir, 'src', 'index.ts');
      assert.equal(resolver.resolveNamespace(file, __filename), null);
      assert.equal(resolver.resolveNamespace(file, __filename), null);
      assert.equal(readDirCalls, 1);
    });
  });

  describe('module root', () => {
    it('is the first directory containing a package.json', () => {
      const moduleDir = createModule('root', {'index.ts': ''});
      fs.mkdirSync(path.join(moduleDir, 'src', 'sub'));
      assert.equal(new ModuleResolver()._getModuleRoot(path.join(moduleDir, 'src', 'sub')), moduleDir.replaceAll('\\', '/'));
    });

    it('fails if no parent directory contains a package.json', t => {
      if (hasPackageJsonInAncestors(tempDir)) {
        t.skip('a parent directory of the temp directory contains a package.json');
        return;
      }
      const resolver = new ModuleResolver();
      assert.equal(resolver._findModuleRoot(tempDir), null);
      assert.throws(() => resolver._getModuleRoot(tempDir), /is not within any Node module/);
    });
  });

  describe('file cache', () => {
    it('checks a file for changes once until the files are invalidated', () => {
      const file = path.join(tempDir, 'File.ts');
      fs.writeFileSync(file, 'v1');
      const resolver = new ModuleResolver();
      assert.equal(resolver._readFile(file).text, 'v1');

      fs.writeFileSync(file, 'v2');
      const future = new Date(Date.now() + 10000);
      fs.utimesSync(file, future, future); // ensure the modification time changes
      assert.equal(resolver._readFile(file).text, 'v1');

      resolver.invalidateFiles();
      assert.equal(resolver._readFile(file).text, 'v2');
    });

    it('returns null for deleted files after the files are invalidated', () => {
      const file = path.join(tempDir, 'File.ts');
      fs.writeFileSync(file, 'v1');
      const resolver = new ModuleResolver();
      assert.equal(resolver._readFile(file).text, 'v1');

      fs.rmSync(file);
      resolver.invalidateFiles();
      assert.equal(resolver._readFile(file), null);
    });
  });
});
