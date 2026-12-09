import { TA } from '../../i18n/ta';
import type { CateringOrder } from '../../models/order';
import { formatTamilDate } from '../../services/orderService';
import { Button } from '../ui/Button';
import { Card, EmptyState, StatusBadge } from '../ui/Card';
import { Icon } from '../ui/Icon';

interface SavedOrderListProps {
  orders: CateringOrder[];
  onStartNewOrder: () => void;
  onEditOrder: (order: CateringOrder) => void;
  onViewSummary: (order: CateringOrder) => void;
  onRequestDeleteOrder: (order: CateringOrder) => void;
}

export function SavedOrderList({
  orders,
  onStartNewOrder,
  onEditOrder,
  onViewSummary,
  onRequestDeleteOrder,
}: SavedOrderListProps) {
  if (orders.length === 0) {
    return (
      <EmptyState
        icon="receipt"
        title={TA.home.emptyTitle}
        description={TA.home.emptyDescription}
        action={
          <Button variant="primary" onClick={onStartNewOrder}>
            <Icon name="plus" size={20} />
            <span>{TA.home.bannerButton}</span>
          </Button>
        }
      />
    );
  }

  return (
    <div className="order-list">
      {orders.map((order) => (
        <Card key={order.id} className="section-stack">
          <div className="page-title-row">
            <div>
              <h3 style={{ margin: 0, fontSize: 'var(--font-size-lg)', fontWeight: 800 }}>
                {order.customer.customerName}
              </h3>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 'var(--font-size-sm)',
                  fontWeight: 700,
                  color: 'var(--color-primary)',
                }}
              >
                {order.customer.ceremonyType} · {order.orderNumber}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <StatusBadge tone="info" icon="utensils">
                {order.selectedFoodIds.length} {TA.home.itemsCountSuffix}
              </StatusBadge>
              {order.usesSampleCatalog ? (
                <StatusBadge tone="sample">{TA.home.sampleOrderTag}</StatusBadge>
              ) : null}
            </div>
          </div>

          <div className="order-card-meta">
            <span>
              <strong>{TA.home.dateLabel}</strong> {formatTamilDate(order.customer.eventDate)}
            </span>
            <span>
              <strong>{TA.home.phoneLabel}</strong> {order.customer.phoneNumber}
            </span>
            <span style={{ gridColumn: '1 / -1' }}>
              <strong>{TA.home.placeLabel}</strong> {order.customer.eventLocation}
            </span>
          </div>

          <div className="btn-row">
            <Button variant="secondary" onClick={() => onViewSummary(order)}>
              <Icon name="receipt" size={18} />
              <span>{TA.home.viewSummaryButton}</span>
            </Button>
            <Button variant="outline" onClick={() => onEditOrder(order)}>
              <Icon name="edit" size={18} />
              <span>{TA.home.openOrderButton}</span>
            </Button>
            <Button
              variant="danger"
              onClick={() => onRequestDeleteOrder(order)}
              aria-label={`${TA.home.deleteOrderButton} — ${order.customer.customerName}`}
            >
              <Icon name="trash" size={18} />
              <span>{TA.home.deleteOrderButton}</span>
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
