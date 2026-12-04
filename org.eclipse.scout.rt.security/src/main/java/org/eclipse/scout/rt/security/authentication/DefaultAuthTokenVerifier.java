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

import java.util.Arrays;

import org.eclipse.scout.rt.platform.ApplicationScoped;
import org.eclipse.scout.rt.platform.BEANS;

/**
 * Verifies authentication tokens.  FIXME PBZ deps prefix weg? MacAuthToken....   "hash"-er
 */
public class DefaultAuthTokenVerifier extends AbstractAuthTokenVerifier {

  protected DefaultAuthTokenSigner m_signer = BEANS.get(DefaultAuthTokenSigner.class);

  @Override
  public boolean isEnabled() {
    return m_signer.isEnabled();
  }

  @Override
  protected boolean verifySignature(DefaultAuthToken token) {
    return Arrays.equals(m_signer.signature(token), token.getSignature());
  }
}
