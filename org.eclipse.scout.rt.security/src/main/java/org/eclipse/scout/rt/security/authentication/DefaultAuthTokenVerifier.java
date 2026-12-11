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

import java.security.MessageDigest;

import org.eclipse.scout.rt.platform.BEANS;

/**
 * Verifies instances of {@code DefaultAuthToken}.
 *
 * @see DefaultAuthTokenSigner
 */
public class DefaultAuthTokenVerifier extends AbstractAuthTokenVerifier {

  protected DefaultAuthTokenSigner m_signer = BEANS.get(DefaultAuthTokenSigner.class);

  @Override
  public boolean isEnabled() {
    return m_signer.isEnabled();
  }

  @Override
  protected boolean verifySignature(DefaultAuthToken token) {
    byte[] sig = token.getSignature();
    // Use MessageDigest.isEqual instead of Arrays.equals to have constant-time comparison
    return sig != null && MessageDigest.isEqual(m_signer.signature(token), sig);
  }
}
