/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity} from '../../../eclipse-scout-core/src';
import type {CircularSubDo, CircularSubSubDo} from './CircularSubDo';
import type {Test2Do} from './Test2Do';

export class CircularSuperDo extends BaseDoEntity {
  child: CircularSubDo;
  grandChildren: CircularSubSubDo[];
  other: Test2Do;
}
