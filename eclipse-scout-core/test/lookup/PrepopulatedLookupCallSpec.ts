/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, LookupCall, LookupResult, LookupRow, PrepopulatedLookupCall, scout, typeName} from '../../src/index';

describe('PrepopulatedLookupCall', () => {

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
    let lookupRows = [
      scout.create(LookupRow, {key: 1, text: 'Foo', active: true}),
      scout.create(LookupRow, {key: 2, text: 'Bar', active: false}),
      scout.create(LookupRow, {key: 3, text: 'Baz', active: null})
    ];
    let lookupCall = scout.create(PrepopulatedLookupCall, {
      session: session,
      lookupRows: lookupRows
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
    let lookupRows = [
      scout.create(LookupRow, {key: 1, text: 'Foo', active: true}),
      scout.create(LookupRow, {key: 2, text: 'Bar', active: false}),
      scout.create(LookupRow, {key: 3, text: 'Baz', active: null})
    ];
    let lookupCall = scout.create(PrepopulatedLookupCall, {
      session: session,
      lookupRows: lookupRows,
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
    let lookupRows = [
      scout.create(LookupRow, {key: 1, text: 'Foo', active: true}),
      scout.create(LookupRow, {key: 2, text: 'Bar', active: false}),
      scout.create(LookupRow, {key: 3, text: 'Baz', active: null})
    ];
    let lookupCall = scout.create(PrepopulatedLookupCall, {
      session: session,
      lookupRows: lookupRows,
      active: null // = all
    });

    lookupCall.getAll().then(result => {
      expect(result.lookupRows.length).toBe(3);
      done();
    });
    jasmine.clock().tick(500);
  });

  it('filter: text', () => {
    let lookupRows = [
      scout.create(LookupRow, {key: 1, text: 'Foo'}),
      scout.create(LookupRow, {key: 2, text: 'Bar'}),
      scout.create(LookupRow, {key: 3, text: 'Baz'})
    ];
    let lookupCall = scout.create(PrepopulatedLookupCall, {
      session: session,
      lookupRows: lookupRows
    });

    lookupCall.getByText(undefined).then(result => expectLookupRows(result).toEqual(['Foo', 'Bar', 'Baz']));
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
    let lookupRows = [
      scout.create(LookupRow, {key: 1, text: 'Foo'}),
      scout.create(LookupRow, {key: 2, text: 'Bar'}),
      scout.create(LookupRow, {key: 3, text: 'Baz'})
    ];
    let lookupCall = scout.create(PrepopulatedLookupCall, {
      session: session,
      lookupRows: lookupRows
    });

    lookupCall.getByKey(undefined).then(assertNoSuccess);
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

    let lookupRows = [
      scout.create(LookupRow, {key: scout.create(SpecDo, {id: '1'}), text: 'Foo'}),
      scout.create(LookupRow, {key: scout.create(SpecDo, {id: '2'}), text: 'Bar'}),
      scout.create(LookupRow, {key: scout.create(SpecDo, {id: '3'}), text: 'Baz'})
    ];
    let lookupCall = scout.create(PrepopulatedLookupCall, {
      session: session,
      lookupRows: lookupRows
    });

    lookupCall.getByKey(undefined).then(assertNoSuccess);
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
      lookupCall = scout.create(PrepopulatedLookupCall<number>, {
        session: session,
        lookupRows: [
          scout.create(LookupRow, {key: 1, text: 'Foo'}),
          scout.create(LookupRow, {key: 11, text: 'Foo-a', parentKey: 1}),
          scout.create(LookupRow, {key: 12, text: 'Foo-b', parentKey: 1, active: false}),
          scout.create(LookupRow, {key: 13, text: 'Foo-c', parentKey: 1}),
          scout.create(LookupRow, {key: 131, text: 'Foo-c1', parentKey: 13}),
          scout.create(LookupRow, {key: 132, text: 'Foo-c2', parentKey: 13}),
          scout.create(LookupRow, {key: 2, text: 'Bar', active: false}),
          scout.create(LookupRow, {key: 21, text: 'Bar-a', parentKey: 2}),
          scout.create(LookupRow, {key: 22, text: 'Bar-b', parentKey: 2, active: false}),
          scout.create(LookupRow, {key: 221, text: 'Bar-b1', parentKey: 22}),
          scout.create(LookupRow, {key: 222, text: 'Bar-b2', parentKey: 22, active: false}),
          scout.create(LookupRow, {key: 23, text: 'Bar-c', parentKey: 2}),
          scout.create(LookupRow, {key: 3, text: 'Baz'})
        ],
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
