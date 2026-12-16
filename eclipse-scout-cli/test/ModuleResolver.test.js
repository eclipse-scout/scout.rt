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
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ModuleResolver = require('../scripts/data-object/ModuleResolver');
const TypeReferenceResolver = require('../scripts/data-object/TypeReferenceResolver');
const {Meaning} = TypeReferenceResolver;
const {SyntaxKind} = require('typescript/ast');
const TypeScriptApi = require('../scripts/data-object/TypeScriptApi');

const CONFIG_FILE = path.resolve(__dirname, '../tsconfig.json');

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
      const filePath = path.join(moduleDir, 'src', fileName);
      fs.mkdirSync(path.dirname(filePath), {recursive: true});
      fs.writeFileSync(filePath, content);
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

    it('returns null for files which never existed until they are created', () => {
      const file = path.join(tempDir, 'Missing.ts');
      const resolver = new ModuleResolver();
      assert.equal(resolver._readFile(file), null);

      fs.writeFileSync(file, 'v1');
      assert.equal(resolver._readFile(file), null);
      resolver.invalidateFiles();
      assert.equal(resolver._readFile(file).text, 'v1');
    });
  });

  describe('candidateFiles', () => {
    // absolute paths as TypeScript returns them, including the drive letter on Windows
    const toPath = file => path.resolve(file).replaceAll('\\', '/');
    const toPaths = files => files.map(toPath);
    const index = dir => ['.ts', '.tsx', '.d.ts', '.js', '.jsx'].map(suffix => `${dir}/index${suffix}`);

    it('returns the files and then the index files of a module name without extension', () => {
      const resolver = new ModuleResolver();
      assert.deepEqual(resolver.candidateFiles('./a', '/x/b.ts', toPath('/x/a.tsx')), toPaths(['/x/a.ts']));
      assert.deepEqual(resolver.candidateFiles('./a', '/x/b.ts', null), toPaths(['/x/a.ts', '/x/a.tsx', '/x/a.d.ts', '/x/a.js', '/x/a.jsx', ...index('/x/a')]));
      assert.deepEqual(resolver.candidateFiles('@scope/a', '/x/b.ts', null), []);
    });

    it('returns the files with the corresponding TypeScript extensions, the file itself and its index files of a module name with a JavaScript extension', () => {
      const resolver = new ModuleResolver();
      assert.deepEqual(resolver.candidateFiles('./a.js', '/x/b.ts', null), toPaths(['/x/a.ts', '/x/a.tsx', '/x/a.d.ts', '/x/a.js', ...index('/x/a.js')]));
      assert.deepEqual(resolver.candidateFiles('./a.jsx', '/x/b.ts', toPath('/x/a.d.ts')), toPaths(['/x/a.tsx', '/x/a.ts']));
      assert.deepEqual(resolver.candidateFiles('./a.mjs', '/x/b.ts', toPath('/x/a.mjs')), toPaths(['/x/a.mts', '/x/a.d.mts']));
      assert.deepEqual(resolver.candidateFiles('./a.cjs', '/x/b.ts', toPath('/x/a.cjs')), toPaths(['/x/a.cts', '/x/a.d.cts']));
    });

    it('returns only the file of a module name with a TypeScript extension', () => {
      const resolver = new ModuleResolver();
      assert.deepEqual(resolver.candidateFiles('./a.ts', '/x/b.ts', toPath('/x/a.ts')), []);
      assert.deepEqual(resolver.candidateFiles('./a.ts', '/x/b.ts', null), toPaths(['/x/a.ts']));
    });

    it('returns no files if the resolved file is none of the files of the module name', () => {
      const resolver = new ModuleResolver();
      assert.deepEqual(resolver.candidateFiles('./a', '/x/b.ts', toPath('/y/a.ts')), []);
    });
  });

  describe('module resolution', () => {
    it('returns null for empty module names without a request', async () => {
      const resolver = new ModuleResolver({
        resolveModuleName: async () => assert.fail('unexpected request')
      });
      assert.equal((await resolver.resolveModule('', '/x/a.ts')).resolvedModule, null);
      assert.equal((await resolver.resolveModule(undefined, '/x/a.ts')).resolvedModule, null);
    });

    it('resolves a module again after the files are invalidated', async () => {
      const results = [{resolvedFileName: '/x/b.d.ts', extension: '.d.ts'}, {resolvedFileName: '/x/b.ts', extension: '.ts'}];
      const resolver = new ModuleResolver({
        resolveModuleName: async () => results.shift()
      });
      assert.equal((await resolver.resolveModule('./b', '/x/a.ts')).resolvedModule.resolvedFileName, '/x/b.d.ts');
      assert.equal((await resolver.resolveModule('./b', '/x/a.ts')).resolvedModule.resolvedFileName, '/x/b.d.ts');
      resolver.invalidateFiles();
      assert.equal((await resolver.resolveModule('./b', '/x/a.ts')).resolvedModule.resolvedFileName, '/x/b.ts');
    });

    it('keeps the resolved modules unless a file was removed, a candidate file created or a package.json changed', async () => {
      const moduleDir = createModule('keep', {'a.ts': '', 'b/index.ts': ''});
      const [a, b] = ['a.ts', 'b/index.ts'].map(file => path.join(moduleDir, 'src', file));
      let calls = 0;
      const resolver = new ModuleResolver({
        resolveModuleName: async () => {
          calls++;
          return {resolvedFileName: b, extension: '.ts'};
        }
      });
      await resolver.resolveModule('./b', a);
      resolver.invalidateFiles([a, b]);
      await resolver.resolveModule('./b', a);
      assert.equal(calls, 1);

      for (const changedFile of [path.join(moduleDir, 'removed.ts'), path.join(moduleDir, 'package.json')]) {
        resolver.invalidateFiles([changedFile]);
        await resolver.resolveModule('./b', a);
      }
      assert.equal(calls, 3);

      resolver.invalidateFiles([path.join(moduleDir, 'src', 'b.ts')]); // created candidate with a higher priority than b/index.ts
      await resolver.resolveModule('./b', a);
      assert.equal(calls, 4);
    });
  });

  describe('module resolution of directories', () => {
    it('does not share the resolution of a module name resolving to a directory with the one of the file', async () => {
      const requests = [];
      const resolver = new ModuleResolver({
        resolveModuleName: async moduleName => {
          requests.push(moduleName);
          return {resolvedFileName: moduleName.endsWith('/') ? '/x/a/index.ts' : '/x/a.ts', extension: '.ts'};
        }
      });
      assert.equal((await resolver.resolveModule('./a', '/x/b.ts')).resolvedModule.resolvedFileName, '/x/a.ts');
      assert.equal((await resolver.resolveModule('./a/', '/x/b.ts')).resolvedModule.resolvedFileName, '/x/a/index.ts');
      assert.deepEqual(requests, ['./a', './a/']);
      assert.deepEqual(resolver.candidateFiles('./a/', '/x/b.ts', null), ['.ts', '.tsx', '.d.ts', '.js', '.jsx'].map(suffix => path.resolve('/x/a/index' + suffix).replaceAll('\\', '/')));
    });

    it('does not remember the candidate files of unresolved modules', async () => {
      const resolver = new ModuleResolver({resolveModuleName: async () => null});
      assert.equal((await resolver.resolveModule('./missing', '/x/b.ts')).resolvedModule, null);
      assert.equal(resolver._candidateFiles.size, 0);
    });
  });

  describe('export lookup', () => {
    let tsApi, computedExports, computeExport;

    beforeEach(() => {
      tsApi = new TypeScriptApi(CONFIG_FILE);
      computedExports = [];
      computeExport = TypeReferenceResolver.prototype._computeExport;
      TypeReferenceResolver.prototype._computeExport = function(exportName, lookup) {
        computedExports.push(path.basename(this.sourceFile.fileName) + '#' + exportName);
        return computeExport.call(this, exportName, lookup);
      };
    });

    afterEach(async () => {
      TypeReferenceResolver.prototype._computeExport = computeExport;
      await tsApi.close();
    });

    async function createConsumer(resolver, moduleDir, fileName, source) {
      const sourceFile = await tsApi.parse(path.join(moduleDir, 'src', fileName), source);
      return resolver.getTypeReferenceResolverOfSourceFile(sourceFile);
    }

    it('shares pending lookups of the same export', async () => {
      const moduleDir = createModule('shared', {
        'index.ts': 'export * from \'./A\';\nexport * from \'./B\';',
        'A.ts': 'export class A {}',
        'B.ts': 'export class B {}'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer1 = await createConsumer(resolver, moduleDir, 'C1.ts', 'import {B} from \'./index\';');
      const consumer2 = await createConsumer(resolver, moduleDir, 'C2.ts', 'import {B} from \'./index\';');
      const [declaration1, declaration2] = await Promise.all([consumer1.findDeclaration('B'), consumer2.findDeclaration('B')]);
      assert.equal(declaration1.name.text, 'B');
      assert.equal(declaration1, declaration2);
      assert.equal(computedExports.filter(e => e === 'index.ts#B').length, 1);
    });

    it('caches unfound exports until the files are invalidated', async () => {
      const moduleDir = createModule('unfound', {
        'index.ts': 'export * from \'./A\';',
        'A.ts': 'export class A {}\nexport const Missing2 = 1;'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {Missing} from \'./index\';');
      assert.equal(await consumer.findDeclaration('Missing'), null);
      assert.equal(await consumer.findDeclaration('Missing'), null);
      assert.equal(computedExports.filter(e => e === 'index.ts#Missing').length, 1);

      resolver.invalidateFiles();
      assert.equal(await consumer.findDeclaration('Missing'), null);
      assert.equal(computedExports.filter(e => e === 'index.ts#Missing').length, 2);
    });

    it('collects the files of the followed imports and exports, also for cached results', async () => {
      const moduleDir = createModule('files', {
        'index.ts': 'export * from \'./Other\';\nexport * from \'./sub/index\';',
        'Other.ts': 'export class Other {}',
        'sub/index.ts': 'export {A as B} from \'./A\';',
        'sub/A.ts': 'export class A {}'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {B} from \'./index\';');
      const expectedFiles = ['index.ts', 'sub/index.ts', 'sub/A.ts'].map(file => path.join(moduleDir, 'src', file).replaceAll('\\', '/')).sort();
      const computedExportCounts = [];
      for (let i = 0; i < 2; i++) {
        const files = new Set();
        assert.equal((await consumer.findDeclaration('B', Meaning.TYPE, files)).name.text, 'A');
        assert.deepEqual([...files].sort(), expectedFiles);
        computedExportCounts.push(computedExports.length);
      }
      assert.equal(computedExportCounts[1], computedExportCounts[0]); // the second lookup uses the cached results
    });

    it('only depends on the star export declaring the name', async () => {
      const moduleDir = createModule('star', {
        'index.ts': 'export * from \'./A\';\nexport * from \'./B\';\nexport * from \'./C\';',
        'A.ts': 'export class A {}',
        'B.ts': 'export class B {}',
        'C.ts': 'export class C {}'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'D.ts', 'import {B, Missing} from \'./index\';');
      const toPaths = files => files.map(file => path.join(moduleDir, 'src', file).replaceAll('\\', '/')).sort();
      const files = new Set();
      assert.equal((await consumer.findDeclaration('B', Meaning.TYPE, files)).name.text, 'B');
      assert.deepEqual([...files].sort(), toPaths(['index.ts', 'B.ts']));

      const filesOfMissing = new Set();
      assert.equal(await consumer.findDeclaration('Missing', Meaning.TYPE, filesOfMissing), null);
      assert.deepEqual([...filesOfMissing].sort(), toPaths(['index.ts', 'A.ts', 'B.ts', 'C.ts']));
    });

    it('depends on the files an unresolved relative module might resolve to', async () => {
      const moduleDir = createModule('unresolved', {'index.ts': 'export * from \'./Later.js\';'});
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {Later} from \'./index\';\nimport {Pkg} from \'missing-package\';');
      const files = new Set();
      assert.equal(await consumer.findDeclaration('Later', Meaning.TYPE, files), null);
      const toPath = file => path.join(moduleDir, 'src', file).replaceAll('\\', '/');
      assert.ok(files.has(toPath('Later.ts')));
      assert.ok(!files.has(toPath('Later/index.ts')));

      const filesOfPackage = new Set();
      assert.equal(await consumer.findDeclaration('Pkg', Meaning.TYPE, filesOfPackage), null);
      assert.deepEqual([...filesOfPackage], []);
    });

    it('depends on the files a resolved relative module would resolve to with a higher priority', async () => {
      const moduleDir = createModule('priority', {'Foo/index.ts': 'export class Foo {}'});
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {Foo} from \'./Foo\';');
      const files = new Set();
      assert.equal((await consumer.findDeclaration('Foo', Meaning.TYPE, files)).name.text, 'Foo');
      const toPath = file => path.join(moduleDir, 'src', file).replaceAll('\\', '/');
      assert.deepEqual([...files].sort(), ['Foo.ts', 'Foo.tsx', 'Foo.d.ts', 'Foo.js', 'Foo.jsx', 'Foo/index.ts'].map(toPath).sort());
      assert.ok(resolver._candidateFiles.has(toPath('Foo.ts')));
    });

    it('finds the declaration of the requested declaration space if a name declares a type and a value', async () => {
      const moduleDir = createModule('merged', {
        'Mid.ts': 'export interface Mid {}\nexport class Mid {}',
        'Color.ts': 'export const Color = {RED: \'red\'} as const;\nexport type Color = typeof Color[keyof typeof Color];'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {Mid} from \'./Mid\';\nimport {Color} from \'./Color\';');
      assert.equal((await consumer.findDeclaration('Mid', Meaning.TYPE)).kind, SyntaxKind.InterfaceDeclaration);
      assert.equal((await consumer.findDeclaration('Mid', Meaning.VALUE)).kind, SyntaxKind.ClassDeclaration);
      assert.equal((await consumer.findDeclaration('Color', Meaning.TYPE)).kind, SyntaxKind.TypeAliasDeclaration);
      assert.equal((await consumer.findDeclaration('Color', Meaning.VALUE)).kind, SyntaxKind.VariableDeclaration);
    });

    it('finds namespaces only as values', async () => {
      const moduleDir = createModule('namespace', {'Status.ts': 'export namespace Status {\n  export const A = \'a\';\n}\nexport type Status = \'a\' | \'b\';'});
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {Status} from \'./Status\';');
      assert.equal((await consumer.findDeclaration('Status', Meaning.TYPE)).kind, SyntaxKind.TypeAliasDeclaration);
      assert.equal((await consumer.findDeclaration('Status', Meaning.VALUE)).kind, SyntaxKind.ModuleDeclaration);
    });

    it('computes found exports again after the files are invalidated', async () => {
      const moduleDir = createModule('invalidated', {
        'index.ts': 'export * from \'./A\';',
        'A.ts': 'export class A {}',
        'B.ts': 'export class A {}'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import {A} from \'./index\';');
      const declaration = await consumer.findDeclaration('A');
      assert.match(declaration.getSourceFile().fileName, /\/A\.ts$/);

      fs.writeFileSync(path.join(moduleDir, 'src', 'index.ts'), 'export * from \'./B\';');
      const future = new Date(Date.now() + 10000);
      fs.utimesSync(path.join(moduleDir, 'src', 'index.ts'), future, future);
      assert.equal(await consumer.findDeclaration('A'), declaration);

      resolver.invalidateFiles();
      assert.match((await consumer.findDeclaration('A')).getSourceFile().fileName, /\/B\.ts$/);
      assert.equal(computedExports.filter(e => e === 'index.ts#A').length, 2);
    });

    it('does not search the default export in star exports', async () => {
      const moduleDir = createModule('defaultStar', {
        'index.ts': 'export * from \'./A\';',
        'A.ts': 'export default class A {}'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumer = await createConsumer(resolver, moduleDir, 'C.ts', 'import A from \'./index\';');
      assert.equal(await consumer.findDeclaration('A'), null);
      assert.ok(!computedExports.includes('A.ts#default'));
    });

    it('resolves circular exports', async () => {
      const moduleDir = createModule('circular', {
        'index.ts': 'export * from \'./A\';\nexport * from \'./B\';',
        'A.ts': 'export * from \'./index\';\nexport class A {}',
        'B.ts': 'export * from \'./index\';\nexport class B {}'
      });
      const resolver = new ModuleResolver(tsApi);
      const consumers = await Promise.all(['index', 'A', 'B'].map((module, i) => createConsumer(resolver, moduleDir, `C${i}.ts`, `import {A, B} from './${module}';`)));
      const declarations = await Promise.all(consumers.flatMap(consumer => [consumer.findDeclaration('A'), consumer.findDeclaration('B')]));
      assert.deepEqual(declarations.map(d => d?.name.text), ['A', 'B', 'A', 'B', 'A', 'B']);
    });
  });

  describe('invalidateFiles', () => {
    it('resolves the namespaces and module roots again if a file registering a namespace or a package.json changed', () => {
      const moduleDir = createModule('ns', {'index.ts': 'ObjectFactory.get().registerNamespace(\'first\', {});', 'Other.ts': 'export class Other {}'});
      const indexFile = path.join(moduleDir, 'src', 'index.ts');
      const resolver = new ModuleResolver();
      assert.equal(resolver.resolveNamespace(indexFile, __filename), 'first');
      fs.writeFileSync(indexFile, 'ObjectFactory.get().registerNamespace(\'second\', {});');
      resolver.invalidateFiles([path.join(moduleDir, 'src', 'Other.ts')]);
      assert.equal(resolver.resolveNamespace(indexFile, __filename), 'first');
      resolver.invalidateFiles([indexFile]);
      assert.equal(resolver.resolveNamespace(indexFile, __filename), 'second');

      const srcDir = path.join(moduleDir, 'src');
      assert.equal(resolver._findModuleRootCached(srcDir), moduleDir.replaceAll('\\', '/'));
      fs.writeFileSync(path.join(srcDir, 'package.json'), JSON.stringify({name: 'inner'}));
      resolver.invalidateFiles([path.join(srcDir, 'package.json')]);
      assert.equal(resolver._findModuleRootCached(srcDir), srcDir.replaceAll('\\', '/'));
    });
  });

  describe('failed requests', () => {
    it('does not cache a failed module resolution', async () => {
      let calls = 0;
      const resolver = new ModuleResolver({
        resolveModuleName: async () => {
          if (calls++ === 0) {
            throw new Error('process died');
          }
          return {resolvedFileName: '/x/index.ts', extension: '.ts'};
        }
      });
      await assert.rejects(resolver.resolveModule('./index', '/x/a.ts'), /process died/);
      assert.deepEqual((await resolver.resolveModule('./index', '/x/a.ts')).resolvedModule, {resolvedFileName: '/x/index.ts', extension: '.ts'});
      assert.equal(calls, 2);
    });

    it('does not cache a failed parse', async () => {
      const moduleDir = createModule('parse', {'index.ts': 'export class A {}'});
      const file = path.join(moduleDir, 'src', 'index.ts');
      let calls = 0;
      const sourceFile = {fileName: file, statements: []};
      const resolver = new ModuleResolver({
        resolveModuleName: async () => ({resolvedFileName: file, extension: '.ts'}),
        parse: async () => {
          if (calls++ === 0) {
            throw new Error('process died');
          }
          return sourceFile;
        }
      });
      const resolvedModule = (await resolver.resolveModule('./index', file)).resolvedModule;
      await assert.rejects(resolver.getTypeReferenceResolverOfResolvedModule(resolvedModule), /process died/);
      const typeReferenceResolver = await resolver.getTypeReferenceResolverOfResolvedModule(resolvedModule);
      assert.equal(typeReferenceResolver.sourceFile, sourceFile);
      assert.equal(calls, 2);
    });
  });
});
