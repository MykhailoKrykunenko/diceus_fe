import {
  AbstractControl,
  FormControl,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { PartyInput, PartyRole, PartyType } from '../../core/api/api.models';

export type PartyForm = FormGroup<{
  partyRole: FormControl<PartyRole>;
  partyType: FormControl<PartyType>;
  firstName: FormControl<string>;
  lastName: FormControl<string>;
  companyName: FormControl<string>;
  email: FormControl<string>;
  phone: FormControl<string>;
}>;

/** A person needs a first or last name; a company needs a company name (mirrors the backend rules). */
export const partyNameValidator: ValidatorFn = (
  group: AbstractControl,
): ValidationErrors | null => {
  const v = group.value as Partial<PartyInput>;
  if (v.partyType === 'Company') {
    return v.companyName?.trim() ? null : { companyNameRequired: true };
  }
  return v.firstName?.trim() || v.lastName?.trim() ? null : { personNameRequired: true };
};

export function createPartyForm(role: PartyRole = 'Claimant'): PartyForm {
  return new FormGroup(
    {
      partyRole: new FormControl<PartyRole>(role, {
        nonNullable: true,
        validators: Validators.required,
      }),
      partyType: new FormControl<PartyType>('Person', {
        nonNullable: true,
        validators: Validators.required,
      }),
      firstName: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
      lastName: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
      companyName: new FormControl('', {
        nonNullable: true,
        validators: Validators.maxLength(255),
      }),
      email: new FormControl('', {
        nonNullable: true,
        validators: [Validators.email, Validators.maxLength(255)],
      }),
      phone: new FormControl('', {
        nonNullable: true,
        validators: [Validators.maxLength(50), Validators.pattern(/^[+()\d\s.-]*$/)],
      }),
    },
    { validators: partyNameValidator },
  );
}

const blankToNull = (value: string) => (value.trim() ? value.trim() : null);

export function toPartyInput(form: PartyForm): PartyInput {
  const v = form.getRawValue();
  const isCompany = v.partyType === 'Company';
  return {
    partyRole: v.partyRole,
    partyType: v.partyType,
    firstName: isCompany ? null : blankToNull(v.firstName),
    lastName: isCompany ? null : blankToNull(v.lastName),
    companyName: isCompany ? blankToNull(v.companyName) : null,
    email: blankToNull(v.email),
    phone: blankToNull(v.phone),
    notes: null,
  };
}
