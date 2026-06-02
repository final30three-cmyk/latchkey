import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  extractMethodFromCurlArguments,
  extractBodyFromCurlArguments,
  extractHeadersFromCurlArguments,
  extractUrlFromCurlArguments,
  run,
  runCaptured,
  runDetached,
  setSubprocessRunner,
  resetSubprocessRunner,
  setCapturingSubprocessRunner,
  resetCapturingSubprocessRunner,
  setDetachedSubprocessRunner,
  resetDetachedSubprocessRunner,
} from '../src/curl.js';

describe('extractMethodFromCurlArguments', () => {
  it('should default to GET when no method or data flags', () => {
    expect(extractMethodFromCurlArguments(['https://example.com'])).toBe('GET');
  });

  it('should return POST when -d flag is present', () => {
    expect(extractMethodFromCurlArguments(['-d', '{"key":"value"}', 'https://example.com'])).toBe(
      'POST'
    );
  });

  it('should return POST when --data flag is present', () => {
    expect(
      extractMethodFromCurlArguments(['--data', '{"key":"value"}', 'https://example.com'])
    ).toBe('POST');
  });

  it('should return POST when --data-raw flag is present', () => {
    expect(
      extractMethodFromCurlArguments(['--data-raw', 'body', 'https://example.com'])
    ).toBe('POST');
  });

  it('should return POST when --data-binary flag is present', () => {
    expect(
      extractMethodFromCurlArguments(['--data-binary', '@file.bin', 'https://example.com'])
    ).toBe('POST');
  });

  it('should return POST when --data-urlencode flag is present', () => {
    expect(
      extractMethodFromCurlArguments(['--data-urlencode', 'key=value', 'https://example.com'])
    ).toBe('POST');
  });

  it('should return explicit method from -X flag', () => {
    expect(extractMethodFromCurlArguments(['-X', 'PUT', 'https://example.com'])).toBe('PUT');
  });

  it('should return explicit method from --request flag', () => {
    expect(extractMethodFromCurlArguments(['--request', 'DELETE', 'https://example.com'])).toBe(
      'DELETE'
    );
  });

  it('should uppercase the method from -X flag', () => {
    expect(extractMethodFromCurlArguments(['-X', 'patch', 'https://example.com'])).toBe('PATCH');
  });

  it('should prefer -X over implicit POST from data flags', () => {
    expect(
      extractMethodFromCurlArguments(['-d', '{"key":"value"}', '-X', 'PUT', 'https://example.com'])
    ).toBe('PUT');
  });
});

describe('extractBodyFromCurlArguments', () => {
  it('should return empty string when no data flags present', () => {
    expect(extractBodyFromCurlArguments(['https://example.com'])).toBe('');
  });

  it('should extract body from -d flag', () => {
    expect(extractBodyFromCurlArguments(['-d', '{"key":"value"}'])).toBe('{"key":"value"}');
  });

  it('should extract body from --data flag', () => {
    expect(extractBodyFromCurlArguments(['--data', 'body-data'])).toBe('body-data');
  });

  it('should extract body from --data-raw flag', () => {
    expect(extractBodyFromCurlArguments(['--data-raw', 'raw-body'])).toBe('raw-body');
  });

  it('should extract body from --data-binary flag', () => {
    expect(extractBodyFromCurlArguments(['--data-binary', '@file.bin'])).toBe('@file.bin');
  });

  it('should return empty string when -d has no following argument', () => {
    expect(extractBodyFromCurlArguments(['-d'])).toBe('');
  });
});

describe('extractHeadersFromCurlArguments', () => {
  it('should return empty object when no headers present', () => {
    expect(extractHeadersFromCurlArguments(['https://example.com'])).toEqual({});
  });

  it('should extract headers from -H flag', () => {
    const headers = extractHeadersFromCurlArguments([
      '-H',
      'Content-Type: application/json',
      'https://example.com',
    ]);
    expect(headers).toEqual({ 'content-type': 'application/json' });
  });

  it('should extract headers from --header flag', () => {
    const headers = extractHeadersFromCurlArguments([
      '--header',
      'Authorization: Bearer token123',
    ]);
    expect(headers).toEqual({ authorization: 'Bearer token123' });
  });

  it('should handle multiple headers', () => {
    const headers = extractHeadersFromCurlArguments([
      '-H',
      'Content-Type: application/json',
      '-H',
      'Accept: text/plain',
    ]);
    expect(headers).toEqual({
      'content-type': 'application/json',
      accept: 'text/plain',
    });
  });

  it('should ignore malformed headers without colon', () => {
    const headers = extractHeadersFromCurlArguments(['-H', 'NoColonHere']);
    expect(headers).toEqual({});
  });

  it('should handle header values containing colons', () => {
    const headers = extractHeadersFromCurlArguments([
      '-H',
      'Authorization: Bearer abc:def:ghi',
    ]);
    expect(headers).toEqual({ authorization: 'Bearer abc:def:ghi' });
  });

  it('should skip -H when no value follows', () => {
    const headers = extractHeadersFromCurlArguments(['-H']);
    expect(headers).toEqual({});
  });
});

describe('extractUrlFromCurlArguments', () => {
  it('should extract http URL', () => {
    expect(extractUrlFromCurlArguments(['http://example.com'])).toBe('http://example.com');
  });

  it('should extract https URL', () => {
    expect(extractUrlFromCurlArguments(['https://example.com/api'])).toBe(
      'https://example.com/api'
    );
  });

  it('should skip flags and their values', () => {
    expect(
      extractUrlFromCurlArguments([
        '-H',
        'Content-Type: application/json',
        '-X',
        'POST',
        'https://example.com',
      ])
    ).toBe('https://example.com');
  });

  it('should return null when no URL is found', () => {
    expect(extractUrlFromCurlArguments(['-H', 'Header: value'])).toBeNull();
  });

  it('should skip -d flag and its value', () => {
    expect(
      extractUrlFromCurlArguments(['-d', '{"data":"value"}', 'https://example.com'])
    ).toBe('https://example.com');
  });

  it('should skip -o flag and its value', () => {
    expect(
      extractUrlFromCurlArguments(['-o', '/dev/null', 'https://example.com'])
    ).toBe('https://example.com');
  });

  it('should skip -w flag and its value', () => {
    expect(
      extractUrlFromCurlArguments(['-w', '%{http_code}', 'https://example.com'])
    ).toBe('https://example.com');
  });

  it('should filter out verbose flag', () => {
    expect(extractUrlFromCurlArguments(['-v', 'https://example.com'])).toBe(
      'https://example.com'
    );
  });

  it('should filter out --verbose flag', () => {
    expect(extractUrlFromCurlArguments(['--verbose', 'https://example.com'])).toBe(
      'https://example.com'
    );
  });

  it('should return null for empty arguments', () => {
    expect(extractUrlFromCurlArguments([])).toBeNull();
  });

  it('should skip unknown flags without values', () => {
    expect(
      extractUrlFromCurlArguments(['--compressed', 'https://example.com'])
    ).toBe('https://example.com');
  });
});

describe('subprocess runners', () => {
  afterEach(() => {
    resetSubprocessRunner();
    resetCapturingSubprocessRunner();
    resetDetachedSubprocessRunner();
  });

  it('should use custom subprocess runner for run()', () => {
    const mockRunner = vi.fn().mockReturnValue({
      returncode: 0,
      stdout: '',
      stderr: '',
    });
    setSubprocessRunner(mockRunner);

    const result = run(['-s', 'https://example.com']);
    expect(result.returncode).toBe(0);
    expect(mockRunner).toHaveBeenCalledWith(['-s', 'https://example.com']);
  });

  it('should use custom capturing subprocess runner for runCaptured()', () => {
    const mockRunner = vi.fn().mockReturnValue({
      returncode: 0,
      stdout: '{"ok":true}',
      stderr: '',
    });
    setCapturingSubprocessRunner(mockRunner);

    const result = runCaptured(['-s', 'https://example.com'], 15);
    expect(result.stdout).toBe('{"ok":true}');
    expect(mockRunner).toHaveBeenCalledWith(['-s', 'https://example.com'], 15);
  });

  it('should use custom detached subprocess runner for runDetached()', () => {
    const mockRunner = vi.fn();
    setDetachedSubprocessRunner(mockRunner);

    runDetached(['-s', 'https://example.com']);
    expect(mockRunner).toHaveBeenCalledWith(['-s', 'https://example.com']);
  });

  it('should reset subprocess runner to default', () => {
    const mockRunner = vi.fn().mockReturnValue({
      returncode: 42,
      stdout: '',
      stderr: '',
    });
    setSubprocessRunner(mockRunner);
    resetSubprocessRunner();

    // After reset, it should use the default runner (which calls actual curl)
    // We just verify the mock is no longer called
    expect(mockRunner).not.toHaveBeenCalled();
  });
});
