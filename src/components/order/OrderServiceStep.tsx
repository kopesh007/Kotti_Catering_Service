import { TA } from '../../i18n/ta';
import type { OrderService } from '../../models/order';
import { Button } from '../ui/Button';
import { TextField } from '../ui/FormFields';
import { Icon } from '../ui/Icon';

type OrderServiceStepProps =
  | { step: 'service'; chosen?: OrderService; onChoose: (service: OrderService['type']) => void; onBack: () => void }
  | { step: 'guests'; guestInput: string; guestError?: string; onChange: (value: string) => void; onBack: () => void };

const options = [
  { type: 'contract', icon: 'utensils', label: TA.orderService.contract, help: TA.orderService.contractHelp },
  { type: 'labour', icon: 'chefHat', label: TA.orderService.labour, help: TA.orderService.labourHelp },
] as const;

export function OrderServiceStep(props: OrderServiceStepProps) {
  const labels = TA.orderService;
  return (
    <div className="customer-service-scene" data-stage={props.step} key={props.step}>
      <img className="customer-service-photo" alt="" aria-hidden="true" decoding="async"
        src={props.step === 'service' ? './images/spices-backdrop.jpg' : './images/tamil-heritage.jpg'} />
      <div className="section-stack customer-stage-panel customer-service-panel">
        <h2 className="section-heading" data-order-stage-heading tabIndex={-1}>
          {props.step === 'service' ? labels.title : labels.guestTitle}
        </h2>
        {props.step === 'service' ? (
          <div className="customer-service-options">
            {options.map(({ type, icon, label, help }) => (
              <button key={type} type="button" className="customer-service-option" data-service={type}
                aria-pressed={props.chosen?.type === type} onClick={() => props.onChoose(type)}>
                <span className="customer-service-icon"><Icon name={icon} size={23} /></span>
                <span><strong>{label}</strong><small>{help}</small></span>
              </button>
            ))}
          </div>
        ) : (
          <TextField id="order-guest-count" label={labels.guestLabel} inputMode="numeric" required
            value={props.guestInput} error={props.guestError} onChange={props.onChange} />
        )}
        <div className="customer-service-actions">
          <Button variant="outline" onClick={props.onBack}>
            <Icon name="arrowLeft" size={16} />
            <span>{props.step === 'service' ? TA.orderForm.editDetailsButton : labels.backToService}</span>
          </Button>
          {props.step === 'guests' ? <Button variant="primary" type="submit">{labels.toMeals}</Button> : null}
        </div>
      </div>
    </div>
  );
}

export function OrderServiceDetails({ service }: { service?: OrderService }) {
  if (!service) return null;
  const labels = TA.orderService;
  return (
    <p className="customer-service-details">
      <strong>{labels.serviceLabel}</strong>{' '}
      {service.type === 'contract' ? labels.contract : labels.labour}
      {service.type === 'contract' && service.guestCount ? ` · ${labels.guestDisplay(service.guestCount)}` : ''}
    </p>
  );
}
