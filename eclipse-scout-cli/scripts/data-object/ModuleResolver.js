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

const fs = require('fs');
const path = require('path');
const scoutBuildConstants = require('../constants');
const TypeReferenceResolver = require('./TypeReferenceResolver');
const {deleteIfSame} = TypeReferenceResolver;
const REGISTER_NS_FUNCTION = 'registerNamespace';
const REGISTER_NS_PATTERN = new RegExp(`\\.${REGISTER_NS_FUNCTION}\\s*\\(\\s*(['"])(\\w+)\\1\\s*,`);
const JS_COMMENTS_PATTERN = new RegExp('\\/\\*[\\s\\S]*?\\*\\/|(?<=[^:])\\/\\/.*|^\\/\\/.*', 'g');
const TS_EXTENSIONS = new Set(['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.d.mts', '.d.cts']);
const STAR_EXPORT_PATTERN = new RegExp('export\\s*\\*');
// the suffixes of the files a relative module name without extension resolves to, by priority (moduleResolution bundler with allowJs)
const FILE_SUFFIXES = ['.ts', '.tsx', '.d.ts', '.js', '.jsx'];
const DIRECTORY_SUFFIXES = FILE_SUFFIXES.map(suffix => '/index' + suffix);
// a module name with a JavaScript extension (e.g. './a.js') resolves to a file with a corresponding TypeScript extension before the file itself
const TS_EXTENSIONS_BY_JS_EXTENSION = new Map([
  ['.js', ['.ts', '.tsx', '.d.ts']],
  ['.jsx', ['.tsx', '.ts', '.d.ts']],
  ['.mjs', ['.mts', '.d.mts']],
  ['.cjs', ['.cts', '.d.cts']]
]);
// a module name with a TypeScript extension (e.g. './a.ts') resolves to this file only
const MODULE_TS_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts']);
// a module name like './a/', '.' or '..' resolves to a directory, not to a file
const DIRECTORY_MODULE_NAME_PATTERN = /(^|\/)\.\.?$|\/$/;

/**
 * Class to resolve the Scout JS namespace of a module (e.g. module 'eclipse-scout/core' uses namespace 'scout').
 * Furthermore, it resolves and parses imported modules like TypeScript does (see resolveModule and getTypeReferenceResolverOfResolvedModule).
 *
 * Module resolution and parsing are done by the TypeScript API (see TypeScriptApi). Concurrent requests for the same module or file share the same promise. Failed requests are not cached.
 */
module.exports = class ModuleResolver {

  /**
   * @param tsApi {TypeScriptApi}
   */
  constructor(tsApi) {
    this.tsApi = tsApi;
    this._rootsByFileDir = new Map();
    this._namespaceByModuleRoot = new Map();
    this._namespaceFiles = new Set();
    this._candidateFiles = new Set();
    this._resolvedModulesByKey = new Map();
    this._typeReferenceResolversByFilePath = new Map();
    this._typeReferenceResolversBySourceFile = new WeakMap();
    this._filesByPath = new Map();
    this.ownModuleNamespace = null;
    this.fileGeneration = 0;
  }

  /**
   * Lets the next access to a file check again whether it changed.
   * The modules are resolved again if a file was removed, a candidate file of a resolved module was created (see candidateFiles) or a package.json changed.
   * The module roots and namespaces are computed again if a package.json or a file registering a namespace changed.
   * Call it before each compilation.
   * @param changedFiles {Iterable<string>|null} The paths of the files changed or removed since the last compilation. null if unknown: all files might have changed.
   */
  invalidateFiles(changedFiles = null) {
    this.fileGeneration++;
    const filePaths = changedFiles ? [...changedFiles].map(filePath => filePath.replaceAll('\\', '/')) : null;
    if (!filePaths || filePaths.some(filePath => this._affectsResolution(filePath))) {
      this._resolvedModulesByKey.clear();
      this._candidateFiles.clear();
    }
    if (!filePaths || filePaths.some(filePath => this._isModuleDefinitionFile(filePath))) {
      this._rootsByFileDir.clear();
      this._namespaceByModuleRoot.clear();
      this._namespaceFiles.clear();
    }
  }

  _affectsResolution(filePath) {
    return this._candidateFiles.has(filePath) || path.basename(filePath) === 'package.json' || !fs.existsSync(filePath);
  }

  /**
   * @param moduleName {string} e.g. './index'
   * @param containingFile {string} The path of the file importing the module.
   * @param resolvedFileName {string|null} The file the module resolves to.
   * @returns {string[]} The paths of the files a relative module name resolves to with a higher priority than the given file, all if it is null.
   * Empty for other module names and if the given file is none of these paths.
   */
  candidateFiles(moduleName, containingFile, resolvedFileName) {
    if (!moduleName?.startsWith('.')) {
      return [];
    }
    const modulePath = path.resolve(path.dirname(containingFile), moduleName).replaceAll('\\', '/');
    const moduleFiles = this._moduleFiles(moduleName, modulePath);
    if (!resolvedFileName) {
      return moduleFiles;
    }
    const resolvedPath = toComparablePath(resolvedFileName);
    const resolvedIndex = moduleFiles.findIndex(file => toComparablePath(file) === resolvedPath);
    return resolvedIndex < 0 ? [] : moduleFiles.slice(0, resolvedIndex);
  }

  /**
   * @returns {boolean} true if the given file is a package.json or registers a namespace (before or after its change).
   */
  _isModuleDefinitionFile(filePath) {
    if (path.basename(filePath) === 'package.json' || this._namespaceFiles.has(filePath)) {
      return true;
    }
    if (!/\.[jt]s$/.test(filePath)) {
      return false;
    }
    try {
      return fs.readFileSync(filePath, 'utf-8').includes(REGISTER_NS_FUNCTION);
    } catch (e) {
      return false; // removed
    }
  }

  /**
   * @returns {string[]} The paths of the files the given relative module name resolves to, by priority.
   */
  _moduleFiles(moduleName, modulePath) {
    if (DIRECTORY_MODULE_NAME_PATTERN.test(moduleName)) {
      return DIRECTORY_SUFFIXES.map(suffix => modulePath + suffix);
    }
    const extension = path.extname(moduleName);
    if (MODULE_TS_EXTENSIONS.has(extension)) {
      return [modulePath];
    }
    const tsExtensions = TS_EXTENSIONS_BY_JS_EXTENSION.get(extension);
    const files = tsExtensions ? [...tsExtensions.map(tsExtension => modulePath.slice(0, -extension.length) + tsExtension), modulePath] : FILE_SUFFIXES.map(suffix => modulePath + suffix);
    return [...files, ...DIRECTORY_SUFFIXES.map(suffix => modulePath + suffix)];
  }

  /**
   * Resolves a module name like TypeScript does.
   * Depending on the package.json of a dependency, this is a TS source file (during development) or a declaration file (*.d.ts) of the built dependency.
   *
   * @param moduleName {string} e.g. './index' or '@eclipse-scout/core'
   * @param containingFile {string} The path of the file importing the module.
   * @returns {Promise<{resolvedModule: {resolvedFileName: string, extension: string}|null, candidateFiles: string[]}>}
   * resolvedModule: null if the module cannot be resolved or the module name is empty. candidateFiles: see {@link candidateFiles}.
   */
  resolveModule(moduleName, containingFile) {
    if (!moduleName) {
      return Promise.resolve({resolvedModule: null, candidateFiles: []});
    }
    const containingDirectory = path.dirname(containingFile);
    const key = this._resolutionKey(moduleName, containingDirectory);
    let resolution = this._resolvedModulesByKey.get(key);
    if (!resolution) {
      const promise = this.tsApi.resolveModuleName(moduleName, containingDirectory).then(resolvedModule => {
        const candidateFiles = this.candidateFiles(moduleName, containingFile, resolvedModule?.resolvedFileName);
        if (resolvedModule) {
          candidateFiles.forEach(candidate => this._candidateFiles.add(candidate));
        } else {
          deleteIfSame(this._resolvedModulesByKey, key, promise); // unresolved modules are not remembered as they might be created later (watch mode)
        }
        return {resolvedModule, candidateFiles};
      }, error => {
        deleteIfSame(this._resolvedModulesByKey, key, promise);
        throw error;
      });
      resolution = promise;
      this._resolvedModulesByKey.set(key, resolution);
    }
    return resolution;
  }

  /**
   * @returns {string} The key of the resolution cache. Imports resolving to the same module share it:
   * relative imports with the same target path and package imports from files of the same Node module.
   */
  _resolutionKey(moduleName, containingDirectory) {
    if (moduleName.startsWith('.') || path.isAbsolute(moduleName)) {
      const directorySuffix = DIRECTORY_MODULE_NAME_PATTERN.test(moduleName) ? '/' : '';
      return path.resolve(containingDirectory, moduleName) + directorySuffix;
    }
    const moduleRoot = this._findModuleRootCached(containingDirectory) || containingDirectory;
    return moduleRoot + '@' + moduleName;
  }

  /**
   * @param resolvedModule {{resolvedFileName: string, extension: string}|null} A module resolved by resolveModule.
   * @param exportName {string} Optional name the module must export. If the file can neither declare nor re-export it, it is not parsed.
   * @returns {Promise<TypeReferenceResolver|null>} The resolver for the file the module resolves to.
   * null if it is not resolved, is no TS file (e.g. a JavaScript module without declarations) or cannot export the given name.
   */
  getTypeReferenceResolverOfResolvedModule(resolvedModule, exportName = null) {
    if (!resolvedModule || !TS_EXTENSIONS.has(resolvedModule.extension)) {
      return Promise.resolve(null);
    }
    const filePath = resolvedModule.resolvedFileName;
    const file = this._readFile(filePath);
    if (!file || (exportName && !this._containsName(file, exportName) && !this._hasStarExport(file))) {
      return Promise.resolve(null);
    }
    let cached = this._typeReferenceResolversByFilePath.get(filePath);
    if (cached?.file !== file) {
      cached = {file};
      cached.promise = this.tsApi.parse(filePath, file.text).then(sourceFile => this.getTypeReferenceResolverOfSourceFile(sourceFile), error => {
        deleteIfSame(this._typeReferenceResolversByFilePath, filePath, cached);
        throw error;
      });
      this._typeReferenceResolversByFilePath.set(filePath, cached);
    }
    return cached.promise;
  }

  /**
   * @param file {{text: string, names?: Map<string, boolean>}} A file returned by _readFile.
   * @returns {boolean} true if the text of the file contains the given name.
   */
  _containsName(file, name) {
    file.names ??= new Map();
    let contained = file.names.get(name);
    if (contained === undefined) {
      contained = file.text.includes(name);
      file.names.set(name, contained);
    }
    return contained;
  }

  /**
   * @param file {{text: string, hasStarExport?: boolean}} A file returned by _readFile.
   * @returns {boolean} true if the file may contain an 'export *' declaration.
   */
  _hasStarExport(file) {
    file.hasStarExport ??= STAR_EXPORT_PATTERN.test(file.text);
    return file.hasStarExport;
  }

  /**
   * Reads the given file if it changed since the last call. Each file is checked once per {@link fileGeneration}.
   * @returns {{mtimeMs: number, text: string, names?: Map<string, boolean>, hasStarExport?: boolean}|null} null if the file does not exist.
   */
  _readFile(filePath) {
    let file = this._filesByPath.get(filePath);
    if (file?.checkedGeneration !== this.fileGeneration) {
      const mtimeMs = fs.statSync(filePath, {throwIfNoEntry: false})?.mtimeMs;
      if (!file || file.mtimeMs !== mtimeMs) {
        file = {mtimeMs, text: mtimeMs === undefined ? null : fs.readFileSync(filePath, 'utf-8')};
        this._filesByPath.set(filePath, file);
      }
      file.checkedGeneration = this.fileGeneration;
    }
    return file.text === null ? null : file;
  }

  /**
   * @param sourceFile {SourceFile} A file parsed by getTypeReferenceResolverOfResolvedModule or the file currently transformed.
   * @returns {TypeReferenceResolver} The resolver of the given file. Created on first use.
   */
  getTypeReferenceResolverOfSourceFile(sourceFile) {
    let typeReferenceResolver = this._typeReferenceResolversBySourceFile.get(sourceFile);
    if (!typeReferenceResolver) {
      typeReferenceResolver = new TypeReferenceResolver(sourceFile, this);
      this._typeReferenceResolversBySourceFile.set(sourceFile, typeReferenceResolver);
    }
    return typeReferenceResolver;
  }

  /**
   * Resolves the Scout JS namespace of the module containing the given file.
   *
   * Algorithm:
   * 1. It resolves the module root of the given file (the first parent directory containing the package.json file).
   * 2. Searches in the module for a file *.js or *.ts file calling the Scout method 'registerNamespace' and uses the value passed as namespace.
   *
   * @param filePath {string} A file inside the module (e.g. a file resolved by resolveModule).
   * @param ownModuleFilePath {string} The transformed file. ownModuleNamespace is used for its module if set.
   * This is the module currently built, as the dependencies of a module with an ownModuleNamespace are expected to be externals (see webpack-defaults.setDoTransformerOwnModuleNamespace).
   * @param dependencies {Set<string>} Optional set receiving the paths of the files the namespace depends on: the package.json of the module and the file registering the namespace.
   * @returns {string|null} The namespace or null if the module does not register one.
   */
  resolveNamespace(filePath, ownModuleFilePath, dependencies = null) {
    const moduleRoot = this._getModuleRoot(path.dirname(filePath));
    let entry = this._namespaceByModuleRoot.get(moduleRoot);
    if (!entry) {
      if (this.ownModuleNamespace && moduleRoot === this._getModuleRoot(path.dirname(ownModuleFilePath))) {
        entry = {namespace: this.ownModuleNamespace, file: null};
      } else {
        entry = this._resolveNamespace(moduleRoot);
      }
      this._namespaceByModuleRoot.set(moduleRoot, entry);
    }
    if (dependencies) {
      dependencies.add(moduleRoot + '/package.json');
      if (entry.file) {
        dependencies.add(entry.file);
      }
    }
    return entry.namespace;
  }

  /**
   * @param moduleRoot {string}
   * @returns {{namespace: string|null, file: string|null}} see _parseFromRegister
   */
  _resolveNamespace(moduleRoot) {
    const {maven, plain} = scoutBuildConstants.sourceDir;
    const searchRoot = [maven.main, plain.main].map(dir => path.join(moduleRoot, dir)).find(dir => fs.existsSync(dir)) || moduleRoot;
    return this._parseFromRegister(searchRoot);
  }

  /**
   * @param root {string}
   * @returns {{namespace: string|null, file: string|null}} The namespace parsed from the 'registerNamespace' function and the file calling it. null if not found.
   */
  _parseFromRegister(root) {
    let namespace = null;
    let file = null;
    this._visitFiles(root, filePath => {
      const content = fs.readFileSync(filePath, 'utf-8');
      if (!content.includes(REGISTER_NS_FUNCTION)) {
        return true;
      }
      const result = REGISTER_NS_PATTERN.exec(content.replaceAll(JS_COMMENTS_PATTERN, ''));
      if (result) {
        namespace = result[2];
        file = filePath.replaceAll('\\', '/');
        this._namespaceFiles.add(file);
        return false; // abort
      }
      return true;
    });
    return {namespace, file};
  }

  /**
   * Breadth-first visit of all *.ts or *.ts files within the given root directory excluding node_modules sub folders.
   * @param root {string} The root directory path
   * @param callback {(string) => boolean} Callback for all *.ts or *.js file paths in given directory. Visiting is aborted as soon as the callback returns false.
   */
  _visitFiles(root, callback) {
    const buf = this._readDir(root);
    for (let i = 0; i < buf.length; i++) {
      const dirent = buf[i];
      const filePath = path.join(dirent.parentPath || dirent.path, dirent.name);
      if (dirent.isFile()) {
        const cont = callback(filePath);
        if (!cont) {
          return;
        }
      } else {
        buf.push(...this._readDir(filePath));
      }
    }
  }

  /**
   * @param directory {string} The directory to get the contents from
   * @returns {Dirent[]} Array of child files (only *.js or *.ts) or folders (excluding node_modules)
   */
  _readDir(directory) {
    return fs.readdirSync(directory, {withFileTypes: true})
      .filter(dirent => (dirent.isDirectory() && dirent.name !== 'node_modules') || dirent.name.endsWith('.js') || dirent.name.endsWith('.ts'))
      .sort((a, b) => { // files first
        if (a.isDirectory() && !b.isDirectory()) {
          return 1;
        }
        if (!a.isDirectory() && b.isDirectory()) {
          return -1;
        }
        return a.name.localeCompare(b.name);
      });
  }

  /**
   *
   * @param sourceFileDir {string}
   * @returns {string}
   */
  _getModuleRoot(sourceFileDir) {
    const root = this._findModuleRootCached(sourceFileDir);
    if (!root) {
      throw new Error(`${sourceFileDir} is not within any Node module.`);
    }
    return root;
  }

  /**
   * @param sourceFileDir {string}
   * @returns {string|null} see _findModuleRoot. Remembered for the next files of the directory.
   */
  _findModuleRootCached(sourceFileDir) {
    if (!this._rootsByFileDir.has(sourceFileDir)) {
      this._rootsByFileDir.set(sourceFileDir, this._findModuleRoot(sourceFileDir));
    }
    return this._rootsByFileDir.get(sourceFileDir);
  }

  /**
   * @param sourceFileDir {string}
   * @returns {string|null} The first directory containing a package.json, starting at the given directory. null if there is none.
   */
  _findModuleRoot(sourceFileDir) {
    let dir = sourceFileDir;
    while (dir && !fs.existsSync(path.join(dir, 'package.json'))) {
      const parent = path.dirname(dir);
      if (parent === dir) {
        return null; // file system root
      }
      dir = parent;
    }
    return dir ? dir.replaceAll('\\', '/') : null;
  }
};

/**
 * @returns {string} The given path with forward slashes, lower case on Windows (case-insensitive file system, e.g. drive letters).
 */
function toComparablePath(filePath) {
  const normalized = filePath.replaceAll('\\', '/');
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}
