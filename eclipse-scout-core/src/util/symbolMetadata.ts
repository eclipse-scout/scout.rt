/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

// Polyfill for Symbol.metadata: the key of the class metadata written by decorators (context.metadata).
// Uses the same key as the decorator helpers of swc, esbuild and Babel if Symbol.metadata does not exist.
// Can be removed as soon as all supported browsers provide Symbol.metadata natively (TC39 proposal "Decorator Metadata").
(Symbol as { metadata: symbol }).metadata ??= Symbol.for('Symbol.metadata');

export {};
