/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.testing.platform.runner.statement;

import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

import org.junit.Test;
import org.junit.runners.model.Statement;
import org.mockito.exceptions.misusing.DisabledMockException;

public class ClearInlineMocksStatementTest {

  @Test
  public void testSuccessfulStatement() throws Throwable {
    MockFixture mock = createMock();
    new ClearInlineMocksStatement(new Statement() {
      @Override
      public void evaluate() {
        assertEquals("mocked", mock.getValue());
      }
    }).evaluate();

    assertThrows(DisabledMockException.class, mock::getValue);
  }

  @Test
  public void testThrowingStatement() {
    MockFixture mock = createMock();
    IllegalStateException expected = new IllegalStateException("expected");
    IllegalStateException actual = assertThrows(IllegalStateException.class, () -> new ClearInlineMocksStatement(new Statement() {
      @Override
      public void evaluate() {
        assertEquals("mocked", mock.getValue());
        throw expected;
      }
    }).evaluate());

    assertSame(expected, actual);
    assertThrows(DisabledMockException.class, mock::getValue);
  }

  protected MockFixture createMock() {
    MockFixture mock = mock(MockFixture.class);
    when(mock.getValue()).thenReturn("mocked");
    return mock;
  }

  public static class MockFixture {
    public String getValue() {
      return "real";
    }
  }
}
