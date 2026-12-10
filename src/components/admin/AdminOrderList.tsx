import { OrderServiceDetails } from '../order/OrderServiceStep';
import { useState } from 'react';
import { TA } from '../../i18n/ta';
import type { FoodCategory } from '../../models/category';
import type { FoodItem } from '../../models/foodItem';
import type { CateringOrder } from '../../models/order';
import {
  downloadOrderListHtml,
  printOrderList,
  shareOrderTemplate,
} from '../../services/orderExportService';
import { formatTamilDate, formatTamilDateTime } from '../../services/orderService';
import { OrderSummaryCard } from '../order/OrderSummaryCard';
import { Button } from '../ui/Button';
import { AlertBanner, Card, EmptyState, ModalConfirm, StatusBadge } from '../ui/Card';
import { Icon } from '../ui/Icon';

interface AdminOrderListProps {
  orders: CateringOrder[];
  categories: FoodCategory[];
  items: FoodItem[];
  onDeleteOrder: (orderId: string) => Promise<boolean>;
}

export function AdminOrderList({
  orders,
  categories,
  items,
  onDeleteOrder,
}: AdminOrderListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CateringOrder | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);

  const labels = TA.admin.ordersManager;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOrders = orders.filter((order) => {
    if (!normalizedQuery) return true;
    return (
      order.customer.customerName.toLowerCase().includes(normalizedQuery) ||
      order.orderNumber.toLowerCase().includes(normalizedQuery) ||
      order.customer.phoneNumber.toLowerCase().includes(normalizedQuery) ||
      order.customer.ceremonyType.toLowerCase().includes(normalizedQuery) ||
      order.customer.eventLocation.toLowerCase().includes(normalizedQuery)
    );
  });

  const exportFile = async (order: CateringOrder, action: 'print' | 'download' | 'share') => {
    if (exporting) return;
    setExporting(true);
    setStatusMessage(null);
    try {
      if (action === 'print') {
        await printOrderList();
        return;
      }
      if (action === 'download') {
        await downloadOrderListHtml(order, categories, items);
        setStatusMessage({ tone: 'success', text: TA.summary.downloadedToast });
        return;
      }
      const result = await shareOrderTemplate(order, categories, items);
      if (result !== 'cancelled') {
        setStatusMessage({ tone: 'success', text: result === 'shared' ? TA.summary.sharedToast : TA.summary.copiedToast });
      }
    } catch {
      setStatusMessage({
        tone: 'warning',
        text: action === 'share' ? TA.summary.shareFailedToast
          : action === 'print' ? TA.summary.printFailedToast : TA.summary.downloadFailedToast,
      });
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      if (await onDeleteOrder(pendingDelete.id)) {
        setStatusMessage({ tone: 'success', text: labels.deletedToast });
        setPendingDelete(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="section-stack">
      <div className="page-title-row">
        <h3 className="section-heading">{labels.sectionTitle}</h3>
        <StatusBadge tone="info">{orders.length}</StatusBadge>
      </div>

      {statusMessage ? <AlertBanner tone={statusMessage.tone}>{statusMessage.text}</AlertBanner> : null}

      <div className="search-box">
        <span className="search-box-icon" aria-hidden="true">
          <Icon name="search" size={18} />
        </span>
        <input
          type="search"
          className="search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
        />
      </div>

      {filteredOrders.length === 0 ? (
        <EmptyState
          icon="receipt"
          title={labels.emptyTitle}
          description={labels.emptyDesc}
        />
      ) : (
        <div className="order-list">
          {filteredOrders.map((order) => {
            const isExpanded = expandedOrderId === order.id;
            return (
              <Card key={order.id} className="section-stack">
                <div className="page-title-row">
                  <div>
                    <h4 style={{ margin: 0, fontSize: 'var(--font-size-lg)', fontWeight: 800 }}>
                      {order.customer.customerName}
                    </h4>
                    <p
                      style={{
                        margin: '2px 0 0',
                        fontSize: 'var(--font-size-xs)',
                        fontWeight: 700,
                        color: 'var(--color-indigo)',
                      }}
                    >
                      {order.customer.ceremonyType} · {order.orderNumber} · {formatTamilDateTime(order.updatedAt)}
                    </p>
                  </div>

                  <StatusBadge tone="info" icon="utensils">
                    {order.selectedFoodIds.length} {TA.home.itemsCountSuffix}
                  </StatusBadge>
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

                <OrderServiceDetails service={order.customer.service} />

                <div className="btn-row">
                  <Button
                    variant="secondary"
                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                  >
                    <Icon name="receipt" size={16} />
                    <span>
                      {isExpanded ? labels.hideFullListButton : labels.viewFullListButton}
                    </span>
                  </Button>

                  <Button
                    variant="outline"
                    disabled={exporting}
                    onClick={() => void exportFile(order, 'download')}
                  >
                    <Icon name="download" size={16} />
                    <span>{TA.summary.downloadHtmlButton}</span>
                  </Button>

                  <Button
                    variant="outline"
                    disabled={exporting}
                    onClick={() => void exportFile(order, 'share')}
                  >
                    <Icon name="share" size={16} />
                    <span>{TA.summary.shareListButton}</span>
                  </Button>

                  <Button
                    variant="danger"
                    onClick={() => setPendingDelete(order)}
                    aria-label={`${labels.deleteOrderButton} — ${order.customer.customerName}`}
                  >
                    <Icon name="trash" size={16} />
                    <span>{labels.deleteOrderButton}</span>
                  </Button>
                </div>

                {isExpanded ? (
                  <div className="section-stack" style={{ marginTop: '8px' }}>
                    <OrderSummaryCard order={order} categories={categories} items={items} />
                    <div className="btn-row no-print">
                      <Button
                        variant="primary"
                        disabled={exporting}
                        onClick={() => void exportFile(order, 'print')}
                      >
                        <Icon name="printer" size={16} />
                        <span>{TA.summary.printPreviewButton}</span>
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={exporting}
                        onClick={() => void exportFile(order, 'download')}
                      >
                        <Icon name="download" size={16} />
                        <span>{TA.summary.downloadHtmlButton}</span>
                      </Button>
                      <Button
                        variant="outline"
                        disabled={exporting}
                        onClick={() => void exportFile(order, 'share')}
                      >
                        <Icon name="share" size={16} />
                        <span>{TA.summary.shareListButton}</span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <ModalConfirm
        open={Boolean(pendingDelete)}
        title={labels.confirmDeleteTitle}
        description={labels.confirmDeleteBody}
        confirmLabel={labels.confirmDeleteYes}
        cancelLabel={labels.confirmDeleteNo}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
