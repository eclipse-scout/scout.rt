/*
 * Copyright (c) 2010, 2025 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {InitModelOf, ObjectModel, ObjectWithType, scout, SomeRequired, strings} from '../index';

/**
 * Represents a REST backend system.
 */
export class System implements SystemModel, ObjectWithType {
  declare model: SystemModel;
  declare initModel: SomeRequired<this['model'], 'name'>;
  declare self: System;

  objectType: string;
  name: string;
  baseUrl = 'api';
  hasUiBackend = false;
  cancellable = true;

  protected _endpointUrls = new Map<string, string>();

  /**
   * The default system name. It is configured to have a UI backend (see {@link setHasUiBackend}).
   */
  static MAIN_SYSTEM = 'main';

  init(model: InitModelOf<this>) {
    scout.assertParameter('name', model.name);
    this.name = model.name;
    this.update({
      ...model,
      hasUiBackend: scout.nvl(model.hasUiBackend, this.name === System.MAIN_SYSTEM)
    });
  }

  /**
   * Updates all properties with the ones from the given model.
   */
  update(model: Omit<InitModelOf<System>, 'name'>) {
    this.hasUiBackend = scout.nvl(model.hasUiBackend, this.hasUiBackend);
    this.baseUrl = scout.nvl(model.baseUrl, this.baseUrl);
    this.cancellable = scout.nvl(model.cancellable, this.cancellable);
    if (model.endpointUrls) {
      for (const [key, value] of Object.entries(model.endpointUrls)) {
        if (value) {
          this._endpointUrls.set(key, value);
        }
      }
    }
  }

  /**
   * Sets a new base URL. This is the (typically relative) URL under which all REST endpoints of this system are available.
   * @param baseUrl The new base URL.
   */
  setBaseUrl(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  /**
   * Specifies if this system has a Scout UI backend.
   */
  setHasUiBackend(hasUiBackend: boolean) {
    this.hasUiBackend = hasUiBackend;
  }

  /**
   * Specifies if the system supports cancellation.
   */
  setCancellable(cancellable: boolean) {
    this.cancellable = cancellable;
  }

  /**
   * Sets the URL relative to the base URL of this system for an endpoint.
   * @param defaultEndpointUrl The default endpoint for which the relative URL should be updated.
   * @param endpointUrl The new endpoint url relative to the {@link baseUrl} of this system.
   */
  setEndpointUrl(defaultEndpointUrl: string, endpointUrl: string) {
    if (!defaultEndpointUrl) {
      return;
    }
    if (endpointUrl) {
      this._endpointUrls.set(defaultEndpointUrl, endpointUrl);
    } else {
      this._endpointUrls.delete(defaultEndpointUrl);
    }
  }

  /**
   * @returns the endpoints to load config properties.
   */
  getConfigEndpointUrls(): string[] {
    const urls = [];
    if (this.hasUiBackend) {
      urls.push('res/config-properties.json');
    }

    // by default only fetch from UI server. Only use both if explicitly requested
    const defaultBackendUrl = 'config-properties';
    if (!this.hasUiBackend || this._endpointUrls.has(defaultBackendUrl)) {
      const backendUrl = this.getEndpointUrl(defaultBackendUrl);
      if (backendUrl) {
        urls.push(backendUrl);
      }
    }
    return urls;
  }

  /**
   * @param endpointUrl The default relative url to use, if no custom url is specified.
   * @returns The full URL including the {@link baseUrl} to the endpoint with given url. The result is always without trailing slash.
   */
  getEndpointUrl(endpointUrl: string): string {
    let customizedEndpointUrl = this._endpointUrls.get(endpointUrl);
    let url = customizedEndpointUrl || endpointUrl;
    if (!url) {
      return null;
    }
    return this._concatPath(this.baseUrl, url);
  }

  protected _concatPath(a: string, b: string): string {
    a = strings.removeSuffix(a, '/');
    b = strings.removeSuffix(strings.removePrefix(b, '/'), '/');
    return strings.join('/', a, b);
  }
}

export interface SystemModel extends ObjectModel<System> {
  /**
   * The name of the system. Default is {@link System.MAIN_SYSTEM}.
   */
  name?: string;
  /**
   * The base URL of the system. This is the (typically relative) URL under which all REST endpoints of this system are available.
   */
  baseUrl?: string;
  /**
   * Specifies if the system has a Scout UI server running. If `true` the {@link System.getConfigEndpointUrls} returns the path to the UI instead (config properties are loaded from the UI).
   */
  hasUiBackend?: boolean;
  /**
   * Specifies if the system supports cancellation, i.e. requests may be cancelled using a cancellation request.
   *
   * Default is `true`.
   */
  cancellable?: boolean;
  /**
   * A map with initial endpoint URLs. The key is the endpoint name, the value the system relative URL.
   */
  endpointUrls?: Record<string, string>;
}
