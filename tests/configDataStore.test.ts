import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  loadRegisteredServices,
  saveRegisteredService,
  deleteRegisteredService,
  loadBrowserConfig,
  saveBrowserConfig,
} from '../src/configDataStore.js';

interface ConfigFile {
  browser?: {
    executablePath: string;
    source: string;
    discoveredAt: string;
  };
  registeredServices?: Record<string, { baseApiUrl: string; serviceFamily?: string }>;
}

function readParsedConfig(path: string): ConfigFile {
  return JSON.parse(readFileSync(path, 'utf-8')) as ConfigFile;
}

describe('configDataStore', () => {
  const testDirectory = join(tmpdir(), `latchkey-test-configds-${Date.now().toString()}`);
  const configPath = join(testDirectory, 'config.json');

  beforeEach(() => {
    mkdirSync(testDirectory, { recursive: true });
  });

  afterEach(() => {
    rmSync(testDirectory, { recursive: true, force: true });
  });

  describe('loadRegisteredServices', () => {
    it('should return empty map when config file does not exist', () => {
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(0);
    });

    it('should return empty map when config file is empty object', () => {
      writeFileSync(configPath, '{}');
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(0);
    });

    it('should load registered services from config file', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          registeredServices: {
            'my-service': {
              baseApiUrl: 'https://api.example.com',
              serviceFamily: 'custom',
            },
          },
        })
      );
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(1);
      expect(services.get('my-service')).toEqual({
        baseApiUrl: 'https://api.example.com',
        serviceFamily: 'custom',
      });
    });

    it('should return empty map when config file contains invalid JSON', () => {
      writeFileSync(configPath, 'not-json');
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(0);
    });

    it('should return empty map when registeredServices has invalid schema', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          registeredServices: 'not-an-object',
        })
      );
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(0);
    });

    it('should return empty map when config data is not an object', () => {
      writeFileSync(configPath, '"just a string"');
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(0);
    });

    it('should return empty map when config data is null', () => {
      writeFileSync(configPath, 'null');
      const services = loadRegisteredServices(configPath);
      expect(services.size).toBe(0);
    });
  });

  describe('saveRegisteredService', () => {
    it('should save a service to an empty config', () => {
      saveRegisteredService(configPath, 'test-service', {
        baseApiUrl: 'https://api.test.com',
      });

      const content = readParsedConfig(configPath);
      expect(content.registeredServices?.['test-service']).toEqual({
        baseApiUrl: 'https://api.test.com',
      });
    });

    it('should preserve existing config when adding a service', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          browser: { executablePath: '/usr/bin/chrome', source: 'system', discoveredAt: '2024-01-01T00:00:00.000Z' },
          registeredServices: {
            existing: { baseApiUrl: 'https://existing.com' },
          },
        })
      );

      saveRegisteredService(configPath, 'new-service', {
        baseApiUrl: 'https://new.com',
      });

      const content = readParsedConfig(configPath);
      expect(content.registeredServices?.existing).toEqual({
        baseApiUrl: 'https://existing.com',
      });
      expect(content.registeredServices?.['new-service']).toEqual({
        baseApiUrl: 'https://new.com',
      });
      expect(content.browser).toBeDefined();
    });

    it('should create directory if it does not exist', () => {
      const nestedPath = join(testDirectory, 'sub', 'dir', 'config.json');
      saveRegisteredService(nestedPath, 'test', {
        baseApiUrl: 'https://test.com',
      });

      expect(existsSync(nestedPath)).toBe(true);
    });

    it('should overwrite existing registeredServices when it is not an object', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          registeredServices: 'not-an-object',
        })
      );

      saveRegisteredService(configPath, 'test-service', {
        baseApiUrl: 'https://api.test.com',
      });

      const content = readParsedConfig(configPath);
      expect(content.registeredServices?.['test-service']).toEqual({
        baseApiUrl: 'https://api.test.com',
      });
    });
  });

  describe('deleteRegisteredService', () => {
    it('should remove a service from config', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          registeredServices: {
            'keep-me': { baseApiUrl: 'https://keep.com' },
            'delete-me': { baseApiUrl: 'https://delete.com' },
          },
        })
      );

      deleteRegisteredService(configPath, 'delete-me');

      const content = readParsedConfig(configPath);
      expect(content.registeredServices?.['keep-me']).toBeDefined();
      expect(content.registeredServices?.['delete-me']).toBeUndefined();
    });

    it('should handle deleting a non-existent service', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          registeredServices: {
            existing: { baseApiUrl: 'https://existing.com' },
          },
        })
      );

      deleteRegisteredService(configPath, 'nonexistent');

      const content = readParsedConfig(configPath);
      expect(content.registeredServices?.existing).toBeDefined();
    });

    it('should handle deleting from empty config', () => {
      deleteRegisteredService(configPath, 'nonexistent');

      const content = readParsedConfig(configPath);
      expect(content.registeredServices).toBeDefined();
    });
  });

  describe('loadBrowserConfig', () => {
    it('should return null when config file does not exist', () => {
      const result = loadBrowserConfig(configPath);
      expect(result).toBeNull();
    });

    it('should return null when config has no browser entry', () => {
      writeFileSync(configPath, JSON.stringify({}));
      const result = loadBrowserConfig(configPath);
      expect(result).toBeNull();
    });

    it('should return null when browser executable does not exist', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          browser: {
            executablePath: '/nonexistent/path/to/chrome',
            source: 'system',
            discoveredAt: '2024-01-01T00:00:00.000Z',
          },
        })
      );
      const result = loadBrowserConfig(configPath);
      expect(result).toBeNull();
    });

    it('should return browser config when executable exists', () => {
      const dummyBrowserPath = join(testDirectory, 'fake-chrome');
      writeFileSync(dummyBrowserPath, '#!/bin/sh', { mode: 0o755 });

      writeFileSync(
        configPath,
        JSON.stringify({
          browser: {
            executablePath: dummyBrowserPath,
            source: 'system',
            discoveredAt: '2024-01-01T00:00:00.000Z',
          },
        })
      );
      const result = loadBrowserConfig(configPath);
      expect(result).not.toBeNull();
      expect(result!.executablePath).toBe(dummyBrowserPath);
      expect(result!.source).toBe('system');
    });

    it('should return null when browser config has invalid schema', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          browser: { invalid: true },
        })
      );
      const result = loadBrowserConfig(configPath);
      expect(result).toBeNull();
    });
  });

  describe('saveBrowserConfig', () => {
    it('should save browser config to file', () => {
      saveBrowserConfig(configPath, {
        executablePath: '/usr/bin/chrome',
        source: 'system',
        discoveredAt: '2024-01-01T00:00:00.000Z',
      });

      const content = readParsedConfig(configPath);
      expect(content.browser?.executablePath).toBe('/usr/bin/chrome');
      expect(content.browser?.source).toBe('system');
    });

    it('should preserve existing config when saving browser config', () => {
      writeFileSync(
        configPath,
        JSON.stringify({
          registeredServices: {
            existing: { baseApiUrl: 'https://existing.com' },
          },
        })
      );

      saveBrowserConfig(configPath, {
        executablePath: '/usr/bin/chrome',
        source: 'system',
        discoveredAt: '2024-01-01T00:00:00.000Z',
      });

      const content = readParsedConfig(configPath);
      expect(content.browser).toBeDefined();
      expect(content.registeredServices).toBeDefined();
    });
  });
});
