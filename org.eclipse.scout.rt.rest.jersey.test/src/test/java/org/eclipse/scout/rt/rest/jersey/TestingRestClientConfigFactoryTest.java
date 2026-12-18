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

import static org.eclipse.scout.rt.rest.jersey.EchoServletParameters.STATUS;
import static org.junit.Assert.*;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

import jakarta.ws.rs.client.Client;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;

import org.apache.hc.client5.http.io.HttpClientConnectionManager;
import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.testing.platform.runner.PlatformTestRunner;
import org.junit.After;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Connectors of {@link TestingRestClientConfigFactory}:
 * <ul>
 * <li>A client uses one connection pool for all its requests.</li>
 * <li>Switching between the Apache and the mock connector takes effect on a client that already processed
 * requests.</li>
 * </ul>
 */
@RunWith(PlatformTestRunner.class)
public class TestingRestClientConfigFactoryTest {

  private TestingRestClientConfigFactory m_factory;
  private JerseyTestRestClientHelper m_helper;
  private Client m_client;

  @BeforeClass
  public static void beforeClass() {
    BEANS.get(JerseyTestApplication.class).ensureStarted();
  }

  @Before
  public void before() {
    m_factory = BEANS.get(TestingRestClientConfigFactory.class);
    m_factory.resetConnectorProvider();
    // own helper instance: the test starts with a client that has not processed any request yet
    m_helper = new JerseyTestRestClientHelper();
    m_client = m_helper.rawClient();
  }

  @After
  public void after() {
    m_factory.resetConnectorProvider();
    m_factory.closeClient(m_client);
  }

  @Test
  public void testSwitchConnectorProviderOnUsedClient() {
    assertRealRequest();
    HttpClientConnectionManager connectionManager = m_factory.getConnectionManager(m_client);
    assertNotNull(connectionManager);

    m_factory.setupMockConnectorProvider();
    assertMockRequest();

    m_factory.resetConnectorProvider();
    assertRealRequest();
    assertSame(connectionManager, m_factory.getConnectionManager(m_client));
  }

  @Test
  public void testOneConnectionManagerPerClient() {
    assertRealRequest();
    HttpClientConnectionManager connectionManager = m_factory.getConnectionManager(m_client);
    assertNotNull(connectionManager);

    assertRealRequest();
    assertSame(connectionManager, m_factory.getConnectionManager(m_client));
  }

  protected void assertRealRequest() {
    try (Response response = echoRequest()) {
      assertEquals(Status.OK.getStatusCode(), response.getStatus());
      assertEquals(Status.OK.getStatusCode(), response.readEntity(RestClientTestEchoResponse.class).getEcho().getCode().intValue());
    }
  }

  protected void assertMockRequest() {
    TestJerseyMockConnector mockConnector = BEANS.get(TestJerseyMockConnector.class);
    mockConnector.setNextResponseStatus(Status.ACCEPTED);
    mockConnector.setNextResponseEntityStream(new ByteArrayInputStream("{}".getBytes(StandardCharsets.UTF_8)));
    try (Response response = echoRequest()) {
      // the echo server would answer with the requested status 200
      assertEquals(Status.ACCEPTED.getStatusCode(), response.getStatus());
    }
  }

  /**
   * POST with an entity: {@link TestJerseyMockConnector} always writes the request entity.
   */
  protected Response echoRequest() {
    return m_client
        .target(m_helper.getBaseUri())
        .path("echo")
        .queryParam(STATUS, Status.OK.getStatusCode())
        .request(MediaType.APPLICATION_JSON)
        .post(Entity.json("{}"));
  }
}
