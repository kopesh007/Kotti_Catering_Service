import { foodItemsForMeals, getFoodMealAssignments } from '../services/mealAssignments';
import { useEffect, useRef, useState } from 'react';
import { createOrUpdateOrder, groupOrderFoodByCategory } from '../services/orderService';
import { createEmptyCustomerDetails } from '../services/orderValidation';
import { defaultAdminAuthService, type AdminAuthService } from '../services/adminAuthService';
import { DishGroupManager } from '../components/admin/DishGroupManager';
import { SampleFoodSelector } from '../components/order/SampleFoodSelector';
import { SelectedFoodSummarySection } from '../components/order/OrderSummaryCard';
import { AdminEmailLoginForm, AdminLoginForm } from '../components/admin/AdminComponents';
import { AdminOrderList } from '../components/admin/AdminOrderList';
import { FoodCategoryManager } from '../components/admin/FoodCategoryManager';
import { FoodItemManager } from '../components/admin/FoodItemManager';
import { Button } from '../components/ui/Button';
import { AlertBanner, StatusBadge } from '../components/ui/Card';
import { Icon, type IconName } from '../components/ui/Icon';
import { TA } from '../i18n/ta';
import type {
  CreateFoodCategoryInput,
  UpdateFoodCategoryInput,
} from '../models/category';
import type { EntityId } from '../models/common';
import type {
  CreateFoodItemInput,
  UpdateFoodItemInput,
} from '../models/foodItem';
import type { CateringOrder } from '../models/order';
import { CloudCatalogRepository } from '../storage/cloudCatalogRepository';
import type { CatalogRepository, CatalogSnapshot } from '../storage/catalogRepository';
import type { DbResult } from '../db/dbDriver';
import type { MediaRepository } from '../storage/mediaRepository';

type AdminTab = 'orders' | 'categories' | 'groups' | 'items' | 'preview';
type LoadStatus = 'loading' | 'ready' | 'failed';
const emptyCatalog: CatalogSnapshot = { categories: [], items: [], isSampleOnly: false };

const adminSections: { id: AdminTab; label: string; icon: IconName }[] = [
  { id: 'orders', label: TA.admin.ordersTab, icon: 'receipt' },
  { id: 'categories', label: TA.admin.categoriesTab, icon: 'calendar' },
  { id: 'groups', label: TA.admin.catalog.groupsTab, icon: 'layers' },
  { id: 'items', label: TA.admin.itemsTab, icon: 'utensils' },
  { id: 'preview', label: TA.admin.catalog.previewTab, icon: 'note' },
];

interface AdminPortalPageProps {
  adminAuthService?: AdminAuthService;
  catalogRepository: CatalogRepository;
  mediaRepository: MediaRepository;
  orders: CateringOrder[];
  ordersStatus: LoadStatus;
  onRefreshOrders: () => Promise<void> | void;
  onDeleteOrder: (orderId: string) => Promise<boolean>;
  isAuthenticated: boolean;
  adminEmail?: string | null;
  onAuthenticated: (email: string) => void;
  onLogout: () => Promise<boolean>;
  onCatalogUpdated: () => Promise<void> | void;
  onBackToPortalIndex: () => void;
  onAuthenticateWithBackend?: (
    email: string,
    password: string
  ) => Promise<{ error: string | null }>;
}

export function AdminPortalPage({
  adminAuthService = defaultAdminAuthService,
  catalogRepository,
  mediaRepository,
  orders,
  ordersStatus,
  onRefreshOrders,
  onDeleteOrder,
  isAuthenticated,
  adminEmail,
  onAuthenticated,
  onLogout,
  onCatalogUpdated,
  onBackToPortalIndex,
  onAuthenticateWithBackend,
}: AdminPortalPageProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [hasLocalCatalog, setHasLocalCatalog] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const cloudCatalog = catalogRepository instanceof CloudCatalogRepository ? catalogRepository : undefined;
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [accountMode, setAccountMode] = useState<'loading' | 'setup' | 'email' | 'legacy' | 'error'>(
    onAuthenticateWithBackend ? 'email' : 'loading'
  );
  const [selectedMealId, setSelectedMealId] = useState('');
  const [previewMeal, setPreviewMeal] = useState('all');
  const [previewIds, setPreviewIds] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<CatalogSnapshot | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<LoadStatus>('loading');
  const catalogRequest = useRef(0);
  const { categories: allCategories, items: allItems, version: catalogVersion } = catalog ?? emptyCatalog;

  const refreshAdminCatalog = async () => {
    const request = ++catalogRequest.current;
    setCatalogStatus('loading');
    try {
      const fullCatalog = await catalogRepository.getCatalog({ includeInactive: true });
      if (request !== catalogRequest.current) return;
      setCatalog((current) => (fullCatalog.version ?? 0) >= (current?.version ?? 0) ? fullCatalog : current);
      setCatalogStatus('ready');
    } catch {
      if (request === catalogRequest.current) setCatalogStatus('failed');
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setCatalog(null);
      setCatalogStatus('loading');
      return;
    }
    void refreshAdminCatalog();
    void onRefreshOrders();
    return () => { catalogRequest.current += 1; };
  }, [isAuthenticated, catalogRepository]);

  useEffect(() => {
    if (!isAuthenticated || !cloudCatalog) return;
    let cancelled = false;
    void cloudCatalog.hasLocalMenuChanges().then((available) => {
      if (!cancelled) setHasLocalCatalog(available);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [isAuthenticated, cloudCatalog]);

  const publishLocalCatalog = async () => {
    if (!cloudCatalog || isImporting) return;
    setIsImporting(true);
    setCatalogError(null);
    setStatusMessage(null);
    try {
      const result = await cloudCatalog.importLocalMenu();
      await refreshAdminCatalog();
      await onCatalogUpdated();
      setHasLocalCatalog(await cloudCatalog.hasLocalMenuChanges());
      if (result.failed) setCatalogError(TA.cloud.importFailed(result.failed));
      else setStatusMessage(TA.cloud.importDone(result.uploaded));
    } catch {
      setCatalogError(TA.cloud.serviceUnavailable);
    } finally {
      setIsImporting(false);
    }
  };

  useEffect(() => {
    if (onAuthenticateWithBackend || isAuthenticated) return;
    let cancelled = false;
    void adminAuthService.getLocalAccountMode()
      .then((mode) => { if (!cancelled) setAccountMode(mode); })
      .catch(() => { if (!cancelled) setAccountMode('error'); });
    return () => { cancelled = true; };
  }, [adminAuthService, isAuthenticated, onAuthenticateWithBackend]);

  const signIn = (email: string) => {
    setStatusMessage(TA.admin.success.loginDone);
    onAuthenticated(email);
  };

  const handleEmailLogin = async (email: string, password: string) => {
    if (onAuthenticateWithBackend) {
      const result = await onAuthenticateWithBackend(email, password);
      if (result.error) return result;
    } else {
      const result = accountMode === 'setup'
        ? await adminAuthService.setupFirstAdmin(password, password, undefined, email)
        : await adminAuthService.verifyPasscode(password, undefined, email);
      if (!result.ok) {
        if (accountMode === 'setup') setAccountMode(await adminAuthService.getLocalAccountMode());
        return { error: result.remainingLockoutSeconds
          ? `${result.errorMessage} (${result.remainingLockoutSeconds} ${TA.admin.secondsSuffix})`
          : result.errorMessage ?? TA.admin.accountSetupFailed };
      }
    }
    setAccountMode('email');
    signIn(email);
    return { error: null };
  };

  const syncBothCatalogs = async () => {
    await refreshAdminCatalog();
    await onCatalogUpdated();
  };

  const applyCatalogResult = async (result: DbResult<unknown>) => {
    if (!result.ok) {
      if (result.errorCode === 'CONFLICT') await refreshAdminCatalog();
      setCatalogError(result.errorMessage ?? TA.home.storageErrorTitle);
      return false;
    }
    setCatalogError(null);
    await syncBothCatalogs();
    return true;
  };

  const handleCreateCategory = async (input: CreateFoodCategoryInput) => {
    return applyCatalogResult(await catalogRepository.createCategory(input));
  };

  const handleUpdateCategory = async (input: UpdateFoodCategoryInput, expectedVersion = catalogVersion) => {
    const result = cloudCatalog ? await cloudCatalog.updateCategory(input, expectedVersion)
      : await catalogRepository.updateCategory(input);
    return applyCatalogResult(result);
  };

  const handleDeleteCategory = async (categoryId: EntityId, expectedVersion = catalogVersion) => {
    const result = cloudCatalog ? await cloudCatalog.deleteCategory(categoryId, expectedVersion)
      : await catalogRepository.deleteCategory(categoryId);
    return applyCatalogResult(result);
  };

  const handleCreateItem = async (input: CreateFoodItemInput) => {
    return applyCatalogResult(await catalogRepository.createFoodItem(input));
  };

  const handleUpdateItem = async (input: UpdateFoodItemInput, expectedVersion = catalogVersion) => {
    const result = cloudCatalog ? await cloudCatalog.updateFoodItem(input, expectedVersion)
      : await catalogRepository.updateFoodItem(input);
    return applyCatalogResult(result);
  };

  const handleDeleteItem = async (itemId: EntityId, expectedVersion = catalogVersion) => {
    const result = cloudCatalog ? await cloudCatalog.deleteFoodItem(itemId, expectedVersion)
      : await catalogRepository.deleteFoodItem(itemId);
    return applyCatalogResult(result);
  };

  const selectedMeal = allCategories.find((meal) => meal.id === selectedMealId) ?? allCategories[0];
  const customerMeals = allCategories.filter((meal) => meal.isActive);
  const customerItems = foodItemsForMeals(allItems, customerMeals);
  const previewGroups = activeTab === 'preview' && previewIds.length > 0
    ? groupOrderFoodByCategory(createOrUpdateOrder({
        customer: createEmptyCustomerDetails(),
        selectedFoodIds: previewIds,
        categories: customerMeals,
        items: customerItems,
        existingOrderCount: 0,
        usesSampleCatalog: false,
      }), customerMeals, customerItems)
    : [];

  const itemCountByCategory = allItems.reduce<Record<EntityId, number>>((acc, item) => {
    for (const { categoryId } of getFoodMealAssignments(item)) {
      acc[categoryId] = (acc[categoryId] ?? 0) + 1;
    }
    return acc;
  }, {});

  const totals: Partial<Record<AdminTab, number>> = {
    orders: orders.length,
    categories: allCategories.length,
    items: allItems.length,
  };

  const returnButton = (
    <Button variant="outline" onClick={onBackToPortalIndex}>
      <Icon name="arrowLeft" size={17} />
      <span>{TA.nav.backToPortalIndex}</span>
    </Button>
  );

  if (!isAuthenticated) {
    return (
      <div className="admin-ui admin-auth no-print">
        <div className="admin-return">{returnButton}</div>
        {statusMessage === TA.admin.success.loggedOut ? <AlertBanner tone="success">{statusMessage}</AlertBanner> : null}
        <div className="admin-auth-layout">
          <div className="admin-auth-brand">
            <div className="admin-auth-brand-content">
              <img src="./app-icon-192.png?v=emblem" width="70" height="70" alt="" />
              <p className="admin-brand-name">{TA.brand.name}</p>
              <p className="admin-brand-role">{TA.brand.role}</p>
              <span className="admin-brand-divider" aria-hidden="true" />
              <p className="admin-brand-tagline">{TA.brand.tagline}</p>
            </div>
          </div>
          <div className="admin-auth-panel">
            {accountMode === 'loading' ? <p role="status">{TA.admin.preparing}</p>
          : accountMode === 'error' ? <AlertBanner tone="error">{TA.admin.accountSetupFailed}</AlertBanner>
          : accountMode === 'legacy' ? (
              <AdminLoginForm onSubmit={async (passcode) => {
                const result = await adminAuthService.verifyPasscode(passcode);
                if (result.ok) signIn(TA.admin.authenticatedBadge);
                return {
                  error: result.ok ? null : result.errorMessage ?? TA.admin.accountSetupFailed,
                  lockoutSeconds: result.remainingLockoutSeconds,
                };
              }} />
            )
          : <AdminEmailLoginForm setup={accountMode === 'setup'} acceptsBusinessId={Boolean(onAuthenticateWithBackend)} onSubmit={handleEmailLogin} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-ui admin-workspace">
      <header className="admin-masthead no-print">
        <div>
          <h2>{TA.admin.adminWorkspace}</h2>
          <p>{TA.admin.workspaceHelp}</p>
        </div>
        <div className="admin-account">
          <StatusBadge tone="success" icon="shield">{adminEmail ?? TA.admin.authenticatedBadge}</StatusBadge>
          {cloudCatalog ? <StatusBadge tone="info">{TA.cloud.adminStorage}</StatusBadge> : null}
          <div className="admin-account-actions">
            {returnButton}
            <Button variant="outline" disabled={isLoggingOut} onClick={async () => {
              setIsLoggingOut(true);
              setStatusMessage(null);
              try {
                if (await onLogout()) setStatusMessage(TA.admin.success.loggedOut);
              } finally {
                setIsLoggingOut(false);
              }
            }}>
              <Icon name="lock" size={16} />
              <span>{TA.admin.logoutButton}</span>
            </Button>
          </div>
        </div>
      </header>
      <div className="admin-workspace-nav no-print" role="tablist" aria-label={TA.admin.portalTitle}
        onKeyDown={(event) => {
          const index = adminSections.findIndex((section) => section.id === activeTab);
          const nextIndex = event.key === 'ArrowRight' ? (index + 1) % adminSections.length
            : event.key === 'ArrowLeft' ? (index + adminSections.length - 1) % adminSections.length
            : event.key === 'Home' ? 0 : event.key === 'End' ? adminSections.length - 1 : -1;
          if (nextIndex < 0) return;
          event.preventDefault();
          const next = adminSections[nextIndex].id;
          setCatalogError(null);
          setActiveTab(next);
          document.getElementById(`admin-tab-${next}`)?.focus();
        }}>
        {adminSections.map(({ id, label, icon }) => (
          <button key={id} id={`admin-tab-${id}`} data-section={id}
            type="button" role="tab" aria-selected={activeTab === id}
            aria-controls="admin-active-panel" tabIndex={activeTab === id ? 0 : -1}
            onClick={() => { setCatalogError(null); setActiveTab(id); }}>
            <span className="admin-nav-icon"><Icon name={icon} size={19} /></span>
            <span className="admin-nav-label">{label}</span>
            {totals[id] !== undefined ? <span className="admin-nav-count">{totals[id]}</span> : null}
          </button>
        ))}
      </div>
      {catalogError ? <div className="no-print"><AlertBanner tone="error">{catalogError}</AlertBanner></div> : null}
      {catalogStatus === 'failed' ? (
        <div className="no-print">
          <AlertBanner tone="error">
            <p>{cloudCatalog ? TA.cloud.adminCatalogUnavailable : TA.home.storageUnavailable}</p>
            <Button variant="outline" onClick={() => void refreshAdminCatalog()}>{TA.home.retryStorage}</Button>
          </AlertBanner>
        </div>
      ) : null}
      {cloudCatalog && statusMessage ? <AlertBanner tone="success">{statusMessage}</AlertBanner> : null}
      {hasLocalCatalog ? (
        <AlertBanner tone="info" title={TA.cloud.importTitle}>
          <Button variant="outline" disabled={isImporting} onClick={() => void publishLocalCatalog()}>
            <Icon name="image" size={17} />
            <span>{isImporting ? TA.cloud.importing : TA.cloud.importButton}</span>
          </Button>
        </AlertBanner>
      ) : null}

      <div key={activeTab} id="admin-active-panel" className="admin-tab-content section-stack"
        role="tabpanel" aria-labelledby={`admin-tab-${activeTab}`}>
          {activeTab === 'orders' && ordersStatus === 'failed' ? (
            <AlertBanner tone="error">
              <p>{TA.cloud.adminOrdersUnavailable}</p>
              <Button variant="outline" onClick={() => void onRefreshOrders()}>{TA.home.retryStorage}</Button>
            </AlertBanner>
          ) : activeTab === 'orders' && ordersStatus === 'loading' ? (
            <p role="status">{TA.app.loading}</p>
          ) : activeTab === 'orders' ? (
            <AdminOrderList
              orders={orders}
              categories={allCategories}
              items={allItems}
              onDeleteOrder={onDeleteOrder}
            />
          ) : !catalog ? (
            catalogStatus === 'loading' ? <p role="status">{TA.app.loading}</p> : null
          ) : activeTab === 'categories' ? (
            <FoodCategoryManager
              catalogVersion={catalogVersion}
              categories={allCategories}
              itemCountByCategory={itemCountByCategory}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
              onDeleteCategory={handleDeleteCategory}
            />
          ) : activeTab === 'groups' ? (
            selectedMeal ? (
              <div className="section-stack">
                <label className="field-group admin-group-picker">
                  <span className="field-label">{TA.admin.catalog.mealLabel}</span>
                  <select className="field-input" value={selectedMeal.id}
                    onChange={(event) => { setCatalogError(null); setSelectedMealId(event.target.value); }}>
                    {allCategories.map((meal) => <option key={meal.id} value={meal.id}>{meal.nameTa}</option>)}
                  </select>
                </label>
                <DishGroupManager key={selectedMeal.id} category={selectedMeal} catalogVersion={catalogVersion} onUpdate={handleUpdateCategory} />
              </div>
            ) : <AlertBanner tone="info">{TA.admin.categoryManager.emptyDesc}</AlertBanner>
          ) : activeTab === 'preview' ? (
            <div className="section-stack">
              <p>{TA.admin.catalog.previewHelp}</p>
              <SampleFoodSelector
                categories={customerMeals}
                items={customerItems}
                activeCategoryId={previewMeal}
                onSelectCategory={setPreviewMeal}
                selectedFoodIds={previewIds}
                onToggleFoodItem={(id) => setPreviewIds((ids) =>
                  ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id])}
                onClearSelection={() => setPreviewIds([])}
              />
              {previewGroups.length > 0 ? <SelectedFoodSummarySection groups={previewGroups} usesSampleCatalog={false} /> : null}
            </div>
          ) : (
            <FoodItemManager
              catalogVersion={catalogVersion}
              categories={allCategories}
              items={allItems}
              mediaRepository={mediaRepository}
              onCreateItem={handleCreateItem}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
            />
          )}
      </div>
    </div>
  );
}
