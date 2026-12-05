/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {arrays, BaseDoEntity, DataObjectInventory, dataObjects, dates, ObjectFactory, scout, typeName} from '../../src/index';
import {Fixture01Do, Fixture02Do, Fixture03Do, FixtureDoIfc} from './DataObjectDeserializerSpec';

describe('DataObjectSerializer', () => {

  beforeAll(() => {
    ObjectFactory.get().registerNamespace('scout', {
      Fixture01Do, Fixture02Do, Fixture03Do, Fixture04Do, Fixture05Do, Fixture06Do, SerializerReplacedFixtureDo, SerializerReplacementFixtureDo, SerializerNestedFixtureDo
    }, {allowedReplacements: ['Fixture01Do', 'Fixture02Do', 'Fixture03Do', 'Fixture04Do', 'Fixture05Do', 'Fixture06Do', 'SerializerReplacedFixtureDo', 'SerializerReplacementFixtureDo', 'SerializerNestedFixtureDo']});

    // remove Fixture04Do and Fixture05Do
    const doInventory = DataObjectInventory.get();
    doInventory.remove(Fixture04Do);
    doInventory.remove(Fixture05Do);
  });

  afterAll(() => {
    // add Fixture04Do and Fixture05Do again
    const doInventory = DataObjectInventory.get();
    doInventory.add(Fixture04Do);
    doInventory.add(Fixture05Do);
  });

  it('can serialize arrays', () => {
    const serialized = dataObjects.serialize([_createFixture03Do('2024-07-30 07:51:39.708'), _createFixture03Do('2024-07-30 08:51:39.708')]);
    expect(Array.isArray(serialized)).toBeTrue();
    expect(serialized.length).toBe(2);
    expect(serialized[0]).toEqual({
      _type: 'scout.Fixture03',
      nestedNestedDate: '2024-07-30 07:51:39.708'
    });
    expect(serialized[1]).toEqual({
      _type: 'scout.Fixture03',
      nestedNestedDate: '2024-07-30 08:51:39.708'
    });
  });

  it('it excludes undefined properties', () => {
    const fixture = scout.create(Fixture04Do);
    expect(fixture.propObj).toBeUndefined();

    let serialized = dataObjects.serialize(fixture);
    expect(serialized.hasOwnProperty('propObj')).toBeFalse();
  });

  it('can serialize objects without prototype', () => {
    let o1 = Object.create(null); // e.g. used by objects.createMap
    expect(dataObjects.serialize(o1)).toEqual({});
  });

  it('does not ask the serializers for primitive values', () => {
    const serializer = {
      canSerialize: jasmine.createSpy('canSerialize').and.returnValue(false),
      serialize: () => null,
      canDeserialize: () => false,
      deserialize: () => null
    };
    dataObjects.serializers.unshift(serializer);
    try {
      expect(dataObjects.serialize({a: 'a', b: 1, c: true, d: null, e: undefined})).toEqual({a: 'a', b: 1, c: true, d: null});
      expect(serializer.canSerialize).toHaveBeenCalledTimes(1); // the object only
    } finally {
      arrays.remove(dataObjects.serializers, serializer);
    }
  });

  it('fails on cycles', () => {
    const obj1 = {c: null, objectType: 'obj1'};
    const obj2 = {a: [obj1], objectType: 'obj2'};
    const obj3 = {b: new Set([obj2]), objectType: 'obj3'};
    obj1.c = obj3;
    expect(() => dataObjects.serialize(obj3)).toThrowMatching((e: Error) => e.message.includes('[b,a,c]'));

    const s = new Set();
    s.add(s);
    expect(() => dataObjects.serialize({s})).toThrowMatching((e: Error) => e.message.includes('[s]'));

    // does not fail if the same object exists multiple times
    const existsMultipleTimes = {id: 123};
    let data = {a: existsMultipleTimes, b: existsMultipleTimes};
    expect(dataObjects.stringify(data)).toBe('{"a":{"id":123},"b":{"id":123}}');
  });

  it('can serialize based on instance type', () => {
    const fixture01 = _createFixture01Do([
      _createFixture02Do('2024-07-05 13:51:39.708', _createFixture03Do('2024-07-05 12:51:39.708'), _createFixture03Do('2024-07-05 11:51:39.708')),
      _createFixture02Do('2024-07-05 10:51:39.708', _createFixture03Do('2024-07-05 09:51:39.708'), _createFixture03Do('2024-07-05 08:51:39.708'))
    ], _createFixture03Do('2024-07-05 07:51:39.708'));

    const json = dataObjects.stringify(fixture01);
    const expected = JSON.stringify(JSON.parse(`{
        "_type": "scout.Fixture01",
        "propBool": true,
        "propNum": 1234.5678,
        "propStr": "testString",
        "propNull": null,
        "propDate": "2024-07-05 13:51:39.708",
        "propArr": [
          {
            "_type": "scout.Fixture02",
            "nestedDate": "2024-07-05 13:51:39.708",
            "nestedObj": {
              "_type": "scout.Fixture03",
              "nestedNestedDate": "2024-07-05 12:51:39.708"
            },
            "nestedIfc": {
              "_type": "scout.Fixture03",
              "nestedNestedDate": "2024-07-05 11:51:39.708"
            }
          },
          {
            "_type": "scout.Fixture02",
            "nestedDate": "2024-07-05 10:51:39.708",
            "nestedObj": {
              "_type": "scout.Fixture03",
              "nestedNestedDate": "2024-07-05 09:51:39.708"
            },
            "nestedIfc": {
              "_type": "scout.Fixture03",
              "nestedNestedDate": "2024-07-05 08:51:39.708"
            }
          }
        ],
        "propArr2": [[[["2024-07-02 13:51:39.708", "2024-07-02 12:51:39.708"]],[["2024-07-02 11:51:39.708", "2024-07-02 10:51:39.708"]]]],
        "propObj": {
          "_type": "scout.Fixture03",
          "nestedNestedDate": "2024-07-05 07:51:39.708"
        }
      }
    `));
    expect(json).toBe(expected);
  });

  it('keeps existing _type', () => {
    const expected = JSON.stringify(JSON.parse(`{
      "_type":"scout.Fixture01",
      "propObj": {
        "_type":"scout.Fixture03"
      }
    }
    `));

    const json = dataObjects.stringify({
      _type: 'scout.Fixture01',
      propObj: {}
    });
    expect(json).toBe(expected);
  });

  it('can serialize based on existing objectType', () => {
    const expected = JSON.stringify(JSON.parse(`{
      "propObj": {
        "_type":"scout.Fixture03"
      },
      "_type":"scout.Fixture01"
    }
    `));

    const json = dataObjects.stringify({
      objectType: 'scout.Fixture01Do', // with namespace
      propObj: {}
    });
    expect(json).toBe(expected);

    const json2 = dataObjects.stringify({
      objectType: 'Fixture01Do', // without namespace
      propObj: {}
    });
    expect(json2).toBe(expected);
  });

  it('can serialize if parts missing in DataObjectInventory', () => {
    const expected = JSON.stringify(JSON.parse(`{
      "propObj": {
        "propObj2": {
          "propDate": "2024-07-01 11:51:39.708",
          "_type": "scout.Fixture06"
        }
      }
    }
    `));
    const json = dataObjects.stringify({
      objectType: 'Fixture04Do',
      propObj: {
        propObj2: {
          propDate: dates.parseJsonDate('2024-07-01 11:51:39.708')
        }
      }
    });
    expect(json).toBe(expected);
  });

  it('can serialize properties from abstract DOs', () => {
    const expected = JSON.stringify(JSON.parse(`{
      "_type": "scout.Fixture06",
      "abstractPropDate": "2013-05-25 22:30:00.000",
      "propDate": "2013-05-25 22:30:00.000"
    }
    `));
    const json = dataObjects.stringify(scout.create(Fixture06Do, {
      propDate: dates.parseJsonDate('2013-05-25 22:30:00.000'),
      abstractPropDate: dates.parseJsonDate('2013-05-25 22:30:00.000')
    }));
    expect(json).toBe(expected);
  });

  describe('retainTypeVersion', () => {

    function createFixture02Do(): Fixture02Do {
      return dataObjects.deserialize({
        _type: 'scout.Fixture02',
        _typeVersion: 'scout-1.0.0',
        nestedDate: '2024-07-30 07:51:39.708',
        nestedObj: {
          _type: 'scout.Fixture03',
          _typeVersion: 'scout-2.0.0',
          nestedNestedDate: '2024-07-30 08:51:39.708'
        }
      }, Fixture02Do);
    }

    function createFixture03Do(): Fixture03Do {
      return dataObjects.deserialize({
        _type: 'scout.Fixture03',
        _typeVersion: 'scout-2.0.0',
        nestedNestedDate: '2024-07-30 08:51:39.708'
      }, Fixture03Do);
    }

    it('retains _typeVersion by default', () => {
      const fixture = createFixture02Do();
      expect(fixture._typeVersion).toBe('scout-1.0.0');
      expect(fixture.nestedObj._typeVersion).toBe('scout-2.0.0');

      const serialized = dataObjects.serialize(fixture);
      expect(serialized._typeVersion).toBe('scout-1.0.0');
      expect(serialized.nestedObj._typeVersion).toBe('scout-2.0.0');

      const serializedExplicit = dataObjects.serialize(fixture, {retainTypeVersion: true});
      expect(serializedExplicit).toEqual(serialized);
    });

    it('skips _typeVersion if retainTypeVersion is false', () => {
      const serialized = dataObjects.serialize(createFixture02Do(), {retainTypeVersion: false});
      expect(serialized).toEqual({
        _type: 'scout.Fixture02',
        nestedDate: '2024-07-30 07:51:39.708',
        nestedObj: {
          _type: 'scout.Fixture03',
          nestedNestedDate: '2024-07-30 08:51:39.708'
        }
      });
    });

    it('skips _typeVersion in arrays, maps and sets', () => {
      const expected = {
        _type: 'scout.Fixture03',
        nestedNestedDate: '2024-07-30 08:51:39.708'
      };

      const serializedArray = dataObjects.serialize([createFixture03Do()], {retainTypeVersion: false});
      expect(serializedArray).toEqual([expected]);

      const serializedMap = dataObjects.serialize(new Map([['key', createFixture03Do()]]), {retainTypeVersion: false});
      expect(serializedMap).toEqual({key: expected});

      const serializedSet = dataObjects.serialize(new Set([createFixture03Do()]), {retainTypeVersion: false});
      expect(serializedSet).toEqual([expected]);
    });

    it('accepts a predicate', () => {
      const serialized = dataObjects.serialize(createFixture02Do(), {retainTypeVersion: dataObject => dataObject instanceof Fixture03Do});
      expect(serialized._typeVersion).toBeUndefined();
      expect(serialized.hasOwnProperty('_typeVersion')).toBeFalse();
      expect(serialized.nestedObj._typeVersion).toBe('scout-2.0.0');
    });

    it('is supported by stringify', () => {
      const json = dataObjects.stringify(createFixture03Do(), {retainTypeVersion: false});
      expect(json).toBe('{"_type":"scout.Fixture03","nestedNestedDate":"2024-07-30 08:51:39.708"}');
    });

    it('does not modify the data object', () => {
      const fixture = createFixture02Do();
      dataObjects.serialize(fixture, {retainTypeVersion: false});
      expect(fixture._typeVersion).toBe('scout-1.0.0');
      expect(fixture.nestedObj._typeVersion).toBe('scout-2.0.0');
    });
  });

  function _createFixture01Do(arr: Fixture02Do[], obj: Fixture03Do): Fixture01Do {
    const model = {
      propBool: true,
      propNum: 1234.5678,
      propStr: 'testString',
      propDate: dates.parseJsonDate('2024-07-05 13:51:39.708'),
      propNull: null,
      propArr: arr,
      propArr2: [[[[dates.parseJsonDate('2024-07-02 13:51:39.708'), dates.parseJsonDate('2024-07-02 12:51:39.708')]],
        [[dates.parseJsonDate('2024-07-02 11:51:39.708'), dates.parseJsonDate('2024-07-02 10:51:39.708')]]]],
      propObj: obj
    };
    return scout.create(Fixture01Do, model);
  }

  it('uses the attribute data types of a subclass instance, e.g. a replacement created by an object factory', () => {
    const replacement = new SerializerReplacementFixtureDo();
    replacement.nested = {value: 'a'} as SerializerNestedFixtureDo; // pojo because it must not have an _type here!
    expect(dataObjects.serialize(replacement)).toEqual({
      _type: 'scout.SerializerReplacedFixture',
      nested: {_type: 'scout.SerializerNestedFixture', value: 'a'}
    });
  });

  function _createFixture02Do(date: string, obj: Fixture03Do, ifc: FixtureDoIfc): Fixture02Do {
    return scout.create(Fixture02Do, {
      nestedDate: dates.parseJsonDate(date),
      nestedObj: obj,
      nestedIfc: ifc
    });
  }

  function _createFixture03Do(date: string): Fixture03Do {
    return scout.create(Fixture03Do, {nestedNestedDate: dates.parseJsonDate(date)});
  }
});

@typeName('scout.SerializerReplacedFixture')
export class SerializerReplacedFixtureDo extends BaseDoEntity {
}

export class SerializerReplacementFixtureDo extends SerializerReplacedFixtureDo {
  nested: SerializerNestedFixtureDo;
}

@typeName('scout.SerializerNestedFixture')
export class SerializerNestedFixtureDo extends BaseDoEntity {
  value: string;
}

@typeName('scout.Fixture04')
export class Fixture04Do extends BaseDoEntity {
  propObj: Fixture05Do;
}

@typeName('scout.Fixture05')
export class Fixture05Do extends BaseDoEntity {
  propObj2: Fixture06Do;
}

export abstract class AbstractFixture06Do extends BaseDoEntity {
  abstractPropDate: Date;
}

@typeName('scout.Fixture06')
export class Fixture06Do extends AbstractFixture06Do {
  propDate: Date;
}
