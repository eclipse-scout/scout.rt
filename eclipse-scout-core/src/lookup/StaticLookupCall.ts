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
 * functions to provide data for lookup calls. Results are resolved as a Promise, the delay
 * property controls how long it takes until the promise is resolved. You can set it to a higher value for testing purposes.
 */
export class StaticLookupCall<TKey> extends LocalLookupCall<TKey> implements StaticLookupCallModel<TKey> {
  declare model: StaticLookupCallModel<TKey>;

  data: any[];

  protected _sortIndexCache: Map<TKey, number>;

  constructor() {
    super();
    this.data = null;
  }

  protected override _init(model: InitModelOf<this>) {
    super._init(model);
    if (!this.data) {
      // data may either be provided by the model or by implementing the _data function
      this.data = this._data();
    }
  }

  refreshData(data?: any[]) {
    if (data === undefined) {
      this.data = this._data();
    } else {
      this.data = data;
    }
    this._sortIndexCache = null;
  }

  protected override _getSortIndex(key: TKey): number {
    this._sortIndexCache = this._sortIndexCache ?? new Map<TKey, number>(this.data.map((data, index) => [data[0], index]));
    return this._sortIndexCache.get(key);
  }

  // --------------------

  protected override _lookupRowsByAll(): LookupRow<TKey>[] {
    let datas = this.data;
    return this._limitMaxRows(this._mapAndFilterData(datas));
  }

  protected override _lookupRowsByText(text: string): LookupRow<TKey>[] {
    let regex = this._createSearchPattern(text);
    let datas = this.data.filter(data => regex.test(data[1]));
    return this._limitMaxRows(this._mapAndFilterData(datas));
  }

  protected override _lookupRowByKey(key: TKey): LookupRow<TKey> {
    let data = arrays.find(this.data, data => objects.equals(data[0], key));
    return data ? this._dataToLookupRow(data) : null;
  }

  protected override _lookupRowsByRec(rec: TKey): LookupRow<TKey>[] {
    let datas = this.data.reduce((aggr, data) => {
      if (objects.equals(data[2], rec)) {
        aggr.push(data);
      }
      return aggr;
    }, []);
    return this._limitMaxRows(this._mapAndFilterData(datas));
  }

  // --------------------

  protected _mapAndFilterData(datas: any[]): LookupRow<TKey>[] {
    let lookupRows = datas.map(data => this._dataToLookupRow(data));
    return this._filterLookupRows(lookupRows);
  }

  /**
   * Implement this function to convert a single data array into an instance of LookupRow.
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
