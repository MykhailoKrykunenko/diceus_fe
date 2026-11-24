import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from './api-error';

describe('ApiError', () => {
  it('reads the 422 body of spec 10.4', () => {
    const error = ApiError.from(
      new HttpErrorResponse({
        status: 422,
        error: {
          type: 'ValidationError',
          title: 'One or more validation errors occurred.',
          status: 422,
          errors: {
            LossDate: ['Loss date cannot be in the future.'],
            'Parties[0].Email': ['Bad email.'],
          },
          ruleCode: 'BR-C-01',
          allowedTransitions: ['Open'],
        },
      }),
    );
    expect(error.isValidation).toBe(true);
    expect(error.ruleCode).toBe('BR-C-01');
    expect(error.messagesFor('lossDate')).toEqual(['Loss date cannot be in the future.']);
    expect(error.messagesFor('Parties')).toEqual(['Bad email.']);
    expect(error.extensions['allowedTransitions']).toEqual(['Open']);
    expect(error.messages).toHaveLength(2);
  });

  it('uses an i18n key when the server sends no title', () => {
    expect(ApiError.from(new HttpErrorResponse({ status: 0 })).title).toBe('errors.http.0');
    expect(ApiError.from(new HttpErrorResponse({ status: 503 })).title).toBe('errors.http.500');
  });
});
