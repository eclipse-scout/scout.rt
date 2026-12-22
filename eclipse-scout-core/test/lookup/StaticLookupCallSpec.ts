/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {BaseDoEntity, LookupResult, LookupRow, scout, StaticLookupCall, typeName} from '../../src/index';
import {ActiveDummyLookupCall, DummyLookupCall} from '../../src/testing';

describe('StaticLookupCall', () => {

  function toLookupRowTexts(result: LookupResult<any>): string[] {
    return result.lookupRows.map(row => row.text);
  }

  let session: SandboxSession;

  beforeEach(() => {
    setFixtures(sandbox());
    session = sandboxSession();
  });

  it('filter: active only (default)', async () => {
    let lookupCall = scout.create(ActiveDummyLookupCall, {
      session: session,
      delay: 0
    });
    expect(lookupCall.active).toBe(true);

    await lookupCall.getAll().then(result => {
      expect(result.lookupRows.length).toBe(2);
      expect(result.lookupRows[0].text).toBe('Foo');
      expect(result.lookupRows[0].active).toBe(true);
      expect(result.lookupRows[1].text).toBe('Baz');
      expect(result.lookupRows[1].active).toBe(null); // active null is treated as true
    });
  });

  it('filter: inactive only', async () => {
    let lookupCall = scout.create(ActiveDummyLookupCall, {
      session: session,
      delay: 0,
      active: false
    });

    await lookupCall.getAll().then(result => {
      expect(result.lookupRows.length).toBe(1);
      expect(result.lookupRows[0].text).toBe('Bar');
      expect(result.lookupRows[0].active).toBe(false);
    });
  });

  it('filter: all', async () => {
    let lookupCall = scout.create(ActiveDummyLookupCall, {
      session: session,
      delay: 0,
      active: null // = all
    });

    await expectAsync(lookupCall.getAll().then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz']);
  });

  it('filter: text', async () => {
    let lookupCall = scout.create(DummyLookupCall, {
      session: session,
      delay: 0
    });

    await expectAsync(lookupCall.getByText(undefined).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz']);
    await expectAsync(lookupCall.getByText(null).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz']);
    await expectAsync(lookupCall.getByText('').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz']);
    await expectAsync(lookupCall.getByText('x').then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByText('f').then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
    await expectAsync(lookupCall.getByText('a').then(toLookupRowTexts)).toBeResolvedTo(['Bar', 'Baz']);
    await expectAsync(lookupCall.getByText('O').then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
    await expectAsync(lookupCall.getByText('*a').then(toLookupRowTexts)).toBeResolvedTo(['Bar', 'Baz']);
    await expectAsync(lookupCall.getByText('*Ar').then(toLookupRowTexts)).toBeResolvedTo(['Bar']);
    await expectAsync(lookupCall.getByText('*a*z*').then(toLookupRowTexts)).toBeResolvedTo(['Baz']);
    await expectAsync(lookupCall.getByText('f*a').then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByText('******************').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz']);
    await expectAsync(lookupCall.getByText('.*').then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByText('[').then(toLookupRowTexts)).toBeResolvedTo([]);
  });

  it('filter: key', async () => {
    let lookupCall = scout.create(DummyLookupCall, {
      session: session,
      delay: 0
    });

    await expectAsync(lookupCall.getByKey(undefined).then(toLookupRowTexts)).toBeRejected();
    await expectAsync(lookupCall.getByKey(null).then(toLookupRowTexts)).toBeRejected();
    await expectAsync(lookupCall.getByKey(1).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
    await expectAsync(lookupCall.getByKey(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar']);
    await expectAsync(lookupCall.getByKey(3).then(toLookupRowTexts)).toBeResolvedTo(['Baz']);
    await expectAsync(lookupCall.getByKey(9999).then(toLookupRowTexts)).toBeRejected();

    await expectAsync(lookupCall.getByKeys(undefined).then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByKeys(null).then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByKeys([]).then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByKeys([1, 2]).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar']);
    await expectAsync(lookupCall.getByKeys([2, 1]).then(toLookupRowTexts)).toBeResolvedTo(['Bar', 'Foo']);
    await expectAsync(lookupCall.getByKeys([3]).then(toLookupRowTexts)).toBeResolvedTo(['Baz']);
    await expectAsync(lookupCall.getByKeys([3, 9999, null, 1]).then(toLookupRowTexts)).toBeResolvedTo(['Baz', 'Foo']);
  });

  it('filter: key (data object)', async () => {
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

    await expectAsync(lookupCall.getByKey(undefined).then(toLookupRowTexts)).toBeRejected();
    await expectAsync(lookupCall.getByKey(null).then(toLookupRowTexts)).toBeRejected();
    await expectAsync(lookupCall.getByKey(scout.create(SpecDo, {id: '1'})).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
    await expectAsync(lookupCall.getByKey(scout.create(SpecDo, {id: '2'})).then(toLookupRowTexts)).toBeResolvedTo(['Bar']);
    await expectAsync(lookupCall.getByKey(scout.create(SpecDo, {id: '3'})).then(toLookupRowTexts)).toBeResolvedTo(['Baz']);
    await expectAsync(lookupCall.getByKey(scout.create(SpecDo, {id: '9999'})).then(toLookupRowTexts)).toBeRejected();

    await expectAsync(lookupCall.getByKeys(undefined).then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByKeys(null).then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByKeys([]).then(toLookupRowTexts)).toBeResolvedTo([]);
    await expectAsync(lookupCall.getByKeys([scout.create(SpecDo, {id: '1'}), scout.create(SpecDo, {id: '2'})]).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar']);
    await expectAsync(lookupCall.getByKeys([scout.create(SpecDo, {id: '2'}), scout.create(SpecDo, {id: '1'})]).then(toLookupRowTexts)).toBeResolvedTo(['Bar', 'Foo']);
    await expectAsync(lookupCall.getByKeys([scout.create(SpecDo, {id: '3'})]).then(toLookupRowTexts)).toBeResolvedTo(['Baz']);
    await expectAsync(lookupCall.getByKeys([scout.create(SpecDo, {id: '3'}), scout.create(SpecDo, {id: '9999'}), null, scout.create(SpecDo, {id: '1'})]).then(toLookupRowTexts)).toBeResolvedTo(['Baz', 'Foo']);
  });

  describe('hierarchical', () => {
    let lookupCall: StaticLookupCall<number>;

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

    it('filter [active=true]', async () => {
      await expectAsync(lookupCall.getAll().then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-c', 'Baz']);

      await expectAsync(lookupCall.getByKey(1).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
      await expectAsync(lookupCall.getByKey(131).then(toLookupRowTexts)).toBeResolvedTo(['Foo-c1']);
      await expectAsync(lookupCall.getByKey(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar']);
      await expectAsync(lookupCall.getByKey(22).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b']);
      await expectAsync(lookupCall.getByKey(222).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2']);
      await expectAsync(lookupCall.getByKey(9999).then(toLookupRowTexts)).toBeRejected();

      await expectAsync(lookupCall.getByKeys([222, 22, 2, 131, 1]).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo']);
      await expectAsync(lookupCall.getByKeys([1, 9999]).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);

      await expectAsync(lookupCall.getByText(undefined).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-c', 'Baz']);
      await expectAsync(lookupCall.getByText('x').then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByText('f').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-c', 'Foo-c1', 'Foo-c2']);
      await expectAsync(lookupCall.getByText('a').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-c', 'Baz']);
      await expectAsync(lookupCall.getByText('c').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-c']);
      await expectAsync(lookupCall.getByText('1').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c1', 'Bar', 'Bar-b', 'Bar-b1']);
      await expectAsync(lookupCall.getByText('2').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c2']);

      await expectAsync(lookupCall.getByRec(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar-a', 'Bar-c']);
      await expectAsync(lookupCall.getByRec(3).then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByRec(9999).then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByRec(null).then(toLookupRowTexts)).toBeResolvedTo([]); // by definition
    });

    it('filter [active=false]', async () => {
      lookupCall.setActive(false);

      await expectAsync(lookupCall.getAll().then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-b', 'Bar', 'Bar-b', 'Bar-b2']);

      await expectAsync(lookupCall.getByKey(1).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
      await expectAsync(lookupCall.getByKey(131).then(toLookupRowTexts)).toBeResolvedTo(['Foo-c1']);
      await expectAsync(lookupCall.getByKey(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar']);
      await expectAsync(lookupCall.getByKey(22).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b']);
      await expectAsync(lookupCall.getByKey(222).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2']);
      await expectAsync(lookupCall.getByKey(9999).then(toLookupRowTexts)).toBeRejected();

      await expectAsync(lookupCall.getByKeys([222, 22, 2, 131, 1]).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo']);
      await expectAsync(lookupCall.getByKeys([1, 9999]).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);

      await expectAsync(lookupCall.getByText(undefined).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-b', 'Bar', 'Bar-b', 'Bar-b2']);
      await expectAsync(lookupCall.getByText('x').then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByText('f').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-b']);
      await expectAsync(lookupCall.getByText('a').then(toLookupRowTexts)).toBeResolvedTo(['Bar', 'Bar-b', 'Bar-b2']);
      await expectAsync(lookupCall.getByText('c').then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByText('1').then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByText('2').then(toLookupRowTexts)).toBeResolvedTo(['Bar', 'Bar-b', 'Bar-b2']);

      await expectAsync(lookupCall.getByRec(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b']);
      await expectAsync(lookupCall.getByRec(3).then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByRec(9999).then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByRec(null).then(toLookupRowTexts)).toBeResolvedTo([]); // by definition
    });

    it('filter [active=null]', async () => {
      lookupCall.setActive(null);

      await expectAsync(lookupCall.getAll().then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-b', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-b2', 'Bar-c', 'Baz']);

      await expectAsync(lookupCall.getByKey(1).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
      await expectAsync(lookupCall.getByKey(131).then(toLookupRowTexts)).toBeResolvedTo(['Foo-c1']);
      await expectAsync(lookupCall.getByKey(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar']);
      await expectAsync(lookupCall.getByKey(22).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b']);
      await expectAsync(lookupCall.getByKey(222).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2']);
      await expectAsync(lookupCall.getByKey(9999).then(toLookupRowTexts)).toBeRejected();

      await expectAsync(lookupCall.getByKeys([222, 22, 2, 131, 1]).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo']);
      await expectAsync(lookupCall.getByKeys([1, 9999]).then(toLookupRowTexts)).toBeResolvedTo(['Foo']);

      await expectAsync(lookupCall.getByText(undefined).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-b', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-b2', 'Bar-c', 'Baz']);
      await expectAsync(lookupCall.getByText('x').then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByText('f').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-b', 'Foo-c', 'Foo-c1', 'Foo-c2']);
      await expectAsync(lookupCall.getByText('a').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Bar', 'Bar-a', 'Bar-b', 'Bar-b1', 'Bar-b2', 'Bar-c', 'Baz']);
      await expectAsync(lookupCall.getByText('c').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c1', 'Foo-c2', 'Bar', 'Bar-c']);
      await expectAsync(lookupCall.getByText('1').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c1', 'Bar', 'Bar-b', 'Bar-b1']);
      await expectAsync(lookupCall.getByText('2').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c2', 'Bar', 'Bar-b', 'Bar-b2']);

      await expectAsync(lookupCall.getByRec(2).then(toLookupRowTexts)).toBeResolvedTo(['Bar-a', 'Bar-b', 'Bar-c']);
      await expectAsync(lookupCall.getByRec(3).then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByRec(9999).then(toLookupRowTexts)).toBeResolvedTo([]);
      await expectAsync(lookupCall.getByRec(null).then(toLookupRowTexts)).toBeResolvedTo([]); // by definition
    });

    it('adds parent rows and child rows of matching rows', async () => {
      lookupCall.refreshData([
        [1, 'Foo'],
        [11, 'Bar', 1],
        [111, 'Baz-1', 11],
        [112, 'Baz-2', 11]
      ]);

      // parent and child rows
      expect(lookupCall.loadIncremental).toBe(false);
      await expectAsync(lookupCall.getByText('foo').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz-1', 'Baz-2']);
      await expectAsync(lookupCall.getByText('bar').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz-1', 'Baz-2']);
      await expectAsync(lookupCall.getByText('1').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz-1']);

      // parent rows only
      lookupCall.setLoadIncremental(true);
      expect(lookupCall.loadIncremental).toBe(true);
      await expectAsync(lookupCall.getByText('foo').then(toLookupRowTexts)).toBeResolvedTo(['Foo']);
      await expectAsync(lookupCall.getByText('bar').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar']);
      await expectAsync(lookupCall.getByText('1').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Bar', 'Baz-1']);
    });

    it('limits number of result rows', async () => {
      lookupCall.setActive(null);
      lookupCall.setMaxRowCount(3);

      await expectAsync(lookupCall.getAll().then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-b']);

      await expectAsync(lookupCall.getByKeys([222, 22, 2, 131, 1]).then(toLookupRowTexts)).toBeResolvedTo(['Bar-b2', 'Bar-b', 'Bar', 'Foo-c1', 'Foo']);

      await expectAsync(lookupCall.getByText(undefined).then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Foo-b']);
      await expectAsync(lookupCall.getByText('a').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-a', 'Bar']);
      await expectAsync(lookupCall.getByText('c').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c1']);
      await expectAsync(lookupCall.getByText('1').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c1']);
      await expectAsync(lookupCall.getByText('2').then(toLookupRowTexts)).toBeResolvedTo(['Foo', 'Foo-c', 'Foo-c2']);
    });
  });

  it('returns new lookup row instances for every call', async () => {
    let lookupCall = scout.create(DummyLookupCall, {
      session: session,
      delay: 0
    });

    let rows1 = await lookupCall.getAll().then(result => result.lookupRows);
    let rows2 = await lookupCall.getAll().then(result => result.lookupRows);
    expect(rows2.length).toBe(rows1.length);
    expect(rows2[0].key).toBe(rows1[0].key);
    expect(rows2[0]).not.toBe(rows1[0]);

    rows1 = await lookupCall.getByText('a').then(result => result.lookupRows);
    rows2 = await lookupCall.getByText('a').then(result => result.lookupRows);
    expect(rows2.length).toBe(rows1.length);
    expect(rows2[0].key).toBe(rows1[0].key);
    expect(rows2[0]).not.toBe(rows1[0]);

    rows1 = await lookupCall.getByKey(2).then(result => result.lookupRows);
    rows2 = await lookupCall.getByKey(2).then(result => result.lookupRows);
    expect(rows2.length).toBe(rows1.length);
    expect(rows2[0].key).toBe(rows1[0].key);
    expect(rows2[0]).not.toBe(rows1[0]);

    rows1 = await lookupCall.getByRec(1).then(result => result.lookupRows);
    rows2 = await lookupCall.getByRec(1).then(result => result.lookupRows);
    expect(rows2.length).toBe(rows1.length);
    expect(rows2[0].key).toBe(rows1[0].key);
    expect(rows2[0]).not.toBe(rows1[0]);
  });
});
