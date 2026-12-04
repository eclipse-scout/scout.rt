/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, LookupCall, LookupResult, LookupRow, scout, StaticLookupCall, typeName} from '../../src/index';
import {ActiveDummyLookupCall, DummyLookupCall} from '../../src/testing';

describe('StaticLookupCall', () => {

  const expectLookupRows = (result: LookupResult<any>) => expect(result.lookupRows.map(row => row.text));
  const assertNoSuccess = () => fail('call should have failed, but succeeded');
  const assertNoFailure = () => fail('call should have succeeded, but failed');

  let session: SandboxSession;

  beforeEach(() => {
    setFixtures(sandbox());
    session = sandboxSession();
    jasmine.Ajax.install();
    jasmine.clock().install();
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    jasmine.Ajax.uninstall();
  });

  it('filter: active only (default)', done => {
    let lookupCall = scout.create(ActiveDummyLookupCall, {
      session: session
    });

    expect(lookupCall.active).toBe(true);
    lookupCall.getAll().then(result => {
      expect(result.lookupRows.length).toBe(2);
      expect(result.lookupRows[0].text).toBe('Foo');
      expect(result.lookupRows[0].active).toBe(true);
      expect(result.lookupRows[1].text).toBe('Baz');
      expect(result.lookupRows[1].active).toBe(null); // active null is treated as true
      done();
    });
    jasmine.clock().tick(500);
  });

  it('filter: inactive only', done => {
    let lookupCall = scout.create(ActiveDummyLookupCall, {
      session: session,
      active: false
    });
    lookupCall.getAll().then(result => {
      expect(result.lookupRows.length).toBe(1);
      expect(result.lookupRows[0].text).toBe('Bar');
      expect(result.lookupRows[0].active).toBe(false);
      done();
    });
    jasmine.clock().tick(500);
  });

  it('filter: all', done => {
    let lookupCall = scout.create(ActiveDummyLookupCall, {
      session: session,
      active: null // = all
    });
    lookupCall.getAll().then(result => {
      expect(result.lookupRows.length).toBe(3);
      done();
    });
    jasmine.clock().tick(500);
  });

  it('filter: text', () => {
    let lookupCall = scout.create(DummyLookupCall, {
      session: session
    });

    const expectLookupRows = result => expect(result.lookupRows.map(row => row.text));

    lookupCall.getByText(undefined).then(result => expectLookupRows(result).toEqual(['Foo', 'Bar', 'Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText(null).then(result => expectLookupRows(result).toEqual(['Foo', 'Bar', 'Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText('').then(result => expectLookupRows(result).toEqual(['Foo', 'Bar', 'Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText('x').then(result => expectLookupRows(result).toEqual([]));
    jasmine.clock().tick(500);
    lookupCall.getByText('f').then(result => expectLookupRows(result).toEqual(['Foo']));
    jasmine.clock().tick(500);
    lookupCall.getByText('a').then(result => expectLookupRows(result).toEqual(['Bar', 'Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText('O').then(result => expectLookupRows(result).toEqual(['Foo']));
    jasmine.clock().tick(500);
    lookupCall.getByText('*a').then(result => expectLookupRows(result).toEqual(['Bar', 'Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText('*Ar').then(result => expectLookupRows(result).toEqual(['Bar']));
    jasmine.clock().tick(500);
    lookupCall.getByText('*a*z*').then(result => expectLookupRows(result).toEqual(['Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText('f*a').then(result => expectLookupRows(result).toEqual([]));
    jasmine.clock().tick(500);
    lookupCall.getByText('******************').then(result => expectLookupRows(result).toEqual(['Foo', 'Bar', 'Baz']));
    jasmine.clock().tick(500);
    lookupCall.getByText('.*').then(result => expectLookupRows(result).toEqual([]));
    jasmine.clock().tick(500);
    lookupCall.getByText('[').then(result => expectLookupRows(result).toEqual([]));
    jasmine.clock().tick(500);
  });

  it('filter: key', () => {
    let lookupCall = scout.create(DummyLookupCall, {
      session: session
    });

    lookupCall.getByKey(undefined).then(assertNoSuccess);
    jasmine.clock().tick(500);
    lookupCall.getByKey(null).then(assertNoSuccess);
    jasmine.clock().tick(500);
    lookupCall.getByKey(1).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKey(2).then(result => expectLookupRows(result).toEqual(['Bar'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKeys([1, 2]).then(result => expectLookupRows(result).toEqual(['Foo', 'Bar'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKeys([2, 1]).then(result => expectLookupRows(result).toEqual(['Bar', 'Foo'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKeys([3]).then(result => expectLookupRows(result).toEqual(['Baz'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKey(5).then(assertNoSuccess);
    jasmine.clock().tick(500);
  });

  it('filter: key (data object)', () => {
    @typeName('scout.SpecDo')
    class SpecDo extends BaseDoEntity {
      id: string;
    }

    class SpecLookupCall extends StaticLookupCall<SpecDo> {
      protected override _data(): any[] {
        return [
          [scout.create(SpecDo, {id: '1'}), 'Foo'],
          [scout.create(SpecDo, {id: '2'}), 'Bar'],
          [scout.create(SpecDo, {id: '3'}), 'Baz']
        ];
      }
    }

    const lookupCall = scout.create(SpecLookupCall, {session});

    lookupCall.getByKey(undefined).then(assertNoSuccess);
    jasmine.clock().tick(500);
    lookupCall.getByKey(null).then(assertNoSuccess);
    jasmine.clock().tick(500);
    lookupCall.getByKey(scout.create(SpecDo, {id: '1'})).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKey(scout.create(SpecDo, {id: '2'})).then(result => expectLookupRows(result).toEqual(['Bar'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKeys([scout.create(SpecDo, {id: '1'}), scout.create(SpecDo, {id: '2'})]).then(result => expectLookupRows(result).toEqual(['Foo', 'Bar'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKeys([scout.create(SpecDo, {id: '2'}), scout.create(SpecDo, {id: '1'})]).then(result => expectLookupRows(result).toEqual(['Bar', 'Foo'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKeys([scout.create(SpecDo, {id: '3'})]).then(result => expectLookupRows(result).toEqual(['Baz'])).catch(assertNoFailure);
    jasmine.clock().tick(500);
    lookupCall.getByKey(scout.create(SpecDo, {id: '5'})).then(assertNoSuccess);
    jasmine.clock().tick(500);
  });

  describe('hierarchical', () => {
    let lookupCall: LookupCall<number>;

    beforeEach(() => {
      class SpecLookupCall extends StaticLookupCall<number> {
        protected override _data(): any[] {
          return [
            [1, 'Foo'],
            [11, 'Foo-a', 1],
            [12, 'Foo-b', 1, false],
            [13, 'Foo-c', 1],
            [131, 'Foo-c1', 13],
            [132, 'Foo-c2', 13],
            [2, 'Bar', undefined, false],
            [21, 'Bar-a', 2],
            [22, 'Bar-b', 2, false],
            [221, 'Bar-b1', 22],
            [222, 'Bar-b2', 22, false],
            [23, 'Bar-c', 2],
            [3, 'Baz']
          ];
        }

        protected override _dataToLookupRow(data: any[], index?: number): LookupRow<number> {
          return scout.create(LookupRow<number>, {
            key: data[0],
            text: data[1],
            parentKey: data[2],
            active: data[3]
          });
        }
      }

      lookupCall = scout.create(SpecLookupCall, {
        session: session,
        hierarchical: true
      });
    });

    it('filter [active=true]', () => {
      lookupCall.getAll().then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-c', 'Baz'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(1).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(131).then(result => expectLookupRows(result).toEqual(['Foo-c1'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(2).then(result => expectLookupRows(result).toEqual(['Bar'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(22).then(result => expectLookupRows(result).toEqual(['Bar-b'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(222).then(result => expectLookupRows(result).toEqual(['Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(9999).then(assertNoSuccess);
      jasmine.clock().tick(500);
      lookupCall.getByKeys([222, 22, 2, 131, 1]).then(result => expectLookupRows(result).toEqual(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKeys([1, 9999]).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText(undefined).then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-c', 'Baz'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('x').then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('f').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Foo-c', 'Foo-c1', 'Foo-c2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('a').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-c', 'Baz'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('1').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-c', 'Foo-c1', 'Bar', 'Bar-b', 'Bar-b1'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('2').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-c', 'Foo-c2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(2).then(result => expectLookupRows(result).toEqual(['Bar-a', 'Bar-c'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(3).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(9999).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(null).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure); // by definition
    });

    it('filter [active=false]', () => {
      lookupCall.setActive(false);

      lookupCall.getAll().then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-b', 'Bar', 'Bar-b', 'Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(1).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(131).then(result => expectLookupRows(result).toEqual(['Foo-c1'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(2).then(result => expectLookupRows(result).toEqual(['Bar'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(22).then(result => expectLookupRows(result).toEqual(['Bar-b'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(222).then(result => expectLookupRows(result).toEqual(['Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(9999).then(assertNoSuccess);
      jasmine.clock().tick(500);
      lookupCall.getByKeys([222, 22, 2, 131, 1]).then(result => expectLookupRows(result).toEqual(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKeys([1, 9999]).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText(undefined).then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-b', 'Bar', 'Bar-b', 'Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('x').then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('f').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-b'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('a').then(result => expectLookupRows(result).toEqual(['Bar', 'Bar-b', 'Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('1').then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('2').then(result => expectLookupRows(result).toEqual(['Bar', 'Bar-b', 'Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(2).then(result => expectLookupRows(result).toEqual(['Bar-b'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(3).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(9999).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(null).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure); // by definition
    });

    it('filter [active=null]', () => {
      lookupCall.setActive(null);

      lookupCall.getAll().then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Foo-b', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-b2', 'Bar-c', 'Baz'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(1).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(131).then(result => expectLookupRows(result).toEqual(['Foo-c1'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(2).then(result => expectLookupRows(result).toEqual(['Bar'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(22).then(result => expectLookupRows(result).toEqual(['Bar-b'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(222).then(result => expectLookupRows(result).toEqual(['Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKey(9999).then(assertNoSuccess);
      jasmine.clock().tick(500);
      lookupCall.getByKeys([222, 22, 2, 131, 1]).then(result => expectLookupRows(result).toEqual(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByKeys([1, 9999]).then(result => expectLookupRows(result).toEqual(['Foo'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText(undefined).then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Foo-b', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-b2', 'Bar-c', 'Baz'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('x').then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('f').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Foo-b', 'Foo-c', 'Foo-c1', 'Foo-c2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('a').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-a', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-b2', 'Bar-c', 'Baz'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('1').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-c', 'Foo-c1', 'Bar', 'Bar-b', 'Bar-b1'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByText('2').then(result => expectLookupRows(result).toEqual(['Foo', 'Foo-c', 'Foo-c2', 'Bar', 'Bar-b', 'Bar-b2'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(2).then(result => expectLookupRows(result).toEqual(['Bar-a', 'Bar-b', 'Bar-c'])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(3).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(9999).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure);
      jasmine.clock().tick(500);
      lookupCall.getByRec(null).then(result => expectLookupRows(result).toEqual([])).catch(assertNoFailure); // by definition
    });
  });
});
