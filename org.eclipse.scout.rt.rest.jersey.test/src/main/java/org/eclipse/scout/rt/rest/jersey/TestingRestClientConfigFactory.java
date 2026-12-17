/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.rest.jersey;

import java.util.Collections;
import java.util.Map;
import java.util.WeakHashMap;

import javax.net.ssl.SSLContext;

import jakarta.ws.rs.client.Client;
import jakarta.ws.rs.core.Configuration;

import org.apache.hc.client5.http.io.HttpClientConnectionManager;
import org.eclipse.scout.rt.platform.Replace;
import org.eclipse.scout.rt.rest.jersey.client.JerseyClientConfigFactory;
import org.eclipse.scout.rt.rest.jersey.client.ScoutApacheConnector;
import org.glassfish.jersey.client.ClientConfig;

/**
 * Testing implementation of {@link JerseyClientConfigFactory} enabling to set up a custom (shared) http connection
 * manager instance used for all tests.
 */
@Replace
public class TestingRestClientConfigFactory extends JerseyClientConfigFactory {

  private final Map<Client, HttpClientConnectionManager> m_connectionManagers = Collections.synchronizedMap(new WeakHashMap<>());

  /**
   * @return {@link HttpClientConnectionManager} of the connector created for the given un-proxied JAX-RS
   * {@link Client}, or {@code null} if no such connector was created yet (i.e. the client did not process any request
   * yet).
   */
  public HttpClientConnectionManager getConnectionManager(Client client) {
    return m_connectionManagers.get(client);
  }

  @Override
  protected void initConnectionProvider(ClientConfig clientConfig) {
    clientConfig.connectorProvider((client, runtimeConfig) -> new ScoutApacheConnector(client, runtimeConfig) {
      @Override
      protected boolean isConnectionManagerShared() {
        return true;
      }

      /**
       * Creates a {@link HttpClientConnectionManager} that manages exactly one connection. This limitation helps
       * finding resource leaks (i.e. leased connections that are never put back to the pool).
       */
      @Override
      protected HttpClientConnectionManager createConnectionManager(Client client, Configuration config, SSLContext sslContext) {
        HttpClientConnectionManager httpClientConnectionManager = super.createConnectionManager(client, config, sslContext);
        m_connectionManagers.put(client, httpClientConnectionManager);
        return httpClientConnectionManager;
      }

      @Override
      protected int getMaxConnectionsTotal(Configuration config) {
        return 1;
      }

      @Override
      protected int getMaxConnectionsPerRoute(Configuration config) {
        return 1;
      }
    });
  }
}
