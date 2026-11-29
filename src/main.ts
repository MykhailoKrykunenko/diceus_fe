import { bootstrapApplication } from '@angular/platform-browser';
import { API_BASE_URL } from '@core/api';
import { App } from './app/app';
import { appConfig } from './app/app.config';

interface RuntimeConfig {
  /** Origin of the API, e.g. https://diceus-claims-api.azurewebsites.net. Empty: same origin (dev proxy). */
  apiBaseUrl?: string;
}

/**
 * config.json is read at start-up, so the same build runs against any API: the deploy pipeline writes the
 * App Service URL into it, locally it stays empty and the dev server proxies /api.
 */
async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const response = await fetch('config.json', { cache: 'no-store' });
    return response.ok ? ((await response.json()) as RuntimeConfig) : {};
  } catch {
    return {};
  }
}

loadRuntimeConfig()
  .then((config) =>
    bootstrapApplication(App, {
      ...appConfig,
      providers: [
        ...appConfig.providers,
        { provide: API_BASE_URL, useValue: (config.apiBaseUrl ?? '').replace(/\/+$/, '') },
      ],
    }),
  )
  .catch((err) => console.error(err));
