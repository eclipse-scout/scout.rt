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
import org.eclipse.scout.rt.platform.security.SecurityUtility;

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

    @Override
    public String getKey() {
      return "scout.auth.key";
    }

    @Override
    @SuppressWarnings("findbugs:VA_FORMAT_STRING_USES_NEWLINE")
    public String description() { // FIXME PBZ
      return String.format("Specifies the Base64 encoded private key for signing requests from the UI server to the backend server. By validating the signature the server can ensure the request is trustworthy.\n" +
          "New public-private-key-pairs can be created by invoking the class '%s' on the command line.", SecurityUtility.class.getName());
    }
  }
}
