/*
 * Copyright (c) 2010, 2025 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.rest.jersey.server;

import static org.eclipse.scout.rt.platform.util.CollectionUtility.*;
import static org.junit.Assert.*;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import jakarta.ws.rs.client.ClientRequestFilter;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.client.Invocation.Builder;
import jakarta.ws.rs.core.MediaType;

import org.eclipse.scout.rt.dataobject.IIdSignatureDataObjectMapper;
import org.eclipse.scout.rt.dataobject.IPrettyPrintDataObjectMapper;
import org.eclipse.scout.rt.dataobject.fixture.FixtureIntegerId;
import org.eclipse.scout.rt.dataobject.id.IdCodec;
import org.eclipse.scout.rt.jackson.dataobject.JacksonDataObjectMapper;
import org.eclipse.scout.rt.jackson.dataobject.JacksonIdSignatureDataObjectMapper;
import org.eclipse.scout.rt.jackson.dataobject.JacksonPrettyPrintDataObjectMapper;
import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.BeanMetaData;
import org.eclipse.scout.rt.platform.IBean;
import org.eclipse.scout.rt.platform.exception.VetoException;
import org.eclipse.scout.rt.rest.id.IdSignatureClientRequestFilter;
import org.eclipse.scout.rt.rest.jersey.JerseyTestApplication;
import org.eclipse.scout.rt.rest.jersey.JerseyTestRestClientHelper;
import org.eclipse.scout.rt.rest.jersey.client.IdSignatureRestClientFilter;
import org.eclipse.scout.rt.rest.jersey.fixture.SerializationRequest;
import org.eclipse.scout.rt.rest.jersey.fixture.SerializationResponse;
import org.eclipse.scout.rt.rest.jersey.fixture.SingleIdDo;
import org.eclipse.scout.rt.testing.platform.BeanTestingHelper;
import org.eclipse.scout.rt.testing.platform.runner.PlatformTestRunner;
import org.glassfish.jersey.jackson3.internal.jackson.jakarta.rs.cfg.ObjectReaderModifier;
import org.junit.AfterClass;
import org.junit.BeforeClass;
import org.junit.Test;
import org.junit.runner.RunWith;

import tools.jackson.core.JsonParser;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.MappingIterator;
import tools.jackson.databind.ObjectReader;

@RunWith(PlatformTestRunner.class)
public class IdSignatureRestFilterTest {

  protected static List<IBean<?>> s_beans;

  @BeforeClass
  public static void beforeClass() {
    s_beans = new ArrayList<>();
    s_beans.add(BeanTestingHelper.get().registerBean(new BeanMetaData(P_IdCodec.class).withReplace(true)));
    BEANS.get(JerseyTestApplication.class).ensureStarted();
  }

  @SuppressWarnings("deprecation")
  @AfterClass
  public static void afterClass() {
    // clear serializer cache. Otherwise, the replaced codec might still be used after the test
    BEANS.get(JacksonDataObjectMapper.class).getObjectMapper().clearCaches();
    BEANS.get(JacksonPrettyPrintDataObjectMapper.class).getObjectMapper().clearCaches();
    BEANS.get(JacksonIdSignatureDataObjectMapper.class).getObjectMapper().clearCaches();
    BeanTestingHelper.get().unregisterBeans(s_beans);
    s_beans = null;
  }

  protected Builder request(ClientRequestFilter... filters) {
    return new JerseyTestRestClientHelper() {
      @Override
      protected List<ClientRequestFilter> getRequestFiltersToRegister() {
        return combine(super.getRequestFiltersToRegister(), arrayList(filters));
      }
    }
        .target("api/serialization")
        .request()
        .accept(MediaType.APPLICATION_JSON);
  }

  @Test
  public void testSigned() {
    var singleIdDo = BEANS.get(SingleIdDo.class)
        .withId(FixtureIntegerId.of(42));
    var request = BEANS.get(SerializationRequest.class)
        .withBody(singleIdDo);

    // ids need to be signed, but are not signed -> exception
    assertThrows(VetoException.class, () -> request()
        .header(IdSignatureRestContainerFilter.ID_SIGNATURE_HTTP_HEADER, Boolean.TRUE.toString())
        .post(Entity.json(BEANS.get(IPrettyPrintDataObjectMapper.class).writeValue(request)), SerializationResponse.class));

    assertEquals(
        BEANS.get(SerializationResponse.class)
            .withOriginal(singleIdDo)
            .withSerialized("{\"_type\":\"scout.SingleId\",\"id\":\"scout.FixtureIntegerId:42\"}"),
        request()
            .header(IdSignatureRestContainerFilter.ID_SIGNATURE_HTTP_HEADER, Boolean.TRUE.toString())
            .post(Entity.json(BEANS.get(IIdSignatureDataObjectMapper.class).writeValue(request)), SerializationResponse.class));

    assertEquals(
        BEANS.get(SerializationResponse.class)
            .withOriginal(singleIdDo)
            .withSerialized("{\"_type\":\"scout.SingleId\",\"id\":\"scout.FixtureIntegerId:42\"}"),
        request()
            .header(IdSignatureRestContainerFilter.ID_SIGNATURE_HTTP_HEADER, Boolean.TRUE.toString())
            .post(Entity.json(request), SerializationResponse.class));
  }

  @Test
  public void testSignedWithFilter() {
    var singleIdDo = BEANS.get(SingleIdDo.class)
        .withId(FixtureIntegerId.of(42));
    var request = BEANS.get(SerializationRequest.class)
        .withBody(singleIdDo);

    // ids need to be signed, but are not signed -> exception
    assertThrows(VetoException.class, () -> request(BEANS.get(IdSignatureClientRequestFilter.class))
        .post(Entity.json(BEANS.get(IPrettyPrintDataObjectMapper.class).writeValue(request)), SerializationResponse.class));

    assertEquals(
        BEANS.get(SerializationResponse.class)
            .withOriginal(singleIdDo)
            .withSerialized("{\"_type\":\"scout.SingleId\",\"id\":\"scout.FixtureIntegerId:42\"}"),
        request()
            .header(IdSignatureRestContainerFilter.ID_SIGNATURE_HTTP_HEADER, Boolean.TRUE.toString())
            .post(Entity.json(BEANS.get(IIdSignatureDataObjectMapper.class).writeValue(request)), SerializationResponse.class));

    assertEquals(
        BEANS.get(SerializationResponse.class)
            .withOriginal(singleIdDo)
            .withSerialized("{\"_type\":\"scout.SingleId\",\"id\":\"scout.FixtureIntegerId:42\"}"),
        request()
            .header(IdSignatureRestContainerFilter.ID_SIGNATURE_HTTP_HEADER, Boolean.TRUE.toString())
            .post(Entity.json(request), SerializationResponse.class));
  }

  @Test
  public void testUnsigned() {
    var singleIdDo = BEANS.get(SingleIdDo.class)
        .withId(FixtureIntegerId.of(42));
    var request = BEANS.get(SerializationRequest.class)
        .withBody(singleIdDo);

    assertEquals(
        BEANS.get(SerializationResponse.class)
            .withOriginal(singleIdDo)
            .withSerialized("{\"_type\":\"scout.SingleId\",\"id\":\"scout.FixtureIntegerId:42\"}"),
        request()
            .post(Entity.json(BEANS.get(IPrettyPrintDataObjectMapper.class).writeValue(request)), SerializationResponse.class));

    // ids need to be not signed, but are signed -> exception
    assertThrows(VetoException.class, () -> request()
        .post(Entity.json(BEANS.get(IIdSignatureDataObjectMapper.class).writeValue(request)), SerializationResponse.class));

    assertEquals(
        BEANS.get(SerializationResponse.class)
            .withOriginal(singleIdDo)
            .withSerialized("{\"_type\":\"scout.SingleId\",\"id\":\"scout.FixtureIntegerId:42\"}"),
        request()
            .post(Entity.json(request), SerializationResponse.class));
  }

  @Test
  public void testClientMappingIterator() {
    testMappingIterator(BEANS.get(IdSignatureRestClientFilter.IdSignatureObjectReaderModifier.class));
  }

  @Test
  public void testContainerMappingIterator() {
    testMappingIterator(BEANS.get(IdSignatureRestContainerFilter.IdSignatureObjectReaderModifier.class));
  }

  @SuppressWarnings("deprecation")
  protected void testMappingIterator(ObjectReaderModifier modifier) {
    var first = BEANS.get(SingleIdDo.class).withId(FixtureIntegerId.of(42));
    var second = BEANS.get(SingleIdDo.class).withId(FixtureIntegerId.of(43));
    var signedMapper = BEANS.get(JacksonIdSignatureDataObjectMapper.class).getObjectMapper();
    String json = signedMapper.writeValueAsString(first) + "\n" + signedMapper.writeValueAsString(second);
    var mapper = BEANS.get(JacksonDataObjectMapper.class).getObjectMapper();
    var resultType = mapper.constructType(new TypeReference<MappingIterator<SingleIdDo>>() {
    });
    // Jersey narrows the reader to the element type before calling the modifier.
    ObjectReader reader = mapper.readerFor(SingleIdDo.class);
    try (JsonParser parser = mapper.createParser(json)) {
      parser.nextToken();
      ObjectReader modified = modifier.modify(null, null, resultType, reader, parser);
      try (MappingIterator<SingleIdDo> values = modified.readValues(parser)) {
        assertEquals(first, values.nextValue());
        assertEquals(second, values.nextValue());
        assertFalse(values.hasNextValue());
      }
    }
  }

  protected static class P_IdCodec extends IdCodec {

    @Override
    protected byte[] getIdSignaturePassword() {
      return "42".getBytes(StandardCharsets.UTF_8);
    }
  }
}
