/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {LocalLookupCallModel, LookupRow} from '../index';

export interface PrepopulatedLookupCallModel<TKey> extends LocalLookupCallModel<TKey> {
  /**
   * The list of all lookup rows that is used to build the lookup result according to the current lookup properties.
   */
  lookupRows?: LookupRow<TKey>[];
}
