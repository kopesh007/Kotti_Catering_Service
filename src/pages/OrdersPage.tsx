import { useState } from 'react';
import { SavedOrderList } from '../components/order/SavedOrderList';
import { Button } from '../components/ui/Button';
import { AlertBanner, Card, ModalConfirm, StatusBadge } from '../components/ui/Card';
import { Icon } from '../components/ui/Icon';
import { TA } from '../i18n/ta';
import type { CateringOrder, OrderDraft } from '../models/order';

interface OrdersPageProps {
  orders: CateringOrder[];
  activeDraft: OrderDraft | null;
  storageError: string | null;
  statusMessage: string | null;
  onStartNewOrder: () => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onEditOrder: (order: CateringOrder) => void;
  onViewSummary: (order: CateringOrder) => void;
  onDeleteOrder: (orderId: string) => void;
}

export function OrdersPage({
  orders,
  activeDraft,
  storageError,
  statusMessage,
  onStartNewOrder,
  onResumeDraft,
  onDiscardDraft,
  onEditOrder,
  onViewSummary,
  onDeleteOrder,
}: OrdersPageProps) {
  const [pendingDeleteOrder, setPendingDeleteOrder] = useState<CateringOrder | null>(null);

  return (
    <div className="section-stack page-enter">
      <div className="page-title-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h2 className="page-title">{TA.home.savedOrdersTitle}</h2>
          <StatusBadge tone="info">{orders.length}</StatusBadge>
        </div>

        <Button variant="primary" onClick={onStartNewOrder}>
          <Icon name="plus" size={18} />
          <span>{TA.nav.newOrder}</span>
        </Button>
      </div>

      {statusMessage ? <AlertBanner tone="success">{statusMessage}</AlertBanner> : null}

      {storageError ? (
        <AlertBanner tone="error" title={TA.home.storageErrorTitle}>
          {storageError}
        </AlertBanner>
      ) : null}

      {activeDraft ? (
        <Card className="section-stack">
          <div className="page-title-row">
            <span style={{ fontWeight: 700, fontSize: 'var(--font-size-sm)' }}>
              {TA.home.resumeDraftTitle}
            </span>
            <div className="btn-row">
              <Button variant="primary" onClick={onResumeDraft}>
                <Icon name="edit" size={16} />
                <span>{TA.home.resumeDraftButton}</span>
              </Button>
              <Button variant="outline" onClick={onDiscardDraft}>
                <span>{TA.home.discardDraftButton}</span>
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <SavedOrderList
        orders={orders}
        onStartNewOrder={onStartNewOrder}
        onEditOrder={onEditOrder}
        onViewSummary={onViewSummary}
        onRequestDeleteOrder={setPendingDeleteOrder}
      />

      <p className="subtle-caption">{TA.app.localOnlyShort}</p>

      <ModalConfirm
        open={Boolean(pendingDeleteOrder)}
        title={TA.home.confirmDeleteTitle}
        description={TA.home.confirmDeleteBody}
        confirmLabel={TA.home.confirmDeleteYes}
        cancelLabel={TA.home.confirmDeleteNo}
        onCancel={() => setPendingDeleteOrder(null)}
        onConfirm={() => {
          if (pendingDeleteOrder) {
            onDeleteOrder(pendingDeleteOrder.id);
          }
          setPendingDeleteOrder(null);
        }}
      />
    </div>
  );
}
