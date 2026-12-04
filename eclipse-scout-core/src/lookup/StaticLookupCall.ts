/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {arrays, InitModelOf, LookupRow, PrepopulatedLookupCall, scout, StaticLookupCallModel} from '../index';

/**
 * Base class for lookup calls with static or local data. Implement the _data() and _dataToLookupRow()
 * functions to provide data for lookup calls. Results are resolved as a Promise, the delay
 * property controls how long it takes until the promise is resolved. You can set it to a higher value for testing purposes.
 */
export class StaticLookupCall<TKey> extends PrepopulatedLookupCall<TKey> implements StaticLookupCallModel<TKey> {
  declare model: StaticLookupCallModel<TKey>;

  data: any[];

  constructor() {
    super();
    this.data = null;
  }

  protected override _init(model: InitModelOf<this>) {
    super._init(model);
    // data may either be provided by the model or by implementing the _data function
    this.refreshData(this.data);
  }

  refreshData(data?: any[]) {
    this.data = data ?? this._data();
    this._updateLookupRows();
  }

  protected _updateLookupRows() {
    let lookupRows = arrays.ensure(this.data).map(data => this._dataToLookupRow(data));
    this.setLookupRows(lookupRows);
  }

  // --------------------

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
