/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.opentelemetry.sdk.traces;

import java.util.Map;
import java.util.Map.Entry;

import org.eclipse.scout.rt.platform.config.AbstractMapConfigProperty;
import org.eclipse.scout.rt.platform.config.CONFIG;
import org.eclipse.scout.rt.platform.util.CollectionUtility;
import org.eclipse.scout.rt.platform.util.NumberUtility;

import io.opentelemetry.api.trace.SpanKind;
import io.opentelemetry.sdk.autoconfigure.spi.ConfigProperties;
import io.opentelemetry.sdk.trace.samplers.Sampler;
import io.opentelemetry.semconv.UrlAttributes;

public class ConfiguredSamplerProvider implements ISamplerCustomizerProvider {
  @Override
  public Sampler createSamplerCustomizer(Sampler fallback, ConfigProperties config) {
    Map<String, String> map = CONFIG.getPropertyValue(OpenTelemetrySamplerConfigurationProperty.class);
    if (CollectionUtility.isEmpty(map)) {
      return fallback;
    }
    RuleBasedSamplerBuilder builder = new RuleBasedSamplerBuilder(SpanKind.SERVER, fallback);
    for (Entry<String, String> entry : map.entrySet()) {
      double ratio = NumberUtility.parseDouble(entry.getValue());
      RegexCondition condition = RegexCondition.of(UrlAttributes.URL_PATH, entry.getKey());

      if (NumberUtility.max(0, ratio) == 0) {
        builder.drop(condition);
      }
      else if (NumberUtility.min(1, ratio) == 1) {
        builder.recordAndSample(condition);
      }
      else {
        builder.ratioBased(ratio, condition);
      }
    }

    return builder.build();
  }

  public static class OpenTelemetrySamplerConfigurationProperty extends AbstractMapConfigProperty {

    @Override
    public String getKey() {
      return "scout.otel.sampler.configuration";
    }

    @Override
    public String description() {
      return """
          Rule-based sampling configuration for OpenTelemetry server spans.
          Each map key is a regular expression matched against the URL path (attribute 'url.path') of incoming requests (span kind SERVER). \
          Each map value is the sampling ratio for matching requests, a number between 0 and 1:
          - 0 (or less): spans are dropped (never sampled)
          - 1 (or more): spans are always recorded and sampled
          - between 0 and 1: ratio-based sampling, e.g. 0.1 samples about 10% of the requests
          Requests that match no rule, and all non-server spans, use the default (fallback) sampler. \
          If the property is empty, only the default sampler is used.
          Example: scout.otel.sampler.configuration[/api/health.*]=0""";
    }
  }
}
