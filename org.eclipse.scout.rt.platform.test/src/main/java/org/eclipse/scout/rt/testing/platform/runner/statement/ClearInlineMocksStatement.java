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

import org.eclipse.scout.rt.platform.util.Assertions;
import org.junit.runners.model.Statement;
import org.mockito.Mockito;

/**
 * Clears the state of all inline mocks of the JVM (see {@link org.mockito.MockitoFramework#clearInlineMocks()}) after
 * the next statement has been evaluated, so mocks and their recorded invocations can be garbage collected. Inline mocks
 * used afterwards fail with a {@link org.mockito.exceptions.misusing.DisabledMockException}.
 */
public class ClearInlineMocksStatement extends Statement {

  private final Statement m_next;

  public ClearInlineMocksStatement(final Statement next) {
    m_next = Assertions.assertNotNull(next, "next statement must not be null");
  }

  @Override
  public void evaluate() throws Throwable {
    try {
      m_next.evaluate();
    }
    finally {
      Mockito.framework().clearInlineMocks();
    }
  }
}
