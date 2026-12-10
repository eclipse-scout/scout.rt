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

import java.security.Principal;
import java.util.List;
import java.util.concurrent.TimeUnit;

import javax.security.auth.Subject;

import org.eclipse.scout.rt.platform.ApplicationScoped;
import org.eclipse.scout.rt.platform.BEANS;
import org.eclipse.scout.rt.platform.config.AbstractPositiveLongConfigProperty;
import org.eclipse.scout.rt.platform.config.CONFIG;
import org.eclipse.scout.rt.platform.security.JwtPrincipal;
import org.eclipse.scout.rt.platform.security.SamlPrincipal;
import org.eclipse.scout.rt.platform.security.User;
import org.eclipse.scout.rt.platform.util.CollectionUtility;
import org.eclipse.scout.rt.platform.util.StringUtility;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Abstract implementation of a {@code DefaultAuthToken} signer, creating a signature for the auth token data.
 *
 * @see #signature(DefaultAuthToken)
 */
@ApplicationScoped
public abstract class AbstractAuthTokenSigner {

  private static final Logger LOG = LoggerFactory.getLogger(AbstractAuthTokenSigner.class);

  public static final String JWT_IDENTIFIER = "jwt";
  public static final String SAML_IDENTIFIER = "saml";

  protected long getTokenTimeToLive() {
    return CONFIG.getPropertyValue(AuthTokenTimeToLiveProperty.class);
  }

  protected String getDefaultUserId() {
    return User.currentUserId();
  }

  /**
   * @return true if enabled
   */
  public abstract boolean isEnabled();

  /**
   * Creates new token, sets {@link DefaultAuthToken#getUserId()} to user id of current subject and signs token.
   *
   * @param tokenClazz
   *     not null
   * @return null if not enabled or no userId could be determined else serialized token
   */
  public <T extends DefaultAuthToken> T createDefaultSignedToken(Class<T> tokenClazz) {
    if (!isEnabled()) {
      return null;
    }
    String userId = getDefaultUserId();
    if (StringUtility.isNullOrEmpty(userId)) {
      LOG.warn("No user id could be determined, check user in current run context. A null-token is returned.");
      return null;
    }
    T token = BEANS.get(tokenClazz);
    token.withUserId(userId);
    appendCustomArgs(token);
    return sign(token);
  }

  /**
   * Add principal specific params to the token. By default the {@link JwtPrincipal} and {@link SamlPrincipal} are
   * detected. The custom param starts with the type of principal. {@link #JWT_IDENTIFIER} or {@link #SAML_IDENTIFIER}
   * are implemented by default.
   *
   * @param token
   *     the token in creation
   * @since 10.0
   */
  protected void appendCustomArgs(DefaultAuthToken token) {
    Principal principal = selectUserPrincipal();
    if (principal instanceof JwtPrincipal jwt) {
      List<String> args = CollectionUtility.arrayList(JWT_IDENTIFIER, jwt.getJwtTokenString(), jwt.getAccessToken(), jwt.getRefreshToken(), jwt.getOid());
      token.withCustomArgs(args);
    }
    else if (principal instanceof SamlPrincipal saml) {
      token.withCustomArgs(SAML_IDENTIFIER, saml.getSessionIndex());
    }
  }

  /**
   * @return the primary principal by default is the first principal
   * @since 10.0
   */
  protected Principal selectUserPrincipal() {
    Subject subject = Subject.current();
    if (subject == null) {
      return null;
    }
    return subject.getPrincipals().stream()
        .findFirst()
        .orElse(null);
  }

  /**
   * Sets {@link DefaultAuthToken#getValidUntil()} and signs token.
   *
   * @param token
   *     to be signed
   * @return token for method chaining
   */
  public <T extends DefaultAuthToken> T sign(T token) {
    token.withValidUntil(System.currentTimeMillis() + getTokenTimeToLive());

    if (isEnabled()) {
      token.withSignature(signature(token));
    }
    return token;
  }

  /**
   * @return signature for given {@code token}
   */
  protected abstract byte[] signature(DefaultAuthToken token);

  public static class AuthTokenTimeToLiveProperty extends AbstractPositiveLongConfigProperty {

    @Override
    public Long getDefaultValue() {
      return TimeUnit.MINUTES.toMillis(10);
    }

    @Override
    public String description() {
      return "Number of milliseconds a signature on a request for server to server communication (e.g. UI server to backend server) is valid (TTL for the authentication token). "
          + "If a request is not received within this time, it is rejected.\nBy default this property is set to 10 minutes.";
    }

    @Override
    public String getKey() {
      return "scout.auth.tokenTtl";
    }
  }
}
