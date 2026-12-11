/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {arrays, LocalLookupCall, LocalLookupCallModel, LookupRow, objects} from '../index';

/**
 * Lookup call with a fixed list of {@link LookupRow}s that can be set in the init model or using {@link setLookupRows}.
 */
export class PrepopulatedLookupCall<TKey> extends LocalLookupCall<TKey> implements PrepopulatedLookupCallModel<TKey> {
  declare model: PrepopulatedLookupCallModel<TKey>;

  lookupRows: LookupRow<TKey>[];

  protected _sortIndexCache: Map<TKey, number>;

  constructor() {
    super();
    this.lookupRows = [];
  }

  setLookupRows(lookupRows: LookupRow<TKey>[] | LookupRow<TKey>) {
    this.lookupRows = arrays.ensure(lookupRows);
    this._sortIndexCache = null;
  }

  protected override _getSortIndex(key: TKey): number {
    this._sortIndexCache = this._sortIndexCache ?? new Map<TKey, number>(this.lookupRows.map((lookupRow, index) => [lookupRow.key, index]));
    return this._sortIndexCache.get(key);
  }

  // --------------------

  protected override _lookupRowsByAll(): LookupRow<TKey>[] {
    let lookupRows = this.lookupRows;
    return this._limitMaxRows(this._filterLookupRows(lookupRows)).map(lookupRow => lookupRow.clone());
  }

  protected override _lookupRowsByText(text: string): LookupRow<TKey>[] {
    let regex = this._createSearchPattern(text);
    let lookupRows = this.lookupRows.filter(lookupRow => regex.test(lookupRow.text));
    return this._limitMaxRows(this._filterLookupRows(lookupRows)).map(lookupRow => lookupRow.clone());
  }

  protected override _lookupRowByKey(key: TKey): LookupRow<TKey> {
    return arrays.find(this.lookupRows, lookupRow => objects.equals(lookupRow.key, key))?.clone();
  }

  protected override _lookupRowsByRec(rec: TKey): LookupRow<TKey>[] {
    let lookupRows = this.lookupRows
      .reduce((aggr, lookupRow) => {
        if (objects.equals(lookupRow.parentKey, rec)) {
          aggr.push(lookupRow);
        }
        return aggr;
      }, []);
    return this._limitMaxRows(this._filterLookupRows(lookupRows)).map(lookupRow => lookupRow.clone());
  }
}

export interface PrepopulatedLookupCallModel<TKey> extends LocalLookupCallModel<TKey> {
  lookupRows?: LookupRow<TKey>[];
}
