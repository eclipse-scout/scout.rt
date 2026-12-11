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

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.eclipse.scout.rt.platform.Bean;
import org.eclipse.scout.rt.platform.IgnoreBean;
import org.eclipse.scout.rt.platform.inventory.IClassInfo;
import org.eclipse.scout.rt.platform.inventory.IClassInventory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * extract {@link Bean} annotated classes
 */
public class BeanFilter {
  private static final Logger LOG = LoggerFactory.getLogger(BeanFilter.class);

  /**
   * @return all {@link Bean} annotated classes
   * <p>
   * Includes all classes that implement an interface that has a {@link Bean} annotation
   */
  public Set<Class> collect(IClassInventory classInventory) {
    // 1. collect all annotations annotated with @Bean and register all classes that are directly annotated with @Bean
    Set<IClassInfo> annotationsWithBeanAnnotation = new HashSet<>();
    Set<IClassInfo> candidates = new HashSet<>();
    for (IClassInfo ci : classInventory.getKnownAnnotatedTypes(Bean.class)) {
      if (ci.isAnnotation()) {
        annotationsWithBeanAnnotation.add(ci);
      }
      else {
        candidates.add(ci);
      }
    }

    // 2. get all candidates that are somehow annotated with @Bean
    for (IClassInfo annotation : annotationsWithBeanAnnotation) {
      try {
        candidates.addAll(classInventory.getKnownAnnotatedTypes(annotation));
      }
      catch (Exception e) {
        LOG.warn("Could not resolve known annotated types for [{}]", annotation.name(), e);
      }
    }

    // 3. find all bean classes based on the class inventory only (no class loading)
    Set<IClassInfo> candidatesWithSubClasses = new HashSet<>();
    for (IClassInfo ci : candidates) {
      addWithSubClasses(classInventory, ci, candidatesWithSubClasses);
    }
    List<IClassInfo> beanClassInfos = candidatesWithSubClasses.stream()
        .filter(this::isBean)
        .toList();

    // 4. load and link the bean classes in parallel without initializing them, evenly distributed over all worker threads
    beanClassInfos
        .parallelStream()
        .forEach(this::preloadClass);

    // 5. initialize the bean classes sequentially: static initializers may depend on each other and could deadlock if run in parallel
    return beanClassInfos
        .stream()
        .map(this::resolveClass)
        .filter(Objects::nonNull)
        .collect(Collectors.toSet());
  }

  /**
   * Loads and links the class without initializing it (its static initializer is not run).
   * <p>
   * This method is thread-safe and is called in parallel for all bean classes. It does the expensive work of loading
   * and verifying the classes ahead of {@link #resolveClass(IClassInfo)}, which then only has to run the static
   * initializers. Errors are ignored here because they are reported by {@link #resolveClass(IClassInfo)}.
   */
  private void preloadClass(IClassInfo ci) {
    try {
      // Class.forName(..., false, ...) only loads the class; it neither links (verifies) nor initializes it.
      // Reflection (here getDeclaredConstructors) forces HotSpot to link the class. Verification also loads the classes
      // referenced in its bytecode. That way this costly work is done in parallel, while static initializers
      // still run later, sequentially in resolveClass().
      //noinspection ResultOfMethodCallIgnored
      Class.forName(ci.name(), false, BeanFilter.class.getClassLoader()).getDeclaredConstructors();
    }
    catch (ClassNotFoundException | LinkageError e) { // NOSONAR
      // reported by resolveClass
    }
  }

  private void addWithSubClasses(IClassInventory classInventory, IClassInfo ci, Set<IClassInfo> result) {
    if (ci.isEnum() || ci.isAnnotation() || ci.isSynthetic()) {
      LOG.warn("Skipping bean candidate '{}' because it is no supported class type (enum, annotation, anonymous class).", ci.name());
      return;
    }

    result.add(ci);

    if (!ci.isFinal()) {
      try {
        result.addAll(classInventory.getAllKnownSubClasses(ci));
      }
      catch (Exception e) {
        LOG.warn("Could not resolve known sub classes of [{}]", ci.name(), e);
      }
    }
  }

  private boolean isBean(IClassInfo ci) {
    if (ci.hasAnnotation(IgnoreBean.class)) {
      LOG.debug("Skipping bean candidate '{}' because it is annotated with '{}'.", ci.name(), IgnoreBean.class.getSimpleName());
      return false;
    }
    if (!ci.isInstanciable()) {
      LOG.debug("Skipping bean candidate '{}' because it is not instanciable.", ci.name());
      return false;
    }
    if (!(ci.hasNoArgsConstructor() || ci.hasInjectableConstructor())) {
      LOG.warn("Skipping bean candidate '{}' because it has no empty or injectable constructor().", ci.name());
      return false;
    }
    return true;
  }

  /**
   * Resolves and initializes the class (runs its static initializer).
   * <p>
   * Must be called sequentially on the thread calling {@link #collect(IClassInventory)}: static initializers may have
   * side effects or depend on each other, and running them in parallel could cause deadlocks during class
   * initialization.
   *
   * @return the resolved class or {@code null} if it could not be resolved (a warning is logged)
   */
  @SuppressWarnings("rawtypes")
  private Class resolveClass(IClassInfo ci) {
    try {
      return ci.resolveClass();
    }
    catch (Exception ex) {
      LOG.warn("Could not resolve class [{}]", ci.name(), ex);
      return null;
    }
  }
}
