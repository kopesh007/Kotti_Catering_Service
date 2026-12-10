import { normalizeCustomer, normalizeSelection } from './models/orderRecords';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from './components/ui/Button';
import { AlertBanner } from './components/ui/Card';
import type { AdminAuthService } from './services/adminAuthService';
import { AppHeader, UserBottomNav, type AppRoute } from './components/ui/Navigation';
import { ensureDatabaseReady } from './db/createDatabase';
import { TA } from './i18n/ta';
import { createStableId, type EntityId } from './models/common';
import type { DishRole } from './models/foodItem';
import { cloudRequest, listAdminCloudOrders } from './services/cloudApi';
import type { CateringOrder, OrderCustomerDetails, OrderDraft, OrderEditorStep } from './models/order';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { HomePage } from './pages/HomePage';
import { OrderEditorPage } from './pages/OrderEditorPage';
import { OrderSummaryPage } from './pages/OrderSummaryPage';
import { WelcomePage } from './pages/WelcomePage';
import { createOrUpdateOrder } from './services/orderService';
import {
  createEmptyCustomerDetails,
  isOrderServiceReady,
  MIN_ORDER_FOOD_ITEMS,
  validateOrderDetails,
} from './services/orderValidation';
import {
  CatalogRepository,
  defaultCatalogRepository,
  type CatalogSnapshot,
} from './storage/catalogRepository';
import { ACTIVE_DRAFT_ROW_ID, DraftRepository, defaultDraftRepository } from './storage/draftRepository';
import { MediaRepository, defaultMediaRepository } from './storage/mediaRepository';
import { OrderRepository, defaultOrderRepository } from './storage/orderRepository';

export interface AppDependencies {
  adminAuthService?: AdminAuthService;
  orderRepository?: OrderRepository;
  draftRepository?: DraftRepository;
  catalogRepository?: CatalogRepository;
  mediaRepository?: MediaRepository;
  onAuthenticateAdmin?: (
    email: string,
    password: string
  ) => Promise<{ error: string | null }>;
  onlineMode?: boolean;
  skipDbSeed?: boolean;
  initialRoute?: AppRoute;
}

function hasOrderDetails(customer: OrderCustomerDetails): boolean {
  return Boolean(
    customer.customerName.trim() ||
    customer.phoneNumber.trim() ||
    customer.ceremonyType.trim() ||
    customer.eventLocation.trim() ||
    customer.additionalNotes.trim() ||
    (customer.eventDate.trim() && customer.eventDate !== createEmptyCustomerDetails().eventDate)
  );
}

function detectInitialRouteFromLocation(): AppRoute {
  if (typeof window === 'undefined') return 'welcome';
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (
    hash === '#admin' ||
    hash === '#/admin' ||
    path.endsWith('/admin') ||
    params.get('portal') === 'admin'
  ) {
    return 'admin';
  }
  return 'welcome';
}

const THEME_STORAGE_KEY = 'kotti_customer_theme';
type CustomerTheme = 'light' | 'dark';

function readCustomerTheme(): CustomerTheme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const ACTIVE_SESSION_KEY = 'kotti_active_order_session_v1';
const SUMMARY_SESSION_KEY = 'kotti_active_summary_v1';

interface ActiveOrderSession {
  route: AppRoute;
  draftId?: EntityId;
  editingOrderId: EntityId | null;
  editingOrderUpdatedAt?: string;
  editorStep: OrderEditorStep;
  editorCategoryId: EntityId | 'all';
  editorDishRole: DishRole | null;
  editorFoodPreview: boolean;
  customer: OrderCustomerDetails;
  selectedFoodIds: EntityId[];
}

function readActiveOrderSession(): ActiveOrderSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveOrderSession>;
    if (!parsed || !parsed.customer) return null;
    const customer = normalizeCustomer(parsed.customer);
    const step = parsed.editorStep;
    const editorStep = step === 'food' && isOrderServiceReady(customer.service) ? step
      : step === 'guests' && customer.service?.type === 'contract' ? step
      : step === 'service' || step === 'food' ? 'service' : 'details';
    return {
      route: parsed.route === 'order-editor' ? 'order-editor' : 'welcome',
      draftId: typeof parsed.draftId === 'string' ? parsed.draftId : undefined,
      editingOrderId: typeof parsed.editingOrderId === 'string' ? parsed.editingOrderId : null,
      editingOrderUpdatedAt: typeof parsed.editingOrderUpdatedAt === 'string' ? parsed.editingOrderUpdatedAt : undefined,
      editorStep,
      editorCategoryId: typeof parsed.editorCategoryId === 'string' ? parsed.editorCategoryId : 'all',
      editorDishRole: typeof parsed.editorDishRole === 'string' ? parsed.editorDishRole : null,
      editorFoodPreview: Boolean(parsed.editorFoodPreview),
      customer,
      selectedFoodIds: normalizeSelection(parsed.selectedFoodIds),
    };
  } catch {
    return null;
  }
}

function writeActiveOrderSession(session: ActiveOrderSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

function clearActiveOrderSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readSummaryId(): string | null {
  try {
    return window.sessionStorage.getItem(SUMMARY_SESSION_KEY);
  } catch {
    return null;
  }
}

function rememberSummary(id: string | null): void {
  try {
    if (id) window.sessionStorage.setItem(SUMMARY_SESSION_KEY, id);
    else window.sessionStorage.removeItem(SUMMARY_SESSION_KEY);
  } catch {
    // A blocked session store does not prevent saving the order locally.
  }
}

export function App({
  adminAuthService,
  orderRepository = defaultOrderRepository,
  draftRepository = defaultDraftRepository,
  catalogRepository = defaultCatalogRepository,
  mediaRepository = defaultMediaRepository,
  onAuthenticateAdmin,
  onlineMode = false,
  skipDbSeed = false,
  initialRoute,
}: AppDependencies) {
  const [initialSession] = useState<ActiveOrderSession | null>(() => {
    if (initialRoute || detectInitialRouteFromLocation() === 'admin') return null;
    return readActiveOrderSession();
  });

  const [initialSummaryId] = useState(() =>
    initialRoute || initialSession || detectInitialRouteFromLocation() === 'admin' ? null : readSummaryId(),
  );

  const [catalog, setCatalog] = useState<CatalogSnapshot>(() =>
    onlineMode ? { categories: [], items: [], isSampleOnly: false } : catalogRepository.getSyncSampleCatalog()
  );
  const [theme, setTheme] = useState<CustomerTheme>(readCustomerTheme);
  const changeTheme = (next: CustomerTheme) => {
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // The selected theme still applies for this session.
    }
  };

  const [route, setRoute] = useState<AppRoute>(
    () =>
      initialRoute ??
      (detectInitialRouteFromLocation() === 'admin'
        ? 'admin'
        : initialSummaryId ? 'summary' : initialSession?.route ?? 'welcome')
  );
  const [orders, setOrders] = useState<CateringOrder[]>([]);
  const [startupState, setStartupState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [startupAttempt, setStartupAttempt] = useState(0);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<OrderDraft | null>(null);
  const [draftId, setDraftId] = useState<EntityId>(() => initialSession
    ? initialSession.draftId ?? (onlineMode ? createStableId('draft') : ACTIVE_DRAFT_ROW_ID)
    : createStableId('draft'));

  const [editingOrderId, setEditingOrderId] = useState<EntityId | null>(
    () => initialSession?.editingOrderId ?? null
  );
  const [editingOrderUpdatedAt, setEditingOrderUpdatedAt] = useState(initialSession?.editingOrderUpdatedAt);
  const [editorStep, setEditorStep] = useState<OrderEditorStep>(
    () => initialSession?.editorStep ?? 'details'
  );
  const [editorCategoryId, setEditorCategoryId] = useState<EntityId | 'all'>(
    () => initialSession?.editorCategoryId ?? 'all'
  );
  const [editorDishRole, setEditorDishRole] = useState<DishRole | null>(
    () => initialSession?.editorDishRole ?? null
  );
  const [editorFoodPreview, setEditorFoodPreview] = useState(
    () => initialSession?.editorFoodPreview ?? false
  );
  const [draftCustomer, setDraftCustomer] = useState<OrderCustomerDetails>(
    () => initialSession?.customer ?? createEmptyCustomerDetails()
  );
  const [draftFoodIds, setDraftFoodIds] = useState<EntityId[]>(
    () => initialSession?.selectedFoodIds ?? []
  );
  const [activeSummaryOrder, setActiveSummaryOrder] = useState<CateringOrder | null>(null);
  const summarySnapshotIds = new Set(activeSummaryOrder?.selectedFoodSnapshots.map(({ foodId }) => foodId));
  const summaryNeedsCatalog = route === 'summary' && activeSummaryOrder !== null &&
    activeSummaryOrder.selectedFoodIds.some((id) => !summarySnapshotIds.has(id));
  const isChoosingFood = route === 'order-editor' && editorStep === 'food';
  const requiresCloudCatalog = onlineMode && (route === 'home' || isChoosingFood || summaryNeedsCatalog);
  const [summarySavedBanner, setSummarySavedBanner] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const savingOrder = useRef(false);
  const draftWrite = useRef(Promise.resolve());
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [adminOrders, setAdminOrders] = useState<CateringOrder[]>([]);
  const [adminOrdersStatus, setAdminOrdersStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const adminSessionVersion = useRef(0);
  const adminOrderRequest = useRef(0);
  const pendingAdminLogout = useRef<Promise<boolean> | null>(null);
  const clearAdminSession = useCallback(() => {
    adminSessionVersion.current += 1;
    setAdminEmail(null);
    setAdminOrders([]);
    setAdminOrdersStatus('loading');
  }, []);
  const logoutAdminSession = useCallback(() => {
    pendingAdminLogout.current ??= (async () => {
      if (onlineMode) {
        const response = await cloudRequest('logout', { method: 'POST' }).catch(() => null);
        if (!response?.ok) {
          setStorageError(TA.cloud.adminLogoutFailed);
          return false;
        }
      }
      clearAdminSession();
      setStorageError(null);
      return true;
    })().finally(() => { pendingAdminLogout.current = null; });
    return pendingAdminLogout.current;
  }, [clearAdminSession, onlineMode]);

  useEffect(() => {
    if (route !== 'admin' && adminEmail) void logoutAdminSession();
  }, [route, adminEmail, logoutAdminSession]);

  useEffect(() => {
    if (!requiresCloudCatalog) return;
    let active = true;
    setCatalogState('loading');
    void catalogRepository.getCatalog({ includeInactive: false }).then((snapshot) => {
      if (!active) return;
      setCatalog(snapshot);
      setCatalogState('ready');
    }).catch(() => {
      if (active) setCatalogState('failed');
    });
    return () => { active = false; };
  }, [catalogRepository, requiresCloudCatalog, catalogAttempt]);

  const refreshUserCatalog = useCallback(async () => {
    try {
      setCatalog(await catalogRepository.getCatalog({ includeInactive: false }));
    } catch {
      setStorageError(TA.home.storageUnavailable);
    }
  }, [catalogRepository]);

  const refreshOrders = useCallback(async () => {
    const ordersRes = await orderRepository.listOrders();
    if (ordersRes.ok && ordersRes.data) {
      setOrders(ordersRes.data);
      setStorageError(null);
    } else if (ordersRes.errorMessage) {
      setStorageError(ordersRes.errorMessage);
    }
  }, [orderRepository]);

  const refreshAdminOrders = useCallback(async () => {
    if (!onlineMode) {
      await refreshOrders();
      return;
    }
    const version = adminSessionVersion.current;
    const request = ++adminOrderRequest.current;
    setAdminOrdersStatus((status) => status === 'failed' ? 'loading' : status);
    const result = await listAdminCloudOrders();
    if (adminSessionVersion.current !== version) return;
    if (result.sessionExpired) {
      clearAdminSession();
      setStorageError(TA.cloud.adminSessionExpired);
      return;
    }
    if (request !== adminOrderRequest.current) return;
    if (result.ok && result.data) {
      setAdminOrders(result.data);
      setAdminOrdersStatus('ready');
    } else {
      setAdminOrdersStatus('failed');
    }
  }, [onlineMode, refreshOrders, clearAdminSession]);

  useEffect(() => {
    if (!onlineMode || !adminEmail) return;
    const refresh = () => { void refreshAdminOrders(); };
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [onlineMode, adminEmail, refreshAdminOrders]);

  const navStateRef = useRef({
    route,
    editorStep,
    editorCategoryId,
    editorDishRole,
    editorFoodPreview,
    serviceType: draftCustomer.service?.type,
  });
  navStateRef.current = {
    route,
    editorStep,
    editorCategoryId,
    editorDishRole,
    editorFoodPreview,
    serviceType: draftCustomer.service?.type,
  };

  const pushHistoryGuard = useCallback(() => {
    if (typeof window === 'undefined' || initialRoute) return;
    try {
      window.history.pushState({ kottiNav: true }, '', window.location.href);
    } catch {
      // Ignore restricted history environments
    }
  }, [initialRoute]);

  // Restore draft and order state independently of the published catalog.
  useEffect(() => {
    let active = true;
    async function hydrate() {
      if (onlineMode) {
        if (initialSummaryId) {
          const result = await orderRepository.getOrderById(initialSummaryId);
          if (!active) return;
          if (!result.ok) throw new Error(TA.cloud.serviceUnavailable);
          const saved = result.data ?? null;
          setActiveSummaryOrder(saved);
          if (saved) setOrders([saved]);
          else rememberSummary(null);
        }
        if (active) setStartupState('ready');
        return;
      }
      if (!skipDbSeed) {
        await ensureDatabaseReady();
      }
      const [loadedCatalog, ordersRes, draftRes] = await Promise.all([
        catalogRepository.getCatalog({ includeInactive: false }),
        orderRepository.listOrders(),
        draftRepository.loadDraft(),
      ]);
      if (!active) return;
      if (!ordersRes.ok || !draftRes.ok) throw new Error(TA.home.storageUnavailable);

      if (loadedCatalog) setCatalog(loadedCatalog);
      if (ordersRes.ok && ordersRes.data) {
        setOrders(ordersRes.data);
        if (initialSummaryId) {
          const previousSummary = ordersRes.data.find((order) => order.id === initialSummaryId) ?? null;
          setActiveSummaryOrder(previousSummary);
          if (!previousSummary) rememberSummary(null);
        }
        setStorageError(null);
      } else if (ordersRes.errorMessage) {
        setStorageError(ordersRes.errorMessage);
      }
      if (draftRes.ok && draftRes.data && (draftRes.data.editingOrderId ||
          draftRes.data.selectedFoodIds.length > 0 || hasOrderDetails(draftRes.data.customer))) {
        setActiveDraft(draftRes.data);
      }
      setStartupState('ready');
    }
    void hydrate().catch(() => {
      if (active) setStartupState('failed');
    });
    return () => {
      active = false;
    };
  }, [catalogRepository, orderRepository, draftRepository, skipDbSeed, startupAttempt, initialSummaryId, onlineMode]);

  // Sync active order session to sessionStorage immediately (survives page refresh until session ends)
  useEffect(() => {
    if (startupState !== 'ready' || route !== 'order-editor') return;

    writeActiveOrderSession({
      route: 'order-editor',
      draftId,
      editingOrderId,
      editingOrderUpdatedAt,
      editorStep,
      editorCategoryId,
      editorDishRole,
      editorFoodPreview,
      customer: draftCustomer,
      selectedFoodIds: draftFoodIds,
    });
  }, [
    startupState,
    route,
    draftId,
    editingOrderId,
    editingOrderUpdatedAt,
    editorStep,
    editorCategoryId,
    editorDishRole,
    editorFoodPreview,
    draftCustomer,
    draftFoodIds,
  ]);

  const persistDraft = useCallback((draft: OrderDraft) => {
    draftWrite.current = draftWrite.current.then(async () => {
      const result = await draftRepository.saveDraft(draft);
      if (result.ok) {
        setActiveDraft(draft);
        return;
      }
      if (result.errorCode === 'DRAFT_FINALIZED') {
        setActiveDraft((current) => current?.draftId === draft.draftId ? null : current);
      }
      setStorageError(result.errorMessage ?? TA.home.storageUnavailable);
    }).catch(() => setStorageError(TA.home.storageUnavailable));
  }, [draftRepository]);

  const inProgressDraft = useCallback((): OrderDraft | null => {
    if (!editingOrderId && draftFoodIds.length === 0 && !hasOrderDetails(draftCustomer)) return null;
    return {
      draftId,
      editingOrderId,
      editingOrderUpdatedAt,
      customer: draftCustomer,
      selectedFoodIds: draftFoodIds,
      updatedAt: new Date().toISOString(),
    };
  }, [draftId, editingOrderId, editingOrderUpdatedAt, draftCustomer, draftFoodIds]);

  useEffect(() => {
    if (typeof window === 'undefined' || initialRoute) return;
    const handlePopState = () => {
      if (savingOrder.current) return;
      const hashRoute = detectInitialRouteFromLocation();
      if (hashRoute === 'admin') {
        setRoute('admin');
        return;
      }

      const cur = navStateRef.current;
      if (cur.route === 'admin' && adminEmail) {
        void logoutAdminSession().then((ended) => {
          if (ended) {
            rememberSummary(null);
            setRoute('welcome');
          } else {
            window.history.replaceState(null, '', '#/admin');
          }
        });
        return;
      }

      if (cur.route === 'order-editor' && cur.editorStep === 'food') {
        if (cur.editorFoodPreview) {
          setEditorFoodPreview(false);
          return;
        }
        if (cur.editorDishRole !== null) {
          setEditorDishRole(null);
          return;
        }
        if (cur.editorCategoryId !== 'all') {
          setEditorCategoryId('all');
          return;
        }
        setEditorStep(cur.serviceType === 'contract' ? 'guests' : 'service');
        return;
      }
      if (cur.route === 'order-editor' && (cur.editorStep === 'guests' || cur.editorStep === 'service')) {
        setEditorStep(cur.editorStep === 'guests' ? 'service' : 'details');
        return;
      }

      if (cur.route !== 'welcome') {
        if (cur.route === 'order-editor') {
          const current = inProgressDraft();
          if (current) persistDraft(current);
        }
        rememberSummary(null);
        setRoute('welcome');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [initialRoute, inProgressDraft, persistDraft, adminEmail, logoutAdminSession]);

  useEffect(() => {
    if (startupState !== 'ready' || route !== 'order-editor' || isSavingOrder) return;
    const flush = () => {
      const draft = !savingOrder.current && inProgressDraft();
      if (draft) persistDraft(draft);
    };
    const timer = window.setTimeout(flush, 250);
    const flushOnExit = () => {
      window.clearTimeout(timer);
      flush();
    };
    window.addEventListener('pagehide', flushOnExit);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flushOnExit);
    };
  }, [startupState, route, isSavingOrder, inProgressDraft, persistDraft]);

  const navigateToPortal = (nextRoute: AppRoute, finishingSave = false) => {
    if (savingOrder.current && !finishingSave) return;
    if (nextRoute !== 'summary') rememberSummary(null);
    if (!finishingSave && route === 'order-editor' && nextRoute !== route) {
      const current = inProgressDraft();
      if (current) persistDraft(current);
    }
    if (typeof window !== 'undefined' && !initialRoute) {
      if (nextRoute === 'admin' && window.location.hash !== '#/admin') {
        window.location.hash = '#/admin';
      } else {
        if (window.location.hash) {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}`
          );
        }
        if (nextRoute !== 'welcome' && route === 'welcome') {
          pushHistoryGuard();
        }
      }
    }
    setRoute(nextRoute);
  };

  const returnToWelcome = () => {
    if (route !== 'admin' || !adminEmail) {
      navigateToPortal('welcome');
      return;
    }
    void logoutAdminSession().then((ended) => {
      if (ended) navigateToPortal('welcome');
    });
  };

  const handleStepChange = (next: OrderEditorStep) => {
    if (savingOrder.current) return;
    if (next !== editorStep && (
      (next === 'service' && editorStep === 'details') ||
      (next === 'guests' && editorStep === 'service') ||
      (next === 'food' && editorStep !== 'food')
    )) {
      pushHistoryGuard();
    }
    setEditorStep(next);
  };

  const handleSelectCategory = (next: EntityId | 'all') => {
    if (savingOrder.current) return;
    if (next !== 'all' && editorCategoryId === 'all') {
      pushHistoryGuard();
    }
    setEditorCategoryId(next);
  };

  const handleSelectDishRole = (next: DishRole | null) => {
    if (savingOrder.current) return;
    if (next !== null && editorDishRole === null) {
      pushHistoryGuard();
    }
    setEditorDishRole(next);
  };

  const handleChangeFoodPreview = (next: boolean) => {
    if (savingOrder.current) return;
    if (next && !editorFoodPreview) {
      pushHistoryGuard();
    }
    setEditorFoodPreview(next);
  };

  const startFreshOrder = (preselectedFoodIds: EntityId[] = []) => {
    setDraftId(createStableId('draft'));
    setEditingOrderId(null);
    setEditingOrderUpdatedAt(undefined);
    setEditorStep('details');
    setEditorCategoryId('all');
    setEditorDishRole(null);
    setEditorFoodPreview(false);
    setDraftCustomer(createEmptyCustomerDetails());
    setDraftFoodIds(preselectedFoodIds);
    navigateToPortal('order-editor');
  };

  const resumeSavedDraft = () => {
    if (!activeDraft) {
      startFreshOrder();
      return;
    }
    setDraftId(activeDraft.draftId ?? (onlineMode ? createStableId('draft') : ACTIVE_DRAFT_ROW_ID));
    setEditingOrderId(activeDraft.editingOrderId);
    setEditingOrderUpdatedAt(activeDraft.editingOrderUpdatedAt);
    setEditorStep('details');
    setEditorCategoryId('all');
    setEditorDishRole(null);
    setEditorFoodPreview(false);
    setDraftCustomer(activeDraft.customer);
    setDraftFoodIds(activeDraft.selectedFoodIds);
    navigateToPortal('order-editor');
  };

  const discardSavedDraft = async () => {
    await draftWrite.current;
    const result = await draftRepository.clearDraft(activeDraft?.draftId);
    if (!result.ok) {
      setStorageError(result.errorMessage ?? TA.home.storageUnavailable);
      return;
    }
    clearActiveOrderSession();
    setActiveDraft(null);
  };

  const openOrderForEdit = (order: CateringOrder) => {
    setDraftId(createStableId('draft'));
    setEditingOrderId(order.id);
    setEditingOrderUpdatedAt(order.updatedAt);
    setEditorStep('details');
    setEditorCategoryId('all');
    setEditorDishRole(null);
    setEditorFoodPreview(false);
    setDraftCustomer({ ...order.customer });
    setDraftFoodIds([...order.selectedFoodIds]);
    navigateToPortal('order-editor');
  };

  const handleSaveOrder = async (
    customer: OrderCustomerDetails,
    selectedFoodIds: EntityId[]
  ) => {
    if (savingOrder.current) return;
    if (!isOrderServiceReady(customer.service)) {
      setEditorStep('service');
      return;
    }
    savingOrder.current = true;
    setIsSavingOrder(true);
    setStorageError(null);
    try {
      const existing = editingOrderId ? await orderRepository.getOrderById(editingOrderId) : null;
      if (existing && (!existing.ok || !existing.data)) {
        setStorageError(existing.errorMessage ?? TA.summary.noActiveOrderTitle);
        return;
      }
      const latestCatalog = await catalogRepository.getCatalog();
      setCatalog(latestCatalog);
      const currentIds = new Set(latestCatalog.items.map((item) => item.id));
      const historicalIds = new Set(existing?.data?.selectedFoodSnapshots.map((item) => item.foodId) ?? []);
      const stillAvailable = selectedFoodIds.filter((id) => currentIds.has(id) || historicalIds.has(id));
      if (stillAvailable.length !== selectedFoodIds.length) {
        setDraftFoodIds(stillAvailable);
        setStorageError(TA.orderForm.catalogChanged);
        return;
      }
      const builtOrder = createOrUpdateOrder({
        existingOrder: existing?.data,
        existingOrderCount: orders.length,
        customer,
        selectedFoodIds,
        categories: latestCatalog.categories,
        items: latestCatalog.items,
        usesSampleCatalog: latestCatalog.isSampleOnly,
      });

      if (onlineMode && !existing?.data) {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(draftId));
        const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
        builtOrder.id = `order_${hex.slice(0, 32)}`;
      }
      if (builtOrder.selectedFoodIds.length < MIN_ORDER_FOOD_ITEMS) {
        setStorageError(TA.orderForm.minimumFoods);
        return;
      }

      await draftWrite.current;
      const result = await orderRepository.finalizeOrder(builtOrder, draftId, editingOrderUpdatedAt ?? existing?.data?.updatedAt);
      if (!result.ok || !result.data) {
        if (result.errorCode === 'DRAFT_FINALIZED') {
          setActiveDraft((current) => current?.draftId === draftId ? null : current);
        }
        setStorageError(result.errorMessage ?? (onlineMode ? TA.cloud.serviceUnavailable : TA.home.storageUnavailable));
        return;
      }

      clearActiveOrderSession();
      setActiveDraft(null);
      const saved = result.data;
      setOrders((current) => [saved, ...current.filter((order) => order.id !== saved.id)]);
      setEditorStep('details');
      setEditorCategoryId('all');
      setEditorDishRole(null);
      setEditorFoodPreview(false);
      setStorageError(null);
      setActiveSummaryOrder(saved);
      rememberSummary(saved.id);
      setSummarySavedBanner(true);
      navigateToPortal('summary', true);
    } catch {
      setStorageError(onlineMode ? TA.cloud.serviceUnavailable : TA.home.storageUnavailable);
    } finally {
      savingOrder.current = false;
      setIsSavingOrder(false);
    }
  };

  const handleDeleteOrder = async (orderId: string): Promise<boolean> => {
    if (onlineMode) {
      const version = adminSessionVersion.current;
      try {
        const result = await cloudRequest('admin-orders', { method: 'DELETE' }, { id: orderId });
        if (!result.ok) throw new Error('Cloud order delete failed.');
        if (adminSessionVersion.current !== version) return false;
        adminOrderRequest.current += 1;
        setAdminOrders((current) => current.filter(({ id }) => id !== orderId));
        setAdminOrdersStatus('ready');
        return true;
      } catch {
        if (adminSessionVersion.current === version) setStorageError(TA.cloud.serviceUnavailable);
        return false;
      }
    }
    const res = await orderRepository.deleteOrder(orderId);
    if (!res.ok) {
      setStorageError(res.errorMessage ?? TA.home.storageUnavailable);
      return false;
    }
    await refreshOrders();
    if (activeSummaryOrder?.id === orderId) {
      setActiveSummaryOrder(null);
    }
    return true;
  };

  const canShowEntryPage = onlineMode && (route === 'welcome' || route === 'admin');
  if (!canShowEntryPage && startupState !== 'ready') {
    return (
      <main className="app-main section-stack" aria-busy={startupState === 'loading'}>
        {startupState === 'loading' ? <p role="status">{TA.app.loading}</p> : (
          <>
            <AlertBanner tone="error">{onlineMode ? TA.cloud.serviceUnavailable : TA.home.storageUnavailable}</AlertBanner>
            <Button onClick={() => {
              setStartupState('loading');
              setStartupAttempt((attempt) => attempt + 1);
            }}>{TA.home.retryStorage}</Button>
          </>
        )}
      </main>
    );
  }

  if (route === 'welcome') {
    return (
      <WelcomePage
        theme={theme}
        onChangeTheme={changeTheme}
        onEnterUserPortal={() => startFreshOrder()}
        onEnterAdminPortal={() => navigateToPortal('admin')}
        onBrowseMenu={() => navigateToPortal('home')}
      />
    );
  }

  const editingOrder = editingOrderId ? orders.find((order) => order.id === editingOrderId) : undefined;
  const liveFoodIds = new Set(catalog.items.map((item) => item.id));
  const archivedSelections = editingOrder?.selectedFoodSnapshots.filter((item) => !liveFoodIds.has(item.foodId)) ?? [];
  const isAdminRoute = route === 'admin';
  const catalogNotice = requiresCloudCatalog && catalogState !== 'ready' ? (
    <section className="section-stack" aria-busy={catalogState === 'loading'}>
      {catalogState === 'loading' ? <p role="status">{TA.app.loading}</p> : (
        <>
          <AlertBanner tone="error">{TA.cloud.serviceUnavailable}</AlertBanner>
          <Button onClick={() => {
            setCatalogState('loading');
            setCatalogAttempt((attempt) => attempt + 1);
          }}>{TA.home.retryStorage}</Button>
        </>
      )}
    </section>
  ) : null;

  return (
    <div
      className={isAdminRoute ? 'app-shell app-shell-admin' :
        `app-shell app-shell-customer${isChoosingFood ? ' customer-food-workspace' : ''}`}
      data-theme={isAdminRoute ? undefined : theme}
    >
      <a href="#main-content" className="skip-link">
        {TA.app.skipToContent}
      </a>

      <AppHeader
        isAdminRoute={isAdminRoute}
        onGoPortalIndex={returnToWelcome}
      />

      <main id="main-content" className="app-main" tabIndex={-1}>
        {isAdminRoute && storageError ? <AlertBanner tone="error">{storageError}</AlertBanner> : null}
        {isAdminRoute ? (
          <AdminPortalPage
            adminAuthService={adminAuthService}
            catalogRepository={catalogRepository}
            mediaRepository={mediaRepository}
            orders={onlineMode ? adminOrders : orders}
            ordersStatus={onlineMode ? adminOrdersStatus : 'ready'}
            onRefreshOrders={refreshAdminOrders}
            onDeleteOrder={handleDeleteOrder}
            isAuthenticated={Boolean(adminEmail)}
            adminEmail={adminEmail}
            onAuthenticated={(email) => {
              adminSessionVersion.current += 1;
              setStorageError(null);
              setAdminEmail(email);
            }}
            onLogout={logoutAdminSession}
            onCatalogUpdated={refreshUserCatalog}
            onBackToPortalIndex={returnToWelcome}
            onAuthenticateWithBackend={onAuthenticateAdmin}
          />
        ) : route !== 'order-editor' && catalogNotice ? (
          catalogNotice
        ) : (
          <>
            {storageError && !isChoosingFood ? (
              <p className="field-error" role="alert" style={{ marginBottom: '12px' }}>
                {storageError}
              </p>
            ) : null}

            {route === 'home' ? (
              <HomePage
                categories={catalog.categories}
                items={catalog.items}
                isSampleCatalog={catalog.isSampleOnly}
                onStartNewOrderWithFoods={(foodIds) => {
                  const hasInProgress =
                    draftFoodIds.length > 0 || hasOrderDetails(draftCustomer);
                  if (hasInProgress) {
                    setEditorCategoryId('all');
                    setEditorDishRole(null);
                    setEditorFoodPreview(false);
                    handleStepChange('details');
                    navigateToPortal('order-editor');
                    return;
                  }
                  startFreshOrder(foodIds);
                }}
              />
            ) : null}

            {route === 'order-editor' ? (
              <OrderEditorPage
                isEditingExisting={Boolean(editingOrderId)}
                isSaving={isSavingOrder}
                archivedSelections={archivedSelections}
                customer={draftCustomer}
                selectedFoodIds={draftFoodIds}
                categories={catalog.categories}
                items={catalog.items}
                catalogNotice={catalogNotice}
                saveError={storageError}
                isSampleCatalog={catalog.isSampleOnly}
                activeDraft={activeDraft}
                onResumeDraft={resumeSavedDraft}
                onDiscardDraft={() => {
                  void discardSavedDraft();
                }}
                onChangeCustomer={setDraftCustomer}
                onChangeSelectedFoodIds={(ids) => { if (!savingOrder.current) setDraftFoodIds(ids); }}
                onSaveOrder={(customer, foodIds) => {
                  void handleSaveOrder(customer, foodIds);
                }}
                activeStep={editorStep}
                onStepChange={handleStepChange}
                activeCategoryId={editorCategoryId}
                onSelectCategory={handleSelectCategory}
                activeDishRole={editorDishRole}
                onSelectDishRole={handleSelectDishRole}
                showFoodPreview={editorFoodPreview}
                onChangeFoodPreview={handleChangeFoodPreview}
                onCancel={() => navigateToPortal('home')}
              />
            ) : null}

            {route === 'summary' ? (
              <OrderSummaryPage
                order={activeSummaryOrder}
                categories={catalog.categories}
                items={catalog.items}
                savedBanner={summarySavedBanner}
                onEditOrder={openOrderForEdit}
                onStartNewOrder={() => startFreshOrder()}
                onBrowseMenu={() => navigateToPortal('home')}
              />
            ) : null}
          </>
        )}
      </main>

      {!isAdminRoute ? (
        <UserBottomNav
          activeRoute={route}
          activeEditorStep={editorStep}
          foodSelection={isChoosingFood ? {
            count: draftFoodIds.length,
            onEditDetails: () => handleStepChange('details'),
          } : undefined}
          onNavigate={(nextRoute) => {
            if (nextRoute === 'order-editor') {
              if (route === 'order-editor') {
                handleStepChange('details');
                return;
              }
              const hasInProgress =
                route === 'home' &&
                (draftFoodIds.length > 0 || hasOrderDetails(draftCustomer));
              if (hasInProgress) {
                handleStepChange('details');
                navigateToPortal('order-editor');
                return;
              }
              startFreshOrder();
              return;
            }
            if (
              nextRoute === 'home' &&
              route === 'order-editor' &&
              validateOrderDetails(draftCustomer, {
                allowPastDate: Boolean(editingOrderId),
              }).isValid
            ) {
              if (editorStep === 'details') handleStepChange('service');
              return;
            }
            setSummarySavedBanner(false);
            navigateToPortal(nextRoute);
          }}
        />
      ) : null}
    </div>
  );
}

export default App;
