/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {AbortError, AjaxCall, Deferred, LookupResult, RestLookupCall, scout} from '../../src/index';

describe('RestLookupCall', () => {

  let session: SandboxSession;

  class SpecRestLookupCall extends RestLookupCall<number> {
    declare _restriction: Record<string, any>;
    declare _ajaxCall: AjaxCall;
    declare _deferred: Deferred<LookupResult<number>>;

    override _call(): Promise<LookupResult<number>> {
      return super._call();
    }

    override _getRestrictionForAjaxCall(): Record<string, any> {
      return super._getRestrictionForAjaxCall();
    }
  }

  beforeEach(() => {
    setFixtures(sandbox());
    session = sandboxSession();
  });

  it('applies custom restriction only to the clone', () => {
    const lookupCall = scout.create(SpecRestLookupCall, {
      session: session,
      resourceUrl: 'test-api/dummy',
      maxRowCount: 777
    });
    spyOn(lookupCall, '_call'); // <-- disable the ajax call in this test

    const expectedDefaultRestriction = {
      active: lookupCall.active,
      maxRowCount: lookupCall.maxRowCount
    };

    expect(lookupCall.restriction).toBeNull();
    expect(lookupCall._restriction).toBeNull();

    const cloneAll = lookupCall.cloneForAll();
    expect(cloneAll.restriction).toBeNull();
    expect(cloneAll._restriction).toBeNull();
    cloneAll.addRestriction('myProperty', 'someValue');
    cloneAll.execute();
    expect(cloneAll._getRestrictionForAjaxCall()).toEqual({
      ...expectedDefaultRestriction,
      myProperty: 'someValue'
    });

    const cloneText = lookupCall.cloneForText('xyz');
    expect(cloneText.restriction).toBeNull();
    expect(cloneText._restriction).toBeNull();
    expect(cloneText.searchText).toBe('xyz'); // not (yet) on the restriction!
    cloneText.addRestriction('myProperty', 'someValue');
    cloneText.execute();
    expect(cloneText._getRestrictionForAjaxCall()).toEqual({
      ...expectedDefaultRestriction,
      text: 'xyz',
      myProperty: 'someValue'
    });

    const cloneRec = lookupCall.cloneForRec(789);
    expect(cloneRec.restriction).toBeNull();
    expect(cloneRec._restriction).toBeNull();
    expect(cloneRec.parentKey).toBe(789); // not (yet) on the restriction!
    cloneRec.addRestriction('myProperty', 'someValue');
    // TODO uncomment the lines marked with '<--' when getByRec() is implemented for RestLookupCall.js!
    // cloneRec.execute(); <-- uncomment
    expect(cloneRec._getRestrictionForAjaxCall()).toEqual({
      ...expectedDefaultRestriction,
      // parentKey: 789, <-- uncomment
      myProperty: 'someValue'
    });

    const cloneKey = lookupCall.cloneForKey(123);
    expect(cloneKey.restriction).toBeNull();
    expect(cloneKey._restriction).toBeNull();
    expect(cloneKey.key).toBe(123); // not (yet) on the restriction!
    cloneKey.addRestriction('myProperty', 'someValue');
    cloneKey.execute();
    expect(cloneKey._getRestrictionForAjaxCall()).toEqual({
      ids: [123],
      myProperty: 'someValue'
    });

    const cloneKeys = lookupCall.cloneForKeys([123, 456]);
    expect(cloneKeys.restriction).toBeNull();
    expect(cloneKeys._restriction).toBeNull();
    expect(cloneKeys.keys).toEqual([123, 456]); // not (yet) on the restriction!
    cloneKeys.addRestriction('myProperty', 'someValue');
    cloneKeys.execute();
    expect(cloneKeys._getRestrictionForAjaxCall()).toEqual({
      ids: [123, 456],
      myProperty: 'someValue'
    });

    // Check template again (must not have been altered)
    expect(lookupCall.restriction).toBeNull();
    expect(lookupCall._restriction).toBeNull();
  });

  it('applies restrictions in the expected order', () => {
    // This test asserts that the following precedence rules are applies then creating the final restriction object:
    // 1. Restrictions automatically applied to all clones after their creation in the respective cloneFor method.
    // 2. Restrictions predefined in the model property 'restriction', shared by all clones.
    // 3. Restrictions applied to clones programmatically, e.g. during a 'prepareLookupCall' event.
    // 4. Hard-coded properties that are fundamental to the respective queryBy mode (cannot be overridden).

    let model = {
      session: session,
      resourceUrl: 'test-api/dummy',
      maxRowCount: 777, // will be overwritten
      active: true, // will be ignored
      myProperty: 'one', // will be ignored
      myIgnoredProperty: 'three', // will be ignored
      restriction: {
        active: false,
        maxRowCount: 888,
        myProperty: 'two',
        myDefaultProperty: 'three'
      }
    };
    const lookupCall = scout.create(SpecRestLookupCall, model);
    spyOn(lookupCall, '_call'); // <-- disable the ajax call in this test

    const expectedModelRestriction = {
      active: false,
      maxRowCount: 888,
      myProperty: 'two',
      myDefaultProperty: 'three'
    };

    expect(lookupCall.restriction).toEqual(expectedModelRestriction);
    expect(lookupCall._restriction).toBeNull();

    const cloneAll = lookupCall.cloneForAll();
    expect(cloneAll.restriction).toEqual(expectedModelRestriction);
    expect(cloneAll._restriction).toBeNull(); // all the default restrictions were already declared in the 'restriction' model object
    cloneAll.addRestriction('myProperty', 'someValue');
    cloneAll.addRestriction('myProperty2', 'someOtherValue');
    cloneAll.execute();
    expect(cloneAll._getRestrictionForAjaxCall()).toEqual({
      ...expectedModelRestriction,
      myProperty: 'someValue',
      myProperty2: 'someOtherValue'
    });

    const cloneText = lookupCall.cloneForText('xyz');
    expect(cloneText.restriction).toEqual(expectedModelRestriction);
    expect(cloneText._restriction).toBeNull(); // all the default restrictions were already declared in the 'restriction' model object
    expect(cloneText.searchText).toBe('xyz'); // not (yet) on the restriction!
    cloneText.addRestriction('myProperty', 'someValue');
    cloneText.addRestriction('myProperty2', 'someOtherValue');
    cloneText.addRestriction('text', 'wrong'); // will be ignored
    cloneText.execute();
    expect(cloneText._getRestrictionForAjaxCall()).toEqual({
      ...expectedModelRestriction,
      text: 'xyz',
      myProperty: 'someValue',
      myProperty2: 'someOtherValue'
    });

    const cloneRec = lookupCall.cloneForRec(789);
    expect(cloneRec.restriction).toEqual(expectedModelRestriction);
    expect(cloneRec._restriction).toBeNull(); // all the default restrictions were already declared in the 'restriction' model object
    expect(cloneRec.parentKey).toBe(789); // not (yet) on the restriction!
    cloneRec.addRestriction('myProperty', 'someValue');
    cloneRec.addRestriction('myProperty2', 'someOtherValue');
    // TODO uncomment the lines marked with '<--' when getByRec() is implemented for RestLookupCall.js!
    // cloneRec.execute(); <-- uncomment
    expect(cloneRec._getRestrictionForAjaxCall()).toEqual({
      ...expectedModelRestriction,
      // parentKey: 789, <-- uncomment
      myProperty: 'someValue',
      myProperty2: 'someOtherValue'
    });

    const cloneKey = lookupCall.cloneForKey(123);
    expect(cloneKey.restriction).toEqual(expectedModelRestriction);
    expect(cloneKey._restriction).toBeNull();
    expect(cloneKey.key).toBe(123); // not (yet) on the restriction!
    cloneKey.addRestriction('myProperty', 'someValue');
    cloneKey.addRestriction('myProperty2', 'someOtherValue');
    cloneKey.addRestriction('ids', [666, 999]); // will be ignored
    cloneKey.execute();
    expect(cloneKey._getRestrictionForAjaxCall()).toEqual({
      ...expectedModelRestriction,
      ids: [123],
      myProperty: 'someValue',
      myProperty2: 'someOtherValue'
    });

    const cloneKeys = lookupCall.cloneForKeys([123, 456]);
    expect(cloneKeys.restriction).toEqual(expectedModelRestriction);
    expect(cloneKeys._restriction).toBeNull();
    expect(cloneKeys.keys).toEqual([123, 456]); // not (yet) on the restriction!
    cloneKeys.addRestriction('myProperty', 'someValue');
    cloneKeys.addRestriction('myProperty2', 'someOtherValue');
    cloneKeys.addRestriction('ids', [666, 999]); // will be ignored
    cloneKeys.execute();
    expect(cloneKeys._getRestrictionForAjaxCall()).toEqual({
      ...expectedModelRestriction,
      ids: [123, 456],
      myProperty: 'someValue',
      myProperty2: 'someOtherValue'
    });

    // Check template again (must not have been altered)
    expect(lookupCall.restriction).toEqual(expectedModelRestriction);
    expect(lookupCall._restriction).toBeNull();
  });

  it('applies the active and maxRowCount to the resulting ajax restriction', () => {
    const lookupCall = scout.create(SpecRestLookupCall, {
      session: session,
      resourceUrl: 'test-api/dummy',
      maxRowCount: 777,
      active: false
    });
    spyOn(lookupCall, '_call'); // <-- disable the ajax call in this test

    expect(lookupCall.active).toBe(false);
    expect(lookupCall.maxRowCount).toBe(777);
    expect(lookupCall.restriction).toBeNull();
    expect(lookupCall._restriction).toBeNull();

    lookupCall.setActive(null);
    lookupCall.setMaxRowCount(888);
    expect(lookupCall.restriction).toBeNull();
    expect(lookupCall._restriction).toBeNull();

    const cloneAll = lookupCall.cloneForAll();
    expect(cloneAll.restriction).toBeNull();
    expect(cloneAll._restriction).toBeNull();
    expect(cloneAll._getRestrictionForAjaxCall()).toEqual({
      active: null,
      maxRowCount: 888
    });
    cloneAll.addRestriction('myProperty', 'someValue');
    cloneAll.setActive(true);
    cloneAll.setMaxRowCount(999);
    cloneAll.execute();
    expect(cloneAll.restriction).toBeNull();
    expect(cloneAll._restriction).toEqual({
      myProperty: 'someValue'
    });
    expect(cloneAll._getRestrictionForAjaxCall()).toEqual({
      active: true,
      maxRowCount: 999,
      myProperty: 'someValue'
    });

    const cloneText = lookupCall.cloneForText('xyz');
    expect(cloneText.restriction).toBeNull();
    expect(cloneText._restriction).toBeNull();
    expect(cloneText._getRestrictionForAjaxCall()).toEqual({
      active: null,
      maxRowCount: 888
    });
    cloneText.addRestriction('myProperty', 'someValue');
    cloneText.addRestriction('text', 'wrong'); // will be ignored
    cloneText.addRestriction('active', false); // will _not_ be ignored
    cloneText.addRestriction('maxRowCount', 666); // will _not_ be ignored
    cloneText.setActive(true); // will be ignored
    cloneText.setMaxRowCount(999); // will be ignored
    cloneText.execute();
    expect(cloneText.restriction).toBeNull();
    expect(cloneText._restriction).toEqual({
      active: false,
      maxRowCount: 666,
      myProperty: 'someValue',
      text: 'xyz'
    });
    expect(cloneText._getRestrictionForAjaxCall()).toEqual({
      active: false,
      maxRowCount: 666,
      myProperty: 'someValue',
      text: 'xyz'
    });

    // Check template again (must not have been altered)
    expect(lookupCall.restriction).toBeNull();
    expect(lookupCall._restriction).toBeNull();
  });

  it('evaluates function restriction values', () => {
    const lookupCall = scout.create(SpecRestLookupCall, {
      session: session,
      resourceUrl: 'test-api/dummy',
      restriction: {
        dyn1: () => 'abc'.toUpperCase(),
        arr1: ['one', 'two', 'three'],
        arr2: () => ['one', 'two', 'three'],
        arr3: [
          () => 'one',
          () => null,
          () => ['two', 'three']
        ]
      }
    });
    spyOn(lookupCall, '_call'); // <-- disable the ajax call in this test

    const expectedDefaultRestriction = {
      active: true,
      maxRowCount: lookupCall.maxRowCount
    };

    const cloneAll = lookupCall.cloneForAll();
    cloneAll.addRestriction('dyn2', () => '123'.split('').reverse().join('-'));
    cloneAll.addRestriction('dyn3', () => null); // will be ignored
    cloneAll.addRestriction('dyn4', () => undefined); // will be ignored
    cloneAll.addRestriction('dyn5', () => 0);
    cloneAll.addRestriction('dyn6', () => false);
    cloneAll.addRestriction('dyn7', () => '');
    cloneAll.execute();
    expect(cloneAll._getRestrictionForAjaxCall()).toEqual({
      ...expectedDefaultRestriction,
      dyn1: 'ABC',
      dyn2: '3-2-1',
      dyn5: 0,
      dyn6: false,
      dyn7: '',
      arr1: ['one', 'two', 'three'],
      arr2: ['one', 'two', 'three'],
      arr3: ['one', 'two', 'three']
    });
  });

  it('aborts calls', async () => {
    let lookupCall = scout.create(SpecRestLookupCall, {
      session: session,
      resourceUrl: 'test-api/dummy'
    });

    expect(lookupCall._deferred).toBeNull();
    expect(lookupCall._ajaxCall).toBeNull();

    // abort does nothing if _deferred and _ajaxCall are null
    lookupCall.abort();

    // call lookup and abort again
    const promise = lookupCall.getAll();
    expect(lookupCall._deferred).not.toBeNull();
    expect(lookupCall._deferred.state()).toBe('pending');
    expect(lookupCall._ajaxCall).not.toBeNull();
    expect(lookupCall._ajaxCall.aborted).toBeFalse();

    // abort rejects _deferred and aborts _ajaxCall
    lookupCall.abort();
    expect(lookupCall._deferred).not.toBeNull();
    expect(lookupCall._deferred.state()).toBe('rejected');
    expect(lookupCall._ajaxCall).not.toBeNull();
    expect(lookupCall._ajaxCall.aborted).toBeTrue();
    await expectAsync(promise).toBeRejectedWith(new AbortError());
  });
});
