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
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Future;

import javax.net.ssl.SSLContext;

import jakarta.ws.rs.client.Client;
import jakarta.ws.rs.core.Configuration;

import org.apache.hc.client5.http.io.HttpClientConnectionManager;
import org.apache.hc.core5.io.CloseMode;
import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.IgnoreBean;
import org.eclipse.scout.rt.platform.Replace;
import org.eclipse.scout.rt.rest.jersey.client.JerseyClientConfigFactory;
import org.eclipse.scout.rt.rest.jersey.client.ScoutApacheConnector;
import org.glassfish.jersey.client.ClientConfig;
import org.glassfish.jersey.client.ClientRequest;
import org.glassfish.jersey.client.ClientResponse;
import org.glassfish.jersey.client.spi.AsyncConnectorCallback;
import org.glassfish.jersey.client.spi.Connector;
import org.glassfish.jersey.client.spi.ConnectorProvider;

/**
 * Testing implementation of {@link JerseyClientConfigFactory} enabling to set up a custom (shared) http connection
 * manager instance used for all tests.
 */
@Replace
public class TestingRestClientConfigFactory extends JerseyClientConfigFactory {

  private final Map<Client, HttpClientConnectionManager> m_connectionManagers = Collections.synchronizedMap(new WeakHashMap<>());

  /**
   * Same instance for each {@link #resetConnectorProvider()}: {@link SwitchingConnector} keeps one delegate per provider
   * instance, so the {@link TestScoutApacheConnector} and its connection pool of a client are reused after switching
   * back from the mock connector.
   */
  private final ConnectorProvider m_defaultConnectorProvider = (client, runtimeConfig) -> new TestScoutApacheConnector(client, runtimeConfig);

  /**
   * Same instance for each {@link #setupMockConnectorProvider()}, so {@link SwitchingConnector} keeps only one mock
   * delegate per client.
   */
  private final ConnectorProvider m_mockConnectorProvider = (_, _) -> BEANS.get(TestJerseyMockConnector.class);

  private ConnectorProvider m_connectorProvider;

  public TestingRestClientConfigFactory() {
    resetConnectorProvider();
  }

  public ConnectorProvider getConnectorProvider() {
    return m_connectorProvider;
  }

  /**
   * @return {@link HttpClientConnectionManager} of the {@link TestScoutApacheConnector} created for the given un-proxied
   * JAX-RS {@link Client}, or {@code null} if no such connector was created yet (i.e. the client did not process any
   * request yet).
   */
  public HttpClientConnectionManager getConnectionManager(Client client) {
    return m_connectionManagers.get(client);
  }

  /**
   * Closes the given un-proxied JAX-RS {@link Client} and the {@link HttpClientConnectionManager} of its
   * {@link TestScoutApacheConnector}. The connection manager is shared and therefore not closed by the client itself.
   */
  public void closeClient(Client client) {
    HttpClientConnectionManager connectionManager = m_connectionManagers.remove(client);
    try {
      client.close();
    }
    finally {
      if (connectionManager != null) {
        connectionManager.close(CloseMode.GRACEFUL);
      }
    }
  }

  /**
   * Sets the provider of the connector used for subsequent requests of all clients, including clients that already
   * processed requests (see {@link SwitchingConnector}).
   */
  public void setConnectorProvider(ConnectorProvider connectorProvider) {
    m_connectorProvider = connectorProvider;
  }

  /**
   * Convenience method: Set {@link TestJerseyMockConnector} using {@link #setConnectorProvider(ConnectorProvider)}.
   * <p>
   * Takes effect on the next request, also for cached clients of {@code ApplicationScoped} REST client helpers that
   * already sent requests with the {@link TestScoutApacheConnector}.
   */
  public void setupMockConnectorProvider() {
    setConnectorProvider(m_mockConnectorProvider);
  }

  /**
   * Switches back to the {@link TestScoutApacheConnector}. Takes effect on the next request, also for clients whose
   * requests were processed by the mock connector. Each client reuses its existing {@link TestScoutApacheConnector}.
   */
  public void resetConnectorProvider() {
    m_connectorProvider = m_defaultConnectorProvider;
  }

  @Override
  protected void initConnectionProvider(ClientConfig clientConfig) {
    clientConfig.connectorProvider(SwitchingConnector::new);
  }

  /**
   * Connector installed for each client runtime, delegating each request to the connector of the current
   * {@link #getConnectorProvider()}.
   * <p>
   * Jersey creates the connector once per client runtime, with the first request, and uses it for all further requests
   * of the client. REST client helpers cache their client, so a provider installed directly would only apply to clients
   * that did not process any request yet:
   * <ul>
   * <li>A client that already sent requests with the {@link TestScoutApacheConnector} would still send real requests
   * after {@link #setupMockConnectorProvider()}.</li>
   * <li>A client whose first request was processed by the {@link TestJerseyMockConnector} would still use the mock
   * after {@link #resetConnectorProvider()}.</li>
   * </ul>
   * This connector resolves the provider for each request instead. It creates at most one delegate per provider
   * instance and client, so each client has at most one {@link TestScoutApacheConnector} and one connection pool.
   */
  @IgnoreBean
  public class SwitchingConnector implements Connector {

    private final Client m_client;
    private final Configuration m_runtimeConfig;
    private final Map<ConnectorProvider, Connector> m_delegates = new ConcurrentHashMap<>();

    public SwitchingConnector(Client client, Configuration runtimeConfig) {
      m_client = client;
      m_runtimeConfig = runtimeConfig;
    }

    protected Connector delegate() {
      return m_delegates.computeIfAbsent(m_connectorProvider, provider -> provider.getConnector(m_client, m_runtimeConfig));
    }

    @Override
    public ClientResponse apply(ClientRequest request) {
      return delegate().apply(request);
    }

    @Override
    public Future<?> apply(ClientRequest request, AsyncConnectorCallback callback) {
      return delegate().apply(request, callback);
    }

    @Override
    public String getName() {
      return delegate().getName();
    }

    @Override
    public void close() {
      m_delegates.values().forEach(Connector::close);
      m_delegates.clear();
    }
  }

  @IgnoreBean
  public class TestScoutApacheConnector extends ScoutApacheConnector {

    public TestScoutApacheConnector(Client client, Configuration config) {
      super(client, config);
    }

    @Override
    protected boolean isConnectionManagerShared() {
      return true;
    }

    /**
     * Creates a {@link HttpClientConnectionManager} and registers it for {@link #getConnectionManager(Client)}.
     */
    @Override
    protected HttpClientConnectionManager createConnectionManager(Client client, Configuration config, SSLContext sslContext) {
      HttpClientConnectionManager httpClientConnectionManager = super.createConnectionManager(client, config, sslContext);
      m_connectionManagers.put(client, httpClientConnectionManager);
      return httpClientConnectionManager;
    }
  }
}
