import { describe, it, expect } from 'vitest';
import {
  OAuthCredentials,
  ApiCredentialsUsageError,
  AuthorizationBearer,
  AuthorizationBare,
  RawCurlCredentials,
} from '../src/apiCredentials.js';

describe('OAuthCredentials', () => {
  describe('injectIntoCurlCall', () => {
    it('should inject Bearer token when access token is present', () => {
      const credentials = new OAuthCredentials('client-id', 'client-secret', 'access-token');
      const result = credentials.injectIntoCurlCall(['-X', 'GET', 'https://api.example.com']);
      expect(result).toEqual([
        '-H',
        'Authorization: Bearer access-token',
        '-X',
        'GET',
        'https://api.example.com',
      ]);
    });

    it('should throw ApiCredentialsUsageError when access token is missing', () => {
      const credentials = new OAuthCredentials('client-id', 'client-secret');
      expect(() => credentials.injectIntoCurlCall([])).toThrow(ApiCredentialsUsageError);
    });
  });

  describe('isExpired', () => {
    it('should return undefined when no expiration is set', () => {
      const credentials = new OAuthCredentials('cid', 'csecret', 'token');
      expect(credentials.isExpired()).toBeUndefined();
    });

    it('should return true when access token is expired', () => {
      const pastDate = new Date(Date.now() - 60000).toISOString();
      const credentials = new OAuthCredentials(
        'cid',
        'csecret',
        'token',
        'refresh',
        pastDate
      );
      expect(credentials.isExpired()).toBe(true);
    });

    it('should return false when access token is not expired', () => {
      const futureDate = new Date(Date.now() + 3600000).toISOString();
      const credentials = new OAuthCredentials(
        'cid',
        'csecret',
        'token',
        'refresh',
        futureDate
      );
      expect(credentials.isExpired()).toBe(false);
    });
  });

  describe('toJSON / fromJSON roundtrip', () => {
    it('should serialize and deserialize with all fields', () => {
      const original = new OAuthCredentials(
        'client-id',
        'client-secret',
        'access-token',
        'refresh-token',
        '2025-01-01T00:00:00.000Z',
        '2025-06-01T00:00:00.000Z'
      );

      const json = original.toJSON();
      const restored = OAuthCredentials.fromJSON(json);

      expect(restored.clientId).toBe('client-id');
      expect(restored.clientSecret).toBe('client-secret');
      expect(restored.accessToken).toBe('access-token');
      expect(restored.refreshToken).toBe('refresh-token');
      expect(restored.accessTokenExpiresAt).toBe('2025-01-01T00:00:00.000Z');
      expect(restored.refreshTokenExpiresAt).toBe('2025-06-01T00:00:00.000Z');
      expect(restored.objectType).toBe('oauth');
    });

    it('should serialize and deserialize with minimal fields', () => {
      const original = new OAuthCredentials('client-id', 'client-secret');
      const json = original.toJSON();
      const restored = OAuthCredentials.fromJSON(json);

      expect(restored.clientId).toBe('client-id');
      expect(restored.clientSecret).toBe('client-secret');
      expect(restored.accessToken).toBeUndefined();
      expect(restored.refreshToken).toBeUndefined();
    });
  });
});

describe('AuthorizationBearer toJSON/fromJSON', () => {
  it('should roundtrip correctly', () => {
    const original = new AuthorizationBearer('my-token');
    const json = original.toJSON();
    const restored = AuthorizationBearer.fromJSON(json);
    expect(restored.token).toBe('my-token');
    expect(restored.objectType).toBe('authorizationBearer');
  });

  it('should report isExpired as undefined', () => {
    const credentials = new AuthorizationBearer('token');
    expect(credentials.isExpired()).toBeUndefined();
  });
});

describe('AuthorizationBare toJSON/fromJSON', () => {
  it('should roundtrip correctly', () => {
    const original = new AuthorizationBare('raw-token');
    const json = original.toJSON();
    const restored = AuthorizationBare.fromJSON(json);
    expect(restored.token).toBe('raw-token');
    expect(restored.objectType).toBe('authorizationBare');
  });

  it('should report isExpired as undefined', () => {
    const credentials = new AuthorizationBare('token');
    expect(credentials.isExpired()).toBeUndefined();
  });
});

describe('RawCurlCredentials toJSON/fromJSON', () => {
  it('should roundtrip correctly', () => {
    const original = new RawCurlCredentials(['-H', 'X-Token: abc']);
    const json = original.toJSON();
    const restored = RawCurlCredentials.fromJSON(json);
    expect(restored.curlArguments).toEqual(['-H', 'X-Token: abc']);
    expect(restored.objectType).toBe('rawCurl');
  });

  it('should report isExpired as undefined', () => {
    const credentials = new RawCurlCredentials([]);
    expect(credentials.isExpired()).toBeUndefined();
  });

  it('should prepend stored arguments to call arguments', () => {
    const credentials = new RawCurlCredentials(['-H', 'X-Auth: secret']);
    const result = credentials.injectIntoCurlCall(['-X', 'POST', 'https://api.example.com']);
    expect(result).toEqual([
      '-H', 'X-Auth: secret',
      '-X', 'POST', 'https://api.example.com',
    ]);
  });
});
