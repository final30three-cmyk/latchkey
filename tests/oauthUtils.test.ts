import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  startOAuthCallbackServer,
  exchangeCodeForTokens,
  refreshAccessToken,
  OAuthTokenExchangeError,
  OAuthCallbackServerTimeoutError,
} from '../src/oauthUtils.js';
import { LoginCancelledError, LoginFailedError } from '../src/services/core/base.js';
import * as curl from '../src/curl.js';

describe('startOAuthCallbackServer', () => {
  it('should start a server and return port and codePromise', async () => {
    const server = await startOAuthCallbackServer(5000);
    expect(server.port).toBeGreaterThan(0);
    expect(server.codePromise).toBeInstanceOf(Promise);

    // Send a valid callback to clean up
    const response = await fetch(
      `http://localhost:${server.port.toString()}/oauth2callback?code=test-code`
    );
    expect(response.status).toBe(200);
    const code = await server.codePromise;
    expect(code).toBe('test-code');
  });

  it('should reject when callback has no code parameter', async () => {
    const server = await startOAuthCallbackServer(5000);

    // Attach the rejection handler before triggering the callback to avoid unhandled rejection
    const codeRejection = server.codePromise.catch((error: unknown) => error);

    const response = await fetch(
      `http://localhost:${server.port.toString()}/oauth2callback`
    );
    expect(response.status).toBe(400);

    const error = await codeRejection;
    expect(error).toBeInstanceOf(LoginFailedError);
  });

  it('should return 404 for non-callback paths', async () => {
    const server = await startOAuthCallbackServer(5000);

    const response = await fetch(
      `http://localhost:${server.port.toString()}/wrong-path`
    );
    expect(response.status).toBe(404);

    // Clean up by sending the real callback
    await fetch(
      `http://localhost:${server.port.toString()}/oauth2callback?code=cleanup`
    );
    await server.codePromise;
  });

  it('should use a custom callback path', async () => {
    const server = await startOAuthCallbackServer(5000, undefined, '/custom-callback');

    const response = await fetch(
      `http://localhost:${server.port.toString()}/custom-callback?code=custom-code`
    );
    expect(response.status).toBe(200);
    const code = await server.codePromise;
    expect(code).toBe('custom-code');
  });

  it('should time out if no callback is received', async () => {
    const server = await startOAuthCallbackServer(100);
    await expect(server.codePromise).rejects.toThrow(OAuthCallbackServerTimeoutError);
  });

  it('should reject with LoginCancelledError when signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    const server = await startOAuthCallbackServer(5000, controller.signal);
    await expect(server.codePromise).rejects.toThrow(LoginCancelledError);
  });

  it('should reject with LoginCancelledError when signal is aborted after start', async () => {
    const controller = new AbortController();
    const server = await startOAuthCallbackServer(5000, controller.signal);

    controller.abort();
    await expect(server.codePromise).rejects.toThrow(LoginCancelledError);
  });
});

describe('exchangeCodeForTokens', () => {
  beforeEach(() => {
    curl.setCapturingSubprocessRunner(vi.fn());
  });

  afterEach(() => {
    curl.resetCapturingSubprocessRunner();
  });

  it('should return tokens on successful exchange', () => {
    const tokenResponse = {
      access_token: 'access-123',
      refresh_token: 'refresh-456',
      expires_in: 3600,
      token_type: 'Bearer',
    };
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: JSON.stringify(tokenResponse),
      stderr: '',
    }));

    const result = exchangeCodeForTokens(
      'https://oauth.example.com/token',
      'auth-code',
      'client-id',
      'client-secret',
      'http://localhost:1234/oauth2callback'
    );

    expect(result.access_token).toBe('access-123');
    expect(result.refresh_token).toBe('refresh-456');
    expect(result.expires_in).toBe(3600);
    expect(result.token_type).toBe('Bearer');
  });

  it('should throw OAuthTokenExchangeError when curl fails', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 1,
      stdout: '',
      stderr: 'connection refused',
    }));

    expect(() =>
      exchangeCodeForTokens(
        'https://oauth.example.com/token',
        'auth-code',
        'client-id',
        'client-secret',
        'http://localhost:1234/oauth2callback'
      )
    ).toThrow(OAuthTokenExchangeError);
  });

  it('should throw OAuthTokenExchangeError when response is missing access_token', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: JSON.stringify({ refresh_token: 'refresh-only' }),
      stderr: '',
    }));

    expect(() =>
      exchangeCodeForTokens(
        'https://oauth.example.com/token',
        'auth-code',
        'client-id',
        'client-secret',
        'http://localhost:1234/oauth2callback'
      )
    ).toThrow(OAuthTokenExchangeError);
  });

  it('should throw OAuthTokenExchangeError when response is missing refresh_token', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: JSON.stringify({ access_token: 'access-only' }),
      stderr: '',
    }));

    expect(() =>
      exchangeCodeForTokens(
        'https://oauth.example.com/token',
        'auth-code',
        'client-id',
        'client-secret',
        'http://localhost:1234/oauth2callback'
      )
    ).toThrow(OAuthTokenExchangeError);
  });

  it('should throw OAuthTokenExchangeError when response is invalid JSON', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: 'not-json',
      stderr: '',
    }));

    expect(() =>
      exchangeCodeForTokens(
        'https://oauth.example.com/token',
        'auth-code',
        'client-id',
        'client-secret',
        'http://localhost:1234/oauth2callback'
      )
    ).toThrow(OAuthTokenExchangeError);
  });
});

describe('refreshAccessToken', () => {
  beforeEach(() => {
    curl.setCapturingSubprocessRunner(vi.fn());
  });

  afterEach(() => {
    curl.resetCapturingSubprocessRunner();
  });

  it('should return tokens on successful refresh', () => {
    const tokenResponse = {
      access_token: 'new-access-123',
      expires_in: 3600,
      token_type: 'Bearer',
    };
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: JSON.stringify(tokenResponse),
      stderr: '',
    }));

    const result = refreshAccessToken(
      'https://oauth.example.com/token',
      'refresh-token',
      'client-id',
      'client-secret'
    );

    expect(result).not.toBeNull();
    expect(result!.access_token).toBe('new-access-123');
  });

  it('should return null when curl fails', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 1,
      stdout: '',
      stderr: 'error',
    }));

    const result = refreshAccessToken(
      'https://oauth.example.com/token',
      'refresh-token',
      'client-id',
      'client-secret'
    );

    expect(result).toBeNull();
  });

  it('should return null when response is missing access_token', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: JSON.stringify({ token_type: 'Bearer' }),
      stderr: '',
    }));

    const result = refreshAccessToken(
      'https://oauth.example.com/token',
      'refresh-token',
      'client-id',
      'client-secret'
    );

    expect(result).toBeNull();
  });

  it('should return null when response is invalid JSON', () => {
    curl.setCapturingSubprocessRunner(() => ({
      returncode: 0,
      stdout: 'not-json',
      stderr: '',
    }));

    const result = refreshAccessToken(
      'https://oauth.example.com/token',
      'refresh-token',
      'client-id',
      'client-secret'
    );

    expect(result).toBeNull();
  });
});
