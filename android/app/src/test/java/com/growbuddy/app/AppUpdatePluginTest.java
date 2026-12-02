package com.growbuddy.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public class AppUpdatePluginTest {
  @Test
  public void normalizesNumericReleaseVersions() {
    assertEquals("1.10.0", AppUpdatePlugin.normalizeVersion("v1.10.0"));
    assertEquals("2.0", AppUpdatePlugin.normalizeVersion(" V2.0 "));
    assertEquals("", AppUpdatePlugin.normalizeVersion("1.2-beta"));
  }

  @Test
  public void validatesSha256Shape() {
    assertTrue(AppUpdatePlugin.isValidSha256("a".repeat(64)));
    assertFalse(AppUpdatePlugin.isValidSha256("abc"));
    assertFalse(AppUpdatePlugin.isValidSha256("A".repeat(64)));
  }

  @Test
  public void verifiesFileSizeAndHash() throws Exception {
    byte[] content = "verified-apk".getBytes(StandardCharsets.UTF_8);
    File file = File.createTempFile("growbuddy-update", ".apk");
    try {
      try (FileOutputStream output = new FileOutputStream(file)) {
        output.write(content);
      }
      String sha256 = toHex(MessageDigest.getInstance("SHA-256").digest(content));
      assertTrue(AppUpdatePlugin.fileMatches(file, content.length, sha256));
      assertFalse(AppUpdatePlugin.fileMatches(file, content.length + 1, sha256));
      assertFalse(AppUpdatePlugin.fileMatches(file, content.length, "0".repeat(64)));
    } finally {
      file.delete();
    }
  }

  private static String toHex(byte[] bytes) {
    StringBuilder result = new StringBuilder();
    for (byte value : bytes) result.append(String.format("%02x", value & 0xff));
    return result.toString();
  }
}
