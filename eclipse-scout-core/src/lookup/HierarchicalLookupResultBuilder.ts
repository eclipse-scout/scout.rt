/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {LookupCall, LookupRow, scout} from '../index';
import $ from 'jquery';

export class HierarchicalLookupResultBuilder<TKey> {

  lookupCall: LookupCall<TKey>;
  protected _lookupRowMap = new Map<TKey, LookupRow<TKey>>;

  constructor(lookupCall: LookupCall<TKey>) {
    this.lookupCall = scout.assertParameter('lookupCall', lookupCall);
  }

  protected _fillMap(lookupRows: LookupRow<TKey>[]) {
    lookupRows.forEach(lookupRow => this._lookupRowMap.set(lookupRow.key, lookupRow));
  }

  /**
   * Load all parent nodes of the given lookup rows up to the root.
   */
  addParentLookupRows(lookupRows: LookupRow<TKey>[]): JQuery.Promise<LookupRow<TKey>[]> {
    this._fillMap(lookupRows);

    let promises = lookupRows.map(lookupRow => this._addParent(lookupRow));
    return $.promiseAll(promises)
      .then(() => [...this._lookupRowMap.values()]);
  }

  protected _addParent(lookupRow: LookupRow<TKey>): JQuery.Promise<void> {
    let key = lookupRow.parentKey;

    if (!key) {
      return $.resolvedPromise();
    }

    // parent already exists in map
    if (this._lookupRowMap.has(key)) {
      lookupRow = this._lookupRowMap.get(key);
      return this._addParent(lookupRow);
    }

    // load parent and add it to the map
    return this.lookupCall
      .cloneForKey(key)
      .execute()
      .then(result => {
        let lookupRow = LookupCall.firstLookupRow(result);
        this._lookupRowMap.set(lookupRow.key, lookupRow);
        return this._addParent(lookupRow);
      });
  }

  /**
   * Load all parent child of the given lookup rows.
   */
  addChildLookupRows(lookupRows: LookupRow<TKey>[]): JQuery.Promise<LookupRow<TKey>[]> {
    this._fillMap(lookupRows);

    let promises = lookupRows.map(lookupRow => this._addChildren(lookupRow));
    return $.promiseAll(promises)
      .then(() => [...this._lookupRowMap.values()]);
  }

  protected _addChildren(lookupRow: LookupRow<TKey>): JQuery.Promise<LookupRow<TKey>[]> {
    return this.lookupCall
      .cloneForRec(lookupRow.key)
      .execute()
      .then(result => {
        if (result.lookupRows.length) {
          return this.addChildLookupRows(result.lookupRows);
        }
      });
  }
}
