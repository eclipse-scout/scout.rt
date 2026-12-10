/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {Constructor, dataObjects, DataObjectVisitor, dataObjectVisitors, DeepPartial, DoContributionClassOrType, DoEntity, doValueMetaData, InitModelOf, objectFactoryHints, objects, ObjectType, TYPE_NAME_META_DATA_KEY} from '../index';
import $ from 'jquery';

/**
 * Base class for all data objects.
 */
@objectFactoryHints({ensureObjectType: false})
export class BaseDoEntity implements DoEntity {
  declare model: DeepPartial<Omit<this, 'model' | 'init' | 'getContribution' | 'getContributions' | 'addContribution' | 'removeContribution'
    | 'contribution' | 'toPojo' | 'clone' | 'equals' | 'visit'>>;

  _type?: string;
  _typeVersion?: string;
  _contributions?: BaseDoEntity[];

  constructor() {
    this._type = this.constructor[Symbol.metadata]?.[TYPE_NAME_META_DATA_KEY] as string;
  }

  /**
   * Shallow copies all properties of the model to this instance. The model may be a pojo (which is deserialized first) or a {@link BaseDoEntity}.
   * A {@link _type} of the model overrides the type of this instance given by the {@link typeName} decorator, unless the model resolves to a data object class
   * which is incompatible with the class of this instance. In that case the {@link _type}, {@link _typeVersion} and `objectType` of the model are ignored.
   * Use {@link dataObjects.ensure} to fail on an incompatible model instead.
   * The {@link _contributions} array is not shared with the model: it contains the same contributions, but is a new array.
   */
  init(model: InitModelOf<this>) {
    const compatible = !model || doValueMetaData.areTypesCompatible(doValueMetaData.detectDataObjectClass(model), this.constructor as Constructor);
    if (objects.isPojo(model)) {
      if (!compatible) {
        model = {...model};
        delete model._type;
        delete model._typeVersion;
        delete model['objectType'];
      }
      const tmpInstance = dataObjects.deserialize(model, this.constructor as ObjectType<this>, {deserializeBaseDoEntity: false /* do not create deep copies for BaseDoEntities*/});
      $.extend(this, tmpInstance);
    } else if (model instanceof BaseDoEntity) {
      const type = this._type;
      const typeVersion = this._typeVersion;
      $.extend(this, model);
      if (!compatible) {
        this._type = type;
        this._typeVersion = typeVersion;
      }
      if (model._contributions) {
        this._contributions = [...model._contributions];
      }
    }
  }

  /**
   * @see dataObjects.getContribution
   */
  getContribution<TContributionDo extends BaseDoEntity>(contributionClassOrType: DoContributionClassOrType<TContributionDo>): TContributionDo {
    return dataObjects.getContribution(contributionClassOrType, this);
  }

  /**
   * @see dataObjects.getContributions
   */
  getContributions<TContributionDo extends BaseDoEntity>(): TContributionDo[] {
    return dataObjects.getContributions(this);
  }

  /**
   * @see dataObjects.addContribution
   */
  addContribution(contribution: BaseDoEntity) {
    dataObjects.addContribution(contribution, this);
  }

  /**
   * @see dataObjects.removeContribution
   */
  removeContribution<TContributionDo extends BaseDoEntity>(contributionClassOrType: DoContributionClassOrType<TContributionDo>): boolean {
    return dataObjects.removeContribution(contributionClassOrType, this);
  }

  /**
   * @see dataObjects.contribution
   */
  contribution<TContributionDo extends BaseDoEntity>(contributionClass: Constructor<TContributionDo>, model?: InitModelOf<TContributionDo>): TContributionDo {
    return dataObjects.contribution(contributionClass, this, model);
  }

  /**
   * Converts this data object instance to a pojo.
   *
   * See {@link dataObjects.serialize} for details.
   *
   * @returns this instance converted to a pojo.
   */
  toPojo(): object {
    return dataObjects.serialize(this);
  }

  /**
   * Creates a deep clone of this data object.
   *
   * Without a model, all properties are copied recursively using {@link objects.valueCopy}: the result is an instance of the same class having the same structure.
   *
   * With a model, this instance is serialized, the model is applied and the result is deserialized. In this case the result may differ from this instance:
   * * The model overrides attributes.
   * * Maps having keys that are unique for the Map implementation, but are no longer unique after conversion, lose entries.
   * One example are {@link Date} instances: While two different instances with the same date value may be added to the Map,
   * it cannot be retained during serialization as it is converted to an object property key (string) which must be unique.
   * * Properties of pojo objects (e.g. Record) having the value 'undefined' are not part of the result.
   *
   * See {@link dataObjects.serialize} for details.
   *
   * @param model An optional model to apply to the clone.
   * * The values of the model are copied by reference and nested objects are _not_ merged (shallow-copy).
   * * The model is applied to the pojo representation of this data object before a new instance is created. So to modify properties, the structure and types of the properties in their pojo form must be used.
   * @returns A deep clone of this data object instance (compare {@link toPojo}).
   */
  clone(model?: InitModelOf<this> | BaseDoEntity): this {
    if (!model) {
      return objects.copyPropertiesRecursive(this, Object.create(Object.getPrototypeOf(this)));
    }
    const addModel = model instanceof BaseDoEntity ? model.toPojo() : model;
    const thisModel = this.toPojo();
    const cloneModel = $.extend(thisModel, addModel);
    const objectType = doValueMetaData.detectDataObjectClass(cloneModel) ? null : this.constructor as ObjectType<this>;
    return dataObjects.deserialize(cloneModel, objectType) as this;
  }

  /**
   * Recursively (deep) compares this data object to the given object.
   * @param obj The object to compare against.
   * @returns true if the two are deeply equal.
   */
  equals(obj: any): boolean {
    if (obj === this) {
      return true;
    }
    if (!objects.isObject(obj)) {
      return false;
    }
    if (Object.getPrototypeOf(obj) !== Object.getPrototypeOf(this)) {
      return false;
    }

    const propertiesToCompare = new Set(Object.keys(this).concat(Object.keys(obj)));

    // special handling for _typeVersion
    const hasTypeVersion = propertiesToCompare.delete(dataObjects._TYPE_VERSION_ATTRIBUTE_NAME);
    if (hasTypeVersion) {
      const otherTypeVersion = obj[dataObjects._TYPE_VERSION_ATTRIBUTE_NAME];
      if (otherTypeVersion && this._typeVersion && otherTypeVersion !== this._typeVersion) {
        // must only match if both have a version, otherwise it should be ignored
        return false;
      }
    }

    for (const key of propertiesToCompare) {
      if (!objects.equalsRecursive(obj[key], this[key])) {
        return false;
      }
    }
    return true;
  }

  toString(): string {
    return JSON.stringify(this.toPojo());
  }

  /**
   * Visits this {@link BaseDoEntity} using {@link dataObjectVisitors.forEachRecWhile}.
   */
  visit<T>(visitor: DataObjectVisitor<T>, type?: Constructor<T>) {
    dataObjectVisitors.forEachRecWhile(this, type, visitor);
  }
}
