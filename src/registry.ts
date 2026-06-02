/**
 * Service registry for looking up services by name or URL.
 */

import { loadRegisteredServices, ConfigFileCorruptError } from './configDataStore.js';
import { RegisteredService } from './services/core/registered.js';
import {
  Service,
  SLACK,
  DISCORD,
  DROPBOX,
  GITHUB,
  LINEAR,
  NOTION,
  GOOGLE_GMAIL,
  GOOGLE_CALENDAR,
  GOOGLE_DRIVE,
  GOOGLE_SHEETS,
  GOOGLE_DOCS,
  GOOGLE_PEOPLE,
  MAILCHIMP,
  GITLAB,
  ZOOM,
  SENTRY,
  STRIPE,
  FIGMA,
  GOOGLE_ANALYTICS,
  CALENDLY,
  YELP,
  TELEGRAM,
  AWS,
  GOOGLE_DIRECTIONS,
  COOLIFY,
  UMAMI,
} from './services/index.js';

export class DuplicateServiceNameError extends Error {
  constructor(name: string) {
    super(`A service with the name '${name}' already exists.`);
    this.name = 'DuplicateServiceNameError';
  }
}

export class InvalidServiceNameError extends Error {
  constructor(name: string) {
    super(
      `Invalid service name '${name}'. Names must contain only lowercase letters, digits, hyphens, and underscores.`
    );
    this.name = 'InvalidServiceNameError';
  }
}

const SERVICE_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

export function canonicalizeServiceName(name: string): string {
  const canonicalized = name.toLowerCase().replace(/\s+/g, '-');
  if (!SERVICE_NAME_PATTERN.test(canonicalized)) {
    throw new InvalidServiceNameError(name);
  }
  return canonicalized;
}

export class Registry {
  private readonly _services: Service[];

  constructor(services: readonly Service[]) {
    this._services = [...services];
  }

  get services(): readonly Service[] {
    return this._services;
  }

  addService(service: Service): void {
    if (this.getByName(service.name) !== null) {
      throw new DuplicateServiceNameError(service.name);
    }
    this._services.push(service);
  }

  getByName(name: string): Service | null {
    for (const service of this._services) {
      if (service.name === name) {
        return service;
      }
    }
    return null;
  }

  getByUrl(url: string): Service | null {
    for (const service of this._services) {
      for (const baseApiUrl of service.baseApiUrls) {
        if (typeof baseApiUrl === 'string') {
          if (url.startsWith(baseApiUrl)) {
            return service;
          }
        } else {
          if (baseApiUrl.test(url)) {
            return service;
          }
        }
      }
    }
    return null;
  }
}

export function loadRegisteredServicesIntoRegistry(configPath: string, registry: Registry): void {
  let entries: ReadonlyMap<string, { baseApiUrl: string; serviceFamily?: string; loginUrl?: string }>;
  try {
    entries = loadRegisteredServices(configPath);
  } catch (error) {
    if (error instanceof ConfigFileCorruptError) {
      console.warn(`Warning: ${error.message}. Registered services will not be loaded.`);
      return;
    }
    throw error;
  }
  for (const [name, entry] of entries) {
    let familyService: Service | undefined;
    if (entry.serviceFamily !== undefined) {
      familyService = registry.getByName(entry.serviceFamily) ?? undefined;
      if (familyService === undefined) {
        console.warn(
          `Warning: Skipping registered service '${name}': unknown service family '${entry.serviceFamily}'.`
        );
        continue;
      }
    }
    if (registry.getByName(name) !== null) {
      console.warn(
        `Warning: Skipping registered service '${name}': a service with this name already exists.`
      );
      continue;
    }
    const registeredService = new RegisteredService(
      name,
      entry.baseApiUrl,
      familyService,
      entry.loginUrl
    );
    registry.addService(registeredService);
  }
}

export const REGISTRY = new Registry([
  SLACK,
  DISCORD,
  DROPBOX,
  GITHUB,
  LINEAR,
  NOTION,
  GOOGLE_GMAIL,
  GOOGLE_CALENDAR,
  GOOGLE_DRIVE,
  GOOGLE_SHEETS,
  GOOGLE_DOCS,
  GOOGLE_PEOPLE,
  MAILCHIMP,
  GITLAB,
  ZOOM,
  SENTRY,
  STRIPE,
  FIGMA,
  GOOGLE_ANALYTICS,
  CALENDLY,
  YELP,
  TELEGRAM,
  AWS,
  GOOGLE_DIRECTIONS,
  COOLIFY,
  UMAMI,
]);
