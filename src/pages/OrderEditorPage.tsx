import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { OrderServiceDetails, OrderServiceStep } from '../components/order/OrderServiceStep';
import { OrderForm } from '../components/order/OrderForm';
import { SampleFoodSelector } from '../components/order/SampleFoodSelector';
import { Button } from '../components/ui/Button';
import { AlertBanner, Card, ModalConfirm, StatusBadge } from '../components/ui/Card';
import { FoodProductImage } from '../components/ui/FoodProductImage';
import { Icon } from '../components/ui/Icon';
import { getDishGroups, showsDishGroups } from '../services/dishGroups';
import { TA } from '../i18n/ta';
import { getMealEnglishName, type FoodCategory } from '../models/category';
import { CategoryLabel } from '../components/order/CategoryLabel';
import type { EntityId } from '../models/common';
import type { DishRole, FoodItem } from '../models/foodItem';
import type { OrderCustomerDetails, OrderDraft, OrderEditorStep, OrderService, OrderValidationErrors, SelectedFoodSnapshot } from '../models/order';
import {
  isOrderServiceReady,
  parseGuestCount,
  isValidCalendarDate,
  isValidIndianMobile,
  MAX_ORDER_FOOD_ITEMS,
  MIN_ORDER_FOOD_ITEMS,
  validateOrderDetails,
} from '../services/orderValidation';

interface OrderEditorPageProps {
  isEditingExisting: boolean;
  isSaving?: boolean;
  archivedSelections?: SelectedFoodSnapshot[];
  customer: OrderCustomerDetails;
  selectedFoodIds: EntityId[];
  categories: FoodCategory[];
  items: FoodItem[];
  catalogNotice?: ReactNode;
  saveError?: string | null;
  isSampleCatalog: boolean;
  activeDraft?: OrderDraft | null;
  onResumeDraft?: () => void;
  onDiscardDraft?: () => void;
  onChangeCustomer: (customer: OrderCustomerDetails) => void;
  onChangeSelectedFoodIds: (foodIds: EntityId[]) => void;
  onSaveOrder: (customer: OrderCustomerDetails, selectedFoodIds: EntityId[]) => void;
  activeStep?: OrderEditorStep;
  onStepChange?: (step: OrderEditorStep) => void;
  activeCategoryId?: EntityId | 'all';
  onSelectCategory?: (categoryId: EntityId | 'all') => void;
  activeDishRole?: DishRole | null;
  onSelectDishRole?: (role: DishRole | null) => void;
  showFoodPreview?: boolean;
  onChangeFoodPreview?: (show: boolean) => void;
}

export function OrderEditorPage({
  isEditingExisting,
  isSaving = false,
  archivedSelections = [],
  customer,
  selectedFoodIds,
  categories,
  items,
  catalogNotice,
  saveError,
  isSampleCatalog,
  activeDraft,
  onResumeDraft,
  onDiscardDraft,
  onChangeCustomer,
  onChangeSelectedFoodIds,
  onSaveOrder,
  activeStep,
  onStepChange,
  activeCategoryId: controlledCategoryId,
  onSelectCategory,
  activeDishRole: controlledDishRole,
  onSelectDishRole,
  showFoodPreview: controlledFoodPreview,
  onChangeFoodPreview,
}: OrderEditorPageProps) {
  const [internalStep, setInternalStep] = useState<OrderEditorStep>(activeStep ?? 'details');
  const [internalCategoryId, setInternalCategoryId] = useState<EntityId | 'all'>('all');
  const [internalFoodPreview, setInternalFoodPreview] = useState(false);
  const [guestInput, setGuestInput] = useState(() => customer.service?.type === 'contract'
    ? String(customer.service.guestCount ?? '') : '');
  const [guestError, setGuestError] = useState<string>();
  const [errors, setErrors] = useState<OrderValidationErrors>({});
  const [showErrorBanner, setShowErrorBanner] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const previousView = useRef('');

  const step = activeStep ?? internalStep;
  const activeCategoryId =
    controlledCategoryId !== undefined ? controlledCategoryId : internalCategoryId;
  const showFoodPreview =
    controlledFoodPreview !== undefined ? controlledFoodPreview : internalFoodPreview;

  const view = step !== 'food' ? step
    : showFoodPreview ? 'preview'
    : `${activeCategoryId}/${controlledDishRole ?? ''}`;

  useEffect(() => {
    const initialRender = previousView.current === '';
    previousView.current = view;
    if (initialRender) return;
    const heading = formRef.current?.querySelector<HTMLElement>('[data-order-stage-heading]');
    heading?.focus();
  }, [view]);

  useEffect(() => {
    if (showErrorBanner) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [showErrorBanner, step]);

  useEffect(() => {
    if (step === 'food' && saveError) {
      formRef.current?.querySelector('[data-order-save-error]')?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [step, saveError, showFoodPreview]);

  const saveNotice = saveError ? (
    <p className="field-error customer-save-error" role="alert" data-order-save-error>{saveError}</p>
  ) : null;

  const updateStep = (next: OrderEditorStep) => {
    setInternalStep(next);
    onStepChange?.(next);
  };

  const updateCategoryId = (next: EntityId | 'all') => {
    setInternalCategoryId(next);
    onSelectCategory?.(next);
  };

  const updateFoodPreview = (next: boolean) => {
    setInternalFoodPreview(next);
    onChangeFoodPreview?.(next);
  };

  const filledRequiredCount = [
    customer.customerName.trim().length >= 2,
    isValidIndianMobile(customer.phoneNumber),
    customer.ceremonyType.trim().length > 0,
    isValidCalendarDate(customer.eventDate),
    customer.eventLocation.trim().length > 0,
  ].filter(Boolean).length;

  const chosenIds = new Set(selectedFoodIds);
  const archived = archivedSelections.filter((item) => chosenIds.has(item.foodId));
  const eligibleCount = items.filter((item) => item.isAvailable && chosenIds.has(item.id)).length + archived.length;
  const itemsNeeded = Math.max(0, MIN_ORDER_FOOD_ITEMS - eligibleCount);
  const tooManyFoods = chosenIds.size > MAX_ORDER_FOOD_ITEMS;
  const atFoodLimit = chosenIds.size >= MAX_ORDER_FOOD_ITEMS;
  const foodLimitNotice = atFoodLimit || itemsNeeded > 0 ? (
    <p className="customer-order-minimum" id="order-food-limit" role="status">
      {atFoodLimit ? TA.orderForm.maximumFoods(MAX_ORDER_FOOD_ITEMS)
        : eligibleCount === 0 ? TA.orderForm.minimumFoods : TA.orderForm.moreFoodsNeeded(itemsNeeded)}
    </p>
  ) : null;

  const handleToggleFoodItem = (foodId: EntityId) => {
    const exists = selectedFoodIds.includes(foodId);
    if (!exists && atFoodLimit) return;
    const next = exists
      ? selectedFoodIds.filter((id) => id !== foodId)
      : [...selectedFoodIds, foodId];
    onChangeSelectedFoodIds(next);
  };

  const openMealCategories = () => {
    updateStep('food');
    updateCategoryId('all');
    onSelectDishRole?.(null);
    updateFoodPreview(false);
  };

  const handleServiceChoice = (type: OrderService['type']) => {
    if (type === 'labour') {
      onChangeCustomer({ ...customer, service: { type: 'labour' } });
      openMealCategories();
      return;
    }
    const existingCount = customer.service?.type === 'contract' ? customer.service.guestCount : undefined;
    setGuestInput(String(existingCount ?? ''));
    setGuestError(undefined);
    onChangeCustomer({ ...customer, service: { type: 'contract', guestCount: existingCount } });
    updateStep('guests');
  };

  const handleGuestInput = (value: string) => {
    setGuestInput(value);
    setGuestError(undefined);
    onChangeCustomer({ ...customer, service: { type: 'contract', guestCount: parseGuestCount(value) } });
  };

  const handleProceedToService = () => {
    const validation = validateOrderDetails(customer, {
      allowPastDate: isEditingExisting,
    });
    if (!validation.isValid) {
      setErrors(validation.errors);
      setShowErrorBanner(true);
      return;
    }
    setErrors({});
    setShowErrorBanner(false);
    updateStep('service');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (step === 'details') {
      handleProceedToService();
      return;
    }
    if (step === 'service') return;
    if (step === 'guests') {
      const count = parseGuestCount(guestInput);
      if (!count) {
        setGuestError(TA.orderService.guestError);
        formRef.current?.querySelector<HTMLInputElement>('#order-guest-count')?.focus();
        return;
      }
      onChangeCustomer({ ...customer, service: { type: 'contract', guestCount: count } });
      openMealCategories();
      return;
    }
    if (catalogNotice) return;
    if (!isOrderServiceReady(customer.service)) {
      updateStep('service');
      return;
    }
    if (itemsNeeded > 0 || tooManyFoods) return;
    const validation = validateOrderDetails(customer, {
      allowPastDate: isEditingExisting,
    });
    if (!validation.isValid) {
      setErrors(validation.errors);
      setShowErrorBanner(true);
      updateStep('details');
      return;
    }
    setErrors({});
    setShowErrorBanner(false);
    onSaveOrder(customer, selectedFoodIds);
  };

  const showDraftResumeBanner =
    Boolean(activeDraft) &&
    !isEditingExisting &&
    customer.customerName.trim().length === 0 &&
    customer.phoneNumber.trim().length === 0 &&
    selectedFoodIds.length === 0 &&
    Boolean(onResumeDraft) &&
    Boolean(onDiscardDraft);

  return (
    <form id="customer-order-form" ref={formRef} onSubmit={handleSubmit} className="order-editor-stage customer-editor section-stack" aria-busy={isSaving} noValidate>
      {step === 'details' ? (
        <div className="customer-masthead customer-order-head">
          <div>
            <h2 className="page-title">{isEditingExisting ? TA.orderForm.pageTitleEdit : TA.orderForm.pageTitleNew}</h2>
            <p>{TA.orderForm.heroSubtitle}</p>
          </div>
          <div className="customer-progress">
            <span id="customer-progress-label">{TA.orderForm.detailsProgressLabel}</span>
            <div className="customer-progress-values">
              <progress max={5} value={filledRequiredCount} aria-labelledby="customer-progress-label" />
              <strong>{filledRequiredCount}/5</strong>
            </div>
          </div>
        </div>
      ) : null}

      {showDraftResumeBanner ? (
        <AlertBanner tone="info" title={TA.home.resumeDraftTitle}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
            <Button variant="primary" onClick={onResumeDraft}>
              <Icon name="edit" size={16} />
              <span>{TA.home.resumeDraftButton}</span>
            </Button>
            <Button variant="outline" onClick={onDiscardDraft}>
              <span>{TA.home.discardDraftButton}</span>
            </Button>
          </div>
        </AlertBanner>
      ) : null}

      {step === 'details' ? (
        <div className="step-tabs colorful-step-tabs" role="tablist" aria-label={TA.orderForm.pageTitleNew}>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="step-tab-btn step-tab-btn-active"
            onClick={() => updateStep('details')}
          >
            <Icon name="user" size={16} />
            <span>{TA.orderForm.jumpDetailsTab}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={false}
            className="step-tab-btn"
            onClick={handleProceedToService}
          >
            <Icon name="layers" size={16} />
            <span>{TA.orderService.serviceLabel}</span>
          </button>
        </div>
      ) : null}

      {showErrorBanner ? (
        <AlertBanner tone="error">{TA.orderForm.fixErrorsBanner}</AlertBanner>
      ) : null}

      {step === 'food' && !catalogNotice && archived.length > 0 ? (
        <Card className="section-stack">
          <h3 className="section-heading">{TA.orderForm.archivedFoodsTitle}</h3>
          {archived.map((item) => (
            <div key={item.foodId} className="page-title-row">
              <span>{item.foodNameTa} · {item.categoryNameTa}</span>
              <Button variant="outline" size="sm" disabled={isSaving} onClick={() => handleToggleFoodItem(item.foodId)}
                aria-label={`${TA.home.deleteOrderButton} ${item.foodNameTa}`}>
                <Icon name="trash" size={16} />
              </Button>
            </div>
          ))}
        </Card>
      ) : null}

      {step === 'details' ? (
        <div className="section-stack customer-stage-panel">
          <OrderForm
            customer={customer}
            errors={errors}
            onChange={(updated) => {
              onChangeCustomer(updated);
              if (showErrorBanner) {
                const recheck = validateOrderDetails(updated, {
                  allowPastDate: isEditingExisting,
                });
                setErrors(recheck.errors);
                if (recheck.isValid) setShowErrorBanner(false);
              }
            }}
          />

          <div className="customer-details-actions">
            <Button type="submit" variant="primary">
              <Icon name="layers" size={16} />
              <span>{TA.orderService.toService}</span>
            </Button>
          </div>
        </div>
      ) : step === 'service' ? (
        <OrderServiceStep step="service" chosen={customer.service} onChoose={handleServiceChoice}
          onBack={() => updateStep('details')} />
      ) : step === 'guests' ? (
        <OrderServiceStep step="guests" guestInput={guestInput} guestError={guestError}
          onChange={handleGuestInput} onBack={() => updateStep('service')} />
      ) : catalogNotice ? (
        <div className="section-stack customer-stage-panel">
          <h2 className="section-heading" data-order-stage-heading tabIndex={-1}>{TA.foodSelector.mealPickerTitle}</h2>
          {saveNotice}
          {catalogNotice}
          <Button variant="outline" onClick={() => updateStep('service')}>{TA.orderService.editService}</Button>
        </div>
      ) : showFoodPreview ? (
        <div className="section-stack customer-stage-panel">
          <Card className="section-stack glass-detail-card customer-review">
            <div className="page-title-row">
              <div>
                <h2 className="section-heading" data-order-stage-heading tabIndex={-1}>
                  {TA.foodSelector.previewTitle}
                </h2>
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: 'var(--font-size-xs)',
                    color: 'var(--color-text-muted)',
                  }}
                >
                  {TA.foodSelector.previewSubtitle}
                </p>
              </div>
              <StatusBadge tone="info" icon="utensils">
                {selectedFoodIds.length} {TA.home.itemsCountSuffix}
              </StatusBadge>
            </div>

            <OrderServiceDetails service={customer.service} />

            {selectedFoodIds.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                {TA.foodSelector.emptyCategory}
              </p>
            ) : (
              <div className="customer-review-grid">
                {categories.map((meal) => {
                  const selected = items.filter((item) => item.categoryId === meal.id && selectedFoodIds.includes(item.id));
                  if (!selected.length) return null;
                  const groups = showsDishGroups(meal)
                    ? getDishGroups(meal).map((group) => ({
                        ...group,
                        items: selected.filter((item) => (item.dishRole ?? 'main') === group.id),
                      })).filter((group) => group.items.length > 0)
                    : [{ id: meal.id, nameTa: '', nameEn: undefined, items: selected }];
                  return (
                    <section key={meal.id} className="customer-review-meal">
                      <h3><Icon name="utensils" size={17} /> <span className="customer-review-title"><CategoryLabel tamil={meal.nameTa} english={getMealEnglishName(meal)} /></span> <span className="customer-review-count">{selected.length}</span></h3>
                      {groups.map((group) => (
                        <div key={group.id} className="customer-review-group">
                          {group.nameTa ? <h4><CategoryLabel tamil={group.nameTa} english={group.nameEn} /></h4> : null}
                          <ul>
                            {group.items.map((item) => (
                              <li key={item.id}>
                                <FoodProductImage imageRef={item.imageRef} imageAssetId={item.imageAssetId}
                                  alt="" size="sm" />
                                <span>{item.nameTa}</span>
                                <Button variant="outline" size="sm" onClick={() => handleToggleFoodItem(item.id)}
                                  aria-label={`${TA.home.deleteOrderButton} ${item.nameTa}`}>
                                  <Icon name="trash" size={16} />
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </section>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="customer-actionbar customer-review-actions">
            {saveNotice}
            {foodLimitNotice}
            <Button variant="outline" size="sm" onClick={() => updateFoodPreview(false)}>
              <span>{TA.foodSelector.continueSelectingButton}</span>
            </Button>

            <Button type="submit" variant="primary" size="sm" disabled={isSaving || itemsNeeded > 0 || tooManyFoods}
              aria-describedby={foodLimitNotice ? 'order-food-limit' : undefined}>
              <span>{TA.foodSelector.finalizeOrderButton}</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="section-stack customer-stage-panel">
          {activeCategoryId === 'all' ? (
            <div className="customer-meal-service">
              <OrderServiceDetails service={customer.service} />
              <Button variant="outline" size="sm" onClick={() => updateStep('service')}>{TA.orderService.editService}</Button>
            </div>
          ) : null}
          <SampleFoodSelector
            categories={categories}
            items={items}
            activeCategoryId={activeCategoryId}
            onSelectCategory={updateCategoryId}
            activeDishRole={controlledDishRole}
            onSelectDishRole={onSelectDishRole}
            selectedFoodIds={selectedFoodIds}
            onToggleFoodItem={handleToggleFoodItem}
            onClearSelection={() => setConfirmClear(true)}
            isSampleCatalog={isSampleCatalog}
            focusedView
          />

          <div className="customer-actionbar">
            {saveNotice}
            {foodLimitNotice}
            <div className="customer-selection-actions">
              {selectedFoodIds.length > 0 ? (
                <Button variant="primary" onClick={() => updateFoodPreview(true)}>
                  <Icon name="receipt" size={17} />
                  <span>{TA.foodSelector.previewSelectedButton}</span>
                </Button>
              ) : null}
              <Button type="submit" variant={selectedFoodIds.length > 0 ? 'outline' : 'primary'}
                aria-label={TA.orderForm.saveAndViewSummary} disabled={isSaving || itemsNeeded > 0 || tooManyFoods}
                aria-describedby={foodLimitNotice ? 'order-food-limit' : undefined}>
                <Icon name="check" size={16} />
                <span className={selectedFoodIds.length > 0 ? 'customer-wide-label' : undefined}>{TA.orderForm.saveAndViewSummary}</span>
                {selectedFoodIds.length > 0 ? <span className="customer-compact-label">{TA.orderForm.saveAndViewShort}</span> : null}
              </Button>
            </div>
          </div>
        </div>
      )}
      <ModalConfirm open={confirmClear} title={TA.foodSelector.clearSelection}
        description={TA.foodSelector.clearSelectionBody}
        confirmLabel={TA.foodSelector.clearSelection}
        cancelLabel={TA.home.confirmDeleteNo}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          onChangeSelectedFoodIds([]);
          setConfirmClear(false);
        }} />
    </form>
  );
}
