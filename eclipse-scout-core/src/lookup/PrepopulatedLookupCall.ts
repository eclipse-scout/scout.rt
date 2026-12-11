/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {arrays, InitModelOf, LocalLookupCall, LookupRow, objects, PrepopulatedLookupCallModel} from '../index';

/**
 * Lookup call that filters a set list of {@link LookupRow}s. They can be defined in the init model
 * or be updated dynamically using {@link setLookupRows}.
 */
export class PrepopulatedLookupCall<TKey> extends LocalLookupCall<TKey> implements PrepopulatedLookupCallModel<TKey> {
  declare model: PrepopulatedLookupCallModel<TKey>;

  lookupRows: LookupRow<TKey>[];

  constructor() {
    super();
    this.lookupRows = [];
  }

  protected override _init(model: InitModelOf<this>) {
    super._init(model);
    this.setLookupRows(this.lookupRows);
  }

  setLookupRows(lookupRows: LookupRow<TKey>[] | LookupRow<TKey>) {
    this.lookupRows = arrays.ensure(lookupRows);
  }

  // --------------------

  protected override _getSortIndex(key: TKey): number {
    return arrays.findIndex(this.lookupRows, lookupRow => lookupRow.key === key);
  }

  protected override _lookupRowsByAll(): LookupRow<TKey>[] {
    let lookupRows = this.lookupRows;
    return this._limitMaxRows(this._filterLookupRows(lookupRows));
  }

  protected override _lookupRowsByText(text: string): LookupRow<TKey>[] {
    let regex = this._createSearchPattern(text);
    let lookupRows = this.lookupRows.filter(lookupRow => regex.test(lookupRow.text ?? ''));
    return this._limitMaxRows(this._filterLookupRows(lookupRows));
  }

  protected override _lookupRowByKey(key: TKey): LookupRow<TKey> {
    return arrays.find(this.lookupRows, lookupRow => objects.equals(lookupRow.key, key));
  }

  protected override _lookupRowsByRec(parentKey: TKey): LookupRow<TKey>[] {
    let lookupRows = this.lookupRows
      .reduce((aggr, lookupRow) => {
        if (objects.equals(lookupRow.parentKey, parentKey)) {
          aggr.push(lookupRow);
        }
        return aggr;
      }, []);
    return this._limitMaxRows(this._filterLookupRows(lookupRows));
  }
}
