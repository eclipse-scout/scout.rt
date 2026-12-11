/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {AbortError, arrays, Deferred, HierarchicalLookupResultBuilder, LookupCall, LookupCallModel, LookupResult, LookupRow, objects, QueryBy, scout, strings} from '../index';
import $ from 'jquery';

/**
 * Abstract base class for lookup calls that use local data instead of calling a remote service.
 *
 * Results are resolved as a Promise, the delay property controls how long it takes until the promise is resolved.
 * You can set it to a higher value for testing purposes.
 */
export abstract class LocalLookupCall<TKey> extends LookupCall<TKey> implements LocalLookupCallModel<TKey> {
  declare model: LocalLookupCallModel<TKey>;

  delay: number;

  protected _deferred: Deferred<LookupResult<TKey>>;

  constructor() {
    super();
    this.delay = 0;
    this.active = true;
  }

  setDelay(delay: number) {
    this.delay = delay;
  }

  override abort() {
    this._deferred?.reject(new AbortError());
    super.abort();
  }

  // --------------------

  protected _limitMaxRows(array: any[]): any[] {
    return arrays.ensure(array).slice(0, this.maxRowCount);
  }

  protected _filterLookupRows(lookupRows: LookupRow<TKey>[]): LookupRow<TKey>[] {
    return lookupRows.filter(row => this._filterActiveLookupRow(row));
  }

  protected abstract _getSortIndex(key: TKey): number;

  protected _sortLookupRows(lookupRows: LookupRow<TKey>[]): LookupRow<TKey>[] {
    return [...lookupRows].sort((row1, row2) => this._getSortIndex(row1.key) - this._getSortIndex(row2.key));
  }

  protected _prepareHierarchicalResult(lookupRows: LookupRow<TKey>[], addChildRows = false): Promise<LookupRow<TKey>[]> {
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

  protected override _getAll(): Promise<LookupResult<TKey>> {
    this._deferred = new Deferred();
    setTimeout(this._queryByAll.bind(this), this.delay);
    return this._deferred.promise();
  }

  protected _queryByAll() {
    if (this.session?.destroyed) {
      // May cause unhandled rejection errors if session is destroyed
      return;
    }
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

  protected override _getByText(text: string): Promise<LookupResult<TKey>> {
    this._deferred = new Deferred();
    setTimeout(this._queryByText.bind(this, text), this.delay);
    return this._deferred.promise();
  }

  protected _queryByText(text: string) {
    if (this.session?.destroyed) {
      // May cause unhandled rejection errors if session is destroyed
      return;
    }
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

  protected override _getByKey(key: TKey): Promise<LookupResult<TKey>> {
    this._deferred = new Deferred();
    setTimeout(this._queryByKey.bind(this, key), this.delay);
    return this._deferred.promise();
  }

  protected _queryByKey(key: TKey) {
    if (this.session?.destroyed) {
      // May cause unhandled rejection errors if session is destroyed
      return;
    }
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

  protected override _getByKeys(keys: TKey[]): Promise<LookupResult<TKey>> {
    this._deferred = new Deferred();
    setTimeout(() => this._queryByKeys(keys), this.delay);
    return this._deferred.promise();
  }

  protected _queryByKeys(keys: TKey[]) {
    if (this.session?.destroyed) {
      // May cause unhandled rejection errors if session is destroyed
      return;
    }
    let lookupRows = arrays.ensure(keys).map(key => this._lookupRowByKey(key)).filter(Boolean);

    this._deferred.resolve({
      queryBy: QueryBy.KEYS,
      lookupRows
    });
  }

  // --- REC ---

  protected override _getByRec(rec: TKey): Promise<LookupResult<TKey>> {
    this._deferred = new Deferred();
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
