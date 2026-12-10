import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import type { AppRoute } from '../src/components/ui/Navigation';
import { initializeLocalDatabase } from '../src/db/createDatabase';
import { MemoryDbDriver } from '../src/db/memoryDbDriver';
import { TA } from '../src/i18n/ta';
import * as orderExports from '../src/services/orderExportService';
import {
  buildPrintableOrderHtml,
  formatOrderListText,
} from '../src/services/orderExportService';
import { AdminAuthService } from '../src/services/adminAuthService';
import { AdminCredentialRepository } from '../src/storage/adminCredentialRepository';
import { createOrUpdateOrder } from '../src/services/orderService';
import { getTodayOrderDateString, MAX_ORDER_FOOD_ITEMS } from '../src/services/orderValidation';
import { CloudCatalogRepository } from '../src/storage/cloudCatalogRepository';
import { CloudOrderService } from '../src/storage/cloudOrderService';
import { CatalogRepository } from '../src/storage/catalogRepository';
import { DraftRepository } from '../src/storage/draftRepository';
import { MediaRepository } from '../src/storage/mediaRepository';
import { OrderRepository } from '../src/storage/orderRepository';

async function renderIsolatedApp(
  initialRoute?: AppRoute,
  useLocalAdmin = false,
  onlineMode = false,
  configureCatalog?: (catalog: CatalogRepository) => void,
) {
  const db = new MemoryDbDriver();
  await initializeLocalDatabase(db);

  const orderRepository = new OrderRepository(db);
  const draftRepository = new DraftRepository(db);
  const catalogRepository = new CatalogRepository(db);
  configureCatalog?.(catalogRepository);
  const mediaRepository = new MediaRepository(db);

  return {
    db,
    catalogRepository,
    orderRepository,
    ...render(
      <App
        adminAuthService={new AdminAuthService(new AdminCredentialRepository(db))}
        orderRepository={orderRepository}
        draftRepository={draftRepository}
        catalogRepository={catalogRepository}
        mediaRepository={mediaRepository}
        onAuthenticateAdmin={useLocalAdmin ? undefined : async () => ({ error: null })}
        onlineMode={onlineMode}
        skipDbSeed
        initialRoute={initialRoute}
      />
    ),
  };
}

describe('M. ராஜி & A. கோட்டி Index Page, User Portal & Admin Portal', () => {
  beforeEach(() => {
    window.location.hash = '';
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('shows Index page with User and Admin buttons, and User Portal hides saved orders & admin tabs', async () => {
    await renderIsolatedApp();

    await waitFor(() => {
      expect(screen.getByText(TA.welcome.headline)).toBeTruthy();
    });

    expect(screen.getByRole('heading', { name: 'M. ராஜி & A. கோட்டி' })).toBeTruthy();

    const userBtn = screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) });
    const adminBtn = screen.getByRole('button', { name: new RegExp(TA.welcome.adminPortalCta) });
    expect(userBtn).toBeTruthy();
    expect(adminBtn).toBeTruthy();
    expect(screen.queryByRole('button', { name: TA.summary.goHomeButton })).toBeNull();
    expect(document.querySelector('.welcome-dish-strip')).toBeNull();

    fireEvent.click(userBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: TA.orderForm.pageTitleNew })).toBeTruthy();
    });

    // User Portal bottom nav has NO Admin and NO Saved Orders tab
    const nav = screen.getByRole('navigation', { name: TA.nav.primaryNavAria });
    expect(nav.textContent).not.toContain(TA.nav.admin);
    expect(nav.textContent).not.toContain(TA.nav.orders);
    expect(nav.textContent).toContain(TA.nav.newOrder);
    expect(nav.textContent).toContain(TA.nav.home);
    expect(nav.textContent).not.toContain(TA.nav.summary);
  });

  it('restores a food-stage draft with missing details to the details form', async () => {
    const db = new MemoryDbDriver();
    const catalogRepository = new CatalogRepository(db);
    const getCatalog = vi.spyOn(catalogRepository, 'getCatalog');
    window.sessionStorage.setItem('kotti_active_order_session_v1', JSON.stringify({
      route: 'order-editor', editorStep: 'food', editorCategoryId: 'cat_sample_breakfast',
      editorDishRole: 'main', editorFoodPreview: true,
      customer: { customerName: 'Sample Customer', service: { type: 'labour' } },
    }));
    render(<App onlineMode skipDbSeed catalogRepository={catalogRepository}
      orderRepository={new OrderRepository(db)} draftRepository={new DraftRepository(db)} />);
    expect(await screen.findByRole('heading', { name: TA.orderForm.pageTitleNew })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: TA.orderForm.customerNameLabel }) as HTMLInputElement).value).toBe('Sample Customer');
    expect(screen.queryByText(TA.foodSelector.mealPickerTitle)).toBeNull();
    expect(getCatalog).not.toHaveBeenCalled();
  });

  it('keeps the selected customer theme through navigation and reopening the app', async () => {
    const { unmount } = await renderIsolatedApp('welcome');
    const light = await screen.findByRole('button', { name: TA.welcome.lightTheme });
    const dark = screen.getByRole('button', { name: TA.welcome.darkTheme });
    expect(light.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(dark);
    expect(dark.getAttribute('aria-pressed')).toBe('true');
    expect(dark.closest('[data-theme]')?.getAttribute('data-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) }));
    const name = await screen.findByRole('textbox', { name: TA.orderForm.customerNameLabel });
    const phone = screen.getByRole('textbox', { name: TA.orderForm.phoneLabel });
    expect(name.closest('[data-theme]')?.getAttribute('data-theme')).toBe('dark');
    const details = name.closest('.order-form-compact-stack');
    expect(details).not.toBeNull();
    expect(phone.closest('.order-form-compact-stack')).toBe(details);
    for (const id of ['order-ceremony', 'order-event-date', 'order-location', 'order-notes']) {
      expect(details?.querySelector(`label[for="${id}"]`)).toBeTruthy();
      expect(details?.querySelector(`#${id}`)).toBeTruthy();
    }

    unmount();
    await renderIsolatedApp('welcome');
    const restored = await screen.findByRole('button', { name: TA.welcome.darkTheme });
    expect(restored.getAttribute('aria-pressed')).toBe('true');
    const lightAgain = screen.getByRole('button', { name: TA.welcome.lightTheme });
    fireEvent.click(lightAgain);
    expect(lightAgain.closest('[data-theme]')?.getAttribute('data-theme')).toBe('light');
  });

  it('collects order details during a catalog outage and retries when the menu is needed', async () => {
    const { catalogRepository } = await renderIsolatedApp('welcome', false, true, (catalog) => {
      vi.spyOn(catalog, 'getCatalog').mockRejectedValueOnce(new Error('Database unavailable'));
    });
    expect(await screen.findByText(TA.welcome.headline)).toBeTruthy();
    expect(catalogRepository.getCatalog).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) }));
    expect(await screen.findByRole('heading', { name: TA.orderForm.pageTitleNew })).toBeTruthy();
    for (const [id, value] of [
      ['order-customer-name', 'Sample Customer'],
      ['order-phone', '9876543210'],
      ['order-ceremony', 'Sample Event'],
      ['order-event-date', getTodayOrderDateString()],
      ['order-location', 'Sample Venue'],
    ]) fireEvent.change(document.getElementById(id)!, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: TA.orderService.toService }));
    expect(catalogRepository.getCatalog).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.orderService.labour) }));

    expect(await screen.findByText(TA.cloud.serviceUnavailable)).toBeTruthy();
    expect(screen.queryByText(TA.cloud.networkTitle)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: TA.home.retryStorage }));
    expect(await screen.findByRole('button', { name: /காலை உணவு.*Morning Breakfast/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: TA.orderService.editService }));
    fireEvent.click(screen.getByRole('button', { name: TA.orderForm.editDetailsButton }));
    expect((screen.getByRole('textbox', { name: TA.orderForm.customerNameLabel }) as HTMLInputElement).value).toBe('Sample Customer');
  });

  it('creates and edits a cloud order when browser storage is unavailable', async () => {
    const db = new MemoryDbDriver();
    const catalog = new CatalogRepository(db).getSyncSampleCatalog();
    const cloudCatalog = new CloudCatalogRepository(db);
    const orderRepository = new OrderRepository(db, new CloudOrderService(db, { rememberInSession: true }));
    const drafts = new DraftRepository(db);
    const blockedStorage = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
    const local = vi.spyOn(window, 'localStorage', 'get').mockImplementation(blockedStorage);
    const session = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(blockedStorage);
    const indexed = vi.fn(blockedStorage);
    vi.stubGlobal('indexedDB', { open: indexed });
    let saved: ReturnType<typeof createOrUpdateOrder> | undefined;
    let owner: string | undefined;
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const action = new URL(String(input), window.location.href).searchParams.get('action');
      if (action === 'catalog') return Response.json(catalog);
      const payload = JSON.parse(String(init?.body));
      if (action === 'order-detail') {
        expect(payload.owner).toBe(owner);
        return Response.json({ ok: true, data: saved });
      }
      if (action !== 'order') throw new Error('Unexpected request');
      if (owner) expect(payload.owner).toBe(owner);
      owner = payload.owner;
      saved = { ...payload.order, selectedFoodSnapshots: [], status: 'saved', usesSampleCatalog: true, schemaVersion: 1 };
      return Response.json({ ok: true, data: saved });
    });
    try {
      render(<App onlineMode catalogRepository={cloudCatalog} orderRepository={orderRepository}
        draftRepository={drafts} mediaRepository={new MediaRepository(db)} />);
      fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) }));
      await screen.findByRole('heading', { name: TA.orderForm.pageTitleNew });
      for (const [id, value] of [
        ['order-customer-name', 'Sample Customer'],
        ['order-phone', '9876543210'],
        ['order-ceremony', 'Sample Event'],
        ['order-event-date', getTodayOrderDateString()],
        ['order-location', 'Sample Venue'],
      ]) {
        fireEvent.change(document.getElementById(id)!, { target: { value } });
      }
      fireEvent.click(screen.getByRole('button', { name: TA.orderService.toService }));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.orderService.labour) }));
      fireEvent.click(await screen.findByRole('button', { name: /காலை உணவு.*Morning Breakfast/ }));
      fireEvent.click(screen.getByRole('button', { name: /முக்கிய உணவு/ }));
      for (const card of screen.getAllByRole('checkbox').slice(0, 3)) fireEvent.click(card);
      fireEvent.click(screen.getByRole('button', { name: TA.orderForm.saveAndViewSummary }));
      await screen.findByRole('heading', { name: TA.summary.pageTitle });
      fireEvent.click(screen.getByRole('button', { name: TA.summary.editOrderButton }));
      await screen.findByRole('heading', { name: TA.orderForm.pageTitleEdit });
      fireEvent.change(document.getElementById('order-notes')!, { target: { value: 'Edited from this tab' } });
      fireEvent.click(screen.getByRole('button', { name: TA.orderService.toService }));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.orderService.labour) }));
      fireEvent.click(await screen.findByRole('button', { name: TA.orderForm.saveAndViewSummary }));
      await screen.findByRole('heading', { name: TA.summary.pageTitle });
      expect(saved?.customer.additionalNotes).toBe('Edited from this tab');
      expect(indexed).not.toHaveBeenCalled();
      expect(screen.queryByText(TA.home.storageUnavailable)).toBeNull();
    } finally {
      request.mockRestore();
      vi.unstubAllGlobals();
      session.mockRestore();
      local.mockRestore();
    }
  });

  it.each([
    { description: 'opens from saved snapshots during a catalog outage', useLiveCatalog: false },
    { description: 'loads the catalog for an older summary without snapshots', useLiveCatalog: true },
  ])('$description', async ({ useLiveCatalog }) => {
    const db = new MemoryDbDriver();
    await initializeLocalDatabase(db);
    const catalogRepository = new CatalogRepository(db);
    const { categories, items, isSampleOnly } = catalogRepository.getSyncSampleCatalog();
    const orderRepository = new OrderRepository(db);
    const order = createOrUpdateOrder({
      existingOrderCount: 0,
      customer: {
        customerName: 'Test Customer',
        phoneNumber: '9876543210',
        ceremonyType: 'Test Event',
        eventDate: getTodayOrderDateString(),
        eventLocation: 'Test Venue',
        additionalNotes: '',
      },
      selectedFoodIds: items.slice(0, 3).map(({ id }) => id),
      categories,
      items,
      usesSampleCatalog: isSampleOnly,
    });
    if (useLiveCatalog) order.selectedFoodSnapshots = [];
    expect((await orderRepository.saveOrder(order)).ok).toBe(true);
    window.sessionStorage.setItem('kotti_active_summary_v1', order.id);
    const getCatalog = vi.spyOn(catalogRepository, 'getCatalog');
    if (!useLiveCatalog) getCatalog.mockRejectedValue(new Error('Catalog unavailable'));

    render(<App
      orderRepository={orderRepository}
      draftRepository={new DraftRepository(db)}
      catalogRepository={catalogRepository}
      onlineMode
      skipDbSeed
    />);

    expect(await screen.findByRole('heading', { name: TA.summary.pageTitle })).toBeTruthy();
    expect(screen.getByText(items[0].nameTa)).toBeTruthy();
    expect(screen.getByRole('button', { name: TA.summary.downloadHtmlButton })).toBeTruthy();
    expect(getCatalog).toHaveBeenCalledTimes(useLiveCatalog ? 1 : 0);
  });

  it('opens the single-account admin sign-in from the index without contacting the public catalog', async () => {
    const { catalogRepository } = await renderIsolatedApp('welcome', false, true, (catalog) => {
      vi.spyOn(catalog, 'getCatalog').mockRejectedValue(new Error('Database unavailable'));
    });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.adminPortalCta) }));
    expect(await screen.findByRole('heading', { name: TA.admin.loginTitle })).toBeTruthy();
    expect(screen.queryByRole('button', { name: TA.admin.accountSetup })).toBeNull();
    expect(screen.queryByRole('tab', { name: TA.admin.itemsTab })).toBeNull();
    expect(catalogRepository.getCatalog).not.toHaveBeenCalled();
  });

  it('checks online sign-out and locks the admin view when the server session expires', async () => {
    let expire = false;
    let logoutStatus = 503;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const action = new URL(String(input), window.location.href).searchParams.get('action');
      if (action === 'admin-orders') {
        return Response.json({ orders: [], next: null }, { status: expire ? 401 : 200 });
      }
      if (action === 'logout') return Response.json({}, { status: logoutStatus });
      throw new Error('Unexpected cloud request');
    });
    const signIn = async () => {
      await screen.findByRole('heading', { name: TA.admin.loginTitle });
      fireEvent.change(document.getElementById('admin-login-email')!, { target: { value: 'admin@Kotti' } });
      fireEvent.change(document.getElementById('admin-login-password')!, { target: { value: 'synthetic-password' } });
      fireEvent.click(screen.getByRole('button', { name: TA.admin.loginSubmitButton }));
    };
    try {
      await renderIsolatedApp('admin', false, true);
      await signIn();
      const logout = await screen.findByRole('button', { name: TA.admin.logoutButton });
      fireEvent.click(logout);
      expect(await screen.findByText(TA.cloud.adminLogoutFailed)).toBeTruthy();
      expect(screen.getByRole('heading', { name: TA.admin.adminWorkspace })).toBeTruthy();
      logoutStatus = 200;
      fireEvent.click(logout);
      expect(await screen.findByText(TA.admin.success.loggedOut)).toBeTruthy();

      expire = true;
      await signIn();
      expect(await screen.findByText(TA.cloud.adminSessionExpired)).toBeTruthy();
      expect(screen.getByRole('heading', { name: TA.admin.loginTitle })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: TA.admin.adminWorkspace })).toBeNull();

      expire = false;
      await signIn();
      await screen.findByRole('heading', { name: TA.admin.adminWorkspace });
      logoutStatus = 503;
      const home = document.querySelector<HTMLButtonElement>('.brand-lockup')!;
      fireEvent.click(home);
      expect(await screen.findByText(TA.cloud.adminLogoutFailed)).toBeTruthy();
      expect(screen.getByRole('heading', { name: TA.admin.adminWorkspace })).toBeTruthy();

      logoutStatus = 200;
      fireEvent.click(home);
      expect(await screen.findByText(TA.welcome.headline)).toBeTruthy();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('creates an order in User Portal for download/share and shows all created orders in Admin Portal', async () => {
    const { orderRepository } = await renderIsolatedApp();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: TA.orderForm.pageTitleNew })).toBeTruthy();
    });

    // Clicking Food tab before registering details is blocked and shows validation errors
    fireEvent.click(screen.getByRole('tab', { name: TA.orderService.serviceLabel }));
    expect(screen.getByText(TA.orderForm.fixErrorsBanner)).toBeTruthy();
    expect(screen.queryByText(TA.foodSelector.mealPickerTitle)).toBeNull();

    // Date quick-select chips and ready-made note chips are removed
    expect(screen.queryByRole('button', { name: TA.orderForm.quickDateToday })).toBeNull();
    expect(screen.queryByRole('button', { name: TA.orderForm.quickDateTomorrow })).toBeNull();

    fireEvent.change(screen.getByLabelText(/வாடிக்கையாளர் பெயர்/, { selector: 'input' }), {
      target: { value: 'சுரேஷ்' },
    });
    fireEvent.change(screen.getByLabelText(/தொலைபேசி எண்/, { selector: 'input' }), {
      target: { value: '9876543210' },
    });
    fireEvent.change(screen.getByLabelText(/நிகழ்ச்சி \/ விசேஷ வகை/, { selector: 'input' }), {
      target: { value: 'திருமணம்' },
    });
    fireEvent.change(screen.getByLabelText(/நிகழ்ச்சி தேதி/, { selector: 'input' }), {
      target: { value: getTodayOrderDateString() },
    });
    fireEvent.change(screen.getByLabelText(/நிகழ்ச்சி இடம் \/ முகவரி/, { selector: 'input' }), {
      target: { value: 'அருள் மண்டபம், தஞ்சாவூர்' },
    });

    // Even the bottom navigation must stop at the service choice.
    fireEvent.click(screen.getByRole('button', { name: TA.nav.home }));
    expect(screen.getByRole('heading', { name: TA.orderService.title })).toBeTruthy();
    expect(screen.queryByText(TA.foodSelector.mealPickerTitle)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.orderService.contract) }));
    const count = screen.getByLabelText(new RegExp(TA.orderService.guestLabel));
    fireEvent.change(count, { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: TA.orderService.toMeals }));
    expect(screen.getByText(TA.orderService.guestError)).toBeTruthy();
    fireEvent.change(count, { target: { value: '௧௫௦' } });
    fireEvent.click(screen.getByRole('button', { name: TA.orderService.toMeals }));
    expect(screen.getByText(TA.foodSelector.mealPickerTitle)).toBeTruthy();

    // Bottom nav highlights the middle "உணவுகள்" button when on the food selection step
    expect(screen.getByRole('button', { name: TA.nav.home }).getAttribute('aria-current')).toBe('page');

    // Step 2 Level 1: 4 Meal Categories shown first, no food items displayed yet
    expect(screen.getByText(TA.foodSelector.mealPickerTitle)).toBeTruthy();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByRole('button', { name: /காலை உணவு.*Morning Breakfast/ })).toBeTruthy();
    expect((screen.getByRole('button', { name: TA.orderForm.saveAndViewSummary }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /மதிய உணவு/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /மாலை சிற்றுண்டி/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /இரவு உணவு/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /காலை உணவு/ }));
    expect(screen.getByRole('button', { name: TA.foodSelector.backToMealsButton })).toBeTruthy();

    // Step 2 Level 2: Sub-Category Page inside Breakfast (Main Dishes, Curries & Chutneys, Side Dishes)
    expect(screen.getByRole('button', { name: /முக்கிய உணவு.*Main Dishes/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /குழம்பு & சட்னி வகைகள்/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /துணை உணவுகள்/ })).toBeTruthy();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);

    // Step 2 Level 3: Main Dishes inside Breakfast
    fireEvent.click(screen.getByRole('button', { name: /முக்கிய உணவு/ }));
    expect(screen.getByRole('img', { name: 'மல்லிகை இட்லி' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /மல்லிகை இட்லி/ }));

    // Simulate page refresh while in Food selection -> details, food step, category, and selected food stay intact
    const savedSession = window.sessionStorage.getItem('kotti_active_order_session_v1');
    expect(savedSession).toBeTruthy();
    expect(JSON.parse(savedSession!).editorStep).toBe('food');
    expect(JSON.parse(savedSession!).selectedFoodIds).toContain('item_sample_idli');

    // Preview button appears after selecting food; opens preview with Continue Selecting & Finalize buttons
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.foodSelector.previewSelectedButton) }));
    expect(screen.getByText(TA.foodSelector.previewTitle)).toBeTruthy();
    expect((screen.getByRole('button', { name: TA.foodSelector.finalizeOrderButton }) as HTMLButtonElement).disabled).toBe(true);

    // Hardware/Browser Back button steps back one level at a time without closing the app:
    // Preview -> Level 3 Food List -> Level 2 Sub-Categories -> Level 1 Meal Categories
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('img', { name: 'மல்லிகை இட்லி' })).toBeTruthy();
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('button', { name: /முக்கிய உணவு/ })).toBeTruthy();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByText(TA.foodSelector.mealPickerTitle)).toBeTruthy();

    // Re-open Breakfast -> Main Dishes to continue selecting
    fireEvent.click(screen.getByRole('button', { name: /காலை உணவு/ }));
    fireEvent.click(screen.getByRole('button', { name: /முக்கிய உணவு/ }));

    // Reopen the Breakfast groups and pick Curries & Chutneys.
    fireEvent.click(screen.getByRole('button', { name: TA.foodSelector.backToDishGroups }));
    fireEvent.click(screen.getByRole('button', { name: /குழம்பு & சட்னி வகைகள்/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /கொத்தமல்லி சட்னி/ }));
    expect((screen.getByRole('button', { name: TA.orderForm.saveAndViewSummary }) as HTMLButtonElement).disabled).toBe(true);

    // Move to Lunch -> opens Lunch sub-categories -> Main Dishes -> select Lemon Rice
    fireEvent.click(screen.getByRole('button', { name: TA.foodSelector.backToDishGroups }));
    fireEvent.click(screen.getByRole('button', { name: TA.foodSelector.backToMealsButton }));
    fireEvent.click(screen.getByRole('button', { name: /மதிய உணவு/ }));
    fireEvent.click(screen.getByRole('button', { name: /முக்கிய உணவு/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /எலுமிச்சை சாதம்/ }));

    const finalize = vi.spyOn(orderRepository, 'finalizeOrder');
    const editor = screen.getByRole('button', { name: TA.orderForm.saveAndViewSummary }).closest('form')!;
    fireEvent.submit(editor);
    fireEvent.submit(editor);

    await waitFor(() => {
      expect(screen.getByText(TA.summary.pageTitle)).toBeTruthy();
    });

    expect(finalize).toHaveBeenCalledTimes(1);
    const savedOrders = (await orderRepository.listOrders()).data;
    expect(savedOrders).toHaveLength(1);
    expect(savedOrders?.[0].customer.service).toEqual({ type: 'contract', guestCount: 150 });
    expect(document.querySelector('[data-sheet-service="contract"]')?.textContent).toMatch(/கான்ட்ராக்ட்.*150 பேர்/);
    expect(screen.getByText('சுரேஷ்')).toBeTruthy();
    expect(screen.getByText(/மல்லிகை இட்லி/)).toBeTruthy();
    expect(screen.getByText(/கொத்தமல்லி சட்னி/)).toBeTruthy();
    expect(screen.getByText(/எலுமிச்சை சாதம்/)).toBeTruthy();

    expect(screen.getByRole('button', { name: TA.summary.printPreviewButton })).toBeTruthy();
    expect(screen.getByRole('button', { name: TA.summary.downloadHtmlButton })).toBeTruthy();
    expect(screen.queryByRole('button', { name: TA.summary.downloadTxtButton })).toBeNull();
    expect(screen.getByRole('button', { name: TA.summary.shareListButton })).toBeTruthy();
    expect(screen.queryByRole('link', { name: TA.summary.whatsappShareButton })).toBeNull();

    const printSpy = vi.spyOn(orderExports, 'printOrderList').mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: TA.summary.printPreviewButton }));
    await waitFor(() => expect(printSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect((screen.getByRole('button', { name: TA.summary.shareListButton }) as HTMLButtonElement).disabled).toBe(false));
    printSpy.mockRestore();

    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
    });
    Object.defineProperty(navigator, 'canShare', {
      value: () => true,
      configurable: true,
    });
    const fetchImages = vi.spyOn(window, 'fetch').mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['image'], { type: 'image/png' }),
    } as Response);
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      fireEvent.click(screen.getByRole('button', { name: TA.summary.shareListButton }));
      await waitFor(() => {
        expect(shareMock).toHaveBeenCalledTimes(1);
        expect(shareMock.mock.calls[0][0].files).toHaveLength(1);
        expect(screen.getByText(TA.summary.sharedToast)).toBeTruthy();
      });
    } finally {
      canvas.mockRestore();
      fetchImages.mockRestore();
    }

    // Return to Index page and enter Admin Portal -> created order must appear in Admin Orders tab
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.nav.backToPortalIndex) }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: new RegExp(TA.welcome.adminPortalCta) })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.adminPortalCta) }));
    await waitFor(() => {
      expect(screen.getByText(TA.admin.loginTitle)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(new RegExp(TA.cloud.adminIdLabel)), {
      target: { value: 'admin@Kotti' },
    });
    fireEvent.change(screen.getByLabelText(new RegExp('கடவுச்சொல்')), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: TA.admin.loginSubmitButton }));

    await waitFor(() => {
      expect(screen.getByText(TA.admin.ordersManager.sectionTitle)).toBeTruthy();
    });

    // All created orders show in Admin Portal
    expect(screen.getByText('சுரேஷ்')).toBeTruthy();
    expect(screen.getByText(/அருள் மண்டபம், தஞ்சாவூர்/)).toBeTruthy();

    // Admin can expand full food list for the order
    fireEvent.click(screen.getByRole('button', { name: TA.admin.ordersManager.viewFullListButton }));
    expect(screen.getByText(/மல்லிகை இட்லி/)).toBeTruthy();
  });

  it('sets up a local admin account and rejects a wrong password after sign-out', async () => {
    await renderIsolatedApp('admin', true);
    await screen.findByRole('heading', { name: TA.admin.accountSetup });
    const enterCredentials = (password: string) => {
      fireEvent.change(screen.getByLabelText(/மின்னஞ்சல்/), { target: { value: 'local@kotti.in' } });
      fireEvent.change(screen.getByLabelText(/கடவுச்சொல் \(Password\)/), { target: { value: password } });
    };
    enterCredentials('local-kotti-123');
    fireEvent.change(screen.getByLabelText(new RegExp(TA.admin.setupConfirmLabel)), {
      target: { value: 'local-kotti-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: TA.admin.accountSetup }));
    await screen.findByText(TA.admin.ordersManager.sectionTitle);
    fireEvent.click(screen.getByRole('button', { name: TA.admin.logoutButton }));
    await screen.findByRole('heading', { name: TA.admin.loginTitle });

    enterCredentials('incorrect-password');
    fireEvent.click(screen.getByRole('button', { name: TA.admin.loginSubmitButton }));
    await screen.findByText(TA.admin.errors.invalidCredentials);
    expect(screen.queryByText(TA.admin.ordersManager.sectionTitle)).toBeNull();

    enterCredentials('local-kotti-123');
    fireEvent.click(screen.getByRole('button', { name: TA.admin.loginSubmitButton }));
    await screen.findByText(TA.admin.ordersManager.sectionTitle);
  });

  it('asks for Email and Password in Admin Portal and lets Admin manage categories and items', async () => {
    const { catalogRepository } = await renderIsolatedApp();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: new RegExp(TA.welcome.adminPortalCta) })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.adminPortalCta) }));

    await waitFor(() => {
      expect(screen.getByText(TA.admin.loginTitle)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: TA.admin.loginSubmitButton }));
    expect(screen.getByText(TA.cloud.adminIdRequired)).toBeTruthy();
    expect(screen.getByText(TA.admin.errors.passwordRequired)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(new RegExp(TA.cloud.adminIdLabel)), {
      target: { value: 'admin@Kotti' },
    });
    fireEvent.change(screen.getByLabelText(new RegExp('கடவுச்சொல்')), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: TA.admin.loginSubmitButton }));

    await waitFor(() => {
      expect(screen.getByText(TA.admin.ordersManager.sectionTitle)).toBeTruthy();
    });
    expect(screen.getByText('admin@Kotti')).toBeTruthy();

    // Switch to Categories tab and add a new category
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(TA.admin.categoriesTab) }));
    await waitFor(() => {
      expect(screen.getByText(TA.admin.categoryManager.sectionTitle)).toBeTruthy();
      expect(screen.queryByRole('spinbutton')).toBeNull();
    });

    fireEvent.change(screen.getByLabelText(new RegExp(TA.admin.categoryManager.nameLabel)), {
      target: { value: 'இரவு விருந்து' },
    });
    fireEvent.change(screen.getByLabelText(/ஆங்கிலப் பெயர்/), {
      target: { value: 'Dinner Feast' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: TA.admin.categoryManager.addButton })
    );

    await waitFor(() => {
      expect(screen.getByText('இரவு விருந்து')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('tab', { name: TA.admin.catalog.groupsTab }));
    const mealSelect = screen.getByLabelText(TA.admin.catalog.mealLabel) as HTMLSelectElement;
    const mealOption = Array.from(mealSelect.options).find((option) => option.text === 'இரவு விருந்து')!;
    fireEvent.change(mealSelect, { target: { value: mealOption.value } });
    fireEvent.change(screen.getByLabelText(new RegExp(TA.admin.catalog.groupName)), {
      target: { value: 'தானிய உணவுகள்' },
    });
    fireEvent.change(screen.getByLabelText(/ஆங்கிலப் பெயர்/), {
      target: { value: 'Grain Dishes' },
    });
    fireEvent.click(screen.getByRole('button', { name: TA.admin.catalog.addGroup }));
    await screen.findByText('தானிய உணவுகள்');
    const meal = (await catalogRepository.getCatalog()).categories.find((entry) => entry.id === mealOption.value)!;
    const newGroup = meal.dishGroups!.find((group) => group.nameTa === 'தானிய உணவுகள்')!;
    expect(meal.nameEn).toBe('Dinner Feast');
    expect(newGroup.nameEn).toBe('Grain Dishes');

    // Switch to Food Items tab and add a new food item under the new category
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(TA.admin.itemsTab) }));
    await waitFor(() => {
      expect(screen.getByText(TA.admin.itemManager.sectionTitle)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'இரவு விருந்து' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'காலை உணவு' }));
    fireEvent.change(screen.getByLabelText(`இரவு விருந்து — ${TA.admin.itemManager.dishRoleLabel}`), {
      target: { value: newGroup.id },
    });

    fireEvent.change(screen.getByLabelText(new RegExp(TA.admin.itemManager.nameLabel)), {
      target: { value: 'மசாலா சுண்டல்' },
    });
    const add = screen.getByRole('button', { name: TA.admin.itemManager.addButton });
    const photoInput = screen.getByLabelText(new RegExp(TA.admin.itemManager.photoLabel), { selector: 'input' });
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'முடிந்தது என மறை' })).toBeNull();
    fireEvent.click(add);
    expect(screen.getByText(TA.admin.itemManager.photoRequiredError)).toBeTruthy();
    const image = new File([Uint8Array.from(atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3XcAAAAASUVORK5CYII=',
    ), (character) => character.charCodeAt(0))], 'dish.png', { type: 'image/png' });
    fireEvent.change(photoInput, { target: { files: [image] } });
    fireEvent.click(add);

    await waitFor(() => {
      expect(screen.getByText('மசாலா சுண்டல்')).toBeTruthy();
    });

    expect((await catalogRepository.updateCategory({
      id: meal.id,
      dishGroups: meal.dishGroups!.filter((group) => group.id !== newGroup.id),
    })).ok).toBe(false);

    fireEvent.click(screen.getByRole('tab', { name: TA.admin.catalog.previewTab }));
    fireEvent.click(screen.getByRole('button', { name: /இரவு விருந்து/ }));
    fireEvent.click(screen.getByRole('button', { name: /தானிய உணவுகள்.*Grain Dishes/ }));
    expect(screen.getByText('மசாலா சுண்டல்')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'மசாலா சுண்டல்' }));
    fireEvent.click(screen.getByRole('tab', { name: /காலை உணவு/ }));
    fireEvent.click(screen.getByRole('button', { name: /முக்கிய உணவு/ }));
    const secondMealChoice = screen.getByRole('checkbox', { name: 'மசாலா சுண்டல்' });
    expect(secondMealChoice.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(secondMealChoice);
    expect(secondMealChoice.getAttribute('aria-checked')).toBe('true');

    // Return to Index page, enter User Portal, and verify new category & item appear live
    fireEvent.click(screen.getByRole('button', { name: TA.nav.backToPortalIndex }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.welcome.userPortalCta) }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: TA.orderForm.pageTitleNew })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: TA.nav.home }));
    expect(screen.getByText(TA.orderForm.fixErrorsBanner)).toBeTruthy();
    expect(screen.queryByText(TA.foodSelector.mealPickerTitle)).toBeNull();
    expect(screen.queryByText('இரவு விருந்து')).toBeNull();
    expect(screen.queryByText('மசாலா சுண்டல்')).toBeNull();

    // Date quick-select chips and ready-made note chips are removed
    expect(screen.queryByRole('button', { name: TA.orderForm.quickDateToday })).toBeNull();
    expect(screen.queryByRole('button', { name: TA.orderForm.quickDateTomorrow })).toBeNull();

    fireEvent.change(screen.getByLabelText(/வாடிக்கையாளர் பெயர்/, { selector: 'input' }), {
      target: { value: 'ரமேஷ்' },
    });
    fireEvent.change(screen.getByLabelText(/தொலைபேசி எண்/, { selector: 'input' }), {
      target: { value: '9876543211' },
    });
    fireEvent.change(screen.getByLabelText(/நிகழ்ச்சி \/ விசேஷ வகை/, { selector: 'input' }), {
      target: { value: 'காதணி விழா' },
    });
    fireEvent.change(screen.getByLabelText(/நிகழ்ச்சி தேதி/, { selector: 'input' }), {
      target: { value: getTodayOrderDateString() },
    });
    fireEvent.change(screen.getByLabelText(/நிகழ்ச்சி இடம் \/ முகவரி/, { selector: 'input' }), {
      target: { value: 'மதுரை' },
    });
    fireEvent.click(screen.getByRole('button', { name: TA.orderService.toService }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(TA.orderService.labour) }));
    expect(screen.queryByLabelText(new RegExp(TA.orderService.guestLabel))).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /இரவு விருந்து/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: /தானிய உணவுகள்.*Grain Dishes/ }));
    expect(screen.getByText('மசாலா சுண்டல்')).toBeTruthy();
  });

  it('builds clean Tamil text and printable HTML exports', () => {
    const sampleOrder = {
      id: 'ord_1',
      orderNumber: 'RK-261207-001',
      status: 'saved' as const,
      customer: {
        customerName: 'கார்த்திக்',
        phoneNumber: '9876543210',
        ceremonyType: 'திருமணம்',
        eventDate: '2026-12-20',
        eventLocation: 'மதுரை',
        additionalNotes: '500 இலை',
      },
      selectedFoodIds: ['item_1'],
      selectedFoodSnapshots: [
        {
          foodId: 'item_1',
          categoryId: 'cat_1',
          foodNameTa: 'நெய் வெண் பொங்கல்',
          categoryNameTa: 'காலை உணவு',
          dishRole: 'custom-grains',
          dishGroupNameTa: 'தானிய உணவுகள்',
        },
      ],
      usesSampleCatalog: false,
      schemaVersion: 1,
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z',
    };

    const text = formatOrderListText(sampleOrder, [], []);
    expect(text).toContain('M. ராஜி & A. கோட்டி');
    expect(text).toContain('RK-261207-001');
    expect(text).toContain('கார்த்திக்');
    expect(text).toContain('நெய் வெண் பொங்கல்');

    const html = buildPrintableOrderHtml(sampleOrder, [], []);
    expect(html).toContain('தானிய உணவுகள்');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('RK-261207-001');
    expect(html).toContain('நெய் வெண் பொங்கல்');

    const document = new DOMParser().parseFromString(html, 'text/html');
    expect(document.querySelector('svg title')?.textContent).toContain('M. ராஜி & A. கோட்டி');
    expect(document.querySelector('[data-sheet-letterhead]')?.getAttribute('href'))
      .toBe('./images/kotti-order-letterhead.png?v=2');
    expect(document.querySelector('[data-sheet-service]')).toBeNull();

    const labourHtml = buildPrintableOrderHtml({
      ...sampleOrder,
      customer: { ...sampleOrder.customer, service: { type: 'labour' } },
    }, [], []);
    const labourBadge = new DOMParser().parseFromString(labourHtml, 'text/html').querySelector('[data-sheet-service="labour"]');
    expect(labourBadge?.textContent).toContain(TA.orderService.labour);
    expect(labourBadge?.textContent).not.toContain('பேர்');
    const rows = document.querySelectorAll('[data-sheet-dish]');
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector('path, [role="checkbox"]')).toBeNull();

    const snapshots = Array.from({ length: MAX_ORDER_FOOD_ITEMS }, (_, index) => ({
      ...sampleOrder.selectedFoodSnapshots[0],
      foodId: `dish-${index}`,
      foodNameTa: `உணவு ${index + 1}`,
    }));
    const embeddedLetterhead = 'data:image/png;base64,TEST';
    const longHtml = buildPrintableOrderHtml({
      ...sampleOrder,
      customer: { ...sampleOrder.customer, additionalNotes: 'ஏற்பாட்டு குறிப்பு '.repeat(60).trim() },
      selectedFoodIds: snapshots.map((snapshot) => snapshot.foodId),
      selectedFoodSnapshots: snapshots,
    }, [], [], {}, embeddedLetterhead);
    const longDocument = new DOMParser().parseFromString(longHtml, 'text/html');
    const pages = [...longDocument.querySelectorAll('[data-sheet-page]')];
    expect(pages).toHaveLength(1);
    for (const page of pages) {
      expect(page.getAttribute('viewBox')).toBe('0 0 1086 1448');
      expect(page.querySelector('[data-sheet-letterhead]')?.getAttribute('href')).toBe(embeddedLetterhead);
      expect(page.querySelector('[data-sheet-dish]')).not.toBeNull();
      for (const row of page.querySelectorAll('[data-sheet-dish] > text')) {
        expect(Number(row.getAttribute('y'))).toBeLessThan(1288);
      }
    }
    expect([...longDocument.querySelectorAll('[data-sheet-dish] > text')].map((row) => row.textContent))
      .toEqual(snapshots.map((snapshot) => snapshot.foodNameTa));
  });
});
