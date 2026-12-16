/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * AI Disclosure: This file was partially AI-generated.
 * The AI-generated portions are made available under CC0-1.0
 * and not subject to the project's licence.
 *
 * SPDX-License-Identifier: EPL-2.0 and CC0-1.0
 */
import {BaseDoEntity, ObjectFactory, typeName} from '../../../eclipse-scout-core/src';
import {Lib2Do, LibDo as OtherName} from 'lib';

@typeName('test.Test2')
export class Test2Do extends BaseDoEntity {
  libDo: OtherName; // reference to external DO in namespace 'ns' with alias
  lib2Do: Lib2Do; // reference to external DO in namespace 'ns' without alias
}

ObjectFactory.get().registerNamespace('test', {}); // declares namespace for current module

@typeName('test.TestSpecialTypes')
export class TestSpecialTypesDo extends BaseDoEntity {
  arrUnknown: Array<unknown>;
  arrUnion: Array<string | number>;
  rec: Record<string, any>;
}

export abstract class AbstractTestDo extends BaseDoEntity { // DO without typeName: metadata but no DataObjectInventory registration
  abstractProp: string;
}

@typeName('test.DerivedFromAbstract')
export class DerivedFromAbstractDo extends AbstractTestDo {
  derivedProp: number;
}

export enum ImportedStringEnum {
  A = 'a',
  B = 'b'
}

export type ImportedLiteralUnion = 'x' | 'y';

export type ImportedDoAlias = Test2Do;

export interface ImportedDoInterface {
  value: string;
}

export const IMPORTED_TYPE_NAME = 'test.ImportedTypeName';

export const TYPE_NAMES = {
  NESTED: 'test.NestedTypeName'
} as const;
