/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.testing.platform.runner;

import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.testing.platform.mock.RegisterBeanTestRule;
import org.junit.AfterClass;
import org.junit.ClassRule;
import org.junit.Test;
import org.junit.runner.JUnitCore;
import org.junit.runner.Result;
import org.junit.runners.model.InitializationError;
import org.mockito.exceptions.misusing.DisabledMockException;

public class PlatformTestRunnerClearInlineMocksTest {

  @Test
  public void testMocksClearedAfterClass() throws InitializationError {
    assertSuccessful(runFixture());

    assertThrows(DisabledMockException.class, () -> Fixture.s_bean.getValue());
  }

  @Test
  public void testRepeatedRun() throws InitializationError {
    assertSuccessful(runFixture());
    TestBean firstRunBean = Fixture.s_bean;

    assertSuccessful(runFixture());
    assertNotSame(firstRunBean, Fixture.s_bean);
  }

  protected Result runFixture() throws InitializationError {
    return new JUnitCore().run(new PlatformTestRunner(Fixture.class));
  }

  protected void assertSuccessful(Result result) {
    assertEquals(1, result.getRunCount());
    assertTrue(String.valueOf(result.getFailures()), result.wasSuccessful());
  }

  public static class TestBean {
    public String getValue() {
      return "real";
    }
  }

  // no actual test cases; should just be run/used within other test cases
  @SuppressWarnings("JUnitMalformedDeclaration")
  public static class Fixture {

    private static TestBean s_bean;

    @ClassRule
    public static final RegisterBeanTestRule<TestBean> BEAN_RULE = new RegisterBeanTestRule<>(TestBean.class, Fixture::createBean);

    private static TestBean createBean() {
      s_bean = spy(new TestBean());
      doReturn("mocked").when(s_bean).getValue();
      return s_bean;
    }

    @AfterClass
    public static void afterClass() {
      assertEquals("mocked", s_bean.getValue());
    }

    @Test
    public void test() {
      assertEquals("mocked", BEANS.get(TestBean.class).getValue());
      verify(s_bean).getValue();
    }
  }
}
