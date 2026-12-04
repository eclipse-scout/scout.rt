/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {arrays, HierarchicalLookupResultBuilder, LookupCall, LookupCallModel, LookupResult, LookupRow, objects, QueryBy, scout, strings} from '../index';
import $ from 'jquery';

export abstract class LocalLookupCall<TKey> extends LookupCall<TKey> implements LocalLookupCallModel<TKey> {
  declare model: LocalLookupCallModel<TKey>;

  delay: number;

  protected _deferred: JQuery.Deferred<LookupResult<TKey>>;

  constructor() {
    super();
    this.delay = 0;
    this.active = true;
  }

  setDelay(delay: number) {
    this.delay = delay;
  }

  override abort() {
    this._deferred?.reject({
      abort: true
    });
    super.abort();
  }

  // --------------------

  protected _limitMaxRows(array: any[]): any[] {
    return arrays.ensure(array).slice(0, this.maxRowCount);
  }

  protected _filterLookupRows(lookupRows: LookupRow<TKey>[]): LookupRow<TKey>[] {
    return lookupRows.filter(row => this._filterActiveLookupRow(row));
  }

  protected _filterLookupRows2(lookupRows: LookupRow<TKey>[], includeChildren = false): LookupRow<TKey>[] {
    let filteredLookupRows = lookupRows.filter(row => this._filterActiveLookupRow(row));

    if (!this.hierarchical) {
      return filteredLookupRows;
    }

    // Ensure all parent rows are included, preserving the original order
    let lookupRowsByKey = new Map<TKey, LookupRow<TKey>>(lookupRows.map(row => [row.key, row]));
    let matchingKeys = new Set<TKey>(filteredLookupRows.map(row => row.key));
    let resultKeys = new Set<TKey>(matchingKeys);
    for (let row of filteredLookupRows) {
      let parentKey = row.parentKey;
      while (parentKey) {
        let parentRow = lookupRowsByKey.get(parentKey);
        if (!parentRow) {
          break;
        }
        resultKeys.add(parentRow.key);
        parentKey = parentRow.parentKey;
      }
    }
    if (includeChildren) {
      // Add all recursive children of the matching rows, even if they don't match the filter
      for (let row of filteredLookupRows) {
        if (resultKeys.has(row.key)) {
          continue;
        }
        let parentKey = row.parentKey;
        while (parentKey) {
          let parentRow = lookupRowsByKey.get(parentKey);
          if (!parentRow) {
            break;
          }
          if (resultKeys.has(parentRow.key)) {
            resultKeys.add(row.key);
            break;
          }
          parentKey = parentRow.parentKey;
        }
      }
    }
    return lookupRows.filter(row => resultKeys.has(row.key));
  }

  protected abstract _getSortIndex(key: TKey): number;

  protected _sortLookupRows(lookupRows: LookupRow<TKey>[]): LookupRow<TKey>[] {
    return [...lookupRows].sort((row1, row2) => this._getSortIndex(row1.key) - this._getSortIndex(row2.key));
  }

  protected _prepareHierarchicalResult(lookupRows: LookupRow<TKey>[], addChildRows = false): JQuery.Promise<LookupRow<TKey>[]> {
    let builder = new HierarchicalLookupResultBuilder(this);
    return $.resolvedPromise(lookupRows)
      .then(lookupRows => addChildRows ? builder.addChildLookupRows(lookupRows) : lookupRows)
      .then(lookupRows => builder.addParentLookupRows(lookupRows))
      .then(lookupRows => this._sortLookupRows(lookupRows));
  }

  protected _filterActiveLookupRow(lookupRow: LookupRow<TKey>): boolean {
    if (objects.isNullOrUndefined(this.active)) {
      return true;
    }
    return this.active === scout.nvl(lookupRow.active, true);
  }

  // --------------------

  // --- ALL ---

  protected override _getAll(): JQuery.Promise<LookupResult<TKey>> {
    this._deferred = $.Deferred();
    setTimeout(this._queryByAll.bind(this), this.delay);
    return this._deferred.promise();
  }

  protected _queryByAll() {
    let lookupRows = this._lookupRowsByAll();

    let promise = this.hierarchical
      ? this._prepareHierarchicalResult(lookupRows)
      : $.resolvedPromise(lookupRows);

    promise.then(lookupRows => {
      this._deferred.resolve({
        queryBy: QueryBy.ALL,
        lookupRows: lookupRows
      });
    });
  }

  protected abstract _lookupRowsByAll(): LookupRow<TKey>[];

  // --- TEXT ---

  protected override _getByText(text: string): JQuery.Promise<LookupResult<TKey>> {
    this._deferred = $.Deferred();
    setTimeout(this._queryByText.bind(this, text), this.delay);
    return this._deferred.promise();
  }

  protected _queryByText(text: string) {
    let lookupRows = this._lookupRowsByText(text);

    let promise = this.hierarchical
      ? this._prepareHierarchicalResult(lookupRows)
      : $.resolvedPromise(lookupRows);

    promise.then(lookupRows => {
      this._deferred.resolve({
        queryBy: QueryBy.TEXT,
        text: text,
        lookupRows: lookupRows
      });
    });
  }

  protected _queryByText2(text: string) {
    let lookupRows = this._lookupRowsByText(text);

    // resolve non-hierarchical results immediately
    if (!this.hierarchical) {
      this._deferred.resolve({
        queryBy: QueryBy.TEXT,
        text: text,
        lookupRows: lookupRows
      });
      return;
    }

    let builder = new HierarchicalLookupResultBuilder(this);

    // if loadIncremental=false we must also load children
    // hierarchical lookups must first load their parent nodes
    // before we can resolve the results
    $.resolvedPromise(lookupRows)
      .then(lookupRows => this.loadIncremental ? lookupRows : builder.addChildLookupRows(lookupRows))
      .then(lookupRows => builder.addParentLookupRows(lookupRows))
      .then(lookupRows => this._sortLookupRows(lookupRows))
      .done(lookupRows => {
        this._deferred.resolve({
          queryBy: QueryBy.TEXT,
          text: text,
          lookupRows: lookupRows
        });
      })
      .fail(error => {
        throw error;
      });
  }

  protected abstract _lookupRowsByText(text: string): LookupRow<TKey>[];

  protected _createSearchPattern(text: string): RegExp {
    // Implementation copied from LookupHelper.createTextSearchPattern to match LocalLookupCall.java

    const WILDCARD = '*';
    const WILDCARD_PLACEHOLDER = '@wildcard@';

    text = strings.nvl(text);
    text = text.replace(new RegExp(strings.quote(WILDCARD), 'g'), WILDCARD_PLACEHOLDER);
    text = strings.quote(text);

    // replace repeating wildcards to prevent regex DoS
    let duplicateWildcards = WILDCARD_PLACEHOLDER + WILDCARD_PLACEHOLDER;
    while (strings.contains(text, duplicateWildcards)) {
      text = text.replace(duplicateWildcards, WILDCARD_PLACEHOLDER);
    }

    if (!strings.endsWith(text, WILDCARD_PLACEHOLDER)) {
      text += WILDCARD_PLACEHOLDER;
    }
    if (!strings.startsWith(text, WILDCARD_PLACEHOLDER)) {
      text = WILDCARD_PLACEHOLDER + text;
    }

    text = text.replace(new RegExp(strings.quote(WILDCARD_PLACEHOLDER), 'g'), '.*');

    return new RegExp('^' + text + '$', 'siu'); // s = DOT_ALL, i = CASE_INSENSITIVE, u = UNICODE_CASE
  }

  // --- KEY ---

  protected override _getByKey(key: TKey): JQuery.Promise<LookupResult<TKey>> {
    this._deferred = $.Deferred();
    setTimeout(this._queryByKey.bind(this, key), this.delay);
    return this._deferred.promise();
  }

  protected _queryByKey(key: TKey) {
    let lookupRow = this._lookupRowByKey(key);
    if (lookupRow) {
      this._deferred.resolve({
        queryBy: QueryBy.KEY,
        lookupRows: [lookupRow]
      });
    } else {
      this._deferred.reject(`Unknown key: ${key}`);
    }
  }

  protected abstract _lookupRowByKey(key: TKey): LookupRow<TKey>;

  // --- KEYS ---

  protected override _getByKeys(keys: TKey[]): JQuery.Promise<LookupResult<TKey>> {
    this._deferred = $.Deferred();
    setTimeout(() => this._queryByKeys(keys), this.delay);
    return this._deferred.promise();
  }

  protected _queryByKeys(keys: TKey[]) {
    const lookupRows = arrays.ensure(keys).map(key => this._lookupRowByKey(key)).filter(Boolean);
    this._deferred.resolve({
      queryBy: QueryBy.KEYS,
      lookupRows
    });
  }

  // --- REC ---

  protected override _getByRec(rec: TKey): JQuery.Promise<LookupResult<TKey>> {
    this._deferred = $.Deferred();
    setTimeout(this._queryByRec.bind(this, rec), this.delay);
    return this._deferred.promise();
  }

  protected _queryByRec(rec: TKey) {
    this._deferred.resolve({
      queryBy: QueryBy.REC,
      rec: rec,
      lookupRows: this._lookupRowsByRec(rec)
    });
  }

  protected abstract _lookupRowsByRec(rec: TKey): LookupRow<TKey>[];
}

export interface LocalLookupCallModel<TKey> extends LookupCallModel<TKey> {
  /** Delay in milliseconds. Default is 0. */
  delay?: number;
}
