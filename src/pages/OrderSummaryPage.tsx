import { OrderServiceDetails } from '../components/order/OrderServiceStep';
import { useState } from 'react';
import { OrderSummaryCard } from '../components/order/OrderSummaryCard';
import { Button } from '../components/ui/Button';
import { AlertBanner, EmptyState } from '../components/ui/Card';
import { Icon } from '../components/ui/Icon';
import { TA } from '../i18n/ta';
import type { FoodCategory } from '../models/category';
import type { FoodItem } from '../models/foodItem';
import type { CateringOrder } from '../models/order';
import {
  downloadOrderListHtml,
  printOrderList,
  shareOrderTemplate,
} from '../services/orderExportService';

interface OrderSummaryPageProps {
  order: CateringOrder | null;
  categories: FoodCategory[];
  items: FoodItem[];
  savedBanner: boolean;
  onEditOrder: (order: CateringOrder) => void;
  onStartNewOrder: () => void;
  onBrowseMenu: () => void;
}

export function OrderSummaryPage({
  order,
  categories,
  items,
  savedBanner,
  onEditOrder,
  onStartNewOrder,
  onBrowseMenu,
}: OrderSummaryPageProps) {
  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'success' | 'info' | 'warning';
    message: string;
  } | null>(null);

  const [exporting, setExporting] = useState(false);

  if (!order) {
    return (
      <EmptyState
        icon="receipt"
        title={TA.summary.noActiveOrderTitle}
        description={TA.summary.noActiveOrderBody}
        action={
          <div className="btn-row" style={{ justifyContent: 'center' }}>
            <Button variant="primary" onClick={onStartNewOrder}>
              <Icon name="plus" size={18} />
              <span>{TA.summary.newOrderButton}</span>
            </Button>
            <Button variant="outline" onClick={onBrowseMenu}>
              <Icon name="utensils" size={18} />
              <span>{TA.summary.goHomeButton}</span>
            </Button>
          </div>
        }
      />
    );
  }

  const exportMenu = async (action: 'print' | 'download' | 'share') => {
    if (exporting) return;
    setExporting(true);
    setActionFeedback(null);
    try {
      if (action === 'print') {
        await printOrderList();
        return;
      }
      if (action === 'download') {
        await downloadOrderListHtml(order, categories, items);
        setActionFeedback({ tone: 'success', message: TA.summary.downloadedToast });
        return;
      }
      const result = await shareOrderTemplate(order, categories, items);
      if (result !== 'cancelled') {
        setActionFeedback({
          tone: 'success',
          message: result === 'shared' ? TA.summary.sharedToast : TA.summary.copiedToast,
        });
      }
    } catch {
      setActionFeedback({
        tone: 'warning',
        message: action === 'share' ? TA.summary.shareFailedToast
          : action === 'print' ? TA.summary.printFailedToast : TA.summary.downloadFailedToast,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="customer-summary section-stack page-enter">
      <div className="customer-masthead customer-summary-head no-print">
        <h2 className="page-title">{TA.summary.pageTitle}</h2>
        <Button variant="outline" className="customer-gold-button" onClick={onBrowseMenu}>
          <Icon name="utensils" size={18} />
          <span>{TA.summary.goHomeButton}</span>
        </Button>
      </div>

      {order.customer.service ? <div className="no-print"><OrderServiceDetails service={order.customer.service} /></div> : null}

      {savedBanner ? (
        <div className="no-print">
          <AlertBanner tone="success">{TA.orderForm.savedSuccessToast}</AlertBanner>
        </div>
      ) : null}

      {actionFeedback ? (
        <div className="no-print">
          <AlertBanner tone={actionFeedback.tone}>{actionFeedback.message}</AlertBanner>
        </div>
      ) : null}

      <section className="customer-summary-tools no-print" aria-label={TA.summary.exportTitle}>
        <div>
          <h3>{TA.summary.exportTitle}</h3>
          {exporting ? <p role="status">{TA.summary.preparingFile}</p> : null}
        </div>
        <div className="customer-summary-actions">
          <Button variant="primary" disabled={exporting} onClick={() => void exportMenu('share')}>
            <Icon name="share" size={18} />
            <span>{TA.summary.shareListButton}</span>
          </Button>
          <Button variant="outline" disabled={exporting} onClick={() => void exportMenu('download')}>
            <Icon name="download" size={18} />
            <span>{TA.summary.downloadHtmlButton}</span>
          </Button>
          <Button variant="outline" disabled={exporting} onClick={() => void exportMenu('print')}>
            <Icon name="printer" size={18} />
            <span>{TA.summary.printPreviewButton}</span>
          </Button>
        </div>
      </section>

      <OrderSummaryCard order={order} categories={categories} items={items} />

      <div className="customer-summary-followup no-print">
        <div className="btn-row">
          <Button variant="outline" onClick={() => onEditOrder(order)}>
            <Icon name="edit" size={16} />
            <span>{TA.summary.editOrderButton}</span>
          </Button>
          <Button variant="outline" onClick={onStartNewOrder}>
            <Icon name="plus" size={16} />
            <span>{TA.summary.newOrderButton}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
