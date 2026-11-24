import { HttpBackend, HttpClient } from '@angular/common/http';
import {
  EnvironmentProviders,
  inject,
  Injectable,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
  TranslocoService,
} from '@jsverse/transloco';
import { Observable } from 'rxjs';

export const AVAILABLE_LANGS = ['en'] as const;
export const DEFAULT_LANG = 'en';

/** Loads public/i18n/{lang}.json. HttpBackend skips the auth interceptor: translations are static files. */
@Injectable({ providedIn: 'root' })
export class JsonTranslationLoader implements TranslocoLoader {
  private readonly http = new HttpClient(inject(HttpBackend));

  getTranslation(lang: string): Observable<Translation> {
    return this.http.get<Translation>(`i18n/${lang}.json`);
  }
}

/**
 * All UI texts live in public/i18n/en.json (only English for now; another language is one more JSON file
 * plus an entry in AVAILABLE_LANGS). Translations are loaded before the first screen renders, so
 * TranslocoService.translate() can be used synchronously in services as well as the pipe in templates.
 */
export function provideI18n(): EnvironmentProviders[] {
  return [
    ...provideTransloco({
      config: {
        availableLangs: [...AVAILABLE_LANGS],
        defaultLang: DEFAULT_LANG,
        fallbackLang: DEFAULT_LANG,
        reRenderOnLangChange: false,
        prodMode: !isDevMode(),
        missingHandler: { logMissingKey: true, useFallbackTranslation: true },
      },
      loader: JsonTranslationLoader,
    }),
    provideAppInitializer(() => inject(TranslocoService).load(DEFAULT_LANG)),
    makeEnvironmentProviders([
      { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
      { provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl },
    ]),
  ];
}

/** Route `title` values are i18n keys ("titles.claims"); the tab shows "<title> · Claims Module". */
@Injectable()
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot);
    const app = this.transloco.translate('titles.app');
    this.title.setTitle(key ? `${this.transloco.translate(key)} · ${app}` : app);
  }
}

/** Paginator texts from en.json. */
@Injectable()
export class TranslatedPaginatorIntl extends MatPaginatorIntl {
  private readonly transloco = inject(TranslocoService);

  override itemsPerPageLabel = this.transloco.translate('paginator.itemsPerPage');
  override nextPageLabel = this.transloco.translate('paginator.nextPage');
  override previousPageLabel = this.transloco.translate('paginator.previousPage');
  override firstPageLabel = this.transloco.translate('paginator.firstPage');
  override lastPageLabel = this.transloco.translate('paginator.lastPage');

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    if (length === 0 || pageSize === 0) {
      return this.transloco.translate('paginator.rangeEmpty', { length });
    }
    const start = page * pageSize + 1;
    const end = Math.min(start + pageSize - 1, length);
    return this.transloco.translate('paginator.range', { start, end, length });
  };
}
