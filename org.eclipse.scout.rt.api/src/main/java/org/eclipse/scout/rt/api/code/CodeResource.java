/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.api.code;

import static java.util.Collections.emptySet;
import static java.util.function.Function.identity;
import static java.util.stream.Collectors.toMap;

import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;

import org.eclipse.scout.rt.api.data.ApiExposed;
import org.eclipse.scout.rt.api.data.code.CodeDo;
import org.eclipse.scout.rt.api.data.code.CodeTypeDo;
import org.eclipse.scout.rt.api.data.code.CodeTypeRequest;
import org.eclipse.scout.rt.api.data.code.IApiExposedCodeTypeDoProvider;
import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.nls.NlsLocale;
import org.eclipse.scout.rt.platform.nls.NlsUtility;
import org.eclipse.scout.rt.platform.util.StringUtility;
import org.eclipse.scout.rt.rest.IRestResource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Path("codes")
public class CodeResource implements IRestResource {

  private static final Logger LOG = LoggerFactory.getLogger(CodeResource.class);

  /**
   * Gets all CodeTypes which should be published to the UI on application startup (bootstrap)
   *
   * @param allLanguages
   *     {@code true} if all application languages should be exported. {@code false} if only the texts for the
   *     current {@link NlsLocale} should be part of the response. Customize {@link #getApplicationLanguages()} to
   *     specify the supported application languages.
   * @return List of the CodeTypes.
   */
  @PUT
  @Consumes(MediaType.APPLICATION_JSON)
  @Produces(MediaType.APPLICATION_JSON)
  @ApiExposed
  public Collection<CodeTypeDo> list(@QueryParam("allLanguages") @DefaultValue("true") boolean allLanguages, CodeTypeRequest request) {
    Set<String> ids = request == null ? null : request.getCodeTypeIds();
    Map<String, CodeTypeDo> codeTypeDos = getCodeTypesById(ids);
    if (allLanguages) {
      loadOtherTextsFor(codeTypeDos, ids);
    }
    return codeTypeDos.values();
  }

  protected Map<String, CodeTypeDo> getCodeTypesById(Set<String> ids) {
    Set<CodeTypeDo> codeTypes = BEANS.optional(IApiExposedCodeTypeDoProvider.class)
        .map(provider -> provider.provide(ids))
        .orElse(emptySet()); // if no provider is available, no CodeTypes can be available, because no shared is available.
    return convertToMap(codeTypes);
  }

  protected Map<String, CodeTypeDo> convertToMap(Collection<CodeTypeDo> codeTypes) {
    Map<String, CodeTypeDo> result = HashMap.newHashMap(codeTypes.size());
    codeTypes.forEach(codeTypeDo -> putToMap(codeTypeDo, result));
    return result;
  }

  protected void putToMap(CodeTypeDo codeType, Map<String, CodeTypeDo> map) {
    if (codeType == null) {
      return;
    }
    String id = codeType.getId();
    if (!StringUtility.hasText(id)) {
      LOG.warn("Skipping CodeType without id.");
      return; // skip CodeType without id
    }
    CodeTypeDo previous = map.put(id, codeType);
    if (previous != null) {
      LOG.warn("CodeType with duplicate id '{}' found.", id);
    }
  }

  protected void loadOtherTextsFor(Map<String, CodeTypeDo> codeTypeMap, Set<String> ids) {
    Set<Locale> otherAppLanguages = new HashSet<>(getApplicationLanguages());
    otherAppLanguages.remove(NlsLocale.get()); // remove current running locale (is already part of the result)
    if (otherAppLanguages.isEmpty()) {
      return; // no other languages available
    }

    otherAppLanguages.stream()
        // order by language tag, within a language, locales without country come first ([de, en_US, de_DE, en, en_GB] -> [de, de_DE, en, en_GB, en_US])
        .sorted(Comparator.comparing(Locale::toLanguageTag))
        .forEachOrdered(otherLanguage -> {
          // switch locale without creating a new RunContext in order to share the current transaction, especially an already leased DB connection
          final Locale backup = NlsLocale.get();
          NlsLocale.set(otherLanguage);
          try {
            getCodeTypesById(ids).values().forEach(otherCodeTypeDo -> mergeCodeTypeTexts(otherCodeTypeDo, codeTypeMap));
          }
          finally {
            NlsLocale.set(backup);
          }
        });
  }

  protected void mergeCodeTypeTexts(CodeTypeDo from, Map<String, CodeTypeDo> targetMap) {
    if (from == null) {
      return;
    }
    CodeTypeDo target = targetMap.get(from.getId());
    if (target == null) {
      return;
    }
    target.withTexts(NlsUtility.mergeTexts(from.getTexts(), target.getTexts()));
    target.withTextsPlural(NlsUtility.mergeTexts(from.getTextsPlural(), target.getTextsPlural()));
    Map<String, CodeDo> targetChildren = groupCodesById(target.getCodes(), target.getId());
    from.getCodes().forEach(code -> mergeCodeTexts(code, targetChildren, target.getId()));
  }

  protected void mergeCodeTexts(CodeDo from, Map<String, CodeDo> targetMap, String codeTypeId) {
    if (from == null) {
      return;
    }
    Object codeId = from.getId();
    CodeDo target = targetMap.get(codeId);
    if (target == null) {
      return;
    }

    target.withTexts(NlsUtility.mergeTexts(from.getTexts(), target.getTexts()));
    Map<String, CodeDo> targetChildren = groupCodesById(target.getChildren(), codeTypeId);
    from.getChildren().forEach(code -> mergeCodeTexts(code, targetChildren, codeTypeId));
  }

  protected Map<String, CodeDo> groupCodesById(Collection<CodeDo> codes, String codeTypeId) {
    return codes.stream().collect(toMap(CodeDo::getId, identity(), (existing, replacement) -> {
      // CodeType.ts stores all codes (recursively) in a Map having the Code id as key. Therefore, duplicate Code ids are not allowed.
      LOG.warn("Code with duplicate id '{}' found in CodeType '{}'. Only keeping the first.", existing.getId(), codeTypeId);
      return existing; // ignoring merger
    }));
  }

  protected Collection<Locale> getApplicationLanguages() {
    return Collections.singleton(NlsLocale.get());
  }
}
