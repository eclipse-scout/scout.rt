/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

const fs = require('node:fs');
const path = require('node:path');
const {MagicString} = require('magic-string');
const DataObjectTransformer = require('./DataObjectTransformer');
const {DataObjectContext} = require('./DataObjectContext');
const TYPE_NAME_PATTERN = /@typeName\b/;
const CLASS_PATTERN = /\bclass\b/;
const EXTENDS_PATTERN = /\bextends\b/g;

/**
 * Webpack and Rspack loader which adds the data type metadata of data objects to TS files (see DataObjectTransformer).
 * Must run before the TypeScript compilation. Options: {context: string} the id of the DataObjectContext.
 *
 * @param source {string} The TS source.
 * @param inputSourceMap {object|undefined}
 */
module.exports = function dataObjectLoader(source, inputSourceMap) {
  const callback = this.async();

  // quick check
  if (!isDataObjectCandidate(source)) {
    callback(null, source, inputSourceMap);
    return;
  }

  const context = DataObjectContext.get(this.getOptions().context);
  transform(source, this.resourcePath, context, this.sourceMap && !inputSourceMap)
    .then(result => {
      result.dependencies.forEach(dependency => fs.existsSync(dependency) ? this.addDependency(dependency) : this.addMissingDependency(dependency));
      // the input source map stays valid for the lines (no lines are inserted), the columns after inserted decorators are shifted
      callback(null, result.code, result.map || inputSourceMap);
    }, error => {
      if (error === context.tsApi.configError) {
        callback(null, source, inputSourceMap); // reported once as error of the compilation (see DataObjectContextPlugin)
        return;
      }
      callback(error);
    });
};

/**
 * @returns {boolean} true if the source has a typeName decorator or a class with a superclass (skips e.g. files only containing interfaces)
 */
function isDataObjectCandidate(source) {
  if (TYPE_NAME_PATTERN.test(source)) {
    return true;
  }
  const classIndex = source.search(CLASS_PATTERN);
  if (classIndex < 0) {
    return false;
  }
  EXTENDS_PATTERN.lastIndex = classIndex;
  return EXTENDS_PATTERN.test(source);
}

/**
 * @param source {string}
 * @param fileName {string}
 * @param context {DataObjectContext}
 * @param sourceMap {boolean}
 * @returns {Promise<{code: string, map: object|undefined, dependencies: string[]}>} code: the given source if unchanged. map: undefined if unchanged.
 * dependencies: the paths of the other files the transformation depends on, also if the source is unchanged. Includes files not existing yet, e.g. for unresolved imports.
 */
async function transform(source, fileName, context, sourceMap) {
  const sourceFile = await context.tsApi.parse(fileName, source);
  const magicString = new MagicString(source);
  const transformer = new DataObjectTransformer(sourceFile, context.moduleResolver);
  const changed = await transformer.transform(magicString);
  const dependencies = [...transformer.dependencies].map(dependency => path.normalize(dependency)).filter(dependency => dependency !== path.normalize(fileName));
  if (!changed) {
    return {code: source, map: undefined, dependencies};
  }
  const map = sourceMap ? magicString.generateMap({source: fileName, includeContent: true, hires: 'boundary'}) : undefined;
  return {code: magicString.toString(), map, dependencies};
}

module.exports.transform = transform;
