import { describe, it, expect, beforeEach } from 'vitest';
import { writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { Config, InsecureFilePermissionsError, CurlNotFoundError } from '../src/config.js';

describe('Config', () => {
  describe('constructor defaults', () => {
    it('should use default curl command when env var is not set', () => {
      const config = new Config(() => undefined);
      expect(config.curlCommand).toBe('curl');
    });

    it('should use default directory when env var is not set', () => {
      const config = new Config(() => undefined);
      expect(config.directory).toBe(join(homedir(), '.latchkey'));
    });

    it('should default encryptionKeyOverride to null', () => {
      const config = new Config(() => undefined);
      expect(config.encryptionKeyOverride).toBeNull();
    });

    it('should default serviceName to latchkey', () => {
      const config = new Config(() => undefined);
      expect(config.serviceName).toBe('latchkey');
    });

    it('should default accountName to encryption-key', () => {
      const config = new Config(() => undefined);
      expect(config.accountName).toBe('encryption-key');
    });

    it('should default browserDisabled to false', () => {
      const config = new Config(() => undefined);
      expect(config.browserDisabled).toBe(false);
    });

    it('should default countingDisabled to false', () => {
      const config = new Config(() => undefined);
      expect(config.countingDisabled).toBe(false);
    });
  });

  describe('constructor with env vars', () => {
    it('should use custom curl command from env var', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_CURL' ? '/usr/local/bin/curl' : undefined
      );
      expect(config.curlCommand).toBe('/usr/local/bin/curl');
    });

    it('should use custom directory from env var', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? '/custom/latchkey' : undefined
      );
      expect(config.directory).toBe('/custom/latchkey');
    });

    it('should resolve tilde in directory path', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? '~/my-latchkey' : undefined
      );
      expect(config.directory).toBe(join(homedir(), 'my-latchkey'));
    });

    it('should use encryption key override from env var', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_ENCRYPTION_KEY' ? 'base64key==' : undefined
      );
      expect(config.encryptionKeyOverride).toBe('base64key==');
    });

    it('should use custom keyring service name from env var', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_KEYRING_SERVICE_NAME' ? 'my-service' : undefined
      );
      expect(config.serviceName).toBe('my-service');
    });

    it('should use custom keyring account name from env var', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_KEYRING_ACCOUNT_NAME' ? 'my-account' : undefined
      );
      expect(config.accountName).toBe('my-account');
    });

    it('should set browserDisabled to true when env var is non-empty', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DISABLE_BROWSER' ? '1' : undefined
      );
      expect(config.browserDisabled).toBe(true);
    });

    it('should keep browserDisabled false when env var is empty string', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DISABLE_BROWSER' ? '' : undefined
      );
      expect(config.browserDisabled).toBe(false);
    });

    it('should set countingDisabled to true when env var is non-empty', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DISABLE_COUNTING' ? 'true' : undefined
      );
      expect(config.countingDisabled).toBe(true);
    });

    it('should keep countingDisabled false when env var is empty string', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DISABLE_COUNTING' ? '' : undefined
      );
      expect(config.countingDisabled).toBe(false);
    });
  });

  describe('path getters', () => {
    it('should return credential store path relative to directory', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? '/test/dir' : undefined
      );
      expect(config.credentialStorePath).toBe('/test/dir/credentials.json.enc');
    });

    it('should return browser state path relative to directory', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? '/test/dir' : undefined
      );
      expect(config.browserStatePath).toBe('/test/dir/browser_state.json.enc');
    });

    it('should return config path relative to directory', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? '/test/dir' : undefined
      );
      expect(config.configPath).toBe('/test/dir/config.json');
    });
  });

  describe('checkSensitiveFilePermissions', () => {
    const testDirectory = join(tmpdir(), `latchkey-test-config-${Date.now().toString()}`);

    beforeEach(() => {
      mkdirSync(testDirectory, { recursive: true });
    });

    it('should not throw when sensitive files do not exist', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? testDirectory : undefined
      );
      expect(() => { config.checkSensitiveFilePermissions(); }).not.toThrow();
    });

    it('should not throw when files have secure permissions (600)', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? testDirectory : undefined
      );
      const credPath = join(testDirectory, 'credentials.json.enc');
      writeFileSync(credPath, 'test', { mode: 0o600 });

      expect(() => { config.checkSensitiveFilePermissions(); }).not.toThrow();
    });

    it('should throw InsecureFilePermissionsError for group-readable files', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? testDirectory : undefined
      );
      const credPath = join(testDirectory, 'credentials.json.enc');
      writeFileSync(credPath, 'test', { mode: 0o600 });
      chmodSync(credPath, 0o640);

      expect(() => { config.checkSensitiveFilePermissions(); }).toThrow(
        InsecureFilePermissionsError
      );
    });

    it('should throw InsecureFilePermissionsError for world-readable files', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_DIRECTORY' ? testDirectory : undefined
      );
      const credPath = join(testDirectory, 'credentials.json.enc');
      writeFileSync(credPath, 'test', { mode: 0o600 });
      chmodSync(credPath, 0o644);

      expect(() => { config.checkSensitiveFilePermissions(); }).toThrow(
        InsecureFilePermissionsError
      );
    });
  });

  describe('checkSystemPrerequisites', () => {
    it('should not throw when curl is available', () => {
      const config = new Config(() => undefined);
      expect(() => { config.checkSystemPrerequisites(); }).not.toThrow();
    });

    it('should throw CurlNotFoundError when curl command is not found', () => {
      const config = new Config((name) =>
        name === 'LATCHKEY_CURL' ? 'nonexistent-curl-command-12345' : undefined
      );
      expect(() => { config.checkSystemPrerequisites(); }).toThrow(CurlNotFoundError);
    });
  });
});
