/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {arrays, InitModelOf, LocalLookupCall, LookupRow, objects, scout, StaticLookupCallModel} from '../index';

/**
 * Base class for lookup calls with static or local data. Implement the _data() and _dataToLookupRow()
 * functions to provide data for lookup calls.
 */
export class StaticLookupCall<TKey> extends LocalLookupCall<TKey> implements StaticLookupCallModel<TKey> {
  declare model: StaticLookupCallModel<TKey>;

  data: any[];

  constructor() {
    super();
    this.data = null;
  }

  protected override _init(model: InitModelOf<this>) {
    super._init(model);
    this.refreshData(this.data);
  }

  refreshData(data?: any[]) {
    // data may either be provided by the model or by implementing the _data function
    this.data = data ?? this._data() ?? [];
  }

  /**
   * Uses {@link _dataToLookupRow} to convert the given raw data to lookup rows.
   * The result is filtered by {@link _filterLookupRows}.
   */
  protected _mapAndFilterData(datas: any[]): LookupRow<TKey>[] {
    return this._filterLookupRows(datas.map((data, index) => this._dataToLookupRow(data, index)));
  }

  // --------------------

  protected override _getSortIndex(key: TKey): number {
    return arrays.findIndex(this.data, data => data[0] === key);
  }

  protected override _lookupRowsByAll(): LookupRow<TKey>[] {
    return this._limitMaxRows(this._mapAndFilterData(this.data));
  }

  protected override _lookupRowsByText(text: string): LookupRow<TKey>[] {
    let regex = this._createSearchPattern(text);
    let datas = this.data.filter(data => regex.test(data[1] ?? ''));
    return this._limitMaxRows(this._mapAndFilterData(datas));
  }

  protected override _lookupRowByKey(key: TKey): LookupRow<TKey> {
    let data = arrays.find(this.data, data => objects.equals(data[0], key));
    return data ? this._dataToLookupRow(data) : null;
  }

  protected override _lookupRowsByRec(parentKey: TKey): LookupRow<TKey>[] {
    let lookupRows = this.data.reduce((aggr, data) => {
      if (objects.equals(data[2], parentKey)) {
        aggr.push(this._dataToLookupRow(data));
      }
      return aggr;
    }, []);
    return this._limitMaxRows(this._filterLookupRows(lookupRows));
  }

  // --------------------

  /**
   * Implement this function to convert a single data row into an instance of {@link LookupRow}.
   */
  protected _dataToLookupRow(data: any[], index?: number): LookupRow<TKey> {
    return scout.create(LookupRow, {
      key: data[0],
      text: data[1],
      parentKey: data[2]
    }) as LookupRow<TKey>;
  }

  /**
   * Implement this function to provide static data.
   *
   * The result is expected to be a list of tuples. Each tuple will be converted to a lookup row via
   * {@link _dataToLookupRow}. The first three elements of each tuple have a predefined meaning and
   * are used by the lookup call (e.g. to filter rows by text). More elements can be added freely.
   *
   * - [0] = key
   * - [1] = text
   * - [2] = parentKey
   */
  protected _data(): any[] {
    return [];
  }
}
