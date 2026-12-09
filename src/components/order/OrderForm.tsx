import {
  CEREMONY_SUGGESTIONS_TA,
  LOCATION_SUGGESTIONS_TA,
} from '../../data/eventSuggestions';
import { TA } from '../../i18n/ta';
import type { OrderCustomerDetails, OrderValidationErrors } from '../../models/order';
import {
  isValidCalendarDate,
  isValidIndianMobile,
  ORDER_FIELD_LIMITS,
} from '../../services/orderValidation';
import { SuggestionField, TextAreaField, TextField } from '../ui/FormFields';
import { Icon } from '../ui/Icon';

interface OrderFormProps {
  customer: OrderCustomerDetails;
  errors: OrderValidationErrors;
  onChange: (updated: OrderCustomerDetails) => void;
}

export function OrderForm({ customer, errors, onChange }: OrderFormProps) {
  const updateField = <K extends keyof OrderCustomerDetails>(
    field: K,
    value: OrderCustomerDetails[K]
  ) => {
    onChange({
      ...customer,
      [field]: value,
    });
  };

  const isNameValid = customer.customerName.trim().length >= 2;
  const isPhoneValid = isValidIndianMobile(customer.phoneNumber);
  const isCeremonyValid = customer.ceremonyType.trim().length > 0;
  const isDateValid = isValidCalendarDate(customer.eventDate);
  const isLocationValid = customer.eventLocation.trim().length > 0;

  return (
    <div className="order-form-compact-stack">
      <h2 className="sr-only" data-order-stage-heading tabIndex={-1}>{TA.orderForm.stepDetailsTitle}</h2>

      {/* 1. Customer Info Glass Card */}
      <section className="glass-detail-card order-card-stagger-1">
        <div className="glass-detail-head">
          <span className="glass-step-num"><Icon name="user" size={18} /></span>
          <h3 className="glass-detail-title">{TA.orderForm.customerCardTitle}</h3>
          {isNameValid && isPhoneValid ? (
            <span className="section-done-pill">
              <Icon name="check" size={13} />
              <span>{TA.orderForm.fieldDoneBadge}</span>
            </span>
          ) : null}
        </div>

        <div className="form-grid form-grid-two">
          <TextField
            id="order-customer-name"
            label={TA.orderForm.customerNameLabel}
            icon="user"
            required
            isValidFilled={isNameValid}
            value={customer.customerName}
            onChange={(val) => updateField('customerName', val)}
            maxLength={ORDER_FIELD_LIMITS.customerName}
            placeholder={TA.orderForm.customerNamePlaceholder}
            error={errors.customerName}
            autoComplete="name"
          />

          <TextField
            id="order-phone"
            label={TA.orderForm.phoneLabel}
            icon="phone"
            type="tel"
            inputMode="tel"
            required
            isValidFilled={isPhoneValid}
            value={customer.phoneNumber}
            onChange={(val) => updateField('phoneNumber', val)}
            maxLength={ORDER_FIELD_LIMITS.phoneNumber}
            placeholder={TA.orderForm.phonePlaceholder}
            error={errors.phoneNumber}
            autoComplete="tel"
          />
        </div>
      </section>

      {/* 2. Ceremony & Event Date Glass Card */}
      <section className="glass-detail-card order-card-stagger-2">
        <div className="glass-detail-head">
          <span className="glass-step-num"><Icon name="calendar" size={18} /></span>
          <h3 className="glass-detail-title">{TA.orderForm.eventCardTitle}</h3>
          {isCeremonyValid && isDateValid ? (
            <span className="section-done-pill">
              <Icon name="check" size={13} />
              <span>{TA.orderForm.fieldDoneBadge}</span>
            </span>
          ) : null}
        </div>

        <SuggestionField
          id="order-ceremony"
          label={TA.orderForm.ceremonyLabel}
          icon="utensils"
          required
          isValidFilled={isCeremonyValid}
          value={customer.ceremonyType}
          onChange={(val) => updateField('ceremonyType', val)}
          maxLength={ORDER_FIELD_LIMITS.ceremonyType}
          placeholder={TA.orderForm.ceremonyPlaceholder}
          error={errors.ceremonyType}
          suggestions={CEREMONY_SUGGESTIONS_TA}
          mode="replace"
        />

        <TextField
          id="order-event-date"
          label={TA.orderForm.eventDateLabel}
          icon="calendar"
          type="date"
          required
          isValidFilled={isDateValid}
          value={customer.eventDate}
          onChange={(val) => updateField('eventDate', val)}
          error={errors.eventDate}
        />
      </section>

      {/* 3. Location & Notes Glass Card */}
      <section className="glass-detail-card order-card-stagger-3">
        <div className="glass-detail-head">
          <span className="glass-step-num"><Icon name="mapPin" size={18} /></span>
          <h3 className="glass-detail-title">{TA.orderForm.venueCardTitle}</h3>
          {isLocationValid ? (
            <span className="section-done-pill">
              <Icon name="check" size={13} />
              <span>{TA.orderForm.fieldDoneBadge}</span>
            </span>
          ) : null}
        </div>

        <SuggestionField
          id="order-location"
          label={TA.orderForm.locationLabel}
          icon="mapPin"
          required
          isValidFilled={isLocationValid}
          value={customer.eventLocation}
          onChange={(val) => updateField('eventLocation', val)}
          maxLength={ORDER_FIELD_LIMITS.eventLocation}
          placeholder={TA.orderForm.locationPlaceholder}
          error={errors.eventLocation}
          suggestions={LOCATION_SUGGESTIONS_TA}
          mode="prefix"
        />

        <TextAreaField
          id="order-notes"
          label={TA.orderForm.notesLabel}
          icon="note"
          optional
          isValidFilled={customer.additionalNotes.trim().length > 0}
          value={customer.additionalNotes}
          onChange={(val) => updateField('additionalNotes', val)}
          maxLength={ORDER_FIELD_LIMITS.additionalNotes}
          error={errors.additionalNotes}
          placeholder={TA.orderForm.notesPlaceholder}
        />
      </section>
    </div>
  );
}
