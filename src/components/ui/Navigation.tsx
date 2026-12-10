import type { OrderEditorStep } from '../../models/order';
import { TA } from '../../i18n/ta';
import { Icon, type IconName } from './Icon';

export type AppRoute = 'welcome' | 'home' | 'orders' | 'order-editor' | 'summary' | 'admin';

export function AppHeader({
  isAdminRoute,
  onGoPortalIndex,
}: {
  isAdminRoute: boolean;
  onGoPortalIndex: () => void;
}) {
  return (
    <header className="app-header no-print">
      <div className="app-header-inner">
        <button
          type="button"
          onClick={onGoPortalIndex}
          className="brand-lockup"
          style={{
            background: 'transparent',
            border: 'none',
            padding: 0,
            textAlign: 'left',
            color: 'inherit',
          }}
          aria-label={`${TA.brand.name} ${TA.brand.role} ${TA.brand.tagline} — ${TA.nav.backToPortalIndex}`}
        >
          <span className="brand-mark">
            <img
              src="./app-icon-192.png?v=emblem"
              alt=""
              className="brand-logo-img"
            />
          </span>
          <div>
            <h1 className="brand-title">{TA.brand.name}</h1>
            <p className="brand-subtitle">{TA.brand.role}</p>
            <p className="brand-tagline">{TA.brand.tagline}</p>
          </div>
        </button>

        <div className="header-pills">
          <span className={`header-pill ${isAdminRoute ? 'header-pill-admin' : ''}`}>
            <Icon name={isAdminRoute ? 'shield' : 'user'} size={14} />
            <span>{isAdminRoute ? TA.nav.adminPortalLabel : TA.nav.userPortalLabel}</span>
          </span>
        </div>
      </div>
    </header>
  );
}

interface NavItem {
  route: Exclude<AppRoute, 'welcome' | 'admin'>;
  label: string;
  icon: IconName;
}

const USER_NAV_ITEMS: NavItem[] = [
  { route: 'order-editor', label: TA.nav.newOrder, icon: 'plus' },
  { route: 'home', label: TA.nav.home, icon: 'utensils' },
];

export function UserBottomNav({
  activeRoute,
  activeEditorStep = 'details',
  foodSelection,
  onNavigate,
}: {
  activeRoute: AppRoute;
  activeEditorStep?: OrderEditorStep;
  foodSelection?: { count: number; onEditDetails: () => void };
  onNavigate: (route: AppRoute) => void;
}) {
  const effectiveRoute: AppRoute =
    activeRoute === 'order-editor' && activeEditorStep === 'food' ? 'home' : activeRoute;

  const navigation = (
    <nav className="bottom-nav-wrap no-print" aria-label={TA.nav.primaryNavAria}>
      <div className="bottom-nav">
        {USER_NAV_ITEMS.map((item) => {
          const isCurrent = effectiveRoute === item.route;
          const submitsDetails = item.route === 'home' && activeRoute === 'order-editor' && activeEditorStep === 'details';
          return (
            <button
              key={item.route}
              type={submitsDetails ? 'submit' : 'button'}
              form={submitsDetails ? 'customer-order-form' : undefined}
              className="bottom-nav-btn"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={submitsDetails ? undefined : () => onNavigate(item.route)}
            >
              <Icon name={item.icon} size={20} />
              <span className="bottom-nav-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );

  if (!foodSelection) return navigation;

  return (
    <footer className="customer-food-dock no-print">
      <div className="customer-selection-strip">
        <div className="customer-selection-count" role="status">
          <Icon name="utensils" size={17} />
          <span><strong>{foodSelection.count}</strong> {TA.orderForm.stickySelectedLabel}</span>
        </div>
        <button type="button" className="customer-edit-details" onClick={foodSelection.onEditDetails}>
          <Icon name="arrowLeft" size={17} />
          <span>{TA.orderForm.editDetailsButton}</span>
        </button>
      </div>
      {navigation}
    </footer>
  );
}
