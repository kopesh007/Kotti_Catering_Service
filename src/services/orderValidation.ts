import { TA } from '../i18n/ta.ts';
import type { OrderCustomerDetails, OrderService, OrderValidationErrors } from '../models/order';

const orderDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function getTodayOrderDateString(now: Date = new Date()): string {
  const parts = orderDateFormatter.formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export const ORDER_FIELD_LIMITS = {
  customerName: 120,
  phoneNumber: 30,
  ceremonyType: 120,
  eventLocation: 350,
  additionalNotes: 1500,
} as const;

export function normalizePhoneNumber(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(input: string): boolean {
  const normalized = normalizePhoneNumber(input);
  return /^[6-9]\d{9}$/.test(normalized);
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export interface ValidateOrderOptions {
  allowPastDate?: boolean;
  todayDateStr?: string;
}

export function validateOrderDetails(
  customer: OrderCustomerDetails,
  options: ValidateOrderOptions = {}
): { isValid: boolean; errors: OrderValidationErrors } {
  const errors: OrderValidationErrors = {};
  const trimmedName = customer.customerName.trim();
  const trimmedPhone = customer.phoneNumber.trim();
  const trimmedCeremony = customer.ceremonyType.trim();
  const trimmedDate = customer.eventDate.trim();
  const trimmedLocation = customer.eventLocation.trim();

  if (!trimmedName) {
    errors.customerName = TA.validation.customerNameRequired;
  } else if (trimmedName.length < 2) {
    errors.customerName = TA.validation.customerNameTooShort;
  }

  if (!trimmedPhone) {
    errors.phoneNumber = TA.validation.phoneRequired;
  } else if (!isValidIndianMobile(trimmedPhone)) {
    errors.phoneNumber = TA.validation.phoneInvalid;
  }

  if (!trimmedCeremony) {
    errors.ceremonyType = TA.validation.ceremonyRequired;
  }

  if (!trimmedDate) {
    errors.eventDate = TA.validation.eventDateRequired;
  } else if (!isValidCalendarDate(trimmedDate)) {
    errors.eventDate = TA.validation.eventDateInvalid;
  } else if (!options.allowPastDate) {
    const today = options.todayDateStr ?? getTodayOrderDateString();
    if (trimmedDate < today) {
      errors.eventDate = TA.validation.eventDatePast;
    }
  }

  if (!trimmedLocation) {
    errors.eventLocation = TA.validation.locationRequired;
  }

  for (const field of Object.keys(ORDER_FIELD_LIMITS) as (keyof typeof ORDER_FIELD_LIMITS)[]) {
    const limit = ORDER_FIELD_LIMITS[field];
    if (customer[field].length > limit) errors[field] = TA.validation.fieldTooLong(limit);
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function parseGuestCount(input: string): number | undefined {
  const digits = input.trim().replace(/[௦-௯]/g, (digit) => String(digit.charCodeAt(0) - 0x0BE6));
  if (!/^\d+$/.test(digits)) return undefined;
  const count = Number(digits);
  return Number.isSafeInteger(count) && count > 0 ? count : undefined;
}

export function isOrderServiceReady(service: OrderService | undefined): boolean {
  return service?.type === 'labour' || (service?.type === 'contract' &&
    Number.isSafeInteger(service.guestCount) && (service.guestCount ?? 0) > 0);
}

export const MIN_ORDER_FOOD_ITEMS = 3;
export const MAX_ORDER_FOOD_ITEMS = 150;

export function createEmptyCustomerDetails(): OrderCustomerDetails {
  return {
    customerName: '',
    phoneNumber: '',
    ceremonyType: '',
    eventDate: getTodayOrderDateString(),
    eventLocation: '',
    additionalNotes: '',
  };
}
