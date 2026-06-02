import { ApiCredentialStatus, type ApiCredentials } from '../apiCredentials.js';
import { Service, checkApiCredentialsViaJson } from './core/base.js';

export class Sentry extends Service {
  readonly name = 'sentry';
  readonly displayName = 'Sentry';
  readonly baseApiUrls = ['https://sentry.io/api/'] as const;
  readonly loginUrl = 'https://sentry.io/auth/login/';
  readonly info = 'https://docs.sentry.io/api/.';

  readonly credentialCheckCurlArguments = [
    '-H',
    'Content-Type: application/json',
    'https://sentry.io/api/0/',
  ] as const;

  override checkApiCredentials(apiCredentials: ApiCredentials): ApiCredentialStatus {
    return checkApiCredentialsViaJson(this, apiCredentials, (data) => Boolean(data.user));
  }
}

export const SENTRY = new Sentry();
