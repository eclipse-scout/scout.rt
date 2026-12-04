/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {AbstractConstructor, BaseDoEntity, Constructor} from '../index';

/**
 * Key of the class metadata holding the value of the {@link typeName} decorator.
 */
export const TYPE_NAME_META_DATA_KEY = 'scout.typeName';

/**
 * Base interface for data objects. Consider using classes extending {@link BaseDoEntity} instead.
 */
export interface DoEntity {
  _type?: string;
  _typeVersion?: string;
}

/**
 * Class decorator function for data objects extending {@link BaseDoEntity}.
 * It stores the given typeName in the metadata of the class. The constructor of {@link BaseDoEntity} writes it to the _type attribute of the data object instance.
 * Subclasses without own typeName decorator inherit the typeName.
 * @param typeName The typeName (_type) of the data object.
 */
export function typeName(typeName?: string) {
  return (value: Constructor<BaseDoEntity> | AbstractConstructor<BaseDoEntity>, context: ClassDecoratorContext) => {
    if (!(value.prototype instanceof BaseDoEntity)) {
      throw new Error(`The typeName decorator is only supported for classes extending BaseDoEntity: ${value.name}`);
    }
    context.metadata[TYPE_NAME_META_DATA_KEY] = typeName;
  };
}
