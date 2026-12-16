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

const {
  isClassDeclaration, isEnumDeclaration, isExportAssignment, isExportDeclaration, isFunctionDeclaration, isIdentifier, isImportDeclaration, isImportEqualsDeclaration, isInterfaceDeclaration,
  isModuleDeclaration, isNamedExports, isTypeAliasDeclaration, isVariableStatement, SyntaxKind
} = require('typescript/ast');

/**
 * The declaration spaces of TypeScript: a name can declare a type (e.g. an interface) and a value (e.g. a constant) at the same time.
 * Classes and enums declare both, namespaces a value.
 */
const Meaning = {
  TYPE: 'type',
  VALUE: 'value'
};

/**
 * Class to resolve names used in type references of the TS file given.
 *
 * It parses all imports in the file and stores the imported names together with the module they are imported from (e.g. '@eclipse-scout/core' or './Test2Do', see detectExportInfoOf).
 *
 * Furthermore, it finds the declarations of names used in the file by following the imports and exports to the declaring file (see findDeclaration).
 */
module.exports = class TypeReferenceResolver {

  /**
   * @param sourceFile {SourceFile} The TS file for which the resolver should be created. All imports of this file are stored.
   * @param moduleResolver {ModuleResolver} Used to resolve and parse imported files.
   */
  constructor(sourceFile, moduleResolver) {
    this.moduleResolver = moduleResolver;
    this.sourceFile = sourceFile;
    this._importsByName = this._computeImportMap(this.sourceFile.statements.filter(s => isImportDeclaration(s)));
    this._localNames = this._computeLocalNames(this.sourceFile);
    this._exportsByName = new Map();
  }

  /**
   * @param name {string} A name used in the file.
   * @returns {{module: string;exportName:string}} The name of the module (e.g. '@eclipse-scout/core' or './Test2Do') the given name is imported from and the name it was exported in this module.
   * undefined if the name is not imported (e.g. declared in this file).
   */
  detectExportInfoOf(name) {
    const importInfo = this._importsByName.get(name);
    if (!importInfo) {
      return undefined;
    }
    const exportName = importInfo.exportName === 'default' ? name : importInfo.exportName;
    return {module: importInfo.module, exportName};
  }

  /**
   * @param name {string}
   * @returns {boolean} true if the given name is imported or declared on top level in the file (in contrast to global types like Date or Promise).
   */
  isDeclaredInFile(name) {
    return this._localNames.has(name);
  }

  /**
   * Finds the declaration of a name imported or declared on top level in the file.
   * Imports and re-exports (export * from, export {a as b} from) are followed to the declaring file.
   * Depending on the package.json of a dependency, the declaring file is a TS source file or a declaration file (*.d.ts).
   *
   * @param name {string}
   * @param meaning {string} The declaration space to search (see Meaning), e.g. Meaning.VALUE for a superclass or a name used in typeof.
   * @param files {Set<string>} Optional set receiving the paths of the other files the lookup depends on: the files of the followed imports and exports.
   * For relative module names, it also receives the paths of the files the module would resolve to if they were created (see ModuleResolver.candidateFiles).
   * @returns {Promise<Declaration|null>} e.g. an EnumDeclaration, TypeAliasDeclaration, ClassDeclaration or VariableDeclaration. null if it cannot be found.
   */
  findDeclaration(name, meaning = Meaning.TYPE, files = new Set()) {
    return this._findLocalDeclaration(name, {meaning, visited: new Set(), cutOffs: 0, files});
  }

  /**
   * @param name {string}
   * @param lookup {{meaning: string, visited: Set<string>, cutOffs: number, files: Set<string>}} The declaration space searched, the exports visited by the current lookup,
   * the number of circular exports skipped and the files the lookup depends on.
   */
  async _findLocalDeclaration(name, lookup) {
    const importInfo = this._importsByName.get(name);
    if (importInfo) {
      return this._findDeclarationInModule(importInfo.module, importInfo.exportName, lookup);
    }
    for (const statement of this.sourceFile.statements) {
      const declaration = this._findDeclarationInStatement(statement, name, lookup.meaning);
      if (declaration) {
        return declaration;
      }
    }
    return null;
  }

  /**
   * Finds the declaration exported by this file with the given name.
   * Lookups starting at this file (no export visited yet) share the pending result. Nested lookups do not wait for pending results.
   * Results are cached until the files are invalidated, except unfound exports of a lookup which skipped a circular export.
   * @returns {Promise<{declaration: Declaration|null, files: Set<string>}>} files: this file and the other files the result depends on.
   */
  _findExport(exportName, lookup) {
    const cacheKey = lookup.meaning + ':' + exportName;
    const cached = this._exportsByName.get(cacheKey);
    const topLevel = !lookup.visited.size;
    if (cached?.pending) {
      if (topLevel) {
        return cached.pending;
      }
    } else if (cached && cached.fileGeneration === this.moduleResolver.fileGeneration) {
      return Promise.resolve(cached.result);
    }
    const fileGeneration = this.moduleResolver.fileGeneration;
    const exportLookup = {meaning: lookup.meaning, visited: lookup.visited, cutOffs: 0, files: new Set([this.sourceFile.fileName])};
    const entry = {};
    entry.pending = this._computeExport(exportName, exportLookup).then(declaration => {
      lookup.cutOffs += exportLookup.cutOffs;
      const result = {declaration, files: exportLookup.files};
      if (declaration || !exportLookup.cutOffs) {
        this._exportsByName.set(cacheKey, {result, fileGeneration});
      } else {
        deleteIfSame(this._exportsByName, cacheKey, entry);
      }
      return result;
    }, error => {
      deleteIfSame(this._exportsByName, cacheKey, entry);
      throw error;
    });
    if (topLevel) {
      this._exportsByName.set(cacheKey, entry);
    }
    return entry.pending;
  }

  async _computeExport(exportName, lookup) {
    const key = this.sourceFile.fileName + '#' + lookup.meaning + ':' + exportName;
    if (lookup.visited.has(key)) {
      lookup.cutOffs++;
      return null; // circular exports
    }
    lookup.visited.add(key);

    const starExportModules = [];
    for (const statement of this.sourceFile.statements) {
      if (isExportDeclaration(statement)) {
        const exportClause = statement.exportClause;
        const moduleName = statement.moduleSpecifier?.text;
        if (!exportClause) {
          starExportModules.push(moduleName); // export * from 'module'
          continue;
        }
        if (!isNamedExports(exportClause)) {
          continue; // export * as ns from 'module'
        }
        const element = exportClause.elements.find(e => e.name.text === exportName);
        if (!element) {
          continue;
        }
        const originalName = element.propertyName?.text || exportName;
        if (!moduleName) {
          return this._findLocalDeclaration(originalName, lookup); // export {a as b};
        }
        return this._findDeclarationInModule(moduleName, originalName, lookup); // export {a as b} from 'module';
      }
      if (isExportAssignment(statement)) {
        if (exportName === 'default' && isIdentifier(statement.expression)) {
          return this._findLocalDeclaration(statement.expression.text, lookup); // export default a;
        }
        continue;
      }
      if (statement.modifiers?.some(m => m.kind === SyntaxKind.ExportKeyword)) {
        if (exportName === 'default' && statement.modifiers.some(m => m.kind === SyntaxKind.DefaultKeyword)) {
          return statement; // export default class A {}
        }
        const declaration = this._findDeclarationInStatement(statement, exportName, lookup.meaning);
        if (declaration) {
          return declaration;
        }
      }
    }

    if (exportName === 'default') {
      return null; // export * does not re-export the default export
    }
    return this._findDeclarationInStarExports(starExportModules, exportName, lookup);
  }

  /**
   * The modules are resolved concurrently and searched in order. If the declaration is found, the lookup only depends on the files of the module exporting it:
   * an export with the same name added to another module would be ambiguous and not exported.
   */
  async _findDeclarationInStarExports(moduleNames, exportName, lookup) {
    const resolutions = await Promise.all(moduleNames.map(moduleName => this.moduleResolver.resolveModule(moduleName, this.sourceFile.fileName)));
    const files = lookup.files;
    const filesOfUnfound = new Set();
    try {
      for (let i = 0; i < moduleNames.length; i++) {
        lookup.files = new Set();
        const declaration = await this._findDeclarationInResolvedModule(resolutions[i], exportName, lookup);
        if (declaration) {
          lookup.files.forEach(file => files.add(file));
          return declaration;
        }
        lookup.files.forEach(file => filesOfUnfound.add(file));
      }
      filesOfUnfound.forEach(file => files.add(file));
      return null;
    } finally {
      lookup.files = files;
    }
  }

  async _findDeclarationInModule(moduleName, exportName, lookup) {
    const resolution = await this.moduleResolver.resolveModule(moduleName, this.sourceFile.fileName);
    return this._findDeclarationInResolvedModule(resolution, exportName, lookup);
  }

  /**
   * @param resolution {{resolvedModule: object|null, candidateFiles: string[]}} see ModuleResolver.resolveModule
   */
  async _findDeclarationInResolvedModule({resolvedModule, candidateFiles}, exportName, lookup) {
    candidateFiles.forEach(candidate => lookup.files.add(candidate));
    if (!resolvedModule) {
      return null;
    }
    lookup.files.add(resolvedModule.resolvedFileName); // also if it cannot export the name: it might be changed to export it
    const typeReferenceResolver = await this.moduleResolver.getTypeReferenceResolverOfResolvedModule(resolvedModule, exportName);
    if (!typeReferenceResolver) {
      return null;
    }
    const {declaration, files} = await typeReferenceResolver._findExport(exportName, lookup);
    files.forEach(file => lookup.files.add(file));
    return declaration;
  }

  /**
   * @returns {Declaration|null} the declaration of the given name in the given declaration space (see Meaning) by the given statement.
   */
  _findDeclarationInStatement(statement, name, meaning) {
    if (isVariableStatement(statement)) {
      return meaning === Meaning.VALUE ? statement.declarationList.declarations.find(d => d.name?.text === name) || null : null;
    }
    if (statement.name?.text !== name) {
      return null;
    }
    if (isClassDeclaration(statement) || isEnumDeclaration(statement)) {
      return statement;
    }
    if (isModuleDeclaration(statement)) {
      return meaning === Meaning.VALUE ? statement : null;
    }
    if (isInterfaceDeclaration(statement) || isTypeAliasDeclaration(statement)) {
      return meaning === Meaning.TYPE ? statement : null;
    }
    if (isFunctionDeclaration(statement)) {
      return meaning === Meaning.VALUE ? statement : null;
    }
    return null; // e.g. import a = require('a')
  }

  _computeImportMap(imports) {
    const importsByName = new Map();
    for (let imp of imports) {
      const moduleName = imp.moduleSpecifier?.text; // e.g. '@eclipse-scout/core' or './index'
      const defaultName = imp.importClause?.name?.text;
      if (defaultName) {
        // default import e.g.: import a from 'whatever'
        importsByName.set(defaultName, {module: moduleName, exportName: 'default'});
      }
      this._putNamedBindings(imp.importClause?.namedBindings, importsByName, moduleName);
    }
    return importsByName;
  }

  _putNamedBindings(namedBindings, importsByName, moduleName) {
    const importElements = namedBindings?.elements;
    if (importElements) {
      // multi import e.g.: import {a, b, c as d} from 'whatever'
      for (let importElement of importElements) {
        const name = importElement?.name?.text;
        if (!name) {
          continue;
        }
        const exportedName = importElement?.propertyName?.text || name;
        importsByName.set(name, {module: moduleName, exportName: exportedName});
      }
    } else {
      // single import e.g.: import * as self from './index';
      const name = namedBindings?.name?.text;
      if (name) {
        importsByName.set(name, {module: moduleName, exportName: name});
      }
    }
  }

  _computeLocalNames(sourceFile) {
    const names = new Set(this._importsByName.keys());
    for (const statement of sourceFile.statements) {
      if (isVariableStatement(statement)) {
        statement.declarationList.declarations.forEach(declaration => names.add(declaration.name?.text));
      } else if (isClassDeclaration(statement) || isInterfaceDeclaration(statement) || isTypeAliasDeclaration(statement) || isEnumDeclaration(statement)
        || isFunctionDeclaration(statement) || isImportEqualsDeclaration(statement) || (isModuleDeclaration(statement) && isIdentifier(statement.name) && statement.name.text !== 'global')) {
        names.add(statement.name?.text);
      }
    }
    names.delete(undefined);
    return names;
  }
};

module.exports.Meaning = Meaning;

/**
 * Deletes the entry of the given key if its value is the given one.
 */
function deleteIfSame(map, key, value) {
  if (map.get(key) === value) {
    map.delete(key);
  }
}

module.exports.deleteIfSame = deleteIfSame;
