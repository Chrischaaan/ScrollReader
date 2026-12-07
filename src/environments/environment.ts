import { InjectionToken } from '@angular/core';
import packageJson from '../../package.json';

export interface AppEnvironment {
  readonly appVersion: string;
}

export const environment: AppEnvironment = {
  appVersion: packageJson.version,
};

export const APP_ENVIRONMENT = new InjectionToken<AppEnvironment>('APP_ENVIRONMENT', {
  providedIn: 'root',
  factory: (): AppEnvironment => environment,
});
