import { HttpErrorResponse } from '@angular/common/http';

/**
 * Normalised API error. The backend answers validation and business-rule failures with HTTP 422 and
 * the body of spec 10.4: { type, title, status, errors: { Field: [messages] }, ruleCode?, allowedTransitions? }.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly errors: Readonly<Record<string, readonly string[]>> = {},
    readonly ruleCode: string | null = null,
    readonly extensions: Readonly<Record<string, unknown>> = {},
  ) {
    super(title);
    this.name = 'ApiError';
  }

  /** True when the title is an i18n key (no message came from the server). */
  get hasKeyTitle(): boolean {
    return this.title.startsWith('errors.http.');
  }

  get isValidation(): boolean {
    return this.status === 422 || this.status === 400;
  }

  /** Every message, flattened (title first when there are no field errors). */
  get messages(): string[] {
    const all = Object.values(this.errors).flat();
    return all.length ? all : [this.title];
  }

  /** Messages for one field; matching ignores case and a leading collection path ("Parties[0].Email"). */
  messagesFor(...fields: string[]): string[] {
    const wanted = fields.map((f) => f.toLowerCase());
    return Object.entries(this.errors)
      .filter(([key]) => {
        const k = key.toLowerCase();
        return wanted.some((w) => k === w || k.startsWith(w + '[') || k.startsWith(w + '.'));
      })
      .flatMap(([, messages]) => messages);
  }

  static from(error: unknown): ApiError {
    if (error instanceof ApiError) {
      return error;
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return new ApiError(0, fallbackTitle(0));
      }
      const body = (typeof error.error === 'object' && error.error) || {};
      const {
        title,
        errors,
        ruleCode,
        type: _type,
        status: _status,
        ...rest
      } = body as Record<string, unknown>;
      return new ApiError(
        error.status,
        typeof title === 'string' && title ? title : fallbackTitle(error.status),
        normaliseErrors(errors),
        typeof ruleCode === 'string' ? ruleCode : null,
        rest,
      );
    }
    return new ApiError(-1, error instanceof Error ? error.message : fallbackTitle(-1));
  }
}

function normaliseErrors(errors: unknown): Record<string, string[]> {
  if (!errors || typeof errors !== 'object') {
    return {};
  }
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(errors)) {
    result[key] = Array.isArray(value) ? value.map(String) : [String(value)];
  }
  return result;
}

/**
 * Without a title from the server the error carries an i18n key (errors.http.*), which ApiClient and the
 * components translate before showing it.
 */
function fallbackTitle(status: number): string {
  if ([0, 400, 401, 403, 404, 409].includes(status)) {
    return `errors.http.${status}`;
  }
  if (status === -1) {
    return 'errors.http.unexpected';
  }
  return status >= 500 ? 'errors.http.500' : 'errors.http.default';
}
