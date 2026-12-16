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
const {after, before, describe, it} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createScanner} = require('typescript/ast/scanner');
const {SyntaxKind} = require('typescript/ast');
const Transformer = require('./transform');
const loader = require('../scripts/data-object/data-object-loader');
const {transform} = loader;

const FIXTURES_DIR = path.join(__dirname, 'fixtures');
const EXPECTATIONS_DIR = path.join(__dirname, 'expectations');
const FIXTURES = ['TestDo', 'Test2Do'];
// tokens after which a slash starts a regular expression instead of a division
const EXPRESSION_END_TOKENS = new Set([SyntaxKind.Identifier, SyntaxKind.NumericLiteral, SyntaxKind.StringLiteral, SyntaxKind.CloseParenToken, SyntaxKind.CloseBracketToken,
  SyntaxKind.CloseBraceToken, SyntaxKind.ThisKeyword, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateTail]);

/**
 * Normalizes JavaScript code to compare it independent of whitespace and comments: one token per word, a line break after ';', '{' and '}'.
 * The content of string, template and regular expression literals is kept.
 */
function normalize(code) {
  const scanner = createScanner(true, undefined, code);
  const templateBraces = []; // true for the brace closing a template expression
  let result = '';
  let previousToken = null;
  for (let token = scanner.scan(); token !== SyntaxKind.EndOfFile; token = scanner.scan()) {
    if (token === SyntaxKind.OpenBraceToken) {
      templateBraces.push(false);
    } else if (token === SyntaxKind.TemplateHead) {
      templateBraces.push(true);
    } else if (token === SyntaxKind.CloseBraceToken && templateBraces.pop()) {
      token = scanner.reScanTemplateToken(false);
      if (token === SyntaxKind.TemplateMiddle) {
        templateBraces.push(true);
      }
    } else if ((token === SyntaxKind.SlashToken || token === SyntaxKind.SlashEqualsToken) && !EXPRESSION_END_TOKENS.has(previousToken) && !scanner.isReservedWord()) {
      token = scanner.reScanSlashToken();
    }
    const text = scanner.getTokenText();
    result += text + (text === ';' || text === '{' || text === '}' ? '\n' : ' ');
    previousToken = token;
  }
  return result;
}

describe('DataObjectTransformer', () => {
  let transformer;

  before(() => {
    transformer = new Transformer();
  });

  after(() => transformer.close());

  FIXTURES.forEach(fixture => {
    describe(fixture, () => {
      const fixtureFile = path.join(FIXTURES_DIR, fixture + '.ts');
      const expectationFile = path.join(EXPECTATIONS_DIR, fixture + '.js');

      it('adds the data object metadata', async () => {
        const actual = await transformer.transpile(fixtureFile);
        assert.equal(normalize(actual), normalize(fs.readFileSync(expectationFile, 'utf-8')));
      });

      it('only inserts code', async () => {
        const source = fs.readFileSync(fixtureFile, 'utf-8');
        const {code, map} = await transformer.transform(fixtureFile, true);
        const inserted = /@\(\(value, context\) => \{ context\.metadata\["scout\.m\.t"] = .*?; }\) | import "[^"]*";| window\["scout"]\["DataObjectInventory"]\.get\(\)\.add\([^)]*\);/g;
        const withoutLastSemicolon = text => text.replace(/;(\s*)$/, '$1');
        assert.equal(withoutLastSemicolon(code.replace(inserted, '')), withoutLastSemicolon(source));
        assert.deepEqual(map.sources, [fixtureFile.replaceAll('\\', '/')]); // magic-string uses '/' as separator
        assert.deepEqual(map.sourcesContent, [source]);
      });
    });
  });

  it('terminates the last statement before the DataObjectInventory registrations', async () => {
    const fileName = path.join(FIXTURES_DIR, 'NoSemicolonDo.ts');
    const source = 'import {BaseDoEntity, typeName} from \'@eclipse-scout/core\';\n@typeName(\'test.NoSemicolon\')\nexport class NoSemicolonDo extends BaseDoEntity {\n}\nexport const VALUE = \'value\'\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /export const VALUE = 'value'; window\["scout"]\["DataObjectInventory"]\.get\(\)\.add\(NoSemicolonDo, "test\.NoSemicolon", "test\.NoSemicolonDo"\);\n$/);
  });

  it('terminates a last declaration without body before the DataObjectInventory registrations', async () => {
    const fileName = path.join(FIXTURES_DIR, 'DeclareDo.ts');
    const source = 'import {BaseDoEntity, typeName} from \'@eclipse-scout/core\';\n@typeName(\'test.Declare\')\nexport class DeclareDo extends BaseDoEntity {\n}\nexport declare function helper(): void\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /export declare function helper\(\): void; window\["scout"]\["DataObjectInventory"]\.get\(\)\.add\(DeclareDo, "test\.Declare", "test\.DeclareDo"\);\n$/);
  });

  it('terminates a last class declaration', async () => {
    const fileName = path.join(FIXTURES_DIR, 'ClassDo.ts');
    const source = 'import {BaseDoEntity, typeName} from \'@eclipse-scout/core\';\n@typeName(\'test.Class\')\nexport class ClassDo extends BaseDoEntity {\n}\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /^}; window\["scout"]\["DataObjectInventory"]\.get\(\)\.add\(ClassDo, "test\.Class", "test\.ClassDo"\);\n$/m);
  });

  it('adds the type Number only to signed numbers', async () => {
    const fileName = path.join(FIXTURES_DIR, 'UnaryDo.ts');
    const source = 'import {BaseDoEntity} from \'@eclipse-scout/core\';\nexport class UnaryDo extends BaseDoEntity {\n  neg = -1;\n  flag = !0;\n}\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /\{"neg": Number}\); }\) export class UnaryDo/);
    assert.doesNotMatch(code, /"flag"/);
  });

  it('does not add metadata to accessor properties', async () => {
    const fileName = path.join(FIXTURES_DIR, 'AccessorDo.ts');
    const source = 'import {BaseDoEntity} from \'@eclipse-scout/core\';\nexport class AccessorDo extends BaseDoEntity {\n  accessor acc: string;\n  prop: string;\n}\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /\{"prop": String}\); }\) export class AccessorDo/);
    assert.doesNotMatch(code, /"acc"/);
  });

  it('imports the module of a data object used as attribute type once, also if it is imported as type only', async () => {
    const fileName = path.join(FIXTURES_DIR, 'TypeOnlyImportDo.ts');
    const source = 'import type {Test2Do} from \'./Test2Do\';\nimport {BaseDoEntity} from \'@eclipse-scout/core\';\nexport class TypeOnlyImportDo extends BaseDoEntity {\n  first: Test2Do;\n  list: Test2Do[];\n}\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /^}; import "\.\/Test2Do";\n$/m);
    assert.equal(code.match(/import "/g).length, 1);
  });

  it('imports the module a type alias containing a data object is imported from', async () => {
    const fileName = path.join(FIXTURES_DIR, 'AliasImportDo.ts');
    const source = 'import {ImportedDoAlias} from \'./Test2Do\';\nimport {BaseDoEntity} from \'@eclipse-scout/core\';\nexport class AliasImportDo extends BaseDoEntity {\n  alias: ImportedDoAlias;\n}\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /^}; import "\.\/Test2Do";\n$/m);
  });

  it('does not import the modules of interfaces, enums, literal types and data objects of the same file', async () => {
    const fileName = path.join(FIXTURES_DIR, 'NoImportDo.ts');
    const source = 'import {ImportedDoInterface, ImportedLiteralUnion, ImportedStringEnum} from \'./Test2Do\';\nimport {BaseDoEntity} from \'@eclipse-scout/core\';\n'
      + 'export class LocalDo extends BaseDoEntity {\n}\n'
      + 'export class NoImportDo extends BaseDoEntity {\n  ifc: ImportedDoInterface;\n  literal: ImportedLiteralUnion;\n  enumValue: ImportedStringEnum;\n  local: LocalDo;\n}\n';
    const {code} = await transform(source, fileName, transformer.context, false);
    assert.match(code, /"ifc": "test\.ImportedDoInterface"/);
    assert.match(code, /"local": "test\.LocalDo"/);
    assert.doesNotMatch(code, /import "/);
  });

  it('does not import the modules of data objects extending a class of the transformed file', async () => {
    const fileName = path.join(FIXTURES_DIR, 'CircularSuperDo.ts');
    const {code} = await transform(fs.readFileSync(fileName, 'utf-8'), fileName, transformer.context, false);
    assert.match(code, /"child": "test\.CircularSubDo"/);
    assert.match(code, /"grandChildren": \{ objectType: Array, typeArgs: \["test\.CircularSubSubDo"] }/);
    assert.match(code, /^}; import "\.\/Test2Do";\n$/m);
    assert.doesNotMatch(code, /import "\.\/CircularSubDo"/);
  });

  it('returns the files of the used declarations as dependencies', async () => {
    const {dependencies} = await transformer.transform(path.join(FIXTURES_DIR, 'TestDo.ts'));
    assert.ok(dependencies.includes(path.join(FIXTURES_DIR, 'Test2Do.ts')));
    assert.ok(dependencies.includes(path.join(FIXTURES_DIR, 'node_modules', 'libbuilt', 'dist', 'd.ts', 'enums.d.ts')));
    assert.ok(!dependencies.includes(path.join(FIXTURES_DIR, 'TestDo.ts')));
  });

  it('returns the package.json and the file registering the namespace as dependencies', async () => {
    const {dependencies} = await transformer.transform(path.join(FIXTURES_DIR, 'TestDo.ts'));
    assert.ok(dependencies.includes(path.join(FIXTURES_DIR, 'package.json')));
    assert.ok(dependencies.some(dependency => /registerNamespace\('test'/.test(fs.readFileSync(dependency, 'utf-8'))));
  });

  describe('loader', () => {
    function runLoader(resourcePath, source, inputSourceMap) {
      const dependencies = [];
      const missingDependencies = [];
      return new Promise((resolve, reject) => {
        loader.call({
          async: () => (error, code, map) => error ? reject(error) : resolve({code, map, dependencies, missingDependencies}),
          getOptions: () => ({context: transformer.context.id}),
          addDependency: dependency => dependencies.push(dependency),
          addMissingDependency: dependency => missingDependencies.push(dependency),
          resourcePath,
          sourceMap: true
        }, source, inputSourceMap);
      });
    }

    it('returns the source unchanged if the tsconfig is invalid', async () => {
      const tsApi = transformer.context.tsApi;
      const parse = tsApi.parse;
      tsApi.configError = new Error('Invalid tsconfig.json');
      tsApi.parse = () => Promise.reject(tsApi.configError);
      try {
        const source = 'import {BaseDoEntity} from \'@eclipse-scout/core\';\nexport class InvalidConfigDo extends BaseDoEntity {\n  prop: string;\n}\n';
        const {code, dependencies} = await runLoader(path.join(FIXTURES_DIR, 'InvalidConfigDo.ts'), source);
        assert.equal(code, source);
        assert.deepEqual(dependencies, []);
      } finally {
        tsApi.configError = null;
        tsApi.parse = parse;
      }
    });

    it('transforms data objects with an object literal as type parameter default', async () => {
      const source = 'import {BaseDoEntity} from \'@eclipse-scout/core\';\nexport class DefaultDo<T = {x: 1}> extends BaseDoEntity {\n  prop: string;\n}\n';
      const {code} = await runLoader(path.join(FIXTURES_DIR, 'DefaultDo.ts'), source);
      assert.match(code, /\{"prop": String}\); }\) export class DefaultDo/);
    });

    it('creates a source map for changed files', async () => {
      const fixtureFile = path.join(FIXTURES_DIR, 'Test2Do.ts');
      const {map} = await runLoader(fixtureFile, fs.readFileSync(fixtureFile, 'utf-8'));
      assert.deepEqual(map.sources, [fixtureFile.replaceAll('\\', '/')]); // magic-string uses '/' as separator
    });

    it('passes the input source map through', async () => {
      const fixtureFile = path.join(FIXTURES_DIR, 'Test2Do.ts');
      const inputSourceMap = {version: 3, sources: ['Test2Do.original.ts'], names: [], mappings: ''};
      const {code, map} = await runLoader(fixtureFile, fs.readFileSync(fixtureFile, 'utf-8'), inputSourceMap);
      assert.match(code, /scout\.m\.t/);
      assert.equal(map, inputSourceMap);
    });

    it('adds the dependencies of changed files', async () => {
      const fixtureFile = path.join(FIXTURES_DIR, 'Test2Do.ts');
      const {dependencies} = await runLoader(fixtureFile, fs.readFileSync(fixtureFile, 'utf-8'));
      assert.ok(dependencies.includes(path.join(FIXTURES_DIR, 'node_modules', 'lib', 'LibDo.ts')));
      assert.ok(dependencies.includes(path.join(FIXTURES_DIR, 'node_modules', 'lib', 'package.json')));
      assert.ok(!dependencies.includes(fixtureFile));
    });

    it('does not depend on the superclasses of classes which are not data objects', async () => {
      const source = 'import {BuiltPermission} from \'libbuilt\';\nimport {Later} from \'./Later\';\nexport class NoDo extends BuiltPermission {\n  prop: string;\n}\nexport class LaterNoDo extends Later {\n}\n';
      const fileName = path.join(FIXTURES_DIR, 'NoDoSubclass.ts');
      const {code, dependencies, missingDependencies} = await runLoader(fileName, source);
      assert.equal(code, source);
      assert.deepEqual(dependencies, []);
      assert.deepEqual(missingDependencies, []);
    });

    it('returns files without data objects unchanged', async () => {
      const source = 'export class NoDo extends Array<string> {\n  prop: string;\n}\n';
      const {code, dependencies} = await runLoader(path.join(FIXTURES_DIR, 'NoDo.ts'), source);
      assert.equal(code, source);
      assert.deepEqual(dependencies, []);
    });
  });

  it('rejects anonymous data objects with a typeName', async () => {
    await assert.rejects(transformer.transpile(path.join(FIXTURES_DIR, 'AnonymousDo.ts')), /DataObjectInventory\.add not supported for anonymous data objects/);
  });
});
