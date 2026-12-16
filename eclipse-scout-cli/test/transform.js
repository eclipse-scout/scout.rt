/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
const path = require('node:path');
const fs = require('node:fs');
const {transform} = require('../scripts/data-object/data-object-loader');
const {DataObjectContext} = require('../scripts/data-object/DataObjectContext');

const CONFIG_FILE = path.resolve(__dirname, '../tsconfig.json');

/**
 * Transforms TS files with the data object loader and transpiles them with the TypeScript API (transpileModule).
 */
class Transformer {

  constructor() {
    this.context = new DataObjectContext(CONFIG_FILE);
    this._compilerOptions = null;
  }

  /**
   * @returns {Promise<{code: string, map: object|undefined, dependencies: string[]}>} The TS source with the data object metadata.
   */
  async transform(fileName, sourceMap = false) {
    fileName = path.resolve(fileName);
    return transform(fs.readFileSync(fileName, 'utf-8'), fileName, this.context, sourceMap);
  }

  /**
   * @returns {Promise<string>} The transpiled JavaScript including the data object metadata.
   */
  async transpile(fileName) {
    fileName = path.resolve(fileName);
    const {code: source} = await this.transform(fileName);
    const {api} = await this.context.tsApi._getSession();
    const output = await api.transpileModule(source, {fileName, compilerOptions: await this._getCompilerOptions(api)});
    return output.outputText;
  }

  async _getCompilerOptions(api) {
    if (!this._compilerOptions) {
      const config = await api.parseConfigFile(CONFIG_FILE);
      this._compilerOptions = {...config.options, noEmit: false, sourceMap: false, declaration: false, declarationMap: false, allowJs: false};
    }
    return this._compilerOptions;
  }

  close() {
    return this.context.dispose();
  }
}

module.exports = Transformer;
