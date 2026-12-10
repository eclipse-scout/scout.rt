/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {Constructor, DataObjectInventory, dataObjects, dates, DoValueMetaData, doValueMetaData, InitModelOf, ObjectFactory, ObjectModel, objects, ObjectWithType, Predicate, scout} from '../../index';

export class DataObjectSerializer implements DataObjectSerializerModel, ObjectWithType {
  declare model: DataObjectSerializerModel;

  id: string;
  objectType: string;
  retainTypeVersion: Predicate<object>;

  protected _cycleDetector = new DoSerializerCycleDetector();

  constructor(model?: InitModelOf<DataObjectSerializer>) {
    if (objects.isFunction(model?.retainTypeVersion)) {
      this.retainTypeVersion = model.retainTypeVersion;
    } else {
      const retain = scout.nvl(model?.retainTypeVersion, true);
      this.retainTypeVersion = () => retain;
    }
  }

  serialize(value: any, valueMetaData?: DoValueMetaData): any {
    if (objects.isPrimitive(value)) {
      return value;
    }
    if (value instanceof Date) {
      return dates.toJsonDate(value);
    }
    this._cycleDetector.push(value);
    try {
      const serializer = dataObjects.serializers.find(s => s.canSerialize(value, valueMetaData));
      if (serializer) {
        // use custom serializer
        return serializer.serialize(value, valueMetaData, this);
      }
      if (objects.isObject(value)) {
        // nested object
        return this._serializeObject(value, valueMetaData);
      }
      return value;
    } finally {
      this._cycleDetector.pop(value);
    }
  }

  protected _serializeObject(value: any, metaData?: DoValueMetaData): any {
    const constructor = doValueMetaData.chooseDataObjectType(value, metaData);
    const serialized: any = {};
    // the data types of a subclass instance, e.g. created by an object factory (replacement)
    const proto = constructor && value instanceof constructor ? Object.getPrototypeOf(value) : constructor?.prototype ?? null;
    const retainTypeVersion = this.retainTypeVersion(value);
    for (const key of Object.keys(value)) {
      if (key === 'objectType' /* Scout JS internal property */ || (!retainTypeVersion && key === dataObjects._TYPE_VERSION_ATTRIBUTE_NAME)) {
        continue;
      }
      const convertedValue = this._convertFieldValue(proto, key, value[key]);
      if (convertedValue !== undefined) {
        serialized[key] = convertedValue;
      }
    }
    this._writeJsonType(serialized, constructor);
    return serialized;
  }

  protected _convertFieldValue(proto: object, fieldName: string, value: any): any {
    if (objects.isPrimitive(value)) {
      return value;
    }
    this._cycleDetector.pushAttributeName(fieldName);
    const fieldMetaData = doValueMetaData.getFieldMetaData(proto, fieldName);
    const result = this.serialize(value, fieldMetaData);
    this._cycleDetector.popAttributeName(fieldName);
    return result;
  }

  protected _writeJsonType(target: any, constructor: Constructor) {
    if (target._type) {
      return; // already present
    }
    const objectFactory = ObjectFactory.get();
    const objectType = objectFactory.getObjectType(constructor);
    if (objectType) {
      const typeName = DataObjectInventory.get().toTypeName(objectType);
      if (typeName) {
        target._type = typeName;
      }
    }
  }
}

export interface DataObjectSerializerModel extends ObjectModel<DataObjectSerializer> {
  /**
   * Controls whether the '_typeVersion' property is written when serializing DataObjects.
   * The property can be given as a {@link boolean} or a {@link Predicate}, whose input is the DataObject to serialize.
   * If `true`, an existing '_typeVersion' is part of the serialized result. If `false`, it is skipped.
   * Default is `true`.
   */
  retainTypeVersion?: boolean | Predicate<object>;
}

export class DoSerializerCycleDetector {
  /** The objects currently being serialized: the value being serialized and the objects containing it. */
  protected _ancestors = new Set<any>();
  protected _attributeNames: string[] = [];

  push(value: any) {
    if (!this._canHaveChildren(value)) {
      return;
    }
    if (this.contains(value)) {
      const path = '[' + this._attributeNames.join(',') + ']';
      throw new Error(`Unable to serialize object. Reference cycle detected. Attribute path: ${path}`);
    }
    this._ancestors.add(value);
  }

  pop(value: any) {
    if (!this._canHaveChildren(value)) {
      return;
    }
    if (!this._ancestors.delete(value)) {
      throw new Error(`Asymmetric use of cycle detector. Pop for '${value}' which has not been pushed.`);
    }
  }

  contains(value: any) {
    return this._ancestors.has(value);
  }

  pushAttributeName(attributeName: string) {
    this._attributeNames.push(attributeName);
  }

  popAttributeName(attributeName: string) {
    const removed = this._attributeNames.pop();
    if (removed !== attributeName) {
      throw new Error(`Asymmetric use of cycle detector. Expected pop for '${removed}' but was '${attributeName}'.`);
    }
  }

  protected _canHaveChildren(value: any): boolean {
    return objects.isObject(value) || objects.isArray(value);
  }
}
