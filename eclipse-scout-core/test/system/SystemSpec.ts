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
import {System} from '../../src';

describe('System', () => {

  describe('init', () => {

    it('correctly initializes', () => {
      let system = new System();
      system.init({
        name: 'test',
        baseUrl: 'abc/',
        hasUiBackend: true,
        endpointUrls: {
          a: null,
          b: undefined,
          c: '/rel/',
          d: 'rel2'
        }
      });
      expect(system.name).toBe('test');
      expect(system.baseUrl).toBe('abc/');
      expect(system.hasUiBackend).toBeTrue();
      expect(system.cancellable).toBeTrue();
      expect(system.getEndpointUrl('a')).toBe('abc/a');
      expect(system.getEndpointUrl('b')).toBe('abc/b');
      expect(system.getEndpointUrl('c')).toBe('abc/rel');
      expect(system.getEndpointUrl('d')).toBe('abc/rel2');
      expect(system.getEndpointUrl('notExisting')).toBe('abc/notExisting');
    });

    it('requires a name', () => {
      const system = new System();
      expect(() => system.init({name: null})).toThrow();
    });

    it('accepts cancellable property', () => {
      let system = new System();
      system.init({
        name: 'test',
        cancellable: false
      });
      expect(system.cancellable).toBeFalse();

      system = new System();
      system.init({
        name: 'test',
        cancellable: true
      });
      expect(system.cancellable).toBeTrue();
    });

    it('uses defaults for system name', () => {
      let system = new System();
      system.init({name: 'test'});
      expect(system.name).toBe('test');
      expect(system.baseUrl).toBe('api');
      expect(system.hasUiBackend).toBeFalse();
      expect(system.cancellable).toBeTrue();
      expect(system.getEndpointUrl('a')).toBe('api/a');
      expect(system.getConfigEndpointUrls()).toEqual(['api/config-properties']);
    });

    it('uses defaults for main', () => {
      let system = new System();
      system.init({name: System.MAIN_SYSTEM});
      expect(system.name).toBe(System.MAIN_SYSTEM);
      expect(system.baseUrl).toBe('api');
      expect(system.hasUiBackend).toBeTrue();
      expect(system.getEndpointUrl('a')).toBe('api/a');
      expect(system.getConfigEndpointUrls()).toEqual(['res/config-properties.json']);
    });
  });

  describe('update', () => {

    it('updates all properties given in the model', () => {
      let system = new System();
      system.init({name: 'test'});
      expect(system.name).toBe('test');
      expect(system.baseUrl).toBe('api');
      expect(system.hasUiBackend).toBeFalse();
      expect(system.cancellable).toBeTrue();
      expect(system.getEndpointUrl('a')).toBe('api/a');

      system.update({
        baseUrl: 'new-base',
        hasUiBackend: true,
        cancellable: false,
        endpointUrls: {
          a: 'a-url'
        }
      });
      expect(system.name).toBe('test');
      expect(system.baseUrl).toBe('new-base');
      expect(system.hasUiBackend).toBeTrue();
      expect(system.cancellable).toBeFalse();
      expect(system.getEndpointUrl('a')).toBe('new-base/a-url');
    });

    it('keeps current values for properties not given in the model', () => {
      let system = new System();
      system.init({
        name: 'test',
        baseUrl: 'abc',
        cancellable: false,
        endpointUrls: {
          a: 'a-url'
        }
      });
      system.update({});
      expect(system.name).toBe('test');
      expect(system.baseUrl).toBe('abc');
      expect(system.cancellable).toBeFalse();
      expect(system.getEndpointUrl('a')).toBe('abc/a-url');

      system.setCancellable(true);
      system.update({baseUrl: 'xyz'});
      expect(system.baseUrl).toBe('xyz');
      expect(system.cancellable).toBeTrue();
      expect(system.getEndpointUrl('a')).toBe('xyz/a-url');
    });

    it('adds and overrides endpoint urls but does not remove existing ones', () => {
      let system = new System();
      system.init({
        name: 'test',
        endpointUrls: {
          a: 'a-url',
          b: 'b-url'
        }
      });
      system.update({
        endpointUrls: {
          a: null,
          b: 'b-url-2',
          c: 'c-url'
        }
      });
      expect(system.getEndpointUrl('a')).toBe('api/a-url');
      expect(system.getEndpointUrl('b')).toBe('api/b-url-2');
      expect(system.getEndpointUrl('c')).toBe('api/c-url');
    });

    it('does not change the name', () => {
      let system = new System();
      system.init({name: 'test'});
      system.update({name: 'other'} as any);
      expect(system.name).toBe('test');
    });
  });

  describe('setCancellable', () => {

    it('updates cancellable property', () => {
      let system = new System();
      system.init({name: 'test'});
      expect(system.cancellable).toBeTrue();

      system.setCancellable(false);
      expect(system.cancellable).toBeFalse();

      system.setCancellable(true);
      expect(system.cancellable).toBeTrue();
    });
  });

  describe('setEndpointUrl', () => {
    it('updates endpoint in map', () => {
      let system = new System();
      system.init({name: System.MAIN_SYSTEM});
      expect(system.getEndpointUrl('a')).toBe('api/a');
      system.setEndpointUrl('a', 'a-url');
      expect(system.getEndpointUrl('a')).toBe('api/a-url');
      system.setEndpointUrl('a', null);
      expect(system.getEndpointUrl('a')).toBe('api/a');
    });
  });

  describe('getConfigEndpointUrls', () => {
    it('includes resource from UI', () => {
      let system = new System();
      system.init({name: 'test'});
      expect(system.hasUiBackend).toBeFalse();
      expect(system.getConfigEndpointUrls()).toEqual(['api/config-properties']);
      system.setHasUiBackend(true);
      expect(system.getConfigEndpointUrls()).toEqual(['res/config-properties.json']);
      system.setEndpointUrl('config-properties', 'test-config');
      expect(system.getConfigEndpointUrls()).toEqual(['res/config-properties.json', 'api/test-config']);
    });
  });
});
