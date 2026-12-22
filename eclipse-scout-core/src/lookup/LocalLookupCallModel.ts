/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {LookupCallModel} from './LookupCallModel';

export interface LocalLookupCallModel<TKey> extends LookupCallModel<TKey> {
  /**
   * Delay in milliseconds, may be useful for testing. Default is 0.
   */
  delay?: number;
}
