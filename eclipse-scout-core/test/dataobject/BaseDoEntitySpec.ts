/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, dates, ObjectFactory, Point, scout, typeName} from '../../src/index';

describe('BaseDoEntity', () => {
  beforeAll(() => {
    ObjectFactory.get().registerNamespace('scout', {
      BaseDoEntityFixture01Do, BaseDoEntityFixture02Do
    }, {allowedReplacements: ['scout.BaseDoEntityFixture01Do', 'scout.BaseDoEntityFixture02Do']});
  });

  describe('init', () => {
    it('shallow copies model properties', () => {
      const nested = scout.create(BaseDoEntity, {nested: true} as any);

      // model is a Pojo
      const root = scout.create(BaseDoEntity, {_type: 'whatever', root: true, nested} as any);
      expect(root['nested']).toBe(nested);

      // model is a DO
      const copy = scout.create(BaseDoEntityFixture01Do, root);
      expect(copy).toBeInstanceOf(BaseDoEntityFixture01Do);
      expect(copy._type).toBe('whatever'); // model wins over @typeName annotation in case it is more specific
      expect(copy['root']).toBeTrue();
      expect(copy['nested']).toBe(nested); // nested is not deep cloned but instance is copied over (shallow)
    });

    it('ignores an incompatible _type of the model', () => {
      const fromPojo = scout.create(BaseDoEntityFixture01Do, {_type: 'scout.BaseDoEntityFixture02', _typeVersion: 'scout-1.0.0', a: 1} as any);
      expect(fromPojo).toBeInstanceOf(BaseDoEntityFixture01Do);
      expect(fromPojo._type).toBe('scout.BaseDoEntityFixture01');
      expect(fromPojo._typeVersion).toBeUndefined();
      expect(fromPojo['a']).toBe(1);

      const fromDo = scout.create(BaseDoEntityFixture01Do, scout.create(BaseDoEntityFixture02Do, {_typeVersion: 'scout-1.0.0', a: 2} as any));
      expect(fromDo).toBeInstanceOf(BaseDoEntityFixture01Do);
      expect(fromDo._type).toBe('scout.BaseDoEntityFixture01');
      expect(fromDo._typeVersion).toBeUndefined();
      expect(fromDo['a']).toBe(2);
    });

    it('ignores an incompatible objectType of the model', () => {
      const dataObject = scout.create(BaseDoEntityFixture01Do, {_type: 'scout.Unknown', objectType: 'scout.BaseDoEntityFixture02Do', a: 1} as any);
      expect(dataObject).toBeInstanceOf(BaseDoEntityFixture01Do);
      expect(dataObject._type).toBe('scout.BaseDoEntityFixture01');
      expect(dataObject['objectType']).toBeUndefined();
      expect(dataObject['a']).toBe(1);
    });

    it('keeps a compatible _type and _typeVersion of the model', () => {
      const dataObject = scout.create(BaseDoEntityFixture01Do, {_type: 'scout.BaseDoEntityFixture01', _typeVersion: 'scout-1.0.0'} as any);
      expect(dataObject._type).toBe('scout.BaseDoEntityFixture01');
      expect(dataObject._typeVersion).toBe('scout-1.0.0');
    });

    it('does not share the contributions array with a DO model', () => {
      const contribution = scout.create(BaseDoEntityFixture02Do);
      const model = scout.create(BaseDoEntity);
      model.addContribution(contribution);

      const copy = scout.create(BaseDoEntityFixture01Do, model);
      expect(copy._contributions).not.toBe(model._contributions);
      expect(copy._contributions).toEqual([contribution]);
      expect(copy._contributions[0]).toBe(contribution);

      copy.addContribution(scout.create(BaseDoEntity, {_type: 'scout.OtherContribution'} as any));
      expect(copy._contributions.length).toBe(2);
      expect(model._contributions).toEqual([contribution]);
    });
  });

  describe('equals', () => {

    /**
     * Helper to create a DO. It is necessary to ensure the undefined properties are written to the object
     * because BaseDoEntity uses $.extend in init which skips these properties (therefore scout.create cannot be used).
     */
    function createDo(properties: object): BaseDoEntity {
      const dataObject = scout.create(BaseDoEntity);
      Object.entries(properties).forEach(([key, value]) => {
        dataObject[key] = value;
      });
      return dataObject;
    }

    function expectDoEquals(a: object, b: object, equals: boolean) {
      expect(createDo(a).equals(createDo(b))).toBe(equals);
    }

    it('handles types correctly', () => {
      const dataObject = scout.create(BaseDoEntity);
      expect(dataObject.equals(null)).toBeFalse();
      expect(dataObject.equals(undefined)).toBeFalse();
      expect(dataObject.equals('asdf')).toBeFalse();
      expect(dataObject.equals({})).toBeFalse();
      expect(dataObject.equals(new Date())).toBeFalse();
      expect(dataObject.equals(dataObject)).toBeTrue();
      expect(dataObject.equals(dataObject.clone())).toBeTrue();
    });

    it('ignores _typeVersion if only on one DO', () => {
      expectDoEquals({a: 1, _typeVersion: '123', b: false}, {a: 1, _typeVersion: '123', b: false}, true);

      expectDoEquals({a: 1, _typeVersion: '123', b: false}, {a: 1, _typeVersion: null, b: false}, true);
      expectDoEquals({a: 1, _typeVersion: null, b: false}, {a: 1, _typeVersion: null, b: false}, true);
      expectDoEquals({a: 1, _typeVersion: null, b: false}, {a: 1, _typeVersion: '123', b: false}, true);
      expectDoEquals({a: 1, _typeVersion: '123', b: false}, {a: 1, b: false}, true);
      expectDoEquals({a: 1, b: false}, {a: 1, _typeVersion: '123', b: false}, true);

      expectDoEquals({a: 1, _typeVersion: '123', b: false}, {b: false, a: 1, _typeVersion: undefined}, true);
      expectDoEquals({a: 1, _typeVersion: undefined, b: false}, {a: 1, _typeVersion: undefined, b: false}, true);
      expectDoEquals({a: 1, _typeVersion: undefined, b: false}, {a: 1, _typeVersion: '123', b: false}, true);
      expectDoEquals({a: 1, _typeVersion: '123', b: false}, {a: 1, b: false}, true);
      expectDoEquals({a: 1, b: false}, {a: 1, _typeVersion: '123', b: false}, true);

      expectDoEquals({a: 1, _typeVersion: '123', b: false}, {a: 1, _typeVersion: '1234', b: false}, false);
    });

    it('works recursively', () => {
      const firstDoStructure = scout.create(BaseDoEntityFixture01Do, {
        arr: [1, 2, 3],
        propObj: {dateProp: new Date(2026, 10)}
      });
      const secondDoStructure = scout.create(BaseDoEntityFixture01Do, {
        arr: [1, 2, 3],
        propObj: {dateProp: new Date(2026, 11)}
      });
      expect(firstDoStructure.equals(secondDoStructure)).toBeFalse();

      const thirdDoStructure = scout.create(BaseDoEntityFixture01Do, {
        arr: [1, 2, 3],
        propObj: {dateProp: new Date(2026, 10)}
      });
      expect(thirdDoStructure.propObj).not.toBe(firstDoStructure.propObj);
      expect(thirdDoStructure.arr).not.toBe(firstDoStructure.arr);
      expect(firstDoStructure.equals(thirdDoStructure)).toBeTrue();
      expect(thirdDoStructure.equals(firstDoStructure)).toBeTrue();
    });

    it('handles missing properties like undefined properties', () => {
      expectDoEquals({a: 1, b: false, c: 'c'}, {a: 1, b: false, c: 'c'}, true);
      expectDoEquals({a: 1, b: false, c: 'c'}, {a: 1, b: false, c: 'd'}, false);

      const withUndefined = createDo({a: undefined, b: false, c: 'c'});
      const withoutProperty = createDo({b: false, c: 'c'});
      expect(Object.prototype.hasOwnProperty.call(withUndefined, 'a')).toBeTrue();
      expect(Object.prototype.hasOwnProperty.call(withoutProperty, 'a')).toBeFalse();
      expect(withUndefined.equals(withoutProperty)).toBeTrue();
      expect(withoutProperty.equals(withUndefined)).toBeTrue();
    });
  });

  describe('clone', () => {
    it('is deep', () => {
      const fixture = scout.create(BaseDoEntityFixture01Do, {
        propObj: {
          dateProp: dates.parseJsonDate('2025-01-06 11:04:40.708Z')
        }
      });
      const clone = fixture.clone();

      expect(fixture.equals(clone)).toBeTrue();
      expect(clone).not.toBe(fixture);
      expect(clone).toBeInstanceOf(BaseDoEntityFixture01Do);
      expect(clone.propObj).toBeInstanceOf(BaseDoEntityFixture02Do);
      expect(clone.propObj).not.toBe(fixture.propObj);
      expect(clone.propObj.dateProp).toBeInstanceOf(Date);
      expect(clone.propObj.dateProp).toEqual(dates.parseJsonDate('2025-01-06 11:04:40.708Z'));
      // modify clone, expect fixture to be untouched

      clone.propObj.dateProp = dates.parseJsonDate('2025-01-06 14:04:40.708Z');
      expect(fixture.propObj.dateProp).toEqual(dates.parseJsonDate('2025-01-06 11:04:40.708Z'));
      expect(fixture.equals(clone)).toBeFalse();
    });

    it('copies all properties recursively', () => {
      const date = new Date(2026, 11, 5);
      const nested = scout.create(BaseDoEntityFixture02Do, {dateProp: date});
      const fixture = scout.create(BaseDoEntityFixture01Do, {arr: [1, 2]}) as any;
      fixture.map = new Map<any, any>([[date, nested], ['key', [nested]]]);
      fixture.set = new Set([nested]);
      fixture.record = {a: nested, b: undefined};
      fixture.point = new Point(1, 2);
      fixture.objectType = 'scout.BaseDoEntityFixture01Do';

      const clone = fixture.clone();

      expect(clone).toBeInstanceOf(BaseDoEntityFixture01Do);
      expect(Object.keys(clone)).toEqual(Object.keys(fixture));
      expect(clone.objectType).toBe('scout.BaseDoEntityFixture01Do');
      expect(clone.arr).toEqual([1, 2]);
      expect(clone.arr).not.toBe(fixture.arr);

      const [[dateKey, mapNested], [stringKey, mapArray]] = [...clone.map];
      expect(dateKey).toEqual(date);
      expect(dateKey).not.toBe(date);
      expect(mapNested).toBeInstanceOf(BaseDoEntityFixture02Do);
      expect(mapNested).not.toBe(nested);
      expect(mapNested.dateProp).toEqual(date);
      expect(mapNested.dateProp).not.toBe(date);
      expect(stringKey).toBe('key');
      expect(mapArray[0]).toEqual(nested);
      expect(mapArray[0]).not.toBe(nested);

      const [setNested] = [...clone.set];
      expect(setNested).toEqual(nested);
      expect(setNested).not.toBe(nested);

      expect(Object.getPrototypeOf(clone.record)).toBe(Object.prototype);
      expect(clone.record.a).toEqual(nested);
      expect(clone.record.a).not.toBe(nested);
      expect(Object.keys(clone.record)).toEqual(['a', 'b']);

      expect(clone.point).toBeInstanceOf(Point);
      expect(clone.point).not.toBe(fixture.point);
      expect(clone.point.equals(fixture.point)).toBeTrue();
    });

    it('accepts extra model', () => {
      const fixture = scout.create(BaseDoEntityFixture01Do, {
        arr: [1, 2],
        propObj: {
          dateProp: dates.parseJsonDate('2025-01-14 11:04:40.708Z')
        }
      });
      const extra = {
        arr: [3],
        dateProp: dates.parseJsonDate('2028-01-14 12:04:40.708Z'),
        propObj: {
          dateProp: dates.parseJsonDate('2030-01-14 11:04:40.708Z'),
          newProperty: true
        }
      } as any;
      const copy = fixture.clone(extra) as any;
      expect(copy.arr).toEqual([3]); // Arrays won't be merged, this would be confusing and not expected
      expect(copy.propObj.newProperty).toBeTrue();

      fixture.propObj.dateProp.setFullYear(2020);
      expect(copy.propObj.dateProp.getFullYear()).toBe(2030); // change in fixture has no effect to copy

      extra.dateProp.setFullYear(2021);
      expect(copy.dateProp.getFullYear()).toBe(2021); // change in extra has effect to copy as Date is copied by reference
    });

    it('accepts extra data object', () => {
      const fixture = scout.create(BaseDoEntityFixture01Do, {
        propObj: {
          dateProp: dates.parseJsonDate('2025-01-14 11:04:40.708Z')
        }
      });
      const extra = scout.create(BaseDoEntityFixture02Do, {
        dateProp: dates.parseJsonDate('2025-01-14 12:04:40.708Z')
      });
      const copy = fixture.clone(extra) as any;

      fixture.propObj.dateProp.setFullYear(2020);
      expect(copy.propObj.dateProp.getFullYear()).toBe(2025); // change in fixture has no effect to copy

      extra.dateProp.setFullYear(2021);
      expect(copy.dateProp.getFullYear()).toBe(2025); // change in extra has no effect to copy
    });
  });
});

@typeName('scout.BaseDoEntityFixture01')
export class BaseDoEntityFixture01Do extends BaseDoEntity {
  arr: number[];
  propObj: BaseDoEntityFixture02Do;
}

@typeName('scout.BaseDoEntityFixture02')
export class BaseDoEntityFixture02Do extends BaseDoEntity {
  dateProp: Date;
}
