/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {InitModelOf, objects, scout, System} from '../index';

/**
 * Utility to retrieve and create {@link System} instances.
 * A {@link System} represents a REST backend (typically Scout UI or server backend).
 */
export const systems = {
  _systemsMap: new Map<string, System>(),

  getOrCreate,

  /**
   * Retrieves the {@link System} with given name.
   * @param name The optional name of the {@link System}. If omitted, {@link System.MAIN_SYSTEM} is used.
   */
  get(name?: string): System {
    return systems._systemsMap.get(name || System.MAIN_SYSTEM);
  },

  /**
   * Retrieves the {@link System} for the given URL, i.e. the {@link System} that has a {@link System#baseUrl} matching the start of the given URL.
   */
  getByUrl(url?: string): System {
    if (!url?.length) {
      return;
    }

    // ensure main system
    systems.getOrCreate();

    // ensure url ends with '/' (see below for more details)
    url = url.endsWith('/') ? url : `${url}/`;

    for (const system of systems._systemsMap.values()) {
      // a system with base url 'api-foo' must not match the url 'api-foo-bar' -> ensure urls end with '/' and check with url.startsWith
      const baseUrl = system.baseUrl.endsWith('/') ? system.baseUrl : `${system.baseUrl}/`;
      // it is not possible to have multiple systems whose baseUrls have a matching prefix (e.g. 'api/foo' and 'api/bar')
      // therefore, checking if the url starts with the systems base url is sufficient
      if (url.startsWith(baseUrl)) {
        return system;
      }
    }
  },

  /**
   * @param name The optional name of the {@link System}. If omitted, {@link System.MAIN_SYSTEM} is used.
   * @returns true if a {@link System} with given name is already registered.
   */
  exists(name?: string): boolean {
    return systems._systemsMap.has(name || System.MAIN_SYSTEM);
  }
};

/**
 * Retrieves (and creates if not yet existing) the {@link System} with given name.
 * @param name The optional name of the {@link System}. If omitted, {@link System.MAIN_SYSTEM} is used.
 * @param baseUrl The base URL of the REST resources of the {@link System}. This is the (typically relative) URL under which all the REST endpoints are available. If omitted, 'api' is used as a default.
 */
function getOrCreate(name?: string, baseUrl?: string): System;
/**
 * Retrieves (and creates if not yet existing) the {@link System} with given model.
 * @param name The optional name of the {@link System}. If omitted, {@link System.MAIN_SYSTEM} is used.
 * @param model The init model of the {@link System}. If omitted, a model with base URL 'api' is used as a default.
 */
function getOrCreate(name?: string, model?: Omit<InitModelOf<System>, 'name'>): System;
function getOrCreate(name?: string, baseUrlOrModel?: string | Omit<InitModelOf<System>, 'name'>): System {
  // use main system as fallback
  name = name || System.MAIN_SYSTEM;

  // ensure model
  baseUrlOrModel ||= {};
  const model = objects.isString(baseUrlOrModel) ? {baseUrl: baseUrlOrModel} : baseUrlOrModel;

  // lookup system
  let system = systems._systemsMap.get(name);
  if (system) {
    // system found -> update it using model
    system.update(model);
    return system;
  }

  // no system found -> create a new one and add to cache
  system = scout.create(System, {
    ...model,
    name
  });
  systems._systemsMap.set(name, system);
  return system;
}
