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

import java.nio.charset.StandardCharsets;

import org.eclipse.scout.rt.platform.config.AbstractBinaryConfigProperty;
import org.eclipse.scout.rt.platform.config.CONFIG;
import org.eclipse.scout.rt.platform.exception.PlatformException;
import org.eclipse.scout.rt.platform.security.SecurityUtility;
import org.eclipse.scout.rt.platform.util.StringUtility;

/**
 * Signer for {@code DefaultAuthToken} creating a MAC for the auth token data.
 *
 * @see DefaultAuthTokenVerifier
 */
public class DefaultAuthTokenSigner extends AbstractAuthTokenSigner {

  @Override
  public boolean isEnabled() {
    return getKey() != null;
  }

  @Override
  protected byte[] signature(DefaultAuthToken token) {
    return SecurityUtility.createMac(getKey(), token.write(false).getBytes(StandardCharsets.UTF_8));
  }

  protected byte[] getKey() {
    return CONFIG.getPropertyValue(AuthTokenKeyProperty.class);
  }

  public static class AuthTokenKeyProperty extends AbstractBinaryConfigProperty {

    protected static final int MIN_AUTH_TOKEN_LENGTH = 32;

    @Override
    public String getKey() {
      return "scout.auth.key";
    }

    @Override
    protected byte[] parse(String value) {
      if (StringUtility.length(value) < MIN_AUTH_TOKEN_LENGTH) {
        throw new PlatformException("scout.auth.key must contain at least {} random bytes, encoded as Base64.", MIN_AUTH_TOKEN_LENGTH);
      }
      return super.parse(value);
    }

    @Override
    public String description() {
      return String.format("""
          Specifies the Base64 encoded key for signing requests for server to server communication, e.g. UI server to backend. \
          By validating the signature the receiving server can ensure the request is trustworthy.
          A new key can be created by Base64 encoding the result of '%s.createRandomBytes(keyLength)'.
          Use at least a key length of %d.""", SecurityUtility.class.getName(),  MIN_AUTH_TOKEN_LENGTH);
    }
  }
}
