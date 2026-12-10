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

import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.exception.ExceptionHandler;
import org.eclipse.scout.rt.platform.exception.PlatformException;
import org.eclipse.scout.rt.platform.transaction.ITransaction;
import org.eclipse.scout.rt.platform.transaction.ITransactionMember;
import org.junit.Before;
import org.junit.Ignore;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * @since 6.0
 */
@RunWithSubject("anna")
@RunWith(PlatformTestRunner.class)
@Ignore("this is only a test fixture for the PlatformTestRunnerTransactionTest")
public class PlatformTestRunnerTransactionTestFixture {

  private RecordingTransactionMember m_txnMember;

  public void verifyTransaction(boolean expectingCommit) {
    assertEquals(expectingCommit ? 1 : 0, m_txnMember.m_commitPhase1Count);
    assertEquals(expectingCommit ? 1 : 0, m_txnMember.m_commitPhase2Count);
    assertEquals(expectingCommit ? 0 : 1, m_txnMember.m_rollbackCount);
    assertEquals(1, m_txnMember.m_releaseCount);
    assertEquals(0, m_txnMember.m_cancelCount);
    assertTrue(m_txnMember.m_needsCommitCount > 0);
    assertTrue(m_txnMember.m_getMemberIdCount > 0);
  }

  @Before
  public void before() {
    m_txnMember = new RecordingTransactionMember();
    ITransaction txn = ITransaction.CURRENT.get();
    assertNotNull(txn);
    txn.registerMember(m_txnMember);
  }

  @Test
  public void testOk() {
    assertTrue(true);
  }

  @Test
  public void testHandledException() {
    try {
      assertTrue(false);
      fail("should have failed");
    }
    catch (AssertionError expected) {
      // expected
    }
    assertTrue(true);
  }

  @Test(expected = PlatformException.class)
  public void testThrowingExpectedRuntimeException() {
    throw new PlatformException("expected exception");
  }

  @Test(expected = AssertionError.class)
  public void testThrowingExpectedAssertionError() {
    fail("expected fail");
  }

  @Test
  public void testThrowingUnexpectedRuntimeException() {
    throw new PlatformException("unexpected exception");
  }

  @Test
  public void testThrowingUnexpectedAssertionError() {
    fail("expected fail");
  }

  @Test(expected = RuntimeException.class)
  public void testExpectingRuntimeExceptionThatIsNotThrown() {
    assertTrue(true);
  }

  @Test(expected = AssertionError.class)
  public void testExpectingAssertionErrorThatIsNotThrown() {
    assertTrue(true);
  }

  @Test(expected = PlatformException.class)
  public void testExpectingPlatformExceptionButIllegalArgumentExceptionIsThrown() {
    throw new IllegalArgumentException("expected IAE");
  }

  @Test(expected = PlatformException.class)
  public void testExpectedExceptionHandledByExceptionHandler() {
    BEANS.get(ExceptionHandler.class).handle(new PlatformException("expected exception"));
  }

  @Test
  public void testUnexpectedExceptionHandledByExceptionHandler() {
    BEANS.get(ExceptionHandler.class).handle(new PlatformException("unexpected exception"));
  }

  /**
   * Counts the invocations of each {@link ITransactionMember} method.
   * <p>
   * This is a plain implementation instead of a Mockito mock. {@link PlatformTestRunnerTransactionTest} runs this
   * fixture with a {@link PlatformTestRunner} in a nested JUnit run and checks the recorded invocations only after
   * that run has finished (see {@link #verifyTransaction(boolean)}). At the end of every test class,
   * {@link PlatformTestRunner} calls {@code Mockito.framework().clearInlineMocks()}, which disables all inline mocks
   * of the JVM. A Mockito mock would therefore already be disabled when it is verified, and the verification would
   * fail.
   */
  private static class RecordingTransactionMember implements ITransactionMember {
    private int m_getMemberIdCount;
    private int m_needsCommitCount;
    private int m_commitPhase1Count;
    private int m_commitPhase2Count;
    private int m_rollbackCount;
    private int m_releaseCount;
    private int m_cancelCount;

    @Override
    public String getMemberId() {
      m_getMemberIdCount++;
      return "recording txn member";
    }

    @Override
    public boolean needsCommit() {
      m_needsCommitCount++;
      return true;
    }

    @Override
    public boolean commitPhase1() {
      m_commitPhase1Count++;
      return true;
    }

    @Override
    public void commitPhase2() {
      m_commitPhase2Count++;
    }

    @Override
    public void rollback() {
      m_rollbackCount++;
    }

    @Override
    public void release() {
      m_releaseCount++;
    }

    @Override
    public void cancel() {
      m_cancelCount++;
    }
  }
}
