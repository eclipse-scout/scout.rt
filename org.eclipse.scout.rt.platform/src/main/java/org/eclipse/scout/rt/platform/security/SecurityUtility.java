/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.eclipse.scout.rt.platform.security;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PushbackInputStream;
import java.io.SequenceInputStream;
import java.net.URL;
import java.security.DigestInputStream;
import java.security.DigestOutputStream;
import java.security.Key;
import java.security.Principal;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.function.Function;

import javax.security.auth.Subject;

import org.eclipse.scout.rt.platform.exception.ProcessingException;
import org.eclipse.scout.rt.platform.util.Assertions;
import org.eclipse.scout.rt.platform.util.Assertions.AssertionException;
import org.eclipse.scout.rt.platform.util.Base64Utility;
import org.eclipse.scout.rt.platform.util.HexUtility;
import org.eclipse.scout.rt.platform.util.LazyValue;
import org.eclipse.scout.rt.platform.util.StringUtility;

/**
 * Utility class for encryption & decryption, hashing and creation of random numbers, message authentication codes and
 * digital signatures.<br>
 * The {@link Base64Utility} or {@link HexUtility} can be used to encode the bytes returned by this class.
 *
 * @see Base64Utility
 * @see HexUtility
 * @see ISecurityProvider
 * @since 5.1
 */
public final class SecurityUtility {

  /**
   * Number of random bytes to be created by default.
   */
  private static final int DEFAULT_RANDOM_SIZE = 32;

  private static final LazyValue<ISecurityProvider> SECURITY_PROVIDER = new LazyValue<>(ISecurityProvider.class);

  private SecurityUtility() {
    // no instances of this class
  }

  /**
   * Encrypts the given clear text bytes using the given password and salt.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param encryptedData
   *     The output stream where the encrypted data is written to.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static void encrypt(InputStream clearTextData, OutputStream encryptedData, char[] password, byte[] salt, int keyLen) {
    EncryptionKey key = createEncryptionKey(password, salt, keyLen);
    encrypt(clearTextData, encryptedData, key);
  }

  /**
   * See {@link ISecurityProvider#encrypt(InputStream, OutputStream, EncryptionKey)}
   */
  public static void encrypt(InputStream clearTextData, OutputStream encryptedData, EncryptionKey key) {
    byte[] compatibilityHeader = key.getCompatibilityHeader();
    if (compatibilityHeader != null) {
      try {
        encryptedData.write(compatibilityHeader);
      }
      catch (IOException e) {
        throw new ProcessingException("Unable to add compatibility header", e);
      }
    }
    SECURITY_PROVIDER.get().encrypt(clearTextData, encryptedData, key);
  }

  /**
   * @param clearTextData
   *     The clear text input stream. Must not be {@code null}.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @return The input stream with the encrypted data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static InputStream encrypt(InputStream clearTextData, char[] password, byte[] salt, int keyLen) {
    EncryptionKey key = createEncryptionKey(password, salt, keyLen);
    return encrypt(clearTextData, key);
  }

  /**
   * See {@link ISecurityProvider#encrypt(InputStream, EncryptionKey)}
   */
  public static InputStream encrypt(InputStream clearTextData, EncryptionKey key) {
    InputStream encryptedData = SECURITY_PROVIDER.get().encrypt(clearTextData, key);
    byte[] compatibilityHeader = key.getCompatibilityHeader();
    if (compatibilityHeader != null) {
      return new SequenceInputStream(new ByteArrayInputStream(compatibilityHeader), encryptedData);
    }
    return encryptedData;
  }

  /**
   * @param encryptedData
   *     The encrypted input stream. Must not be {@code null}.
   * @param clearTextData
   *     The output stream where the decrypted data is written to.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static void decrypt(InputStream encryptedData, OutputStream clearTextData, char[] password, byte[] salt, int keyLen) {
    decrypt(encryptedData, clearTextData, password, salt, keyLen, null);
  }

  /**
   * @param encryptedData
   *     The encrypted input stream. Must not be {@code null}.
   * @param clearTextData
   *     The output stream where the decrypted data is written to.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @param optKey
   *     may be null. For performance optimization this may be pre-built key. However, in order to guarantee
   *     backward compatibility this optKey is only used when its parameters match those of the encrypted stream.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static void decrypt(InputStream encryptedData, OutputStream clearTextData, char[] password, byte[] salt, int keyLen, EncryptionKey optKey) {
    PushbackInputStream input = new PushbackInputStream(encryptedData, 6);
    EncryptionKey key = createDecryptionKey(input, password, salt, keyLen, optKey);
    SECURITY_PROVIDER.get().decrypt(input, clearTextData, key);
  }

  /**
   * Note: for backward compatibility use a key created with
   * {@link #createDecryptionKey(PushbackInputStream, char[], byte[], int, EncryptionKey)}
   */
  public static void decrypt(InputStream encryptedData, OutputStream clearTextData, EncryptionKey key) {
    PushbackInputStream input = checkCompatibilityHeader(encryptedData, key);
    SECURITY_PROVIDER.get().decrypt(input, clearTextData, key);
  }

  /**
   * @param encryptedData
   *     The encrypted input stream. Must not be {@code null}.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @return The input stream with the encrypted data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static InputStream decrypt(InputStream encryptedData, char[] password, byte[] salt, int keyLen) {
    return decrypt(encryptedData, password, salt, keyLen, null);
  }

  /**
   * @param encryptedData
   *     The encrypted input stream. Must not be {@code null}.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @param optKey
   *     may be null. For performance optimization this may be pre-built key. However, in order to guarantee
   *     backward compatibility this optKey is only used when its parameters match those of the encrypted stream.
   * @return The input stream with the encrypted data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static InputStream decrypt(InputStream encryptedData, char[] password, byte[] salt, int keyLen, EncryptionKey optKey) {
    PushbackInputStream input = new PushbackInputStream(encryptedData, 6);
    EncryptionKey key = createDecryptionKey(input, password, salt, keyLen, optKey);
    return SECURITY_PROVIDER.get().decrypt(input, key);
  }

  /**
   * See {@link ISecurityProvider#encrypt(InputStream, EncryptionKey)}
   */
  public static InputStream decrypt(InputStream encryptedData, EncryptionKey key) {
    PushbackInputStream input = checkCompatibilityHeader(encryptedData, key);
    return SECURITY_PROVIDER.get().decrypt(input, key);
  }

  private static PushbackInputStream checkCompatibilityHeader(InputStream encryptedData, EncryptionKey key) {
    PushbackInputStream input = new PushbackInputStream(encryptedData, 6);
    byte[] compatibilityHeader = extractCompatibilityHeader(input);// fast-forward inputStream to skip compatibility header
    if (compatibilityHeader != null) {
      byte[] keyCompatibilityHeader = key.getCompatibilityHeader();
      if (keyCompatibilityHeader != null) {
        Assertions.assertTrue(Arrays.equals(compatibilityHeader, keyCompatibilityHeader), "Key compatibility header mismatch.");
      }
    }
    return input;
  }

  /**
   * Creates a new {@link EncryptionKey} to be only used with
   * {@link #encrypt(InputStream, OutputStream, EncryptionKey)}.
   * <p>
   * Warning: This key must only be used for encryption. Decryption must be backwards compatible and uses meta
   * parameters stored at beginning of stream. Therefor never use an {@link EncryptionKey} directly to decrypt but
   * always with {@link SecurityUtility#decrypt(byte[], char[], byte[], int, EncryptionKey)}
   * <p>
   * See {@link ISecurityProvider#createEncryptionKey(char[], byte[], int)}
   */
  public static EncryptionKey createEncryptionKey(char[] password, byte[] salt, int keyLen) {
    return SECURITY_PROVIDER.get().createEncryptionKey(password, salt, keyLen);
  }

  /**
   * Creates a backward compatible {@link EncryptionKey} that is compatible to the encryptedData stream.
   * <p>
   * See {@link ISecurityProvider#createDecryptionKey(char[], byte[], int, byte[])}
   *
   * @param cipherStream
   *     must be capable to push back 8 bytes.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @param optKey
   *     may be null. For performance optimization this may be pre-built key. However, in order to guarantee
   *     backward compatibility this optKey is only used when its parameters match those of the encrypted stream.
   *     See {@link EncryptionKey#getCompatibilityHeader()}
   * @return the key
   */
  public static EncryptionKey createDecryptionKey(PushbackInputStream cipherStream, char[] password, byte[] salt, int keyLen, EncryptionKey optKey) {
    byte[] compatibilityHeader = extractCompatibilityHeader(cipherStream);
    if (compatibilityHeader != null && optKey != null && optKey.getCompatibilityHeader() != null && Arrays.equals(optKey.getCompatibilityHeader(), compatibilityHeader)) {
      return optKey;
    }
    else {
      return SECURITY_PROVIDER.get().createDecryptionKey(password, salt, keyLen, compatibilityHeader);
    }
  }

  /**
   * Creates a backward compatible {@link EncryptionKey} that is compatible to the encryptedData stream, which has been encrypted using envelope encryption.
   * <p>
   * See {@link ISecurityProvider#createEnvelopeDecryptionKey(Key, byte[])}
   *
   * @param cipherStream
   *     must be capable to push back 8 bytes.
   * @param keyEncryptionKey
   *     The key encryption key (KEK) to decrypt the document encryption key (DEK). Must not be {@code null} or empty.
   * @return the key
   */
  public static EncryptionKey createEnvelopeDecryptionKey(PushbackInputStream cipherStream, Key keyEncryptionKey) {
    byte[] compatibilityHeader = extractCompatibilityHeader(cipherStream);
    return createEnvelopeDecryptionKey(compatibilityHeader, keyEncryptionKey);
  }

  /**
   * Creates a backward compatible {@link EncryptionKey} that is compatible to the provided compatibility header.
   * <p>
   * See {@link ISecurityProvider#createEnvelopeDecryptionKey(Key, byte[])}
   *
   * @param compatibilityHeader
   *     compatibility header of the file
   * @param keyEncryptionKey
   *     The key encryption key (KEK) to decrypt the document encryption key (DEK). Must not be {@code null} or empty.
   * @return the key
   */
  public static EncryptionKey createEnvelopeDecryptionKey(byte[] compatibilityHeader, Key keyEncryptionKey) {
    return SECURITY_PROVIDER.get().createEnvelopeDecryptionKey(keyEncryptionKey, compatibilityHeader);
  }

  /**
   * After this call the {@link PushbackInputStream} starts at the encrypted data.
   *
   * @param cipherStream
   *     which can unread 6 characters
   * @return extracted header <code>[yyyy:version]</code> or null of not found. yyyy is the 4-digit year and version is
   * freetext without the ']' character
   */
  public static byte[] extractCompatibilityHeader(PushbackInputStream cipherStream) {
    try {
      byte[] first6 = cipherStream.readNBytes(6);
      if (first6.length == 6
          && first6[0] == '['
          && Character.isDigit(first6[1])
          && Character.isDigit(first6[2])
          && Character.isDigit(first6[3])
          && Character.isDigit(first6[4])
          && first6[5] == ':') {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        buf.write(first6);
        int b;
        while ((b = cipherStream.read()) >= 0) {
          buf.write(b);
          if (b == ']') {
            break;
          }
        }
        return buf.toByteArray();
      }
      //push back
      cipherStream.unread(first6);
      return null;
    }
    catch (IOException e) {
      throw new ProcessingException("Unable to decrypt data. Cannot read stream.", e);
    }
  }

  /**
   * Encrypts the given bytes using the given {@link EncryptionKey}.<br>
   * Use {@link #createEncryptionKey(char[], byte[], int)} to create a key instance.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param key
   *     The {@link EncryptionKey} to use. Must not be {@code null}.
   * @return The encrypted bytes
   * @throws AssertionException
   *     on invalid input.
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static byte[] encrypt(byte[] clearTextData, EncryptionKey key) {
    Assertions.assertNotNull(clearTextData, "no data provided");
    ByteArrayInputStream input = new ByteArrayInputStream(clearTextData);
    int aesBlockSize = 16;
    int expectedOutSize = ((input.available() / aesBlockSize) + 2) * aesBlockSize + 9 /* compatibility header size */;
    ByteArrayOutputStream result = new ByteArrayOutputStream(expectedOutSize);
    encrypt(input, result, key);
    return result.toByteArray();
  }

  /**
   * Note: for backward compatibility use a key created with
   * {@link #createDecryptionKey(PushbackInputStream, char[], byte[], int, EncryptionKey)}
   *
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param key
   *     The {@link EncryptionKey} to use. Must not be {@code null}.
   * @return The clear text data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static byte[] decrypt(byte[] encryptedData, EncryptionKey key) {
    Assertions.assertNotNull(encryptedData, "no data provided");
    ByteArrayInputStream input = new ByteArrayInputStream(encryptedData);
    int expectedOutSize = input.available() - 8;
    ByteArrayOutputStream result = new ByteArrayOutputStream(expectedOutSize);
    decrypt(input, result, key);
    return result.toByteArray();
  }

  /**
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @return The clear text bytes.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static byte[] decrypt(byte[] encryptedData, char[] password, byte[] salt, int keyLen) {
    return decrypt(encryptedData, password, salt, keyLen, null);
  }

  /**
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @param optKey
   *     may be null. For performance optimization this may be pre-built key. However, in order to guarantee
   *     backward compatibility this optKey is only used when its parameters match those of the encrypted stream.
   * @return The clear text bytes.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static byte[] decrypt(byte[] encryptedData, char[] password, byte[] salt, int keyLen, EncryptionKey optKey) {
    return decrypt(encryptedData, input -> createDecryptionKey(input, password, salt, keyLen, optKey));
  }

  /**
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param decryptionKeyFunction
   *     Function to create an {@link EncryptionKey} to decrypt the data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  private static byte[] decrypt(byte[] encryptedData, Function<PushbackInputStream, EncryptionKey> decryptionKeyFunction) {
    Assertions.assertNotNull(encryptedData, "no data provided");
    PushbackInputStream input = new PushbackInputStream(new ByteArrayInputStream(encryptedData), 6);
    EncryptionKey key = decryptionKeyFunction.apply(input);
    if (key == null) { // data is not encrypted. directly return the data again.
      return encryptedData;
    }
    int expectedOutSize = encryptedData.length - 8;
    ByteArrayOutputStream result = new ByteArrayOutputStream(expectedOutSize);
    SECURITY_PROVIDER.get().decrypt(input, result, key);
    return result.toByteArray();
  }

  /**
   * Encrypts the given clear text bytes using the given password and salt.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param password
   *     The password to use to create the key. Must not be {@code null} or empty.
   * @param salt
   *     The salt to use for the key. Must not be {@code null} or empty. It is important to create a separate
   *     random salt for each key! Salts may not be shared by several keys. Use {@link #createRandomBytes(int)} to
   *     generate a new salt. It is safe to store the salt in clear text alongside the encrypted data.
   * @param keyLen
   *     The length of the key (in bits). Must be one of 128, 192 or 256.
   * @return The encrypted bytes.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static byte[] encrypt(byte[] clearTextData, char[] password, byte[] salt, int keyLen) {
    EncryptionKey key = createEncryptionKey(password, salt, keyLen);
    return encrypt(clearTextData, key);
  }

  /* **************************************************************************
   * ENVELOPE ENCRYPTION
   * *************************************************************************/

  /**
   * Encrypts the given clear text bytes using envelope encryption. The key encryption key (KEK) is derived from the given password and salt.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param password
   *     The password of the key encryption key (KEK).
   * @param salt
   *     The salt of the key encryption key (KEK).
   * @param keyLen
   *     The length of the document encryption key to be generated (in bits). Must be one of 128, 192 or 256.
   * @return The encrypted bytes.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static byte[] envelopeEncrypt(byte[] clearTextData, char[] password, byte[] salt, int keyLen) {
    EncryptionKey key = createDocumentEncryptionKey(password, salt, keyLen);
    return encrypt(clearTextData, key);
  }

  /**
   * Encrypts the given clear text bytes using envelope encryption.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param keyEncryptionKey
   *     The key encryption key (KEK).
   * @param keyLen
   *     The length of the document encryption key to be generated (in bits). Must be one of 128, 192 or 256.
   * @return The encrypted bytes.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static byte[] envelopeEncrypt(byte[] clearTextData, Key keyEncryptionKey, int keyLen) {
    EncryptionKey key = createDocumentEncryptionKey(keyEncryptionKey, keyLen);
    return encrypt(clearTextData, key);
  }

  /**
   * Encrypts the given cleartext stream using envelope encryption. The key encryption key (KEK) is derived from the given password and salt.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param encryptedData
   *     The output stream where the encrypted data is written to.
   * @param password
   *     The password of the key encryption key (KEK).
   * @param salt
   *     The salt of the key encryption key (KEK).
   * @param keyLen
   *     The length of the document encryption key to be generated (in bits). Must be one of 128, 192 or 256.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static void envelopeEncrypt(InputStream clearTextData, OutputStream encryptedData, char[] password, byte[] salt, int keyLen) {
    EncryptionKey key = createDocumentEncryptionKey(password, salt, keyLen);
    encrypt(clearTextData, encryptedData, key);
  }

  /**
   * Encrypts the given cleartext stream using envelope encryption.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param encryptedData
   *     The output stream where the encrypted data is written to.
   * @param keyEncryptionKey
   *     The key encryption key (KEK).
   * @param keyLen
   *     The length of the document encryption key to be generated (in bits). Must be one of 128, 192 or 256.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static void envelopeEncrypt(InputStream clearTextData, OutputStream encryptedData, Key keyEncryptionKey, int keyLen) {
    EncryptionKey key = createDocumentEncryptionKey(keyEncryptionKey, keyLen);
    encrypt(clearTextData, encryptedData, key);
  }

  /**
   * Encrypts the given cleartext stream using envelope encryption. The key encryption key (KEK) is derived from the given password and salt.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param password
   *     The password of the key encryption key (KEK).
   * @param salt
   *     The salt of the key encryption key (KEK).
   * @param keyLen
   *     The length of the document encryption key to be generated (in bits). Must be one of 128, 192 or 256.
   * @return The input stream with the encrypted data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static InputStream envelopeEncrypt(InputStream clearTextData, char[] password, byte[] salt, int keyLen) {
    EncryptionKey key = createDocumentEncryptionKey(password, salt, keyLen);
    return encrypt(clearTextData, key);
  }

  /**
   * Encrypts the given cleartext stream using envelope encryption.
   *
   * @param clearTextData
   *     The clear text data. Must not be {@code null}.
   * @param keyEncryptionKey
   *     The key encryption key (KEK).
   * @param keyLen
   *     The length of the document encryption key to be generated (in bits). Must be one of 128, 192 or 256.
   * @return The input stream with the encrypted data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during encryption.
   */
  public static InputStream envelopeEncrypt(InputStream clearTextData, Key keyEncryptionKey, int keyLen) {
    EncryptionKey key = createDocumentEncryptionKey(keyEncryptionKey, keyLen);
    return encrypt(clearTextData, key);
  }

  /**
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param keyEncryptionKey
   *     The key encryption key (KEK).
   * @return The clear text bytes.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static byte[] envelopeDecrypt(byte[] encryptedData, Key keyEncryptionKey) {
    return decrypt(encryptedData, input -> createEnvelopeDecryptionKey(input, keyEncryptionKey));
  }

  /**
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param clearTextData
   *     The output stream where the decrypted data is written to.
   * @param keyEncryptionKey
   *     The key encryption key (KEK).
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static void envelopeDecrypt(InputStream encryptedData, OutputStream clearTextData, Key keyEncryptionKey) {
    PushbackInputStream input = new PushbackInputStream(encryptedData, 6);
    EncryptionKey key = createEnvelopeDecryptionKey(input, keyEncryptionKey);
    if (key == null) { // data is not encrypted. directly write data to output stream.
      try {
        input.transferTo(clearTextData);
        return;
      }
      catch (IOException e) {
        throw new ProcessingException("Unable to decrypt data", e);
      }
    }
    SECURITY_PROVIDER.get().decrypt(input, clearTextData, key);
  }

  /**
   * @param encryptedData
   *     The encrypted bytes. Must not be {@code null}.
   * @param keyEncryptionKey
   *     The key encryption key (KEK).
   * @return The input stream with the decrypted data.
   * @throws AssertionException
   *     on invalid input
   * @throws ProcessingException
   *     if there is an error during decryption.
   */
  public static InputStream envelopeDecrypt(InputStream encryptedData, Key keyEncryptionKey) {
    PushbackInputStream input = new PushbackInputStream(encryptedData, 6);
    EncryptionKey key = createEnvelopeDecryptionKey(input, keyEncryptionKey);
    if (key == null) { // data is not encrypted. directly return the input stream again.
      return input;
    }
    return SECURITY_PROVIDER.get().decrypt(input, key);
  }

  /**
   * Derives the key encryption key from the given password and salt.
   * Can then be used to generate a document encryption key.
   * <p>
   * See {@link ISecurityProvider#createKeyEncryptionKey(char[], byte[])}
   * See {@link ISecurityProvider#createDocumentEncryptionKey(Key, int)}
   */
  public static Key createKeyEncryptionKey(char[] password, byte[] salt) {
    return SECURITY_PROVIDER.get().createKeyEncryptionKey(password, salt);
  }

  /**
   * Creates a new {@link EncryptionKey} that represents a document encryption key (DEK).
   * The DEK is encrypted in its compatibility header using the key encryption key (KEK), which is derived from the given password and salt.
   *
   * @param kekPassword
   *     password of the key encryption key (KEK)
   * @param kekSalt
   *     salt of the key encryption key (KEK)
   * @param dekKeyLen
   *     The length of the document encryption key (DEK) (in bits) to be created. Must be one of 128, 192 or 256.
   */
  public static EncryptionKey createDocumentEncryptionKey(char[] kekPassword, byte[] kekSalt, int dekKeyLen) {
    return SECURITY_PROVIDER.get().createDocumentEncryptionKey(kekPassword, kekSalt, dekKeyLen);
  }

  /**
   * Creates a new {@link EncryptionKey} that represents a document encryption key (DEK).
   * The DEK is encrypted in its compatibility header using the key encryption key (KEK).
   *
   * @param keyEncryptionKey
   *     key encryption key (KEK) to encrypt the document encryption key (DEK)
   * @param keyLen
   *     The length of the document encryption key (DEK) (in bits) to be created. Must be one of 128, 192 or 256.
   */
  public static EncryptionKey createDocumentEncryptionKey(Key keyEncryptionKey, int keyLen) {
    return SECURITY_PROVIDER.get().createDocumentEncryptionKey(keyEncryptionKey, keyLen);
  }

  /* **************************************************************************
   * OTHER METHODS
   * *************************************************************************/

  /**
   * See {@link ISecurityProvider#createSecureRandomBytes(int)}
   */
  public static byte[] createRandomBytes(int numBytes) {
    return SECURITY_PROVIDER.get().createSecureRandomBytes(numBytes);
  }

  /**
   * Generates 32 random bytes.
   *
   * @return the created random bytes.
   * @throws ProcessingException
   *     If the current platform does not support the random number generation algorithm.
   * @see ISecurityProvider#createSecureRandomBytes(int)
   */
  public static byte[] createRandomBytes() {
    return createRandomBytes(DEFAULT_RANDOM_SIZE);
  }

  /**
   * See {@link ISecurityProvider#createSecureRandom()}
   */
  public static SecureRandom createSecureRandom() {
    return SECURITY_PROVIDER.get().createSecureRandom();
  }

  /**
   * @see ISecurityProvider#createPasswordHash(char[], byte[])
   */
  public static byte[] hashPassword(char[] password, byte[] salt) {
    return createPasswordHash(password, salt).get();
  }

  /**
   * This method is recommended in combination with {@link #hashPassword(char[], byte[])} where the iteration count is
   * omitted. This has the advantage that the check of the password hash is independent of the creation of the hash. In
   * case the iteration count is increased yearly, this method checks if the hash is valid
   *
   * @return true if calculated password hash created with {@link #hashPassword(char[], byte[])} matches the expected
   * hash.
   * @since 11.0
   */
  public static boolean verifyPasswordHash(char[] password, byte[] salt, byte[] expectedHash) {
    return createPasswordHash(password, salt).verify(expectedHash);
  }

  /**
   * @see PasswordHash#verify(byte[])
   */
  public static boolean verifyPasswordHash(PasswordHash passwordHash, byte[] expectedHash) {
    return passwordHash.verify(expectedHash);
  }

  /**
   * See {@link ISecurityProvider#createPasswordHash(char[], byte[])}
   */
  public static PasswordHash createPasswordHash(char[] password, byte[] salt) {
    return SECURITY_PROVIDER.get().createPasswordHash(password, salt);
  }

  /**
   * Creates a hash for the given data using the given salt.
   * <p>
   * <b>Important:</b> For hashing of passwords use {@link #hashPassword(char[], byte[])}!
   * </p>
   *
   * @param data
   *     The data to hash. Must not be {@code null}.
   * @return the hash
   * @throws ProcessingException
   *     If there is an error creating the hash
   * @throws AssertionException
   *     If data is {@code null}.
   * @see ISecurityProvider#toHashingStream(InputStream)
   * @see ISecurityProvider#createPasswordHash(char[], byte[])
   */
  public static byte[] hash(byte[] data) {
    Assertions.assertNotNull(data, "no data provided");
    DigestInputStream stream = toHashingStream(new ByteArrayInputStream(data));
    try {
      stream.readAllBytes();
    }
    catch (IOException e) {
      throw new ProcessingException("Unable to hash.", e);
    }
    return stream.getMessageDigest().digest();
  }

  /**
   * @see ISecurityProvider#toHashingStream(InputStream)
   */
  public static DigestInputStream toHashingStream(InputStream stream) {
    return SECURITY_PROVIDER.get().toHashingStream(stream);
  }

  /**
   * @see ISecurityProvider#toHashingStream(OutputStream)
   */
  public static DigestOutputStream toHashingStream(OutputStream stream) {
    return SECURITY_PROVIDER.get().toHashingStream(stream);
  }

  /**
   * See {@link ISecurityProvider#createKeyPair()}
   */
  public static KeyPairBytes generateKeyPair() {
    return SECURITY_PROVIDER.get().createKeyPair();
  }

  /**
   * See {@link ISecurityProvider#createSignature(byte[], InputStream)}
   */
  public static byte[] createSignature(byte[] privateKey, InputStream data) {
    return SECURITY_PROVIDER.get().createSignature(privateKey, data);
  }

  /**
   * Creates a signature for the given data using the given private key.<br>
   * Compatible keys can be generated using {@link #generateKeyPair()}.
   *
   * @param privateKey
   *     The private key bytes.
   * @param data
   *     The data for which the signature should be created.
   * @return The signature bytes.
   * @throws ProcessingException
   *     When there is an error creating the signature.
   * @throws AssertionException
   *     if the private key or data is {@code null}.
   * @see ISecurityProvider#createSignature(byte[], InputStream)
   */
  public static byte[] createSignature(byte[] privateKey, byte[] data) {
    Assertions.assertNotNull(data, "no data provided");
    return createSignature(privateKey, new ByteArrayInputStream(data));
  }

  /**
   * See {@link ISecurityProvider#verifySignature(byte[], InputStream, byte[])}
   */
  public static boolean verifySignature(byte[] publicKey, InputStream data, byte[] signatureToVerify) {
    return SECURITY_PROVIDER.get().verifySignature(publicKey, data, signatureToVerify);
  }

  /**
   * Verifies the given signature for the given data and public key.<br>
   * Compatible public keys can be generated using {@link #generateKeyPair()}.
   *
   * @param publicKey
   *     The public key bytes.
   * @param data
   *     The data for which the signature should be validated. Must not be {@code null}
   * @param signatureToVerify
   *     The signature that should be verified against.
   * @return {@code true} if the given signature is valid for the given data and public key. {@code false} otherwise.
   * @throws ProcessingException
   *     If there is an error validating the signature.
   * @throws AssertionException
   *     if one of the arguments is {@code null}.
   * @see ISecurityProvider#verifySignature(byte[], InputStream, byte[])
   */
  public static boolean verifySignature(byte[] publicKey, byte[] data, byte[] signatureToVerify) {
    Assertions.assertNotNull(data, "no data provided");
    return verifySignature(publicKey, new ByteArrayInputStream(data), signatureToVerify);
  }

  /**
   * See {@link ISecurityProvider#createMac(byte[], InputStream)}
   */
  public static byte[] createMac(byte[] password, InputStream data) {
    return SECURITY_PROVIDER.get().createMac(password, data);
  }

  /**
   * Create a Message Authentication Code (MAC) for the given data and password.
   *
   * @param password
   *     The password to create the authentication code.
   * @param data
   *     The data for which the code should be created. Must not be {@code null}.
   * @return The created authentication code.
   * @throws ProcessingException
   *     if there is an error creating the MAC
   * @throws AssertionException
   *     if the password or data is {@code null}.
   * @see ISecurityProvider#createMac(byte[], InputStream)
   */
  public static byte[] createMac(byte[] password, byte[] data) {
    Assertions.assertNotNull(data, "no data provided");
    return createMac(password, new ByteArrayInputStream(data));
  }

  /**
   * @return the principal names of the given {@link Subject}, or {@code null} if the given {@link Subject} is
   * {@code null}. Multiple principal names are separated by comma.
   */
  public static String getPrincipalNames(Subject subject) {
    if (subject == null) {
      return null;
    }

    Set<Principal> principals = subject.getPrincipals();
    final List<String> principalNames = new ArrayList<>(principals.size());
    for (final Principal principal : principals) {
      principalNames.add(principal.getName());
    }
    return StringUtility.join(", ", principalNames);
  }

  /**
   * @param keyStorePath
   *     url
   * @param storePass
   *     keystore password
   * @param keyPass
   *     private key password. Optional.
   * @see #keyStoreToHumanReadableText(InputStream, String, String)
   * @since 10.0
   */
  public static String keyStoreToHumanReadableText(String keyStorePath, String storePass, String keyPass) {
    try (InputStream in = new URL(keyStorePath).openStream()) {
      return keyStoreToHumanReadableText(in, storePass, keyPass);
    }
    catch (IOException | RuntimeException e) {
      return "Error: " + e;
    }
  }

  /**
   * @param keyStoreInput
   *     stream
   * @param storePass
   *     keystore password
   * @param keyPass
   *     private key password. Optional.
   * @return human-readable text of the keystore content
   * @since 10.0
   */
  public static String keyStoreToHumanReadableText(InputStream keyStoreInput, String storePass, String keyPass) {
    return SECURITY_PROVIDER.get().keyStoreToHumanReadableText(keyStoreInput, storePass, keyPass);
  }

  @Override
  public String toString() {
    return SECURITY_PROVIDER.get().toString();
  }

  public static void main(String[] args) {
//    System.out.println(new SecurityUtility());
//
//    System.out.println(Arrays.toString(generateKeyPair().getPrivateKey()));

    String foo = Base64Utility.encode(generateKeyPair().getPrivateKey());
    System.out.println(foo);
  }
}
