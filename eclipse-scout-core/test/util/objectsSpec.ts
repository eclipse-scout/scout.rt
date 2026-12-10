/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {Action, arrays, BaseDoEntity, CodeDo, dataObjects, dates, FormField, LookupRow, Menu, NullLayout, ObjectFactory, objects, Point, scout, Widget} from '../../src/index';

describe('objects', () => {

  describe('createSingletonProxy', () => {
    let origInitialized: boolean;
    beforeEach(() => {
      origInitialized = ObjectFactory.get().initialized;
    });

    afterEach(() => {
      ObjectFactory.get().initialized = origInitialized;
    });

    class ProxyTestClass {
      prop: string;

      constructor() {
        this.prop = 'test';
      }

      testFunction(): string {
        return this.prop;
      }
    }

    it('creates a singleton proxy', () => {
      expect(ObjectFactory.get().initialized).toBeTrue();
      let proxy = objects.createSingletonProxy(ProxyTestClass);
      expect(proxy.prop).toBe('test');
      expect(proxy.testFunction()).toBe('test');
      expect(proxy['prototype']).toBeUndefined();
      expect(proxy['notExisting']).toBeUndefined();
      expect(proxy['prop']).toBe('test');
    });
    it('throws errors of the object factory is not initialized', () => {
      ObjectFactory.get().initialized = false;
      let proxy = objects.createSingletonProxy(ProxyTestClass);
      expect(proxy['prototype']).toBeUndefined(); // prototype access does not create the lazy instance
      expect(() => {
        proxy.prop;
      }).toThrow();
      expect(() => {
        proxy.testFunction();
      }).toThrow();
    });
  });

  describe('copyProperties', () => {

    it('copies all properties', () => {
      let dest: any = {},
        source = {
          foo: 6,
          bar: 7
        };
      objects.copyProperties(source, dest);
      expect(dest.foo).toBe(6);
      expect(dest.bar).toBe(7);
    });

    it('copies the properties from prototype as well', () => {
      let dest: any = {};
      let TestConstructor = function() {
        this.foo = 6;
      };
      let source = new TestConstructor();
      TestConstructor.prototype.bar = 7;
      source.qux = 8;

      objects.copyProperties(source, dest);
      expect(dest.foo).toBe(6);
      expect(dest.bar).toBe(7);
      expect(dest.qux).toBe(8);
    });

    it('copies only the properties specified by the filter, if there is one', () => {
      let dest: any = {};
      let TestConstructor = function() {
        this.foo = 6;
        this.xyz = 9;
      };
      let source = new TestConstructor();
      TestConstructor.prototype.bar = 7;
      TestConstructor.prototype.abc = 2;
      source.qux = 8;
      source.baz = 3;

      objects.copyProperties(source, dest, ['foo', 'bar', 'qux']);
      expect(dest.foo).toBe(6);
      expect(dest.bar).toBe(7);
      expect(dest.qux).toBe(8);
      expect(dest.xyz).toBe(undefined);
      expect(dest.abc).toBe(undefined);
      expect(dest.baz).toBe(undefined);
    });

  });

  describe('copyOwnProperties', () => {

    it('copies all properties', () => {
      let dest: any = {},
        source = {
          foo: 6,
          bar: 7
        };
      objects.copyOwnProperties(source, dest);
      expect(dest.foo).toBe(6);
      expect(dest.bar).toBe(7);
    });

    it('does not copy the properties from prototype', () => {
      let dest: any = {};
      let TestConstructor = function() {
        this.foo = 6;
      };
      TestConstructor.prototype.bar = 7;
      let source = new TestConstructor();
      source.qux = 8;

      objects.copyOwnProperties(source, dest);
      expect(dest.foo).toBe(6);
      expect(dest.bar).toBe(undefined);
      expect(dest.qux).toBe(8);
    });

    it('copies only the properties specified by the filter, if there is one', () => {
      let dest: any = {},
        source = {
          foo: 6,
          bar: 7,
          another: 8
        };

      objects.copyOwnProperties(source, dest, ['bar', 'another']);
      expect(dest.foo).toBe(undefined);
      expect(dest.bar).toBe(7);
      expect(dest.another).toBe(8);
    });

  });

  describe('countOwnProperties', () => {

    it('counts all own properties', () => {
      let o = {
        first: 1,
        second: 2
      };
      let F = function() {
        this.foo = 66;
        this.bar = 777;
      };
      F['myProp'] = 'hello';
      F.prototype.anotherProp = 'goodbye';
      let x = new F();
      let y = {};
      objects.copyProperties(x, y);
      y['qux'] = 9999;

      expect(objects.countOwnProperties(o)).toBe(2); // first, second
      expect(objects.countOwnProperties(F)).toBe(1); // myProp
      expect(objects.countOwnProperties(x)).toBe(2); // foo, bar (but not myProp or anotherProp)
      expect(objects.countOwnProperties(y)).toBe(4); // foo, bar, anotherProp, qux (because copyProperties also copies properties from prototype)
    });

    it('works for objects created with createMap() function', () => {
      let map = objects.createMap();
      expect(objects.countOwnProperties(map)).toBe(0);
      map = objects.createMap({foo: 1});
      expect(objects.countOwnProperties(map)).toBe(1);
    });

  });

  describe('valueCopy', () => {

    it('copies primitives', () => {
      expect(objects.valueCopy(1)).toBe(1);
      expect(objects.valueCopy(0)).toBe(0);
      expect(objects.valueCopy('')).toBe('');
      expect(objects.valueCopy('aa')).toBe('aa');
      expect(objects.valueCopy(null)).toBeNull();
      expect(objects.valueCopy(undefined)).toBeUndefined();
      expect(objects.valueCopy(true)).toBeTrue();
      expect(objects.valueCopy(false)).toBeFalse();
    });

    it('throws if class cannot be copied', () => {
      expect(() => objects.valueCopy(new NullLayout())).toThrow();
    });

    it('deep copies arrays', () => {
      const orig = [{a: true}, {b: false}];
      const copy = objects.valueCopy(orig);
      expect(copy).not.toBe(orig);
      expect(copy).toEqual(orig);

      copy[0].a = false;
      copy[1].b = true;
      expect(copy[0].a).toBe(false);
      expect(copy[1].b).toBe(true);

      expect(orig[0].a).toBe(true);
      expect(orig[1].b).toBe(false);
    });

    it('should make a deep copy for LookupRow', () => {
      let lookupRow = scout.create(LookupRow, {key: '123', text: 'abc'});
      let orig = [lookupRow];
      let copy = objects.valueCopy(orig);
      expect(orig[0]).not.toBe(copy[0]);
    });

    it('copies an object by value', () => {
      let o: any = {
        first: 1,
        second: 2,
        arr: [],
        arr2: [{
          name: 'Hans'
        }, {
          name: 'Linda'
        }],
        hamlet: {
          type: 'Book',
          title: {
            shortTitle: 'Hamlet',
            longTitle: 'The Tragicall Historie of Hamlet, Prince of Denmarke'
          },
          author: 'Shakespeare',
          refs: [{
            type: 'Book',
            author: 'Dickens',
            title: '???'
          }, {
            type: 'Audio',
            author: 'Shakespeare',
            title: 'Hamlet on CD'
          }]
        }
      };
      let o2 = objects.valueCopy(o);
      o.first = 'one';
      o.second = 'two';
      o.arr.push('test');
      o.arr2[0].name = 'Dagobert';
      o.hamlet.author = 'Unknown';
      o.hamlet.title.longTitle = 'NO LONG TITLE';
      o.hamlet.refs.push({});

      expect(o2).not.toBe(o);
      expect(o2.first).toBe(1);
      expect(o2.second).toBe(2);
      expect(o2.arr).toEqual([]);
      expect(o2.arr2[0].name).toBe('Hans');
      expect(o2.hamlet.author).toBe('Shakespeare');
      expect(o2.hamlet.title.longTitle).toBe('The Tragicall Historie of Hamlet, Prince of Denmarke');
      expect(o2.hamlet.refs.length).toBe(2);
    });

    it('works for objects created with createMap() function', () => {
      // Top-level map
      let map = objects.createMap();
      map.name = 'Linda';
      map.book = null;
      map.author = undefined;

      let map2 = objects.valueCopy(map);
      map.name = 'Hans';
      map.total = 444;
      expect(map).not.toBe(map2);
      expect(Object.keys(map).length).toBe(4);
      expect(Object.keys(map2).length).toBe(3);
      expect(map2.name).toBe('Linda');
      expect(map2.book).toBe(null);
      expect(map2.author).toBe(undefined);

      // Nested map
      let o: any = {
        first: 1,
        second: 2
      };
      o.map = objects.createMap();
      o.map['a-b-c'] = 'ABC';

      let o2 = objects.valueCopy(o);
      o.first = 'one';
      o.second = 'two';
      o.map['a-b-c'] = 'GREEN';
      o.map['d-e-f'] = 'BLUE';

      expect(o2).not.toBe(o);
      expect(o2.first).toBe(1);
      expect(o2.second).toBe(2);
      expect(Object.keys(o.map).length).toEqual(2);
      expect(Object.keys(o2.map).length).toEqual(1);
      expect(o2.map['a-b-c']).toEqual('ABC');
    });

    it('deep copies Map, Set and Date', () => {
      const orig = {
        map: new Map(),
        set: new Set()
      };
      orig.map.set('d', dates.parseJsonDate('2025-01-14 12:04:39.708Z'));

      const copy = objects.valueCopy(orig);
      orig.map.set('a', 1);
      orig.set.add('b');
      orig.map.get('d').setFullYear(2000);
      expect(orig.map.size).toBe(2);
      expect(orig.set.size).toBe(1);
      expect(orig.map.get('d').getFullYear()).toBe(2000);

      expect(copy.map.size).toBe(1);
      expect(copy.set.size).toBe(0);
      expect(copy.map.get('d').getFullYear()).toBe(2025);
    });

    it('uses clone function', () => {
      const orig = {point: new Point(1, 2)};
      const copy = objects.valueCopy(orig);
      orig.point.x = 100;
      expect(copy.point.x).toBe(1);
    });
  });

  describe('isNumber', () => {
    it('returns true iff argument is a number', () => {
      expect(objects.isNumber(0)).toBe(true);
      expect(objects.isNumber(1)).toBe(true);
      expect(objects.isNumber(1.0)).toBe(true);
      expect(objects.isNumber(-1)).toBe(true);
      expect(objects.isNumber('0x0a')).toBe(true); // valid hex-value
      expect(objects.isNumber(null)).toBe(false); // a number reference could be null

      expect(objects.isNumber(undefined)).toBe(false);
      expect(objects.isNumber('foo')).toBe(false);
      expect(objects.isNumber(false)).toBe(false);
      expect(objects.isNumber('5.3')).toBe(true);
    });
  });

  describe('isString', () => {
    it('returns true iff argument is a string', () => {
      // @ts-expect-error
      expect(objects.isString()).toBe(false);
      expect(objects.isString(null)).toBe(false);
      expect(objects.isString(123)).toBe(false);
      expect(objects.isString(['foo'])).toBe(false);
      expect(objects.isString('foo')).toBe(true);
      expect(objects.isString(String('foo'))).toBe(true);
      expect(objects.isString(String(null))).toBe(true);
      expect(objects.isString(JSON.stringify({a: 1}))).toBe(true);

      // noinspection JSPrimitiveTypeWrapperUsage
      expect(objects.isString(new String('foo'))).toBe(true); // typeof 'object'
    });
  });

  describe('isArray', () => {
    it('returns true when argument is an array', () => {
      expect(objects.isArray([])).toBe(true);

      expect(objects.isArray(undefined)).toBe(false);
      expect(objects.isArray('foo')).toBe(false);
    });
  });

  describe('isNullOrUndefined', () => {
    it('returns true when argument is null or undefined, but not when 0 or any other value', () => {
      expect(objects.isNullOrUndefined(null)).toBe(true);
      expect(objects.isNullOrUndefined(undefined)).toBe(true);
      expect(objects.isNullOrUndefined(0)).toBe(false);
      expect(objects.isNullOrUndefined('foo')).toBe(false);
    });
  });

  describe('isPromise', () => {
    it('returns false for "not a promise" inputs', () => {
      // @ts-expect-error
      expect(objects.isPromise()).toBeFalse();
      expect(objects.isPromise(null)).toBeFalse();
      expect(objects.isPromise('foo')).toBeFalse();
      expect(objects.isPromise(5)).toBeFalse();
      expect(objects.isPromise(['foo'])).toBeFalse();
      expect(objects.isPromise({foo: 'bar'})).toBeFalse();
    });

    it('returns true for thenables', () => {
      expect(objects.isPromise($.resolvedPromise())).toBeTrue();
      expect(objects.isPromise($.Deferred().promise())).toBeTrue();
      expect(objects.isPromise({
        then() {
          // nop
        }
      })).toBeTrue();
    });
  });

  describe('values', () => {
    it('returns object values', () => {
      let Class = function() {
        this.a = 'A';
        this.b = 'B';
      };
      let o1 = {
        a: 'X',
        b: 'Y',
        c: 'Z'
      };
      let o2 = new Class();
      o2.a = 'X';
      o2.c = 'C';

      // @ts-expect-error
      expect(objects.values()).toEqual([]);
      expect(objects.values(null)).toEqual([]);
      expect(objects.values(undefined)).toEqual([]);
      expect(objects.values({})).toEqual([]);
      expect(objects.values(o1).length).toBe(3);
      expect(objects.values(o2).length).toBe(3);
      expect(objects.values(o1)).toContain('X');
      expect(objects.values(o1)).toContain('Y');
      expect(objects.values(o1)).toContain('Z');
      expect(objects.values(o2)).toContain('X'); // not A
      expect(objects.values(o2)).toContain('B');
      expect(objects.values(o2)).toContain('C');
    });

    it('can handle maps', () => {
      let map1 = objects.createMap();
      let map2 = objects.createMap();
      map2['x'] = 'y'; // jshint ignore:line
      map2[7] = 7;

      expect(objects.values(map1)).toEqual([]);
      expect(objects.values(map2).length).toBe(2);
      expect(objects.values(map2)).toContain('y');
      expect(objects.values(map2)).toContain(7);
    });

    it('createMap with optional properties', () => {
      let the = objects.createMap({world: 1});
      expect(objects.countOwnProperties(the)).toBe(1);
      expect(the.world).toBe(1);
    });

    it('createMap should not have a prototype', () => {
      let map = objects.createMap();
      expect(Object.getPrototypeOf(map)).toBe(null);
    });
  });

  describe('findChildObjectByKey', () => {

    let obj = {
      id: 'root',
      value: '.root',
      main: {
        id: 'main',
        value: '.root.main',
        sub: {
          id: 'subMain',
          value: '.root.main.sub',
          array: [{
            id: 'arrayObj1',
            value: '.root.main.sub.array.obj1'
          }]
        }
      },
      second: {
        id: 'second',
        value: '.root.second'
      },
      array: [{
        array: [{
          id: 'arrayObj2',
          value: '.root.array.array.obj2',
          sub: {
            id: 'arrayObj2sub',
            value: '.root.array.array.obj2.sub'
          }
        }]
      }, {
        id: 'arrayObj3',
        value: '.root.array.obj3'
      }]
    };

    it('find root object', () => {
      let child = objects.findChildObjectByKey(obj, 'id', 'root');
      expect(child.value).toBe('.root');
    });
    it('find object in tree', () => {
      let child = objects.findChildObjectByKey(obj, 'id', 'subMain');
      expect(child.value).toBe('.root.main.sub');
    });
    it('find object in array', () => {
      let child = objects.findChildObjectByKey(obj, 'id', 'arrayObj3');
      expect(child.value).toBe('.root.array.obj3');
    });
    it('find object in nested array', () => {
      let child = objects.findChildObjectByKey(obj, 'id', 'arrayObj2sub');
      expect(child.value).toBe('.root.array.array.obj2.sub');
    });
    it('find object in array within the tree', () => {
      let child = objects.findChildObjectByKey(obj, 'id', 'arrayObj1');
      expect(child.value).toBe('.root.main.sub.array.obj1');
    });
    it('search for not existing property', () => {
      let child = objects.findChildObjectByKey(obj, 'nope', 'arrayObj1');
      expect(child).toBe(null);
    });
    it('search for not existing id', () => {
      let child = objects.findChildObjectByKey(obj, 'id', 'nope');
      expect(child).toBe(null);
    });
    it('search for not existing property and value', () => {
      let child = objects.findChildObjectByKey(obj, 'nope', 'nope');
      expect(child).toBe(null);
    });
  });

  describe('getByPath', () => {
    it('throws on invalid arguments', () => {
      // @ts-expect-error
      expect(() => objects.getByPath()).toThrowError('Missing required parameter \'object\'');
      // @ts-expect-error
      expect(() => objects.getByPath('')).toThrowError('Parameter \'object\' has wrong type');
      // @ts-expect-error
      expect(() => objects.getByPath({})).toThrowError('Missing required parameter \'path\'');
    });

    it('rejects malformed path expressions', () => {
      expect(() => objects.getByPath({}, 'foo.')).toThrowError('Malformed path expression "foo."');
      expect(() => objects.getByPath({}, 'foo bar')).toThrowError('Malformed path expression "foo bar"');
      expect(() => objects.getByPath({}, 'foo..bar')).toThrowError('Malformed path expression "foo..bar"');
      expect(() => objects.getByPath({}, 'foo[bar')).toThrowError('Malformed path expression "foo[bar"');
      expect(() => objects.getByPath({}, 'foobar]')).toThrowError('Malformed path expression "foobar]"');
      expect(() => objects.getByPath({}, 'foo[bar].')).toThrowError('Malformed path expression "foo[bar]."');
      expect(() => objects.getByPath({}, 'foo[bar]..baz')).toThrowError('Malformed path expression "foo[bar]..baz"');
    });

    let testObject = {
      foo: {
        value: 'val3',
        isNull: null,
        isUndefined: undefined
      },
      bar: [
        {
          id: 'bar1',
          bazbar: {
            value: 'val4'
          },
          baz: [
            {
              id: 'baz1',
              value: 'val1'
            },
            {
              id: 'baz99'
            },
            {
              id: 'baz99'
            }
          ]
        },
        {
          id: 'test.bar'
        },
        {
          id: 'test-bar'
        },
        {
          id: 'bar99'
        },
        {
          id: 'bar99'
        }
      ],
      foobar: {
        barbaz: {
          value: 'val2'
        }
      }
    };

    it('throws when pathElement contains array filter but property is not an array', () => {
      expect(() => objects.getByPath(testObject, 'foo[bar]')).toThrowError('Path element "foo[bar]" contains array filter but property "foo" does not contain an array at the root level of the provided object.');
      expect(() => objects.getByPath(testObject, 'foobar.barbaz[bar]')).toThrowError('Path element "barbaz[bar]" contains array filter but property "barbaz" does not contain an array at the matched path "foobar".');
    });

    it('throws when property denoted by path could not be found', () => {
      expect(() => objects.getByPath(testObject, 'doesNotExist')).toThrowError('Property "doesNotExist" does not exist at the root level of the provided object.');
      expect(() => objects.getByPath(testObject, 'foo.childDoesNotExist')).toThrowError('Property "childDoesNotExist" does not exist at the matched path "foo".');
      expect(() => objects.getByPath(testObject, 'bar[bar1].childDoesNotExist')).toThrowError('Property "childDoesNotExist" does not exist at the matched path "bar[bar1]".');
      expect(() => objects.getByPath(testObject, 'bar[bar1].baz[baz1].childDoesNotExist')).toThrowError('Property "childDoesNotExist" does not exist at the matched path "bar[bar1].baz[baz1]".');
      expect(() => objects.getByPath(testObject, 'bar[bar1].baz[baz1].childDoesNotExist[withFilter]')).toThrowError('Property "childDoesNotExist" does not exist at the matched path "bar[bar1].baz[baz1]".');
    });

    it('throws when array property does not contain or contains more than one object with specified filter', () => {
      expect(() => objects.getByPath(testObject, 'bar[bar0]')).toThrowError('No object found with id property "bar0" in array property "bar" at the root level of the provided object.');
      expect(() => objects.getByPath(testObject, 'bar[bar1].baz[baz0]')).toThrowError('No object found with id property "baz0" in array property "baz" at the matched path "bar[bar1]".');
      expect(() => objects.getByPath(testObject, 'bar[bar99]')).toThrowError('More than one object found with id property "bar99" in array property "bar" at the root level of the provided object.');
      expect(() => objects.getByPath(testObject, 'bar[bar1].baz[baz99]')).toThrowError('More than one object found with id property "baz99" in array property "baz" at the matched path "bar[bar1]".');
    });

    it('throws when property alongside path (all except the last one) is null or undefined', () => {
      expect(() => objects.getByPath(testObject, 'foo.isNull.someProp')).toThrowError('Value selected by matched path "foo.isNull" is null or undefined. Further traversal not possible.');
      expect(() => objects.getByPath(testObject, 'foo.isUndefined.someProp')).toThrowError('Value selected by matched path "foo.isUndefined" is null or undefined. Further traversal not possible.');
    });

    it('selects the correct properties', () => {
      expect(objects.getByPath(testObject, 'foo')).toBe(testObject.foo);
      expect(objects.getByPath(testObject, 'foo.isNull')).toBe(testObject.foo.isNull);
      expect(objects.getByPath(testObject, 'foo.isUndefined')).toBe(testObject.foo.isUndefined);
      expect(objects.getByPath(testObject, 'bar[bar1]')).toBe(testObject.bar[0]);
      expect(objects.getByPath(testObject, 'bar[test.bar]')).toBe(testObject.bar[1]);
      expect(objects.getByPath(testObject, 'bar[test-bar]')).toBe(testObject.bar[2]);
      expect(objects.getByPath(testObject, 'bar[bar1].bazbar')).toBe(testObject.bar[0].bazbar);
      expect(objects.getByPath(testObject, 'bar[bar1].baz[baz1]')).toBe(testObject.bar[0].baz[0]);
    });
  });

  describe('isPrimitive', () => {

    it('returns true for primitive values, null and undefined', () => {
      expect(objects.isPrimitive(1)).toBe(true);
      expect(objects.isPrimitive('foo')).toBe(true);
      expect(objects.isPrimitive(false)).toBe(true);
      expect(objects.isPrimitive(1n)).toBe(true);
      expect(objects.isPrimitive(Symbol('foo'))).toBe(true);
      expect(objects.isPrimitive(null)).toBe(true);
      expect(objects.isPrimitive(undefined)).toBe(true);
    });

    it('returns false for objects, arrays and functions', () => {
      expect(objects.isPrimitive({})).toBe(false);
      expect(objects.isPrimitive([])).toBe(false);
      expect(objects.isPrimitive(new Date())).toBe(false);
      expect(objects.isPrimitive(Widget)).toBe(false);
      expect(objects.isPrimitive(() => 1)).toBe(false);
    });
  });

  describe('isObject', () => {

    it('returns true for objects', () => {
      expect(objects.isObject({})).toBe(true);
      expect(objects.isObject({foo: 'bar'})).toBe(true);
      expect(objects.isObject(Object.create(null))).toBe(true);
      expect(objects.isObject(new Widget())).toBe(true);
      // noinspection JSPrimitiveTypeWrapperUsage
      expect(objects.isObject(new Object())).toBe(true);
    });

    it('returns false for non-objects', () => {
      expect(objects.isObject(Widget)).toBe(false);
      expect(objects.isObject([])).toBe(false);
      expect(objects.isObject(null)).toBe(false);
      expect(objects.isObject(undefined)).toBe(false);
      expect(objects.isObject(1)).toBe(false);
      expect(objects.isObject('foo')).toBe(false);
      expect(objects.isObject(true)).toBe(false);
    });
  });

  describe('isPojo', () => {

    it('returns true for plain objects', () => {
      expect(objects.isPojo({})).toBe(true);
      expect(objects.isPojo({foo: 'bar'})).toBe(true);
      expect(objects.isPojo(Object.create(null))).toBe(true);
      // noinspection JSPrimitiveTypeWrapperUsage
      expect(objects.isPojo(new Object())).toBe(true);
    });

    it('returns false for non-plain objects', () => {
      expect(objects.isPojo(new Widget())).toBe(false);
      expect(objects.isPojo(Widget)).toBe(false);
      expect(objects.isPojo([])).toBe(false);
      expect(objects.isPojo(null)).toBe(false);
      expect(objects.isPojo(undefined)).toBe(false);
      expect(objects.isPojo(1)).toBe(false);
      expect(objects.isPojo('foo')).toBe(false);
      expect(objects.isPojo(true)).toBe(false);
    });
  });

  describe('argumentsToArray', () => {

    it('returns an array', () => {
      let result;
      let func = (...args) => {
        result = args;
      };

      func();
      expect(result).toEqual([]);

      func(1);
      expect(result).toEqual([1]);

      func(undefined, 'a', 'b', null, undefined);
      expect(result).toEqual([undefined, 'a', 'b', null, undefined]);
      expect(objects.isArray(result)).toBe(true);
    });

  });

  describe('equals', () => {
    it('can compare primitives', () => {
      // @ts-expect-error
      expect(objects.equals()).toBe(true); // undefined === undefined
      // @ts-expect-error
      expect(objects.equals(2)).toBe(false);
      expect(objects.equals(2, 2)).toBe(true);
      expect(objects.equals(2, 3)).toBe(false);
      expect(objects.equals(2, '2')).toBe(false);
      expect(objects.equals('2', '2')).toBe(true);
      expect(objects.equals('', false)).toBe(false);
      expect(objects.equals('', '')).toBe(true);
      expect(objects.equals(true, true)).toBe(true);
      expect(objects.equals(false, false)).toBe(true);
      expect(objects.equals(null, null)).toBe(true);
    });

    it('correctly compares arrays', () => {
      let arr: number[] & { equals?: (o: any) => boolean } = [1, 2, 3];

      // same
      expect(objects.equals(arr, arr)).toBe(true);

      // other with same content: not deep, therefore, not equals
      expect(objects.equals(arr, [1, 2, 3])).toBe(false);
      expect(objects.equals([42], [42])).toBe(false);

      // empty arrays always equal
      expect(objects.equals([], [])).toBe(true);
    });

    it('correctly compares maps and sets', () => {
      let map1 = new Map();
      map1.set(1, 2);
      let map2 = new Map();
      let map3 = new Map();
      let map4 = new Map();
      map4.set(1, 2);
      let map5 = new Map();
      map5.set(3, 4);
      expect(objects.equals(map1, map2)).toBeFalse();
      expect(objects.equals(map1, map3)).toBeFalse();
      expect(objects.equals(map2, map3)).toBeTrue();
      expect(objects.equals(map1, map4)).toBeFalse();
      expect(objects.equals(map1, map5)).toBeFalse();

      let set1 = new Set();
      set1.add(1);
      let set2 = new Set();
      let set3 = new Set();
      let set4 = new Set();
      set4.add(1);
      let set5 = new Set();
      set5.add(2);
      expect(objects.equals(set1, set2)).toBeFalse();
      expect(objects.equals(set1, set3)).toBeFalse();
      expect(objects.equals(set2, set3)).toBeTrue();
      expect(objects.equals(set1, set4)).toBeFalse();
      expect(objects.equals(set1, set5)).toBeFalse();
    });

    it('can compare Date', () => {
      let date1 = dates.parseJsonDate('2025-01-06 12:04:39.708Z');
      let date2 = dates.parseJsonDate('2025-01-06 11:04:39.708Z');
      let date3 = dates.parseJsonDate('2025-01-06 12:04:39.708Z');

      expect(date1).not.toBe(date3);
      expect(objects.equals(date1, date3)).toBeTrue();
      expect(objects.equals(date1, date2)).toBeFalse();
      expect(objects.equals(date1, date1)).toBeTrue();
    });

    it('uses equals method if available', () => {
      let arr01: number[] & { equals?: (o: any) => boolean } = [1, 2, 3];
      arr01.equals = a => objects.isArray(a) && arrays.equalsIgnoreOrder(arr01, a);
      const arr02: number[] & { equals?: (o: any) => boolean } = [2, 1, 3];
      arr02.equals = a => objects.isArray(a) && arrays.equalsIgnoreOrder(arr02, a);

      expect(objects.equals(arr01, arr02)).toBe(true);

      let a = {};
      expect(objects.equals(a, a)).toBe(true);
      expect(objects.equals({}, {})).toBe(false);
      expect(objects.equals(a, {})).toBe(false);
      let b = {
        equals: () => true
      };
      expect(objects.equals({
        equals: () => true
      }, b)).toBe(true);
      expect(objects.equals(b, arr01)).toBeFalse(); // different type

      class Empty1 {
        equals(o: any): boolean {
          return true;
        }
      }

      class Empty2 {
        equals(o: any): boolean {
          return true;
        }
      }

      expect(objects.equals(new Empty1(), new Empty2())).toBeFalse(); // because different class
    });

    it('works as expected', () => {
      // @ts-expect-error
      expect(objects.equals()).toBe(true); // undefined === undefined
      // @ts-expect-error
      expect(objects.equals(2)).toBe(false);
      expect(objects.equals(2, 2)).toBe(true);
      expect(objects.equals(2, 3)).toBe(false);
      expect(objects.equals(2, '2')).toBe(false);
      expect(objects.equals('2', '2')).toBe(true);
      expect(objects.equals('', false)).toBe(false);
      expect(objects.equals('', '')).toBe(true);
      expect(objects.equals(true, true)).toBe(true);
      expect(objects.equals(null, null)).toBe(true);
      expect(objects.equals([], [])).toBe(true);
      expect(objects.equals([42], [42])).toBe(false);
      let arr01: number[] & { equals?: (o: any) => boolean } = [1, 2, 3];
      expect(objects.equals(arr01, arr01)).toBe(true);
      expect(objects.equals(arr01, [1, 2, 3])).toBe(false);
      arr01.equals = a => objects.isArray(a) && arrays.equalsIgnoreOrder(arr01, a);
      const arr02: number[] & { equals?: (o: any) => boolean } = [2, 1, 3];
      arr02.equals = a => objects.isArray(a) && arrays.equalsIgnoreOrder(arr02, a);
      expect(objects.equals(arr01, arr02)).toBe(true);
      let a = {};
      expect(objects.equals(a, a)).toBe(true);
      expect(objects.equals({}, {})).toBe(false);
      expect(objects.equals({
        equals: () => true
      }, {
        equals: () => true
      })).toBe(true);
    });
  });

  describe('equalsRecursive', () => {

    it('works as expected', () => {
      // @ts-expect-error
      expect(objects.equalsRecursive()).toBe(true); // undefined === undefined
      // @ts-expect-error
      expect(objects.equalsRecursive(2)).toBe(false);
      expect(objects.equalsRecursive(2, 2)).toBe(true);
      expect(objects.equalsRecursive(2, 3)).toBe(false);
      expect(objects.equalsRecursive(2, '2')).toBe(false);
      expect(objects.equalsRecursive('2', '2')).toBe(true);
      expect(objects.equalsRecursive('', false)).toBe(false);
      expect(objects.equalsRecursive('', '')).toBe(true);
      expect(objects.equalsRecursive(true, true)).toBe(true);
      expect(objects.equalsRecursive(null, null)).toBe(true);
      expect(objects.equalsRecursive([], [])).toBe(true);
      let arr01 = [1, 2, 3];
      expect(objects.equalsRecursive(arr01, arr01)).toBe(true);
      expect(objects.equalsRecursive(arr01, [1, 2, 3])).toBe(true);
      expect(objects.equalsRecursive(arr01, [3, 2, 1])).toBe(false);
      let a = {};
      expect(objects.equalsRecursive(a, a)).toBe(true);
      expect(objects.equalsRecursive({}, {})).toBe(true);
      expect(objects.equalsRecursive({a: '1', b: '2'}, {a: '1', b: '2'})).toBe(true);
      expect(objects.equalsRecursive({a: [{a: '1', b: '2'}, {a: '3', b: '4'}]}, {a: [{a: '1', b: '2'}, {a: '3', b: '4'}]})).toBe(true);
      expect(objects.equalsRecursive({a: [{a: '3', b: '4'}, {a: '1', b: '2'}]}, {a: [{a: '1', b: '2'}, {a: '3', b: '4'}]})).toBe(false);
      expect(objects.equalsRecursive({
        equals: () => true
      }, {
        equals: () => true
      })).toBe(true);
    });

    it('ignores key order', () => {
      expect(objects.equalsRecursive({a: '1', b: '2'}, {b: '2', a: '1'})).toBe(true);
      expect(objects.equalsRecursive({a: {b: '1', c: '2'}}, {a: {c: '2', b: '1'}})).toBe(true);

      // Object.keys() returns key based on insertion order -> assert that this won't matter
      let a = {};
      let b = {};
      a['c'] = '1';
      a['d'] = '2';
      b['d'] = '2';
      b['c'] = '1';
      expect(objects.equalsRecursive(a, b)).toBe(true);
    });

    it('compares objects correctly', () => {
      let a = {};
      expect(objects.equalsRecursive(a, a)).toBe(true);
      expect(objects.equalsRecursive({}, {})).toBe(true);
      expect(objects.equalsRecursive({a: '1', b: '2'}, {a: '1', b: '2'})).toBe(true);
      expect(objects.equalsRecursive({a: [{a: '1', b: '2'}, {a: '3', b: '4'}]}, {a: [{a: '1', b: '2'}, {a: '3', b: '4'}]})).toBe(true);
      expect(objects.equalsRecursive({a: [{a: '3', b: '4'}, {a: '1', b: '2'}]}, {a: [{a: '1', b: '2'}, {a: '3', b: '4'}]})).toBe(false);
      expect(objects.equalsRecursive({
        equals: () => true
      }, {
        equals: () => true
      })).toBe(true);

      let objWithDateA = {
        d: dates.parseJsonDate('2025-01-06 12:04:39.708Z')
      };
      let objWithDateB = {
        d: dates.parseJsonDate('2025-01-06 11:04:39.708Z')
      };
      let objWithDateC = {
        d: dates.parseJsonDate('2025-01-06 12:04:39.708Z')
      };
      expect(objects.equalsRecursive(objWithDateA, objWithDateA)).toBeTrue();
      expect(objects.equalsRecursive(objWithDateA, objWithDateB)).toBeFalse();
      expect(objects.equalsRecursive(objWithDateA, objWithDateC)).toBeTrue();

      class Empty1 {
      }

      class Empty2 {
      }

      let empty1 = new Empty1();
      let empty2 = new Empty2();
      expect(objects.equalsRecursive(empty1, empty2)).toBeFalse();
    });
  });

  describe('Constant resolving from plain object / JSON model', () => {

    beforeEach(() => {
      window['myConst'] = 6;
    });

    afterEach(() => {
      delete window['myConst'];
    });

    it('resolveConst', () => {
      expect(objects.resolveConst('${const:scout.FormField.LabelPosition.RIGHT}')).toBe(FormField.LabelPosition.RIGHT);
      expect(objects.resolveConst('${const:myConst}')).toBe(6);
      // @ts-expect-error
      expect(objects.resolveConst(3)).toBe(3); // everything that is not a string, should be returned unchanged
      expect(objects.resolveConst('foo')).toBe('foo'); // a string that is not a constant should be returned unchanged too

      // resolve a constant that does not exist, this will also write a warning in the output
      expect(objects.resolveConst('${const:scout.FormField.LabelPosition.XXX}')).toBe('${const:scout.FormField.LabelPosition.XXX}');
    });

    it('resolveConstProperty', () => {
      // case 1: provide the 'enum' object as constType - resolver takes that object as starting point
      let model = {
        labelPosition: '${const:RIGHT}'
      };
      objects.resolveConstProperty(model, {
        property: 'labelPosition',
        constType: FormField.LabelPosition
      });
      // @ts-expect-error
      expect(model.labelPosition).toBe(FormField.LabelPosition.RIGHT);

      // case 2: provide the 'Window' object as constType - resolver takes that object as starting point
      model = {
        labelPosition: '${const:scout.FormField.LabelPosition.RIGHT}'
      };
      objects.resolveConstProperty(model, {
        property: 'labelPosition',
        constType: window
      });
      // @ts-expect-error
      expect(model.labelPosition).toBe(FormField.LabelPosition.RIGHT);
    });

    it('resolveConstProperties', () => {
      let model = {
        labelPosition: '${const:RIGHT}',
        labelPosition2: '${const:TOP}',
        foo: '${const:ON_FIELD}'
      } as any;

      objects.resolveConstProperties(model, null);
      expect(model.labelPosition).toBe('${const:RIGHT}');
      expect(model.labelPosition2).toBe('${const:TOP}');
      expect(model.foo).toBe('${const:ON_FIELD}');
      expect(model.bar).toBe(undefined);

      objects.resolveConstProperties(model, [{
        property: 'labelPosition',
        constType: FormField.LabelPosition
      }, {
        property: 'labelPosition2',
        constType: FormField.LabelPosition
      }, {
        property: 'bar',
        constType: FormField.LabelPosition
      }]);
      expect(model.labelPosition).toBe(FormField.LabelPosition.RIGHT);
      expect(model.labelPosition2).toBe(FormField.LabelPosition.TOP);
      expect(model.foo).toBe('${const:ON_FIELD}');
      expect(model.bar).toBe(undefined);
      objects.resolveConstProperties(model, [{
        property: 'foo',
        constType: FormField.LabelPosition
      }]);
      expect(model.labelPosition).toBe(FormField.LabelPosition.RIGHT);
      expect(model.labelPosition2).toBe(FormField.LabelPosition.TOP);
      expect(model.foo).toBe(FormField.LabelPosition.ON_FIELD);
      expect(model.bar).toBe(undefined);
    });
  });

  describe('optProperty', () => {

    it('should return the last property in the object chain', () => {
      let obj = {};
      expect(objects.optProperty(obj)).toBe(obj);
      expect(objects.optProperty(null)).toBe(null);
      expect(objects.optProperty(obj, 'foo')).toBe(undefined);
      expect(objects.optProperty(null, 'foo')).toBe(null);

      obj = {
        foo: 1
      };
      expect(objects.optProperty(obj, 'foo')).toBe(1);

      obj = {
        foo: {
          bar: 1
        }
      };
      expect(objects.optProperty(obj, 'foo', 'bar')).toBe(1);

      obj = {
        foo: {
          bar: {
            baz: 1
          }
        }
      };
      expect(objects.optProperty(obj, 'foo', 'bar', 'baz')).toBe(1);
    });

  });

  describe('isEmpty', () => {
    it('returns true if argument is an empty object, false if it is a non-empty object, undefined if argument is not an object', () => {
      expect(objects.isEmpty({})).toBe(true);
      expect(objects.isEmpty(undefined)).toBe(true);
      expect(objects.isEmpty(null)).toBe(true);
      expect(objects.isEmpty([])).toBe(true);
      expect(objects.isEmpty(new Map())).toBe(true);
      expect(objects.isEmpty(new Set())).toBe(true);

      expect(objects.isEmpty({test: 'test'})).toBe(false);
      expect(objects.isEmpty({test: 42})).toBe(false);
      expect(objects.isEmpty([1, 2])).toBe(false);
      expect(objects.isEmpty(new Map([['a', 1], ['b', 2]]))).toBe(false);
      expect(objects.isEmpty(new Set([1, 2, 3]))).toBe(false);
      expect(objects.isEmpty(new Date())).toBe(false);

      expect(objects.isEmpty('test')).toBe(undefined);
      expect(objects.isEmpty(42)).toBe(undefined);
      expect(objects.isEmpty(false)).toBe(undefined);
    });

    it('can handle data objects', () => {
      expect(objects.isEmpty(scout.create(BaseDoEntity))).toBe(true);
      expect(objects.isEmpty(scout.create(CodeDo, {enabled: undefined}))).toBe(true);
      expect(objects.isEmpty(scout.create(CodeDo, {iconId: '1234'}))).toBe(false);
      expect(objects.isEmpty(scout.create(CodeDo))).toBe(true);
      expect(objects.isEmpty(scout.create(CodeDo, {_typeVersion: '1234', _contributions: [scout.create(CodeDo, {enabled: false})]}))).toBe(true);
    });
  });

  describe('ensureValidKey', () => {
    it('always returns a string', () => {
      // @ts-expect-error
      expect(objects.ensureValidKey()).toBe('undefined');
      expect(objects.ensureValidKey(null)).toBe('null');
      expect(objects.ensureValidKey(true)).toBe('true');
      expect(objects.ensureValidKey([])).toBe('[]');
      expect(objects.ensureValidKey(1.5)).toBe('1.5');
      expect(objects.ensureValidKey(.1)).toBe('0.1');
      expect(objects.ensureValidKey(2.0)).toBe('2');
      expect(objects.ensureValidKey(' abc ')).toBe(' abc ');
      expect(objects.ensureValidKey('')).toBe('');
      expect(objects.ensureValidKey('.')).toBe('.');
      expect(objects.ensureValidKey('\u2013')).toBe('\u2013');
      expect(objects.ensureValidKey([42, 100, 999])).toBe('[42,100,999]');

      let o = {
        b: 17,
        a: [-6.0, 23, {valid: false}],
        z: {':{! ': '{type: \'none\'}'}
      };
      expect(objects.ensureValidKey(o)).toBe('{"b":17,"a":[-6,23,{"valid":false}],"z":{":{! ":"{type: \'none\'}"}}');
    });
  });

  describe('isNullOrUndefinedOrEmpty', () => {
    it('detects null or undefined or empty values', () => {
      expect(objects.isNullOrUndefinedOrEmpty(undefined)).toBe(true);
      expect(objects.isNullOrUndefinedOrEmpty(null)).toBe(true);
      expect(objects.isNullOrUndefinedOrEmpty({})).toBe(true);
      expect(objects.isNullOrUndefinedOrEmpty([])).toBe(true);

      expect(objects.isNullOrUndefinedOrEmpty('')).toBe(undefined); // not an object
      expect(objects.isNullOrUndefinedOrEmpty(' ')).toBe(undefined); // not an object
      expect(objects.isNullOrUndefinedOrEmpty(0)).toBe(undefined); // not an object
      expect(objects.isNullOrUndefinedOrEmpty(1)).toBe(undefined); // not an object
      expect(objects.isNullOrUndefinedOrEmpty([0])).toBe(false);
      expect(objects.isNullOrUndefinedOrEmpty([''])).toBe(false);
      expect(objects.isNullOrUndefinedOrEmpty({a: 0})).toBe(false);
    });
  });

  describe('removeEmptyProperties', () => {
    it('removes empty properties', () => {
      expect(objects.removeEmptyProperties(undefined)).toEqual(undefined);
      expect(objects.removeEmptyProperties(null)).toEqual(null);
      expect(objects.removeEmptyProperties({})).toEqual({});

      expect(objects.removeEmptyProperties({a: null})).toEqual({});
      expect(objects.removeEmptyProperties({a: undefined})).toEqual({});
      expect(objects.removeEmptyProperties({a: []})).toEqual({});
      expect(objects.removeEmptyProperties({a: {}})).toEqual({});
      expect(objects.removeEmptyProperties({a: new Map()})).toEqual({});
      expect(objects.removeEmptyProperties({a: new Set()})).toEqual({});

      expect(objects.removeEmptyProperties({a: ''})).toEqual({a: ''});
      expect(objects.removeEmptyProperties({a: ' '})).toEqual({a: ' '});
      expect(objects.removeEmptyProperties({a: 0})).toEqual({a: 0});
      expect(objects.removeEmptyProperties({a: {b: {}}})).toEqual({a: {b: {}}}); // no recursive clean

      // non-empty Map/Set is not removed
      let map = new Map([['a', 1], ['b', 2]]);
      expect(objects.removeEmptyProperties({a: map})).toEqual({a: map});
      let set = new Set([1, 2, 3]);
      expect(objects.removeEmptyProperties({a: set})).toEqual({a: set});

      // Date is not removed
      let date = new Date();
      expect(objects.removeEmptyProperties({a: date})).toEqual({a: date});
    });

    it('sets empty properties in DataObjects to undefined', () => {
      let map = new Map([['a', 1]]);
      let set = new Set([1, 2, 3]);
      let date = new Date();
      const dataObject = dataObjects.deserialize({
        a: null,
        b: undefined,
        c: [],
        d: [1],
        e: date,
        f: new Map(),
        g: map,
        h: new Set(),
        i: set
      }) as any;
      objects.removeEmptyProperties(dataObject);
      expect(dataObject.a).toBeUndefined();
      expect(dataObject.b).toBeUndefined();
      expect(dataObject.c).toBeUndefined();
      expect(dataObject.d).toEqual([1]);
      expect(dataObject.e).toBe(date);
      expect(dataObject.f).toBeUndefined();
      expect(dataObject.g).toBe(map);
      expect(dataObject.h).toBeUndefined();
      expect(dataObject.i).toBe(set);
    });
  });

  describe('isSameOrExtendsClass', () => {
    it('returns true if first class is the same as the second one', () => {
      expect(objects.isSameOrExtendsClass(Widget, Widget)).toBe(true);
      expect(objects.isSameOrExtendsClass(Date, Date)).toBe(true);
      expect(objects.isSameOrExtendsClass(Date, Widget)).toBe(false);
      expect(objects.isSameOrExtendsClass(Date, null)).toBe(false);
      expect(objects.isSameOrExtendsClass(null, Date)).toBe(false);
      expect(objects.isSameOrExtendsClass(null, null)).toBe(false);
      // @ts-expect-error
      expect(objects.isSameOrExtendsClass(3, 3)).toBe(false);
    });

    it('returns true if first class extends form the second one', () => {
      expect(objects.isSameOrExtendsClass(Menu, Widget)).toBe(true);
      expect(objects.isSameOrExtendsClass(Widget, Menu)).toBe(false);
    });

    it('uses a type predicate to narrow the type', () => {
      // compile time test, ifs are always false
      expect().nothing(); // suppress warning "spec has no expectations"

      let menuClass: new() => Menu = null;
      if (objects.isSameOrExtendsClass(menuClass, Action)) {
        // menu is a Menu
        let menu = scout.create(menuClass, {parent: null});
        expect(menu.shrinkable).toBe(false);
      }

      let menuClass2 = null;
      if (objects.isSameOrExtendsClass(menuClass2, Action)) {
        // menu is an Action
        let menu = scout.create(menuClass2, {parent: null});
        expect(menu.text).toBe(null);
        // @ts-expect-error shrinkable does not exist on Action
        expect(menu.shrinkable).toBe(false);
      }
    });
  });

  describe('sortProperties', () => {

    it('sorts properties alphabetically (recursive)', () => {
      let obj = {
        a: [3, 1, null, 2], // should not get sorted
        '_id': 27,
        c: {
          d: 7,
          D: '8',
          B: 0,
          b: 1
        },
        x: [
          {r: 9, 'q': 9, 'W': 9},
          {},
          {z5: '5', z1: '1', z20: '20', 'z_': '_', z: ''}
        ],
        isNaN: isNaN
      };
      let sortedObj = objects.sortProperties(obj);
      expect(sortedObj).not.toBe(obj);
      expect(Object.keys(sortedObj)).toEqual(['_id', 'a', 'c', 'isNaN', 'x']);
      expect(Object.keys(sortedObj.c)).toEqual(['b', 'B', 'd', 'D']);
      expect(Object.keys(sortedObj.x[0])).toEqual(['q', 'r', 'W']);
      expect(Object.keys(sortedObj.x[2])).toEqual(['z', 'z_', 'z1', 'z20', 'z5']);
      expect(JSON.stringify(sortedObj)).toEqual(JSON.stringify({
        _id: 27,
        a: [3, 1, null, 2],
        c: {
          b: 1,
          B: 0,
          d: 7,
          D: '8'
        },
        x: [
          {q: 9, r: 9, W: 9},
          {},
          {z: '', z_: '_', z1: '1', z20: '20', z5: '5'}
        ]
      }));
    });

    it('sorts properties alphabetically (non-recursive)', () => {
      let obj = {
        a: [3, 1, null, 2], // should not get sorted
        '_id': 27,
        c: {
          d: 7,
          D: '8',
          B: 0,
          b: 1
        },
        x: [
          {r: 9, 'q': 9, 'W': 9},
          {},
          {z5: '5', z1: '1', z20: '20', 'z_': '_', z: ''}
        ],
        isNaN: isNaN
      };
      let sortedObj = objects.sortProperties(obj, false); // <--
      expect(sortedObj).not.toBe(obj);
      expect(Object.keys(sortedObj)).toEqual(['_id', 'a', 'c', 'isNaN', 'x']);
      expect(Object.keys(sortedObj.c)).toEqual(['d', 'D', 'B', 'b']);
      expect(Object.keys(sortedObj.x[0])).toEqual(['r', 'q', 'W']);
      expect(Object.keys(sortedObj.x[2])).toEqual(['z5', 'z1', 'z20', 'z_', 'z']);
      expect(JSON.stringify(sortedObj)).toEqual(JSON.stringify({
        _id: 27,
        a: [3, 1, null, 2],
        c: {
          d: 7,
          D: '8',
          B: 0,
          b: 1
        },
        x: [
          {r: 9, 'q': 9, 'W': 9},
          {},
          {z5: '5', z1: '1', z20: '20', 'z_': '_', z: ''}
        ]
      }));
    });

    it('can handle non-object values', () => {
      expect(objects.sortProperties(undefined)).toBe(undefined);
      expect(objects.sortProperties(null)).toBe(null);
      expect(objects.sortProperties(123)).toBe(123);
      expect(objects.sortProperties('test')).toBe('test');
      expect(objects.sortProperties('')).toBe('');
      expect(objects.sortProperties(0)).toBe(0);
      expect(objects.sortProperties(NaN)).toBeNaN();
      expect(objects.sortProperties(false)).toBe(false);
      expect(typeof objects.sortProperties((x, y) => x + y)).toBe('function');
    });

    it('can handle cyclic references', () => {
      let array = [[3, 2], [6, 7], [1, 0]] as any;
      array.push(array);
      let sortedArray = objects.sortProperties(array);
      expect(sortedArray).not.toBe(array);
      expect(sortedArray.length).toBe(4);
      expect(sortedArray[0]).toEqual([3, 2]);
      expect(sortedArray[1]).toEqual([6, 7]);
      expect(sortedArray[2]).toEqual([1, 0]);
      expect(sortedArray[3]).toBe(sortedArray);

      let obj = {c: 2, b: 1, a: {z: 99, y: 98, x: null}};
      obj.a.x = obj;
      let sortedObj = objects.sortProperties(obj);
      expect(sortedObj).not.toBe(obj);
      expect(Object.keys(sortedObj)).toEqual(['a', 'b', 'c']);
      expect(Object.keys(sortedObj.a)).toEqual(['x', 'y', 'z']);
      expect(sortedObj.a).not.toBe(obj.a);
      expect(sortedObj.a.x).toBe(sortedObj);
    });
  });

  describe('equalsMap', () => {
    it('works as expected', () => {
      const map1 = new Map();
      map1.set('a', 1);
      map1.set('b', dates.parseJsonDate('2025-01-08 13:44:39.708Z'));
      const map2 = new Map();
      map2.set('a', 1);
      map2.set('b', dates.parseJsonDate('2025-01-08 14:44:39.708Z'));
      const map3 = new Map();
      map3.set('a', 1);
      map3.set('b', dates.parseJsonDate('2025-01-08 13:44:39.708Z'));

      const map4 = new Map();
      map4.set('b', undefined);
      const map5 = new Map();
      map5.set('a', 4);

      expect(objects.equalsMap(null, null)).toBeTrue();
      expect(objects.equalsMap(undefined, undefined)).toBeTrue();
      expect(objects.equalsMap(null, undefined)).toBeFalse();
      expect(objects.equalsMap(undefined, null)).toBeFalse();

      expect(objects.equalsMap(map1, map2)).toBeFalse();
      expect(objects.equalsMap(map1, map1)).toBeTrue();
      expect(objects.equalsMap(map1, map3)).toBeTrue();
      expect(objects.equalsMap(map4, map5)).toBeFalse();
      expect(objects.equalsMap(map3, map5)).toBeFalse();
    });

    it('supports equality checks for keys', () => {
      const map5 = new Map();
      map5.set(dates.parseJsonDate('2025-01-08 13:44:39.708Z'), 1);
      map5.set(dates.parseJsonDate('2025-01-08 13:44:39.708Z'), 1);
      const map6 = new Map();
      map6.set(dates.parseJsonDate('2025-01-08 13:44:39.708Z'), 1);
      map6.set(dates.parseJsonDate('2025-01-08 13:44:39.708Z'), 1);
      const map7 = new Map();
      map7.set(dates.parseJsonDate('2025-01-08 13:44:39.708Z'), 1);
      map7.set(dates.parseJsonDate('2025-01-08 14:44:39.708Z'), 1);

      expect(objects.equalsMap(map5, map6)).toBeTrue();
      expect(objects.equalsMap(map5, map7)).toBeFalse(); // difference in key
    });

    it('can check deep', () => {
      const map1 = new Map();
      map1.set('a', {});
      map1.set('b', {
        d: dates.parseJsonDate('2025-01-08 13:44:39.708Z')
      });
      const map2 = new Map();
      map2.set('a', {});
      map2.set('b', {
        d: dates.parseJsonDate('2025-01-08 13:44:39.708Z')
      });

      expect(objects.equalsMap(map1, map2, false)).toBeFalse();
      expect(objects.equalsMap(map1, map2, true)).toBeTrue();
    });
  });
});
