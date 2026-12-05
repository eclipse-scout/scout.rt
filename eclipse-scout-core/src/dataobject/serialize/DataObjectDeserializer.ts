/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, Constructor, dataObjects, dates, DoValueMetaData, doValueMetaData, InitModelOf, numbers, ObjectModel, objects, ObjectWithType, Predicate, scout} from '../../index';

export class DataObjectDeserializer implements DataObjectDeserializerModel, ObjectWithType {

  declare model: DataObjectDeserializerModel;

  id: string;
  objectType: string;
  createPojoIfDoIsUnknown: boolean;
  deserializeBaseDoEntity: boolean;
  retainTypeVersion: Predicate<object>;

  constructor(model?: InitModelOf<DataObjectDeserializer>) {
    this.createPojoIfDoIsUnknown = !!model?.createPojoIfDoIsUnknown;
    this.deserializeBaseDoEntity = objects.isNullOrUndefined(model?.deserializeBaseDoEntity) || model?.deserializeBaseDoEntity === true;
    if (objects.isFunction(model?.retainTypeVersion)) {
      this.retainTypeVersion = model.retainTypeVersion;
    } else {
      const retain = scout.nvl(model?.retainTypeVersion, true);
      this.retainTypeVersion = () => retain;
    }
  }

  deserialize<T extends object>(value: any, valueMetaData?: DoValueMetaData<T>): T {
    if (objects.isPrimitive(value)) {
      return this._deserializePrimitive(value, valueMetaData);
    }
    const deserializer = dataObjects.serializers.find(d => d.canDeserialize(value, valueMetaData));
    if (deserializer) {
      // use custom deserializer
      return deserializer.deserialize(value, valueMetaData, this);
    }
    if ((this.deserializeBaseDoEntity && value instanceof BaseDoEntity) || objects.isPojo(value)) {
      // nested object
      return this._deserializeObject(value, valueMetaData);
    }
    return value;
  }

  /**
   * Converts a primitive value to the data type of the metadata: a string to a {@link Date} or a number. Other values are returned unchanged.
   */
  protected _deserializePrimitive(value: any, metaData?: DoValueMetaData): any {
    if (typeof value === 'string') {
      if (metaData?.type === Date) {
        return dates.parseJsonDate(value);
      }
      if (metaData?.type === Number) {
        return numbers.ensure(value);
      }
    }
    return value;
  }

  protected _deserializeObject<T extends object>(rawObj: Record<string, any>, metaData?: DoValueMetaData<T>): T {
    const constructor = this._resolveDataObjectType(rawObj, metaData) as Constructor<T>;
    const resultObj = this._createResultObject(constructor);
    // the data types of the created object, which may be a subclass created by an object factory (replacement)
    const proto = Object.getPrototypeOf(resultObj);
    for (const key of Object.keys(rawObj)) {
      if (key !== dataObjects._TYPE_VERSION_ATTRIBUTE_NAME) { // handled below
        resultObj[key] = this._convertFieldValue(proto, rawObj, key, rawObj[key]);
      }
    }

    const typeVersion = rawObj[dataObjects._TYPE_VERSION_ATTRIBUTE_NAME];
    if (typeVersion && this.retainTypeVersion(resultObj)) {
      resultObj[dataObjects._TYPE_VERSION_ATTRIBUTE_NAME] = this._convertFieldValue(proto, rawObj, dataObjects._TYPE_VERSION_ATTRIBUTE_NAME, typeVersion);
    }

    return resultObj;
  }

  protected _resolveDataObjectType(rawObj: Record<string, any>, metaData?: DoValueMetaData): Constructor {
    for (const resolver of dataObjects.doTypeResolvers) {
      const constructor = resolver.resolve(rawObj, metaData);
      if (constructor) {
        return constructor;
      }
    }
    return BaseDoEntity;
  }

  protected _createResultObject<T extends object>(constructor: Constructor<T>): T {
    if (this.createPojoIfDoIsUnknown && constructor === BaseDoEntity) {
      // DataObject could not be found and missing DOs should be created as Pojo instead of BaseDoEntity (legacy case)
      return {} as T;
    }
    return scout.create(constructor, null /* must always be possible to create a DO without model */);
  }

  protected _convertFieldValue(proto: object, rawObj: object, key: string, value: any): any {
    const fieldMetaData = doValueMetaData.getFieldMetaData(proto, key);
    return this.deserialize(value, fieldMetaData);
  }
}

export interface DataObjectDeserializerModel extends ObjectModel<DataObjectDeserializer> {
  /**
   * Controls the kind of object that will be created when deserializing unknown DataObjects.
   * If `true` a pojo will be created for unknown DOs. If `false`, instances of {@link BaseDoEntity} will be created.
   * Default is `false`.
   *
   * A DataObject can be unknown e.g. if:
   * <ol>
   *   <li>The _type attribute of the object to deserialize cannot be found in TS.</li>
   *   <li>There is no _type attribute and the TypeScript attribute declaration (metadata) does not provide a class type which could be used as fallback.</li>
   * </ol>
   */
  createPojoIfDoIsUnknown?: boolean;
  /**
   * Controls whether the '_typeVersion' property is retained when deserializing DataObjects.
   * The property can be given as a {@link boolean} or a {@link Predicate}, whose input is the deserialized DataObject.
   * If `true`, the '_typeVersion' will be set on the deserialized DataObject. If `false`, it will be ignored.
   * Default is `true`.
   */
  retainTypeVersion?: boolean | Predicate<object>;
  /**
   * Controls the behavior when deserializing a property which is already `instanceof BaseDoEntity`.
   *
   * If `true` (default) it is deserialized like a pojo which means the resulting object is a deep copy and does not reference the original DO.
   *
   * If `false` it is directly assigned to the resulting object which means no new instance is created and the new object shares the instance with the original DO.
   */
  deserializeBaseDoEntity?: boolean;
}
