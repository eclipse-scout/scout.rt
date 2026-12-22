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

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.BeanMetaData;
import org.eclipse.scout.rt.platform.IPlatform;
import org.eclipse.scout.rt.platform.context.RunContext;
import org.eclipse.scout.rt.platform.context.RunContexts;
import org.eclipse.scout.rt.platform.reflect.ReflectionUtility;
import org.eclipse.scout.rt.platform.util.Assertions.AssertionException;
import org.eclipse.scout.rt.testing.platform.runner.statement.AssertNoRunningJobsStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.BeanAnnotationsCleanupStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.BeanAnnotationsInitStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.ClearInlineMocksStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.ClearThreadInterruptionStatusStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.PlatformStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.RegisterBeanStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.RunContextStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.SubjectStatementFactory;
import org.eclipse.scout.rt.testing.platform.runner.statement.ThrowHandledExceptionStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.TimeoutRunContextStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.TimesStatement;
import org.eclipse.scout.rt.testing.platform.runner.statement.TransactionAddFailureOnAnyExceptionStatement;
import org.junit.After;
import org.junit.AfterClass;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import org.junit.runner.notification.RunNotifier;
import org.junit.runners.BlockJUnit4ClassRunner;
import org.junit.runners.model.FrameworkMethod;
import org.junit.runners.model.InitializationError;
import org.junit.runners.model.MultipleFailureException;
import org.junit.runners.model.Statement;

/**
 * Use this Runner to run tests which require the Scout {@link IPlatform}, and to have a current {@link RunContext} set
 * for test execution.
 * <p>
 * Use {@link RunWithNewPlatform} to run the test with a new platform.
 * <p>
 * Use <code>RunWithSubject</code> annotation to specify the user to run the test. This annotation can be defined on
 * class or method-level. If defining the user on class-level, all test-methods inherit that user.
 * <p>
 * All inline Mockito mocks of the JVM are cleared after each test class (see {@link ClearInlineMocksStatement}). Do not
 * create mocks in static initializers: create mocks held in static fields in a <code>&#064;BeforeClass</code> method or
 * a class rule, so they are recreated if the test class runs again in the same JVM.
 * <p>
 * Example:
 *
 * <pre>
 * &#064;RunWith(PlatformTestRunner.class)
 * &#064;RunWithSubject(&quot;anna&quot;)
 * public class YourTest {
 *    ...
 * }
 * </pre>
 *
 * @see RunWithSubject
 * @since 5.1
 */
public class PlatformTestRunner extends BlockJUnit4ClassRunner {

  public PlatformTestRunner(final Class<?> clazz) throws InitializationError {
    super(clazz);
  }

  @Override
  protected Statement classBlock(final RunNotifier notifier) {
    final Statement s5 = super.classBlock(notifier);
    final Statement s4 = new RunContextStatement(s5, this::createJUnitRunContext);
    final Statement s3 = new AssertNoRunningJobsStatement(s4, "Test class");
    final Statement s2 = new PlatformStatement(s3, ReflectionUtility.getAnnotation(RunWithNewPlatform.class, getTestClass().getJavaClass()));
    final Statement s1 = new ClearInlineMocksStatement(s2);
    return s1;
  }

  @Override
  protected Statement withBeforeClasses(final Statement statement) {
    final List<FrameworkMethod> befores = getTestClass().getAnnotatedMethods(BeforeClass.class);
    if (befores.isEmpty()) {
      return statement;
    }

    Statement beforeClassStatement = new Statement() {
      @Override
      public void evaluate() throws Throwable {
        for (FrameworkMethod each : befores) {
          each.invokeExplosively(null);
        }
      }
    };

    final Statement interceptedBeforeClassStatement = interceptBeforeClassStatement(beforeClassStatement, getTestClass().getJavaClass());
    return new Statement() {
      @Override
      public void evaluate() throws Throwable {
        interceptedBeforeClassStatement.evaluate();
        statement.evaluate();
      }
    };
  }

  @Override
  protected Statement withAfterClasses(final Statement statement) {
    final List<FrameworkMethod> afters = getTestClass().getAnnotatedMethods(AfterClass.class);
    if (afters.isEmpty()) {
      return statement;
    }

    final List<Throwable> errors = new ArrayList<>();
    final Statement afterClassStatement = new RunAftersStatement(afters, null, errors);
    final Statement interceptedAfterClassStatement = interceptAfterClassStatement(afterClassStatement, getTestClass().getJavaClass());
    return new InterceptedAfterStatement(statement, interceptedAfterClassStatement, errors);
  }

  @Override
  protected Statement withBefores(final FrameworkMethod method, final Object target, final Statement statement) {
    final List<FrameworkMethod> befores = getTestClass().getAnnotatedMethods(Before.class);
    if (befores.isEmpty()) {
      return new BeanAnnotationsInitStatement(statement, target);
    }

    Statement beforeStatement = new Statement() {
      @Override
      public void evaluate() throws Throwable {
        for (FrameworkMethod each : befores) {
          each.invokeExplosively(target);
        }
      }
    };

    final Statement interceptedBeforeStatement = interceptBeforeStatement(beforeStatement, getTestClass().getJavaClass(), method.getMethod());
    return new BeanAnnotationsInitStatement(new InterceptedBeforeStatement(statement, interceptedBeforeStatement), target);
  }

  @Override
  protected Statement withAfters(final FrameworkMethod method, final Object target, final Statement statement) {
    final List<FrameworkMethod> afters = getTestClass().getAnnotatedMethods(After.class);
    if (afters.isEmpty()) {
      return new BeanAnnotationsCleanupStatement(statement);
    }

    final List<Throwable> errors = new ArrayList<>();
    final Statement afterStatement = new RunAftersStatement(afters, target, errors);
    final Statement interceptedAfterStatement = interceptAfterStatement(afterStatement, getTestClass().getJavaClass(), method.getMethod());
    InterceptedAfterStatement s1 = new InterceptedAfterStatement(statement, interceptedAfterStatement, errors);

    return new BeanAnnotationsCleanupStatement(s1);
  }

  protected Statement withMaximumRuntime(final FrameworkMethod method, final Statement next) {
    return new MonitorRuntimeStatement(method, next);
  }

  @Override
  protected Statement methodBlock(final FrameworkMethod method) {
    final Statement superStatement = PlatformTestRunner.super.methodBlock(method);
    final Statement statementWithMaximumRuntime = withMaximumRuntime(method, superStatement);

    return interceptMethodLevelStatement(statementWithMaximumRuntime, getTestClass().getJavaClass(), method.getMethod());
  }

  protected Statement interceptBeforeClassStatement(Statement beforeClassStatement, Class<?> javaClass) {
    return interceptClassLevelStatement(beforeClassStatement, javaClass);
  }

  protected Statement interceptAfterClassStatement(Statement beforeClassStatement, Class<?> javaClass) {
    return interceptClassLevelStatement(beforeClassStatement, javaClass);
  }

  protected Statement interceptBeforeStatement(final Statement next, final Class<?> testClass, final Method testMethod) {
    return next;
  }

  protected Statement interceptAfterStatement(final Statement next, final Class<?> testClass, final Method testMethod) {
    return next;
  }

  /**
   * Overwrite this method to contribute some 'class-level' behavior to this Runner.
   * <p>
   * Contributions are plugged according to the design pattern: 'chain-of-responsibility' - it is easiest to read the
   * chain from 'bottom-to-top'.
   * <p>
   * To contribute on top of the chain (meaning that you are invoked <strong>after</strong> the contributions of super
   * classes and therefore can base on their contributed functionality), you can use constructions of the following
   * form:
   * <p>
   * <code>
   * Statement s2 = new YourInterceptor2(<strong>next</strong>); // executed 3th<br/>
   * Statement s1 = new YourInterceptor1(s2); // executed 2nd<br/>
   * Statement head = <i>super.interceptClassLevelStatement(s1)</i>; // executed 1st<br/>
   * return head;
   * </code>
   * </p>
   * To be invoked <strong>before</strong> the super class contributions, you can use constructions of the following
   * form:
   * <p>
   * <code>
   * Statement s2 = <i>super.interceptClassLevelStatement(<strong>next</strong>)</i>; // executed 3th<br/>
   * Statement s1 = new YourInterceptor2(s2); // executed 2nd<br/>
   * Statement head = new YourInterceptor1(s1); // executed 1st<br/>
   * return head;
   * </code>
   *
   * @param next
   *     subsequent {@link Statement}.
   * @return the head of the chain to be invoked first.
   */
  protected Statement interceptClassLevelStatement(final Statement next, final Class<?> testClass) {
    final Statement s2 = BEANS.get(SubjectStatementFactory.class).createSubjectStatement(next, testClass.getAnnotation(RunWithSubject.class));
    final Statement s1 = new RegisterBeanStatement(s2, new BeanMetaData(JUnitExceptionHandler.class).withReplace(true).withOrder(-1000)); // exception handler to not silently swallow handled exceptions.

    return s1;
  }

  /**
   * Overwrite this method to contribute some 'method-level' behavior to this Runner.
   * <p>
   * Contributions are plugged according to the design pattern: 'chain-of-responsibility' - it is easiest to read the
   * chain from 'bottom-to-top'.
   * <p>
   * To contribute on top of the chain (meaning that you are invoked <strong>after</strong> the contributions of super
   * classes and therefore can base on their contributed functionality), you can use constructions of the following
   * form:
   * <p>
   * <code>
   * Statement s2 = new YourInterceptor2(<strong>next</strong>); // executed 3th<br/>
   * Statement s1 = new YourInterceptor1(s2); // executed 2nd<br/>
   * Statement head = <i>super.interceptMethodLevelStatement(s1)</i>; // executed 1st<br/>
   * return head;
   * </code>
   * </p>
   * To be invoked <strong>before</strong> the super class contributions, you can use constructions of the following
   * form:
   * <p>
   * <code>
   * Statement s2 = <i>super.interceptMethodLevelStatement(<strong>next</strong>)</i>; // executed 3th<br/>
   * Statement s1 = new YourInterceptor2(s2); // executed 2nd<br/>
   * Statement head = new YourInterceptor1(s1); // executed 1st<br/>
   * return head;
   * </code>
   *
   * @param next
   *     subsequent {@link Statement}.
   * @return the head of the chain to be invoked first.
   */
  protected Statement interceptMethodLevelStatement(final Statement next, final Class<?> testClass, final Method testMethod) {
    final Statement s5 = new ClearThreadInterruptionStatusStatement(next);
    final Statement s4 = BEANS.get(SubjectStatementFactory.class).createSubjectStatement(s5, ReflectionUtility.getAnnotation(RunWithSubject.class, testMethod, testClass));
    final Statement s3 = new RegisterBeanStatement(s4, new BeanMetaData(JUnitExceptionHandler.class).withReplace(true).withOrder(-1000)); // exception handler to not silently swallow handled exceptions.
    final Statement s2 = new AssertNoRunningJobsStatement(s3, "Test method");
    final Statement s1 = new TimesStatement(s2, ReflectionUtility.getAnnotation(Times.class, testMethod, testClass));

    return s1;
  }

  @Override
  protected Statement possiblyExpectingExceptions(FrameworkMethod method, Object test, Statement next) {
    // install statements to
    // 1) re-throw the first exception handled by JUnitExceptionHandler
    // 2) add a failure to the current transaction, so that it is rolled-back.
    return super.possiblyExpectingExceptions(method, test, new TransactionAddFailureOnAnyExceptionStatement(new ThrowHandledExceptionStatement(next)));
  }

  protected long getTimeoutMillis(Method method) {
    Test annotation = ReflectionUtility.getAnnotation(Test.class, method);
    return annotation == null ? 0 : annotation.timeout();
  }

  protected boolean hasNoTimeout(Method method) {
    return getTimeoutMillis(method) <= 0;
  }

  @Override
  @SuppressWarnings("deprecation")
  protected Statement withPotentialTimeout(FrameworkMethod method, Object test, Statement next) {
    long timeoutMillis = getTimeoutMillis(method.getMethod());
    if (timeoutMillis <= 0) {
      return next;
    }

    // JUnit runs tests with a timeout in a separate thread.
    // This statement replaces 'FailOnTimeout', and additionally provides the current 'RunContext' to the executing thread.
    return new TimeoutRunContextStatement(next, timeoutMillis);
  }

  /**
   * Method invoked to create the {@link RunContext} to run tests.
   */
  protected RunContext createJUnitRunContext() {
    return RunContexts.empty();
  }

  protected static class RunAftersStatement extends Statement {

    private final List<FrameworkMethod> m_afters;
    private final Object m_target;
    private final List<Throwable> m_errors;

    public RunAftersStatement(List<FrameworkMethod> afters, Object target, List<Throwable> errors) {
      m_afters = afters;
      m_target = target;
      m_errors = errors;
    }

    @Override
    public void evaluate() {
      for (FrameworkMethod each : m_afters) {
        try {
          each.invokeExplosively(m_target);
        }
        catch (Throwable e) {
          m_errors.add(e);
        }
      }
    }
  }

  protected static class InterceptedBeforeStatement extends Statement {

    private final Statement m_statement;
    private final Statement m_interceptedBeforeStatement;

    public InterceptedBeforeStatement(Statement statement, Statement interceptedBeforeStatement) {
      m_statement = statement;
      m_interceptedBeforeStatement = interceptedBeforeStatement;
    }

    @Override
    public void evaluate() throws Throwable {
      m_interceptedBeforeStatement.evaluate();
      m_statement.evaluate();
    }
  }

  protected static class InterceptedAfterStatement extends Statement {

    private final Statement m_statement;
    private final Statement m_interceptedAfterStatement;
    private final List<Throwable> m_errors;

    public InterceptedAfterStatement(Statement statement, Statement interceptedAfterStatement, List<Throwable> errors) {
      super();
      m_statement = statement;
      m_interceptedAfterStatement = interceptedAfterStatement;
      m_errors = errors;
    }

    @Override
    public void evaluate() throws Throwable {
      try {
        m_statement.evaluate();
      }
      catch (Throwable e) {
        m_errors.add(e);
      }
      finally {
        try {
          m_interceptedAfterStatement.evaluate();
        }
        catch (Throwable e) {
          m_errors.add(e);
        }
      }
      MultipleFailureException.assertEmpty(m_errors);
    }
  }

  /**
   * Each test method should not exceed a specific default runtime, however we cannot set timeouts just for all methods as timeouts would also create a different behavior (timeout test methods are executed in a different thread).
   * <p>
   * This statement just monitors the runtime for each test method and after everything is finished an error is thrown if the maximum runtime has been exceeded.
   * It may be useful to identify test methods which suddenly take a much longer time.
   * </p>
   * <p>
   * This statement defines a default maximum runtime of three minutes; if a test is supposed to take longer than three minutes a higher timeout should be defined on the specific test-method to increase this maximum expected runtime.
   * </p>
   *
   * @see Test#timeout()
   */
  protected static class MonitorRuntimeStatement extends Statement {

    private static final long DEFAULT_MAXIMUM_RUNTIME = TimeUnit.MINUTES.toMillis(3);

    private final long m_timeout;
    private final Statement m_next;

    public MonitorRuntimeStatement(FrameworkMethod method, Statement next) {
      m_timeout = calculateTimeout(method);
      m_next = next;
    }

    protected long getConfiguredDefaultMaximumRuntime() {
      return DEFAULT_MAXIMUM_RUNTIME;
    }

    protected long calculateTimeout(FrameworkMethod frameworkMethod) {
      long configuredDefaultMaximumRuntime = getConfiguredDefaultMaximumRuntime();
      Method method = frameworkMethod.getMethod();

      Test annotation = ReflectionUtility.getAnnotation(Test.class, method);
      if (annotation == null) {
        return configuredDefaultMaximumRuntime; // set a default timeout, we usually do not want our tests to run forever
      }

      long timeout = annotation.timeout();
      if (timeout < 0L) {
        return 0L; // forever
      }
      else if (timeout >= 0L && timeout <= configuredDefaultMaximumRuntime) {
        return configuredDefaultMaximumRuntime; // override default timeout, we do not want to run our tests forever
      }
      return timeout;
    }

    protected Statement getNext() {
      return m_next;
    }

    @Override
    public void evaluate() throws Throwable {
      long startMillis = System.nanoTime() / 1_000_000;
      m_next.evaluate(); // run the next statement
      long endMillis = System.nanoTime() / 1_000_000;
      long elapsed = endMillis - startMillis;

      if (elapsed > m_timeout) {
        throw new AssertionException("Test including pre-/post-methods took longer than maximum expected runtime (maximum expected: {}, actual runtime: {}); specify a higher timeout on the @Test method to increase maximum time for specific test methods", m_timeout, elapsed);
      }
    }
  }
}
