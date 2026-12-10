import { describe, expect, it } from 'vitest';
import { SaleStatus } from '../api/types';
import { isOpen, nextStatuses } from './labels';

describe('nextStatuses', () => {
  it('New_AllowsCancel', () => {
    expect(nextStatuses(SaleStatus.New)).toContain(SaleStatus.Cancelled);
  });

  it('New_DoesNotAllowRefused', () => {
    expect(nextStatuses(SaleStatus.New)).not.toContain(SaleStatus.Refused);
  });

  it('Shipped_AllowsOnlyReceivedOrRefused', () => {
    expect(nextStatuses(SaleStatus.Shipped)).toEqual([SaleStatus.Received, SaleStatus.Refused]);
  });

  it('Received_HasNoMoves', () => {
    expect(nextStatuses(SaleStatus.Received)).toEqual([]);
  });
});

describe('isOpen', () => {
  it('Confirmed_IsOpen', () => {
    expect(isOpen(SaleStatus.Confirmed)).toBe(true);
  });

  it('Cancelled_IsClosed', () => {
    expect(isOpen(SaleStatus.Cancelled)).toBe(false);
  });
});
