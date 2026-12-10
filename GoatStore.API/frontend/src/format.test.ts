import { describe, expect, it } from 'vitest';
import { formatMoney, freeQuantity } from './format';

describe('formatMoney', () => {
  it('Thousands_GroupsDigits', () => {
    expect(formatMoney(12500)).toBe('12 500 грн');
  });

  it('Fraction_KeepsTwoDigits', () => {
    expect(formatMoney(99.5)).toBe('99,5 грн');
  });
});

describe('freeQuantity', () => {
  it('Reserved_SubtractsReservation', () => {
    expect(freeQuantity({ quantity: 5, reservedQuantity: 2 })).toBe(3);
  });

  it('OverReserved_NeverNegative', () => {
    expect(freeQuantity({ quantity: 1, reservedQuantity: 2 })).toBe(0);
  });
});
