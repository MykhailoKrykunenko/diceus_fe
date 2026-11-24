import { PolicyDto } from '../../core/api/api.models';
import { createPartyForm } from '../../shared/forms/party-form';
import {
  createStep1,
  createStep2,
  createStep3,
  policyCoverage,
  stepForField,
  toCreateCommand,
} from './fnol-form';

const policy: PolicyDto = {
  id: 'p1',
  policyNumber: 'POL-2024-001001',
  clientName: 'Meridian Transport LLC',
  effectiveDate: '2024-01-01',
  expirationDate: '2026-12-31',
  status: 'Active',
  coverageTypes: ['Vehicle'],
};

describe('FNOL form rules', () => {
  it('rejects a loss date in the future (BR-C-01)', () => {
    const step1 = createStep1();
    step1.controls.lossDate.setValue(new Date(Date.now() + 86_400_000));
    expect(step1.controls.lossDate.hasError('future')).toBe(true);
  });

  it('checks the time of day against now as well', () => {
    const step1 = createStep1();
    const now = new Date();
    step1.controls.lossDate.setValue(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
    step1.controls.lossTime.setValue(new Date(now.getTime() + 2 * 3_600_000));
    expect(step1.hasError('lossFuture')).toBe(now.getHours() < 22);
    step1.controls.lossTime.setValue(null);
    expect(step1.hasError('lossFuture')).toBe(false);
  });

  it('needs a 20-character description (BR-C-07)', () => {
    const step1 = createStep1();
    step1.controls.lossDescription.setValue('too short');
    expect(step1.controls.lossDescription.hasError('minlength')).toBe(true);
  });

  it('needs a policy unless "Unknown policy" is on', () => {
    const step1 = createStep1();
    expect(step1.hasError('policyRequired')).toBe(true);
    step1.controls.unknownPolicy.setValue(true);
    expect(step1.hasError('policyRequired')).toBe(false);
  });

  it('needs at least one Claimant (BR-C-03)', () => {
    const step2 = createStep2();
    expect(step2.valid).toBe(false);
    step2.controls.parties.setValue([
      {
        partyRole: 'Witness',
        partyType: 'Person',
        firstName: 'A',
        lastName: null,
        companyName: null,
        email: null,
        phone: null,
        notes: null,
      },
    ]);
    expect(step2.controls.parties.hasError('claimantRequired')).toBe(true);
    step2.controls.parties.setValue([
      {
        partyRole: 'Claimant',
        partyType: 'Person',
        firstName: 'A',
        lastName: null,
        companyName: null,
        email: null,
        phone: null,
        notes: null,
      },
    ]);
    expect(step2.valid).toBe(true);
  });

  it('allows a negative amount only for SubrogationRecoverable (BR-R-01)', () => {
    const step3 = createStep3();
    step3.patchValue({ include: true, component: 'Indemnity', amount: -100 });
    expect(step3.hasError('amountNotPositive')).toBe(true);
    step3.patchValue({ component: 'SubrogationRecoverable' });
    expect(step3.valid).toBe(true);
  });

  it('marks the loss date against the policy period (BR-C-02)', () => {
    expect(policyCoverage(policy, new Date(2025, 5, 1))).toBe('in');
    expect(policyCoverage(policy, new Date(2023, 5, 1))).toBe('out');
    expect(policyCoverage(null, new Date())).toBeNull();
  });

  it('routes server errors to the right step', () => {
    expect(stepForField('LossDate')).toBe(0);
    expect(stepForField('Parties[0].Email')).toBe(1);
    expect(stepForField('ClaimParties')).toBe(1);
    expect(stepForField('InitialReserve.Amount')).toBe(2);
  });

  it('drops the initial reserve when the policy is unknown (BR-C-06)', () => {
    const step1 = createStep1();
    step1.patchValue({
      unknownPolicy: true,
      lossDate: new Date(2025, 0, 1),
      causeOfLoss: {
        id: 'c',
        code: 'COL-FIRE',
        name: 'Fire',
        perilCategory: 'Property',
        description: null,
        sortOrder: 1,
      },
      lossDescription: 'Fire in the warehouse at night',
    });
    const step3 = createStep3();
    step3.patchValue({ include: true, amount: 5000 });
    const command = toCreateCommand(step1, createStep2(), step3);
    expect(command.policyId).toBeNull();
    expect(command.initialReserve).toBeNull();
    expect(command.causeOfLossCode).toBe('COL-FIRE');
  });
});

describe('party form', () => {
  it('needs a name for a person and a company name for a company', () => {
    const form = createPartyForm();
    expect(form.hasError('personNameRequired')).toBe(true);
    form.controls.lastName.setValue('Smith');
    expect(form.valid).toBe(true);
    form.controls.partyType.setValue('Company');
    expect(form.hasError('companyNameRequired')).toBe(true);
  });
});
