/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * AI Disclosure: This file was partially AI-generated.
 * The AI-generated portions are made available under CC0-1.0
 * and not subject to the project's licence.
 *
 * SPDX-License-Identifier: EPL-2.0 and CC0-1.0
 */
import {System, systems} from '../../src';
import {SystemsMock} from '../../src/testing';

describe('systems', () => {

  let systemsMapOrig: Map<string, System>;

  beforeAll(() => {
    systemsMapOrig = new Map(systems._systemsMap);
    // unregister mock installed by JasmineScout
    SystemsMock.unregister();
  });

  afterAll(() => {
    // re-register mock
    SystemsMock.register();
    systems._systemsMap = systemsMapOrig;
  });

  afterEach(() => {
    systems._systemsMap.clear();
  });

  describe('getOrCreate', () => {

    it('creates the main system if no name is given', () => {
      expect(systems.exists()).toBeFalse();
      const system = systems.getOrCreate();

      expect(system).toBeInstanceOf(System);
      expect(system.name).toBe(System.MAIN_SYSTEM);
      expect(system.baseUrl).toBe('api');
      expect(system.hasUiBackend).toBeTrue();
      expect(system.cancellable).toBeTrue();

      expect(systems.exists()).toBeTrue();
      expect(systems.get()).toBe(system);
      expect(systems.getOrCreate('')).toBe(system);
      expect(systems.getOrCreate(null)).toBe(system);
    });

    it('creates a system with given name', () => {
      const system = systems.getOrCreate('test');

      expect(system.name).toBe('test');
      expect(system.baseUrl).toBe('api');
      expect(system.hasUiBackend).toBeFalse();
      expect(system.cancellable).toBeTrue();

      expect(systems.exists('test')).toBeTrue();
      expect(systems.exists()).toBeFalse();
      expect(systems.get('test')).toBe(system);
    });

    it('returns the same instance on subsequent calls', () => {
      const system = systems.getOrCreate('test');

      expect(systems.getOrCreate('test')).toBe(system);
      expect(systems.getOrCreate('test', 'abc')).toBe(system);
      expect(systems.getOrCreate('test', {cancellable: false})).toBe(system);
      expect(systems._systemsMap.size).toBe(1);
    });

    describe('with base url', () => {

      it('creates a system with given base url', () => {
        const system = systems.getOrCreate('test', 'abc');
        expect(system.name).toBe('test');
        expect(system.baseUrl).toBe('abc');
      });

      it('updates the base url of an existing system', () => {
        const system = systems.getOrCreate('test', 'abc');
        systems.getOrCreate('test', 'xyz');
        expect(system.baseUrl).toBe('xyz');
      });

      it('keeps the base url of an existing system if no base url is given', () => {
        const system = systems.getOrCreate('test', 'abc');

        systems.getOrCreate('test');
        expect(system.baseUrl).toBe('abc');

        systems.getOrCreate('test', '');
        expect(system.baseUrl).toBe('abc');

        systems.getOrCreate('test', null);
        expect(system.baseUrl).toBe('abc');
      });

      it('keeps other properties of an existing system', () => {
        const system = systems.getOrCreate('test', {
          cancellable: false,
          endpointUrls: {
            a: 'a-url'
          }
        });

        systems.getOrCreate('test', 'xyz');
        expect(system.baseUrl).toBe('xyz');
        expect(system.cancellable).toBeFalse();
        expect(system.getEndpointUrl('a')).toBe('xyz/a-url');
      });
    });

    describe('with model', () => {

      it('creates a system with given model', () => {
        const system = systems.getOrCreate('test', {
          baseUrl: 'abc',
          hasUiBackend: true,
          cancellable: false,
          endpointUrls: {
            a: 'a-url'
          }
        });

        expect(system.name).toBe('test');
        expect(system.baseUrl).toBe('abc');
        expect(system.hasUiBackend).toBeTrue();
        expect(system.cancellable).toBeFalse();
        expect(system.getEndpointUrl('a')).toBe('abc/a-url');
      });

      it('uses defaults for an empty model', () => {
        const system = systems.getOrCreate('test', {});

        expect(system.name).toBe('test');
        expect(system.baseUrl).toBe('api');
        expect(system.hasUiBackend).toBeFalse();
        expect(system.cancellable).toBeTrue();
      });

      it('updates an existing system', () => {
        const system = systems.getOrCreate('test', {
          baseUrl: 'abc',
          endpointUrls: {
            a: 'a-url'
          }
        });
        systems.getOrCreate('test', {
          baseUrl: 'xyz',
          hasUiBackend: true,
          cancellable: false,
          endpointUrls: {
            b: 'b-url'
          }
        });

        expect(system.name).toBe('test');
        expect(system.baseUrl).toBe('xyz');
        expect(system.hasUiBackend).toBeTrue();
        expect(system.cancellable).toBeFalse();
        expect(system.getEndpointUrl('a')).toBe('xyz/a-url');
        expect(system.getEndpointUrl('b')).toBe('xyz/b-url');
      });

      it('keeps properties of an existing system that are not part of the model', () => {
        const system = systems.getOrCreate('test', {
          baseUrl: 'abc',
          cancellable: false
        });

        systems.getOrCreate('test', {});
        expect(system.baseUrl).toBe('abc');
        expect(system.cancellable).toBeFalse();

        systems.getOrCreate('test', {cancellable: true});
        expect(system.baseUrl).toBe('abc');
        expect(system.cancellable).toBeTrue();
      });
    });
  });

  describe('getByUrl', () => {

    it('returns undefined for an empty url', () => {
      expect(systems.getByUrl()).toBeUndefined();
      expect(systems.getByUrl(null)).toBeUndefined();
      expect(systems.getByUrl('')).toBeUndefined();
    });

    it('creates the main system if no system exists', () => {
      expect(systems.exists()).toBeFalse();

      const system = systems.getByUrl('api/foo');
      expect(systems.exists()).toBeTrue();
      expect(system).toBe(systems.get());
      expect(system.name).toBe(System.MAIN_SYSTEM);
    });

    it('creates the main system if another system exists', () => {
      const system = systems.getOrCreate('test', 'abc');
      expect(systems.exists()).toBeFalse();

      expect(systems.getByUrl('abc/foo')).toBe(system);
      expect(systems.exists()).toBeTrue();
      expect(system).not.toBe(systems.get());
      expect(system.name).not.toBe(System.MAIN_SYSTEM);
    });

    it('returns the system whose base url matches the start of the url', () => {
      const main = systems.getOrCreate();
      const test = systems.getOrCreate('test', 'test-api');
      const nested = systems.getOrCreate('nested', 'some/nested/api');

      expect(systems.getByUrl('api/foo')).toBe(main);
      expect(systems.getByUrl('api/foo/bar?a=b')).toBe(main);
      expect(systems.getByUrl('test-api/foo')).toBe(test);
      expect(systems.getByUrl('some/nested/api/foo')).toBe(nested);
    });

    it('returns the system if the url equals the base url', () => {
      const main = systems.getOrCreate();
      expect(systems.getByUrl('api')).toBe(main);
      expect(systems.getByUrl('api/')).toBe(main);
    });

    it('handles base urls with trailing slash', () => {
      const system = systems.getOrCreate('test', 'abc/');

      expect(systems.getByUrl('abc')).toBe(system);
      expect(systems.getByUrl('abc/')).toBe(system);
      expect(systems.getByUrl('abc/foo')).toBe(system);
      expect(systems.getByUrl('abcd/foo')).toBeUndefined();
    });

    it('does not match if the base url is only a prefix of the first path segment', () => {
      const system = systems.getOrCreate('test', 'api-foo');

      expect(systems.getByUrl('api-foo/bar')).toBe(system);
      expect(systems.getByUrl('api-foo-bar')).toBeUndefined();
      expect(systems.getByUrl('api-foo-bar/baz')).toBeUndefined();
      expect(systems.getByUrl('api-fo')).toBeUndefined();
    });

    it('returns undefined if no system matches', () => {
      systems.getOrCreate();
      systems.getOrCreate('test', 'abc');

      expect(systems.getByUrl('xyz/foo')).toBeUndefined();
      expect(systems.getByUrl('res/config-properties.json')).toBeUndefined();
      expect(systems.getByUrl('foo/api/bar')).toBeUndefined();
    });

    it('reflects base url changes of a system', () => {
      const system = systems.getOrCreate('test', 'abc');
      expect(systems.getByUrl('abc/foo')).toBe(system);

      system.setBaseUrl('xyz');
      expect(systems.getByUrl('abc/foo')).toBeUndefined();
      expect(systems.getByUrl('xyz/foo')).toBe(system);
    });
  });
});
