/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.platform.internal;

import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.Bean;
import org.eclipse.scout.rt.platform.internal.fixture.DirectlyAnnotatedBean;
import org.eclipse.scout.rt.platform.internal.fixture.IgnoreBeanBean;
import org.eclipse.scout.rt.platform.internal.fixture.IgnoreBeanOnAnnotationBean;
import org.eclipse.scout.rt.platform.internal.fixture.IgnoreBeanOnInterfaceBean;
import org.eclipse.scout.rt.platform.internal.fixture.IgnoreBeanOnSuperclassBean;
import org.eclipse.scout.rt.platform.internal.fixture.IndirectlyAnnotatedByBeanAnnotatedAnnotationBean;
import org.eclipse.scout.rt.platform.internal.fixture.IndirectlyAnnotatedByInterfaceBean;
import org.eclipse.scout.rt.platform.internal.fixture.IndirectlyAnnotatedBySuperclassBean;
import org.eclipse.scout.rt.platform.inventory.IClassInfo;
import org.eclipse.scout.rt.platform.inventory.IClassInventory;
import org.eclipse.scout.rt.testing.platform.runner.PlatformTestRunner;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * @since 5.1
 */
@RunWith(PlatformTestRunner.class)
public class BeanFilterTest {

  private static final Map<Class<?>, Thread> INITIALIZING_THREADS = new ConcurrentHashMap<>();

  @Test
  public void testDirectlyAnnotated() {
    assertNotNull(BEANS.opt(DirectlyAnnotatedBean.class));
  }

  @Test
  public void testIndirectlyAnnotatedBySuperClass() {
    assertNotNull(BEANS.opt(IndirectlyAnnotatedBySuperclassBean.class));
  }

  @Test
  public void testIndirectlyAnnotatedByInterface() {
    assertNotNull(BEANS.opt(IndirectlyAnnotatedByInterfaceBean.class));
  }

  @Test
  public void testIndirectlyAnnotatedByBeanAnnotatedAnnotation() {
    assertNotNull(BEANS.opt(IndirectlyAnnotatedByBeanAnnotatedAnnotationBean.class));
  }

  @Test
  public void testIgnoreBean() {
    assertNull(BEANS.opt(IgnoreBeanBean.class));
  }

  @Test
  public void testIgnoreBeanOnSuperclass() {
    assertNotNull(BEANS.opt(IgnoreBeanOnSuperclassBean.class));
  }

  @Test
  public void testIgnoreBeanOnInterface() {
    assertNotNull(BEANS.opt(IgnoreBeanOnInterfaceBean.class));
  }

  @Test
  public void testIgnoreBeanOnAnnotation() {
    assertNotNull(BEANS.opt(IgnoreBeanOnAnnotationBean.class));
  }

  /**
   * Bean classes must be preloaded without running their static initializers. The static initializers must run
   * sequentially on the thread calling {@link BeanFilter#collect(IClassInventory)}.
   */
  @Test
  @SuppressWarnings("rawtypes")
  public void testStaticInitializationIsDeferredAndSequential() {
    List<Class<?>> fixtures = List.of(Fixture1.class, Fixture2.class, Fixture3.class); // class literals do not initialize
    Set<IClassInfo> classInfos = new HashSet<>();
    for (Class<?> fixture : fixtures) {
      IClassInfo ci = mock(IClassInfo.class);
      when(ci.name()).thenReturn(fixture.getName());
      when(ci.isInstanciable()).thenReturn(true);
      when(ci.hasNoArgsConstructor()).thenReturn(true);
      when(ci.resolveClass()).thenAnswer(invocation -> {
        // preloading is complete at this point, so it must not have initialized the class
        assertFalse(fixture + " initialized by preloading", INITIALIZING_THREADS.containsKey(fixture));
        return Class.forName(fixture.getName(), true, fixture.getClassLoader());
      });
      classInfos.add(ci);
    }
    IClassInventory inventory = mock(IClassInventory.class);
    when(inventory.getKnownAnnotatedTypes(Bean.class)).thenReturn(classInfos);

    Set<Class> beans = new BeanFilter().collect(inventory);

    assertEquals(new HashSet<>(fixtures), beans);
    for (Class<?> fixture : fixtures) {
      // all initializers ran on this thread, hence sequentially
      assertSame(Thread.currentThread(), INITIALIZING_THREADS.get(fixture));
    }
  }

  protected static final class Fixture1 {
    static {
      INITIALIZING_THREADS.put(Fixture1.class, Thread.currentThread());
    }
  }

  protected static final class Fixture2 {
    static {
      INITIALIZING_THREADS.put(Fixture2.class, Thread.currentThread());
    }
  }

  protected static final class Fixture3 {
    static {
      INITIALIZING_THREADS.put(Fixture3.class, Thread.currentThread());
    }
  }
}
