import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSetPassword = vi.fn<(password: string, signal?: AbortSignal) => Promise<void>>();
const mockGetPassword = vi.fn<(signal?: AbortSignal) => Promise<string | undefined>>();
const mockDeletePassword = vi.fn<(signal?: AbortSignal) => Promise<void>>();

vi.mock('@napi-rs/keyring', () => {
  class MockAsyncEntry {
    setPassword = mockSetPassword;
    getPassword = mockGetPassword;
    deletePassword = mockDeletePassword;
  }
  return { AsyncEntry: MockAsyncEntry };
});

import {
  storeInKeychain,
  retrieveFromKeychain,
  deleteFromKeychain,
  KeychainTimeoutError,
  KeychainNotAvailableError,
  KeychainError,
} from '../src/keychain.js';

describe('storeInKeychain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should store a password successfully', async () => {
    mockSetPassword.mockResolvedValueOnce(undefined);

    await expect(
      storeInKeychain('test-service', 'test-account', 'test-password')
    ).resolves.toBeUndefined();
  });

  it('should throw KeychainTimeoutError on timeout', async () => {
    const timeoutError = new Error('Timed out');
    timeoutError.name = 'TimeoutError';
    mockSetPassword.mockRejectedValueOnce(timeoutError);

    await expect(
      storeInKeychain('test-service', 'test-account', 'test-password')
    ).rejects.toThrow(KeychainTimeoutError);
  });

  it('should throw KeychainTimeoutError on AbortError', async () => {
    const abortError = new Error('Aborted');
    abortError.name = 'AbortError';
    mockSetPassword.mockRejectedValueOnce(abortError);

    await expect(
      storeInKeychain('test-service', 'test-account', 'test-password')
    ).rejects.toThrow(KeychainTimeoutError);
  });

  it('should throw KeychainNotAvailableError on other errors', async () => {
    mockSetPassword.mockRejectedValueOnce(new Error('keyring unavailable'));

    await expect(
      storeInKeychain('test-service', 'test-account', 'test-password')
    ).rejects.toThrow(KeychainNotAvailableError);
  });

  it('should include error message in KeychainNotAvailableError', async () => {
    mockSetPassword.mockRejectedValueOnce(new Error('dbus connection failed'));

    await expect(
      storeInKeychain('test-service', 'test-account', 'test-password')
    ).rejects.toThrow('dbus connection failed');
  });

  it('should handle non-Error rejection values', async () => {
    mockSetPassword.mockRejectedValueOnce('string-error');

    await expect(
      storeInKeychain('test-service', 'test-account', 'test-password')
    ).rejects.toThrow(KeychainNotAvailableError);
  });
});

describe('retrieveFromKeychain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should retrieve a stored password', async () => {
    mockGetPassword.mockResolvedValueOnce('stored-password');

    const result = await retrieveFromKeychain('test-service', 'test-account');
    expect(result).toBe('stored-password');
  });

  it('should return null when password is not set', async () => {
    mockGetPassword.mockResolvedValueOnce(undefined);

    const result = await retrieveFromKeychain('test-service', 'test-account');
    expect(result).toBeNull();
  });

  it('should return null for not found errors', async () => {
    mockGetPassword.mockRejectedValueOnce(new Error('Password not found in keyring'));

    const result = await retrieveFromKeychain('test-service', 'test-account');
    expect(result).toBeNull();
  });

  it('should return null for No password errors', async () => {
    mockGetPassword.mockRejectedValueOnce(new Error('No password for entry'));

    const result = await retrieveFromKeychain('test-service', 'test-account');
    expect(result).toBeNull();
  });

  it('should return null for ItemNotFound errors', async () => {
    mockGetPassword.mockRejectedValueOnce(new Error('ItemNotFound'));

    const result = await retrieveFromKeychain('test-service', 'test-account');
    expect(result).toBeNull();
  });

  it('should throw KeychainTimeoutError on timeout', async () => {
    const timeoutError = new Error('Timed out');
    timeoutError.name = 'TimeoutError';
    mockGetPassword.mockRejectedValueOnce(timeoutError);

    await expect(
      retrieveFromKeychain('test-service', 'test-account')
    ).rejects.toThrow(KeychainTimeoutError);
  });

  it('should throw KeychainNotAvailableError on other errors', async () => {
    mockGetPassword.mockRejectedValueOnce(new Error('dbus error'));

    await expect(
      retrieveFromKeychain('test-service', 'test-account')
    ).rejects.toThrow(KeychainNotAvailableError);
  });

  it('should handle non-Error rejection values', async () => {
    mockGetPassword.mockRejectedValueOnce('string-error');

    await expect(
      retrieveFromKeychain('test-service', 'test-account')
    ).rejects.toThrow(KeychainNotAvailableError);
  });
});

describe('deleteFromKeychain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return true when password is deleted', async () => {
    mockDeletePassword.mockResolvedValueOnce(undefined);

    const result = await deleteFromKeychain('test-service', 'test-account');
    expect(result).toBe(true);
  });

  it('should return false when password is not found', async () => {
    mockDeletePassword.mockRejectedValueOnce(new Error('Password not found in keyring'));

    const result = await deleteFromKeychain('test-service', 'test-account');
    expect(result).toBe(false);
  });

  it('should return false for ItemNotFound errors', async () => {
    mockDeletePassword.mockRejectedValueOnce(new Error('ItemNotFound'));

    const result = await deleteFromKeychain('test-service', 'test-account');
    expect(result).toBe(false);
  });

  it('should return false for No password errors', async () => {
    mockDeletePassword.mockRejectedValueOnce(new Error('No password for entry'));

    const result = await deleteFromKeychain('test-service', 'test-account');
    expect(result).toBe(false);
  });

  it('should throw KeychainTimeoutError on timeout', async () => {
    const timeoutError = new Error('Timed out');
    timeoutError.name = 'TimeoutError';
    mockDeletePassword.mockRejectedValueOnce(timeoutError);

    await expect(
      deleteFromKeychain('test-service', 'test-account')
    ).rejects.toThrow(KeychainTimeoutError);
  });

  it('should throw KeychainNotAvailableError on other errors', async () => {
    mockDeletePassword.mockRejectedValueOnce(new Error('access denied'));

    await expect(
      deleteFromKeychain('test-service', 'test-account')
    ).rejects.toThrow(KeychainNotAvailableError);
  });
});

describe('KeychainError hierarchy', () => {
  it('KeychainNotAvailableError should be an instance of KeychainError', () => {
    const error = new KeychainNotAvailableError('test');
    expect(error).toBeInstanceOf(KeychainError);
    expect(error).toBeInstanceOf(Error);
  });

  it('KeychainTimeoutError should be an instance of KeychainError', () => {
    const error = new KeychainTimeoutError();
    expect(error).toBeInstanceOf(KeychainError);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('keyring');
  });
});
