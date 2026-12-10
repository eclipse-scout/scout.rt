/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.security.authentication;

import org.eclipse.scout.rt.platform.ApplicationScoped;
import org.eclipse.scout.rt.platform.util.StringUtility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Abstract implementation to verify authentication tokens.
 */
@ApplicationScoped
public abstract class AbstractAuthTokenVerifier {

  private static final Logger LOG = LoggerFactory.getLogger(AbstractAuthTokenVerifier.class);

  /**
   * @return true if enabled
   */
  public abstract boolean isEnabled();

  /**
   * @return true if token is valid
   */
  public boolean verify(DefaultAuthToken token) {
    try {
      return token != null && verifyUser(token) && verifyValidUntil(token) && verifySignature(token);
    }
    catch (RuntimeException e) {
      LOG.info("Failed verifying signature of token {}", token, e);
      return false;
    }
  }

  protected boolean verifyUser(DefaultAuthToken token) {
    return StringUtility.hasText(token.getUserId());
  }

  protected boolean verifyValidUntil(DefaultAuthToken token) {
    return System.currentTimeMillis() < token.getValidUntil();
  }

  /**
   * @return Verification result for given {@code token}.
   */
  protected abstract boolean verifySignature(DefaultAuthToken token);
}
