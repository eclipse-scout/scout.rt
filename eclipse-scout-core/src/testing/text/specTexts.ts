/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {TextMap, texts} from '../../index';

interface TextMapState {
  textMap: TextMap;
  map: Record<string, string>;
  parent: TextMap;
}

let snapshot: Record<string, TextMapState> = null;

/**
 * Saves and restores the global texts (see {@link texts}), so that texts added, removed or replaced by a spec do not affect other specs.
 */
export const specTexts = {

  /**
   * Saves the text maps of all language tags.
   */
  save() {
    snapshot = {};
    for (const [languageTag, textMap] of Object.entries(texts.textsByLocale)) {
      snapshot[languageTag] = {textMap, map: {...textMap.map}, parent: textMap.parent};
    }
  },

  /**
   * Restores the text maps saved by {@link save}: text maps created since are removed, the texts and parents of the saved text maps are restored.
   */
  restore() {
    if (!snapshot) {
      return;
    }
    const textsByLocale = {};
    for (const [languageTag, state] of Object.entries(snapshot)) {
      state.textMap.map = state.map;
      state.textMap.parent = state.parent;
      textsByLocale[languageTag] = state.textMap;
    }
    texts._setTextsByLocale(textsByLocale);
    snapshot = null;
  }
};
