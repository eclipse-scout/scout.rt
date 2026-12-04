/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, Constructor, DataObjectInventory, ObjectFactory, ObjectType, TypeDescriptor} from '../../index';

export const doValueMetaData = {
  TYPE_META_DATA_KEY: 'scout.m.t',

  createSimple(constructor: Constructor): DoValueMetaData {
    return {type: constructor, objectType: null, args: []};
  },

  createArray(constructor: Constructor): DoValueMetaData {
    return {type: Array, objectType: null, args: [doValueMetaData.createSimple(constructor)]};
  },

  /**
   * @param prototype The prototype of the data object class.
   * @param fieldName The name of the data object attribute.
   * @returns The data type of the attribute stored in the metadata of the class (written by the data object loader of the build) or of a superclass.
   */
  getFieldMetaData(prototype: object, fieldName: string): DoValueMetaData {
    if (!prototype || !fieldName) {
      return null;
    }
    const fieldTypes = prototype.constructor?.[Symbol.metadata]?.[doValueMetaData.TYPE_META_DATA_KEY] as Record<string, RawFieldMetaData>;
    const meta = fieldTypes?.[fieldName];
    return doValueMetaData.resolveFieldMetaData(meta);
  },

  resolveFieldMetaData(meta: RawFieldMetaData): DoValueMetaData {
    if (!meta) {
      return null;
    }
    if (typeof meta === 'string' || typeof meta === 'function') {
      // string objectType (e.g. a TypeScript interface or custom class) or constructor without typeArgs (e.g. Number)
      return {
        ...doValueMetaData.getObjectTypeInfo(meta),
        args: []
      };
    }

    // metadata with nested type arguments
    return {
      ...doValueMetaData.getObjectTypeInfo(meta.objectType),
      args: meta.typeArgs.map(m => doValueMetaData.resolveFieldMetaData(m))
    };
  },

  getObjectTypeInfo(objectType: ObjectType<any>): { type: Constructor<any>; objectType: string } {
    if (typeof objectType === 'string') {
      // string objectType. E.g. a TypeScript interface or a custom class like 'myapp.MyTestDo'.
      const constructor = doValueMetaData.resolveToConstructor(objectType);
      return {type: constructor, objectType};
    }
    // constructor without typeArgs (e.g. Number)
    return {type: objectType, objectType: ObjectFactory.get().getObjectType(objectType)};
  },

  resolveToConstructor<T>(objectType: ObjectType<T>): Constructor<T> {
    if (typeof objectType === 'string') {
      // ask DO inventory first: is faster and most often has an answer even if the DO is not registered on the window object
      const doConstructor = DataObjectInventory.get().toConstructor(objectType) as Constructor<T>;
      if (doConstructor) {
        return doConstructor;
      }
    }
    // ask TypeDescriptor second
    return TypeDescriptor.resolveType(objectType, {variantLenient: true});
  },

  getFirstTypeArg(metaData: DoValueMetaData): DoValueMetaData {
    return metaData?.args?.[0];
  },

  chooseDataObjectType(obj: any, metaData?: DoValueMetaData): Constructor {
    const detectedClass = doValueMetaData.detectDataObjectClass(obj);
    const metaType = metaData?.type;

    // if both are present: check compatibility and use the detected one (e.g. from _type): it might be a subclass of the one in the source code (more specific).
    if (metaType && detectedClass) {
      doValueMetaData.assertTypesCompatible(detectedClass, metaType);
      return detectedClass;
    }

    if (detectedClass) {
      // no metadata: use detected one
      return detectedClass;
    }

    return metaType; // might also be null
  },

  detectDataObjectClass(obj: any): Constructor {
    const typeName = obj._type;
    if (typeof typeName === 'string') {
      const doConstructor = DataObjectInventory.get().toConstructor(typeName);
      if (doConstructor) {
        return doConstructor;
      }
    }
    const objectTypeConstructor = doValueMetaData.resolveToConstructor(obj.objectType) as Constructor;
    if (objectTypeConstructor) {
      return objectTypeConstructor;
    }
    if (obj instanceof BaseDoEntity && obj.constructor !== BaseDoEntity) {
      // keep the class of a DO instance whose _type is missing or not registered
      return obj.constructor as Constructor;
    }
    return null;
  },

  /**
   * Checks if `actualType` is instanceof `declaredType`.
   */
  assertTypesCompatible(actualType: Constructor, declaredType: Constructor) {
    if (!doValueMetaData.areTypesCompatible(actualType, declaredType)) {
      throw new Error(`Incompatible types: actual type '${doValueMetaData.toTypeLabel(actualType)}' is not assignable to declared type '${doValueMetaData.toTypeLabel(declaredType)}'.`);
    }
  },

  /**
   * @returns false if both types are given and `actualType` is not instanceof `declaredType`.
   */
  areTypesCompatible(actualType: Constructor, declaredType: Constructor): boolean {
    return !actualType || !declaredType || actualType === declaredType || declaredType.isPrototypeOf(actualType);
  },

  /**
   * @returns a readable label of the given type for messages: its object type if known to the {@link ObjectFactory}, its class name otherwise.
   * The name of an anonymous class (e.g. created by the {@link typeName} decorator) is taken from its first named super class.
   */
  toTypeLabel(type: Constructor): string {
    const objectType = ObjectFactory.get().getObjectType(type);
    if (objectType) {
      return objectType;
    }
    let namedType = type;
    while (namedType && !namedType.name) {
      namedType = Object.getPrototypeOf(namedType);
    }
    return namedType?.name || String(type);
  }
};

export type RawFieldMetaData = ObjectType | {
  objectType: ObjectType; // could be a Constructor (e.g. Array, Map, String) or string objectType (e.g. 'myApp.MySpecialDo')
  typeArgs: RawFieldMetaData[];
};

export type DoValueMetaData<T = any> = {
  type: Constructor<T>;
  objectType: string;
  args: DoValueMetaData[];
};
