/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, CodeDo, DataObjectInventory, dataObjects, DoEntity, DoEntityWithContributions, ObjectOrModel, scout, typeName} from '../../src/index';

describe('dataObjects', () => {

  class DoContrib implements DoEntity {
    _type = 'DoContrib';
    prop: string;
  }

  class AnotherDoContrib implements DoEntity {
    _type = 'AnotherDoContrib';
    prop: string;
  }

  @typeName('scout.BaseDoEntityFixture')
  class BaseDoEntityFixtureDo extends BaseDoEntity {
    prop: string;
  }

  @typeName('scout.BaseDoEntityContrib')
  class BaseDoEntityContribDo extends BaseDoEntity {
    contribProp: string;
  }

  @typeName('scout.AnotherBaseDoEntityContrib')
  class AnotherBaseDoEntityContribDo extends BaseDoEntity {
    contribProp2: string;
  }

  describe('values', () => {
    it('can handle simpel inputs', () => {
      expect(dataObjects.values(null)).toEqual([]);
      expect(dataObjects.values(undefined)).toEqual([]);
    });

    it('ignores internal properties', () => {
      const dataObject = scout.create(CodeDo, {
        _typeVersion: '12',
        _contributions: [scout.create(CodeDo, {iconId: 'asdf'})],
        enabled: true
      });
      expect(dataObjects.values(dataObject)).toEqual([undefined, // id
        undefined, // objectType
        undefined, // modelClass
        undefined, // active
        true, // enabled
        undefined, // iconId
        undefined, // tooltipText
        undefined, // backgroundColor
        undefined, // foregroundColor
        undefined, // font
        undefined, // cssClass
        undefined, // extKey
        undefined, // value
        undefined, // partitionId
        undefined, // sortCode
        undefined, // fieldName
        undefined, // texts
        undefined]); // children
    });
  });

  describe('keys', () => {
    it('can handle simpel inputs', () => {
      expect(dataObjects.keys(null)).toEqual([]);
      expect(dataObjects.keys(undefined)).toEqual([]);
    });

    it('ignores internal properties', () => {
      const dataObject = scout.create(CodeDo, {
        _typeVersion: '12',
        _contributions: [scout.create(CodeDo, {iconId: 'asdf'})],
        enabled: true
      });
      expect(dataObjects.keys(dataObject)).toEqual(['id', 'objectType', 'modelClass', 'active', 'enabled', 'iconId', 'tooltipText', 'backgroundColor', 'foregroundColor',
        'font', 'cssClass', 'extKey', 'value', 'partitionId', 'sortCode', 'fieldName', 'texts', 'children']);
    });
  });

  describe('entries', () => {
    it('can handle simpel inputs', () => {
      expect(dataObjects.entries(null)).toEqual([]);
      expect(dataObjects.entries(undefined)).toEqual([]);
    });

    it('skips internal properties', () => {
      const dataObject = scout.create(CodeDo, {
        _typeVersion: '12',
        _contributions: [scout.create(CodeDo, {iconId: 'asdf'})],
        enabled: true
      });
      expect(dataObjects.entries(dataObject)).toEqual([['id', undefined],
        ['objectType', undefined],
        ['modelClass', undefined],
        ['active', undefined],
        ['enabled', true],
        ['iconId', undefined],
        ['tooltipText', undefined],
        ['backgroundColor', undefined],
        ['foregroundColor', undefined],
        ['font', undefined],
        ['cssClass', undefined],
        ['extKey', undefined],
        ['value', undefined],
        ['partitionId', undefined],
        ['sortCode', undefined],
        ['fieldName', undefined],
        ['texts', undefined],
        ['children', undefined]]);
    });
  });

  describe('addContribution', () => {
    it('adds a contribution to the DO', () => {
      const doEntity: DoEntityWithContributions = {};
      expect(doEntity._contributions).toBeUndefined();

      const contrib = new DoContrib();
      dataObjects.addContribution(contrib, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib);

      dataObjects.addContribution(contrib, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib);

      const contrib2 = new AnotherDoContrib();
      dataObjects.addContribution(contrib2, doEntity);
      expect(doEntity._contributions).toHaveSize(2);
      expect(doEntity._contributions[0]).toBe(contrib);
      expect(doEntity._contributions[1]).toBe(contrib2);

      dataObjects.addContribution(contrib2, null);
      expect(doEntity._contributions).toHaveSize(2);
      expect(() => dataObjects.addContribution(null, doEntity)).toThrow();
    });

    it('replaces an existing contribution with the same class', () => {
      const doEntity: DoEntityWithContributions = {};
      const contrib = new DoContrib();
      dataObjects.addContribution(contrib, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib);

      const contrib2 = new DoContrib();
      dataObjects.addContribution(contrib2, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib2);
    });

    it('uses _type if contribution is a pojo', () => {
      const doEntity: DoEntityWithContributions = {};
      const contrib: DoEntity = {
        _type: 'PojoContrib'
      };
      dataObjects.addContribution(contrib, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib);

      dataObjects.addContribution(contrib, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib);

      // Replaces first
      const contrib2: DoEntity = {
        _type: 'PojoContrib'
      };
      dataObjects.addContribution(contrib2, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib2);

      const contrib3: DoEntity = {
        _type: 'PojoContrib2'
      };
      dataObjects.addContribution(contrib3, doEntity);
      expect(doEntity._contributions).toHaveSize(2);
      expect(doEntity._contributions[0]).toBe(contrib2);
      expect(doEntity._contributions[1]).toBe(contrib3);
    });
  });

  describe('getContribution', () => {
    it('returns the contribution for the given class', () => {
      const doEntity: DoEntityWithContributions = {};
      const contrib = new DoContrib();
      dataObjects.addContribution(contrib, doEntity);

      expect(dataObjects.getContribution(DoContrib, doEntity)).toBe(contrib);
      expect(dataObjects.getContribution(AnotherDoContrib, doEntity)).toBeUndefined();
      expect(dataObjects.getContribution(AnotherDoContrib, null)).toBeNull();
      expect(() => dataObjects.getContribution(null, doEntity)).toThrow();
    });

    it('returns the contribution for the given type', () => {
      const doEntity: DoEntityWithContributions = {};
      const contrib = new DoContrib();
      dataObjects.addContribution(contrib, doEntity);

      expect(dataObjects.getContribution(contrib._type, doEntity)).toBe(contrib);
      expect(dataObjects.getContribution('AnotherDoContrib', doEntity)).toBeUndefined();

      const contrib2: DoEntity = {
        _type: 'PojoContrib2'
      };
      dataObjects.addContribution(contrib2, doEntity);
      expect(dataObjects.getContribution(contrib2._type, doEntity)).toBe(contrib2);
    });
  });

  describe('getContributions', () => {
    it('returns all contributions', () => {
      let doEntity: DoEntityWithContributions = {};

      expect(dataObjects.getContributions(doEntity)).toEqual([]);

      let contrib = new DoContrib();
      let contrib2: DoEntity = {
        _type: 'PojoContrib2'
      };
      dataObjects.addContribution(contrib, doEntity);
      dataObjects.addContribution(contrib2, doEntity);

      expect(dataObjects.getContributions(doEntity)).toEqual([contrib, contrib2]);
      expect(dataObjects.getContributions(null)).toEqual([]);
    });
  });

  describe('removeContribution', () => {
    it('removes the contribution for the given class', () => {
      const doEntity: DoEntityWithContributions = {};
      const contrib = new DoContrib();
      const contrib2 = new AnotherDoContrib();
      dataObjects.addContribution(contrib, doEntity);
      dataObjects.addContribution(contrib2, doEntity);
      expect(doEntity._contributions).toHaveSize(2);
      expect(doEntity._contributions[0]).toBe(contrib);
      expect(doEntity._contributions[1]).toBe(contrib2);

      dataObjects.removeContribution(DoContrib, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib2);

      dataObjects.removeContribution(AnotherDoContrib, doEntity);
      expect(doEntity._contributions).toBeUndefined();

      dataObjects.removeContribution(AnotherDoContrib, null);
      expect(doEntity._contributions).toBeUndefined();
      expect(() => dataObjects.removeContribution(null, doEntity)).toThrow();
    });

    it('removes the contribution for the given type', () => {
      const doEntity: DoEntityWithContributions = {};
      const contrib: DoEntity = {
        _type: 'PojoContrib'
      };
      const contrib2: DoEntity = {
        _type: 'PojoContrib2'
      };
      dataObjects.addContribution(contrib, doEntity);
      dataObjects.addContribution(contrib2, doEntity);
      expect(doEntity._contributions).toHaveSize(2);
      expect(doEntity._contributions[0]).toBe(contrib);
      expect(doEntity._contributions[1]).toBe(contrib2);

      dataObjects.removeContribution(contrib._type, doEntity);
      expect(doEntity._contributions).toHaveSize(1);
      expect(doEntity._contributions[0]).toBe(contrib2);

      dataObjects.removeContribution(contrib2._type, doEntity);
      expect(doEntity._contributions).toBeUndefined();
    });
  });

  describe('contribution', () => {
    it('adds a new one or returns the existing contribution', () => {
      const doEntity = scout.create(BaseDoEntityFixtureDo);
      expect(doEntity.getContributions()).toHaveSize(0);

      const contrib = dataObjects.contribution(BaseDoEntityContribDo, doEntity);
      expect(contrib).toBeInstanceOf(BaseDoEntityContribDo);
      expect(doEntity.getContributions()).toEqual([contrib]);

      const contrib2 = dataObjects.contribution(BaseDoEntityContribDo, doEntity);
      expect(contrib).toBe(contrib2);
      expect(doEntity.getContributions()).toEqual([contrib]);

      const anotherContrib = dataObjects.contribution(AnotherBaseDoEntityContribDo, doEntity, {contribProp2: 'hi'});
      expect(anotherContrib).toBeInstanceOf(AnotherBaseDoEntityContribDo);
      expect(anotherContrib.contribProp2).toBe('hi');
      expect(doEntity.getContributions()).toEqual([contrib, anotherContrib]);

      const anotherContrib2 = dataObjects.contribution(AnotherBaseDoEntityContribDo, doEntity, {contribProp2: 'hello'});
      expect(anotherContrib).toBe(anotherContrib2);
      expect(anotherContrib.contribProp2).toBe('hi');
      expect(doEntity.getContributions()).toEqual([contrib, anotherContrib]);
    });
  });

  describe('stringify', () => {
    it('booleans', () => {
      expect(dataObjects.stringify(true)).toBe('true');
      expect(dataObjects.stringify(false)).toBe('false');
    });
    it('numbers', () => {
      expect(dataObjects.stringify(-1)).toBe('-1');
      expect(dataObjects.stringify(0)).toBe('0');
      expect(dataObjects.stringify(NaN)).toBe('null');
      expect(dataObjects.stringify(Infinity)).toBe('null');
    });
    it('strings', () => {
      expect(dataObjects.stringify('truthy')).toBe('"truthy"');
      expect(dataObjects.stringify('')).toBe('""');
    });
    it('null and undefined', () => {
      expect(dataObjects.stringify(null)).toBe('null');
      expect(dataObjects.stringify(undefined)).toBeUndefined();
    });
  });

  describe('serialize', () => {
    it('booleans', () => {
      expect(dataObjects.serialize(true)).toBe(true);
      expect(dataObjects.serialize(false)).toBe(false);
    });
    it('numbers', () => {
      expect(dataObjects.serialize(-1)).toBe(-1);
      expect(dataObjects.serialize(0)).toBe(0);
      let serializedNan = dataObjects.serialize(NaN);
      // self-comparison to assert NaN as NaN === NaN is always false
      // eslint-disable-next-line no-self-compare
      expect(serializedNan !== undefined && serializedNan !== serializedNan && isNaN(serializedNan)).toBeTrue();
      expect(dataObjects.serialize(Infinity)).toBe(Infinity);
    });
    it('strings', () => {
      expect(dataObjects.serialize('truthy')).toBe('truthy');
      expect(dataObjects.serialize('')).toBe('');
    });
    it('null and undefined', () => {
      expect(dataObjects.serialize(null)).toBeNull();
      expect(dataObjects.serialize(undefined)).toBeUndefined();
    });
  });

  describe('parse', () => {
    it('strings', () => {
      const parsedObject = dataObjects.parse('{' +
        '  "value": 13' +
        '}') as any;
      expect(parsedObject).toBeInstanceOf(BaseDoEntity);
      expect(parsedObject.value).toBe(13);
      expect(dataObjects.parse('')).toBeNull();
    });
    it('null and undefined', () => {
      expect(dataObjects.parse(null)).toBeNull();
      expect(dataObjects.parse(undefined)).toBeUndefined();
    });
  });

  describe('deserialize', () => {
    it('strings', () => {
      let deserializedObject = dataObjects.deserialize({
        value: 13
      }) as any;
      expect(deserializedObject).toBeInstanceOf(BaseDoEntity);
      expect(deserializedObject.value).toBe(13);
      expect(dataObjects.deserialize('')).toBeNull();
    });
    it('null and undefined', () => {
      expect(dataObjects.deserialize(null)).toBeNull();
      expect(dataObjects.deserialize(undefined)).toBeUndefined();
    });
  });

  describe('ensure', () => {
    @typeName('scout.BaseDoEntityFixtureSub')
    class BaseDoEntityFixtureSubDo extends BaseDoEntityFixtureDo {
      subProp: string;
    }

    @typeName('scout.BaseDoEntityFixtureNested')
    class BaseDoEntityFixtureNestedDo extends BaseDoEntity {
      nested: BaseDoEntityContribDo;
    }

    class UntypedDo extends BaseDoEntity {
      prop: string;
    }

    const registeredDoClasses = [BaseDoEntityFixtureDo, BaseDoEntityFixtureSubDo, BaseDoEntityFixtureNestedDo, BaseDoEntityContribDo];

    beforeAll(() => {
      registeredDoClasses.forEach(doClass => DataObjectInventory.get().add(doClass));
    });

    afterAll(() => {
      registeredDoClasses.forEach(doClass => DataObjectInventory.get().remove(doClass));
    });

    function createGenericDo(model: Record<string, any>): BaseDoEntity {
      return Object.assign(new BaseDoEntity(), model);
    }

    it('returns the input if it is an instance of the DO class', () => {
      const dataObject = scout.create(BaseDoEntityFixtureDo, {prop: 'a'});
      expect(dataObjects.ensure(dataObject, BaseDoEntityFixtureDo)).toBe(dataObject);
    });

    it('returns the input if it is an instance of a subclass of the DO class', () => {
      const dataObject = scout.create(BaseDoEntityFixtureSubDo, {prop: 'a', subProp: 'b'});
      expect(dataObjects.ensure(dataObject, BaseDoEntityFixtureDo)).toBe(dataObject);
    });

    it('returns any DO input if no DO class is given', () => {
      const dataObject = scout.create(BaseDoEntityContribDo, {contribProp: 'a'});
      expect(dataObjects.ensure(dataObject)).toBe(dataObject);

      const genericDataObject = createGenericDo({prop: 'a'});
      expect(dataObjects.ensure(genericDataObject)).toBe(genericDataObject);
    });

    it('creates a new DO from a model', () => {
      const dataObject = dataObjects.ensure({prop: 'a'}, BaseDoEntityFixtureDo);
      expect(dataObject).toBeInstanceOf(BaseDoEntityFixtureDo);
      expect(dataObject.prop).toBe('a');
      expect(dataObject._type).toBe('scout.BaseDoEntityFixture');
    });

    it('creates a new DO of the subclass given by the _type of the model', () => {
      const dataObject = dataObjects.ensure({_type: 'scout.BaseDoEntityFixtureSub', prop: 'a', subProp: 'b'} as ObjectOrModel<BaseDoEntityFixtureDo>, BaseDoEntityFixtureDo);
      expect(dataObject).toBeInstanceOf(BaseDoEntityFixtureSubDo);
      expect(dataObject.prop).toBe('a');
      expect((dataObject as BaseDoEntityFixtureSubDo).subProp).toBe('b');
      expect(dataObject._type).toBe('scout.BaseDoEntityFixtureSub');
    });

    it('creates a new DO from a model if no DO class is given', () => {
      const typedDataObject = dataObjects.ensure({_type: 'scout.BaseDoEntityFixture', prop: 'a'});
      expect(typedDataObject).toBeInstanceOf(BaseDoEntityFixtureDo);
      expect(typedDataObject['prop']).toBe('a');

      const untypedDataObject = dataObjects.ensure({prop: 'a'});
      expect(untypedDataObject.constructor).toBe(BaseDoEntity);
      expect(untypedDataObject['prop']).toBe('a');
    });

    it('returns null if the input is null or undefined', () => {
      expect(dataObjects.ensure(null, BaseDoEntityFixtureDo)).toBeNull();
      expect(dataObjects.ensure(undefined, BaseDoEntityFixtureDo)).toBeNull();
      expect(dataObjects.ensure(null)).toBeNull();
      expect(dataObjects.ensure(undefined)).toBeNull();
    });

    it('converts a generic BaseDoEntity whose _type matches the DO class', () => {
      const genericDataObject = createGenericDo({_type: 'scout.BaseDoEntityFixture', prop: 'a'});
      const dataObject = dataObjects.ensure(genericDataObject as BaseDoEntityFixtureDo, BaseDoEntityFixtureDo);
      expect(dataObject).toBeInstanceOf(BaseDoEntityFixtureDo);
      expect(dataObject.prop).toBe('a');
      expect(dataObject._type).toBe('scout.BaseDoEntityFixture');

      const genericSubDataObject = createGenericDo({_type: 'scout.BaseDoEntityFixtureSub', subProp: 'b'});
      const subDataObject = dataObjects.ensure(genericSubDataObject as BaseDoEntityFixtureDo, BaseDoEntityFixtureDo);
      expect(subDataObject).toBeInstanceOf(BaseDoEntityFixtureSubDo);
      expect((subDataObject as BaseDoEntityFixtureSubDo).subProp).toBe('b');
    });

    it('converts a generic BaseDoEntity without _type to the DO class', () => {
      const dataObject = dataObjects.ensure(createGenericDo({prop: 'a'}) as BaseDoEntityFixtureDo, BaseDoEntityFixtureDo);
      expect(dataObject).toBeInstanceOf(BaseDoEntityFixtureDo);
      expect(dataObject.prop).toBe('a');
      expect(dataObject._type).toBe('scout.BaseDoEntityFixture');
    });

    it('does not copy nested DOs', () => {
      const nested = scout.create(BaseDoEntityContribDo, {contribProp: 'a'});
      expect(dataObjects.ensure({nested}, BaseDoEntityFixtureNestedDo).nested).toBe(nested);

      const genericDataObject = createGenericDo({_type: 'scout.BaseDoEntityFixtureNested', nested});
      expect(dataObjects.ensure(genericDataObject as BaseDoEntityFixtureNestedDo, BaseDoEntityFixtureNestedDo).nested).toBe(nested);
    });

    it('throws if the _type of the model does not match the DO class', () => {
      expect(() => dataObjects.ensure({_type: 'scout.BaseDoEntityContrib'} as ObjectOrModel<BaseDoEntityFixtureDo>, BaseDoEntityFixtureDo)).toThrowError(/Incompatible types/);
    });

    it('throws if the input is an instance of another DO class', () => {
      const otherDataObject = scout.create(BaseDoEntityContribDo, {contribProp: 'a'});
      expect(() => dataObjects.ensure(otherDataObject as any, BaseDoEntityFixtureDo)).toThrowError(/Incompatible types/);

      const genericDataObject = createGenericDo({_type: 'scout.BaseDoEntityContrib'});
      expect(() => dataObjects.ensure(genericDataObject as any, BaseDoEntityFixtureDo)).toThrowError(/Incompatible types/);
    });

    it('throws if the input is an instance of another DO class without _type', () => {
      const untypedDataObject = scout.create(UntypedDo, {prop: 'a'});
      expect(untypedDataObject._type).toBeUndefined();
      expect(() => dataObjects.ensure(untypedDataObject as any, BaseDoEntityFixtureDo))
        .toThrowError('Incompatible types: actual type \'UntypedDo\' is not assignable to declared type \'BaseDoEntityFixtureDo\'.');
    });

    it('throws if the input is no model', () => {
      expect(() => dataObjects.ensure('a' as any, BaseDoEntityFixtureDo)).toThrowError('Value cannot be converted to data object \'BaseDoEntityFixtureDo\'.');
      expect(() => dataObjects.ensure('' as any, BaseDoEntityFixtureDo)).toThrowError(/cannot be converted/);
      expect(() => dataObjects.ensure(0 as any, BaseDoEntityFixtureDo)).toThrowError(/cannot be converted/);
      expect(() => dataObjects.ensure(false as any, BaseDoEntityFixtureDo)).toThrowError(/cannot be converted/);
      expect(() => dataObjects.ensure(1 as any, BaseDoEntityFixtureDo)).toThrowError(/cannot be converted/);
      expect(() => dataObjects.ensure([{prop: 'a'}] as any, BaseDoEntityFixtureDo)).toThrowError(/cannot be converted/);
      expect(() => dataObjects.ensure('a' as any)).toThrowError(/cannot be converted/);
    });

    it('infers the DO class as return type', () => {
      const model: ObjectOrModel<BaseDoEntityFixtureDo> = {prop: 'a'};
      const dataObject = dataObjects.ensure(model, BaseDoEntityFixtureDo);
      expect(dataObject.prop).toBe('a');
    });
  });
});
