import { describe, expect, it } from 'vitest';
import { TA } from '../src/i18n/ta';
import {
  isValidIndianMobile,
  normalizePhoneNumber,
  validateOrderDetails,
} from '../src/services/orderValidation';

describe('orderValidation', () => {
  it('normalizes and validates Indian mobile numbers', () => {
    expect(normalizePhoneNumber('+91 98765 43210')).toBe('9876543210');
    expect(normalizePhoneNumber('09876543210')).toBe('9876543210');
    expect(isValidIndianMobile('9876543210')).toBe(true);
    expect(isValidIndianMobile('5123456789')).toBe(false);
    expect(isValidIndianMobile('12345')).toBe(false);
  });

  it('returns specific Tamil validation errors for missing or invalid fields', () => {
    const result = validateOrderDetails(
      {
        customerName: ' ',
        phoneNumber: '123',
        ceremonyType: '',
        eventDate: '2026-01-01',
        eventLocation: '',
        additionalNotes: '',
      },
      { todayDateStr: '2026-12-07' }
    );

    expect(result.isValid).toBe(false);
    expect(result.errors.customerName).toBe(TA.validation.customerNameRequired);
    expect(result.errors.phoneNumber).toBe(TA.validation.phoneInvalid);
    expect(result.errors.ceremonyType).toBe(TA.validation.ceremonyRequired);
    expect(result.errors.eventDate).toBe(TA.validation.eventDatePast);
    expect(result.errors.eventLocation).toBe(TA.validation.locationRequired);
  });

  it('accepts custom ceremony types, custom locations, and optional blank notes', () => {
    const result = validateOrderDetails(
      {
        customerName: 'கார்த்திக்',
        phoneNumber: '+91 98401 23456',
        ceremonyType: 'சஷ்டியப்த பூர்த்தி',
        eventDate: '2026-12-20',
        eventLocation: 'ஸ்ரீ முருகன் மண்டபம், மதுரை',
        additionalNotes: '',
      },
      { todayDateStr: '2026-12-07' }
    );

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual({});
  });
});
