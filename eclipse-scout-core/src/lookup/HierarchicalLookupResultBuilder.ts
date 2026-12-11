/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {arrays, LookupCall, LookupRow, objects, scout} from '../index';

export class HierarchicalLookupResultBuilder<TKey> {

  lookupCall: LookupCall<TKey>;

  // One lookup row per key. Cannot use Map because we need to compare keys with equals()!
  protected _lookupRows: LookupRow<TKey>[] = [];

  constructor(lookupCall: LookupCall<TKey>) {
    this.lookupCall = scout.assertParameter('lookupCall', lookupCall);
  }

  protected _addLookupRows(lookupRows: LookupRow<TKey>[]) {
    lookupRows.forEach(lookupRow => this._addLookupRow(lookupRow));
  }

  protected _addLookupRow(lookupRow: LookupRow<TKey>): LookupRow<TKey> {
    if (lookupRow) {
      let existingRow = this._getLookupRowByKey(lookupRow.key);
      if (existingRow) {
        return existingRow;
      }
      this._lookupRows.push(lookupRow);
    }
    return lookupRow;
  }

  protected _getLookupRowByKey(key: TKey): LookupRow<TKey> {
    return arrays.find(this._lookupRows, lookupRow => objects.equals(lookupRow.key, key));
  }

  /**
   * Load all parent nodes of the given lookup rows up to the root.
   */
  addParentLookupRows(lookupRows: LookupRow<TKey>[]): Promise<LookupRow<TKey>[]> {
    this._addLookupRows(lookupRows);

    let promises = lookupRows.map(lookupRow => this._addParent(lookupRow));
    return Promise.all(promises)
      .then(() => [...this._lookupRows]);
  }

  protected _addParent(lookupRow: LookupRow<TKey>): Promise<void> {
    let parentKey = lookupRow.parentKey;

    if (!parentKey) {
      return Promise.resolve();
    }

    // parent already exists in map
    let parentRow = this._getLookupRowByKey(parentKey);
    if (parentRow) {
      return this._addParent(parentRow);
    }

    // load parent and add it to the map
    return this.lookupCall
      .cloneForKey(parentKey)
      .execute()
      .then(result => {
        parentRow = LookupCall.firstLookupRow(result);
        parentRow = this._addLookupRow(parentRow);
        return this._addParent(parentRow);
      });
  }

  /**
   * Load all parent child of the given lookup rows.
   */
  addChildLookupRows(lookupRows: LookupRow<TKey>[]): Promise<LookupRow<TKey>[]> {
    this._addLookupRows(lookupRows);

    let promises = lookupRows.map(lookupRow => this._addChildren(lookupRow));
    return Promise.all(promises)
      .then(() => [...this._lookupRows]);
  }

  protected _addChildren(lookupRow: LookupRow<TKey>): Promise<LookupRow<TKey>[]> {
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
