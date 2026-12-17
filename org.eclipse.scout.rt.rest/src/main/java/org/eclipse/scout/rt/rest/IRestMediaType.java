/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.rest;

import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

/**
 * Commonly used media types for Scout REST resources.
 *
 * @see MediaType MediaType for a set of builtin default media types.
 */
public interface IRestMediaType {

  /**
   * When returning responses with content type text/html, it is best practice to include a charset.
   * Use this constant in annotation {@link Produces} instead of {@link MediaType#TEXT_HTML}.
   */
  String TEXT_HTML_UTF8 = "text/html;charset=UTF-8";

  /**
   * Use this constant in annotation {@link Produces} instead of {@link MediaType#TEXT_PLAIN} to include a charset.
   */
  String TEXT_PLAIN_UTF8 = "text/plain;charset=UTF-8";
}
