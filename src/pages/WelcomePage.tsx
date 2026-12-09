import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/ui/Icon';
import { TA } from '../i18n/ta';

interface WelcomePageProps {
  theme: 'light' | 'dark';
  onChangeTheme: (theme: 'light' | 'dark') => void;
  onEnterUserPortal: () => void;
  onEnterAdminPortal?: () => void;
  onBrowseMenu: () => void;
}

export function WelcomePage({
  theme,
  onChangeTheme,
  onEnterUserPortal,
  onEnterAdminPortal,
  onBrowseMenu,
}: WelcomePageProps) {
  const [openingOrder, setOpeningOrder] = useState(false);
  const orderTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (orderTimer.current !== null) window.clearTimeout(orderTimer.current);
  }, []);

  const enterOrder = () => {
    if (orderTimer.current !== null) return;

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      onEnterUserPortal();
      return;
    }

    setOpeningOrder(true);
    orderTimer.current = window.setTimeout(() => {
      orderTimer.current = null;
      onEnterUserPortal();
    }, 165);
  };

  return (
    <div className="welcome-glass-stage" data-theme={theme}>
      <a className="skip-link" href="#welcome-content">{TA.app.skipToContent}</a>
      <div className="welcome-bg-layer" aria-hidden="true">
        <img
          src="./images/food-feast-frame.jpg"
          alt=""
          className="welcome-bg-photo welcome-bg-slide-1"
        />
        <img
          src="./images/spices-backdrop.jpg"
          alt=""
          className="welcome-bg-photo welcome-bg-slide-2"
        />
        <img
          src="./images/wood-spices-bg.jpg"
          alt=""
          className="welcome-bg-photo welcome-bg-slide-3"
        />
        <div className="welcome-bg-mesh" />
        <svg
          className="welcome-bg-rings"
          viewBox="0 0 1200 900"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="940" cy="170" r="230" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
          <circle cx="940" cy="170" r="350" stroke="rgba(34,184,238,0.12)" strokeWidth="1.5" />
          <circle cx="180" cy="760" r="220" stroke="rgba(94,79,240,0.18)" strokeWidth="1.5" />
        </svg>
        <div className="welcome-ambient-orb welcome-ambient-orb-cyan" />
        <div className="welcome-ambient-orb welcome-ambient-orb-indigo" />
      </div>

      <div className="welcome-top-corner-bar welcome-stagger-1">
        <div className="welcome-status-pill">
          <Icon name="utensils" size={14} />
          <span>{TA.welcome.onDevice}</span>
        </div>

        <div className="welcome-top-actions">
          <div className="welcome-theme-switch" role="group" aria-label={TA.welcome.themeLabel}>
            <button type="button" aria-pressed={theme === 'light'} onClick={() => onChangeTheme('light')}>
              <Icon name="sun" size={16} />
              {TA.welcome.lightTheme}
            </button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => onChangeTheme('dark')}>
              <Icon name="moon" size={16} />
              {TA.welcome.darkTheme}
            </button>
          </div>
          {onEnterAdminPortal ? (
            <button
              type="button"
              className="welcome-admin-corner-btn"
              onClick={onEnterAdminPortal}
              aria-label={`${TA.welcome.adminPortalCta} — ${TA.welcome.goAdminCta}`}
            >
              <Icon name="lock" size={14} />
              <span>{TA.welcome.adminPortalTitle}</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="welcome-glass-container">
        <main id="welcome-content" className="welcome-brand-glass welcome-main-unified welcome-stagger-2" tabIndex={-1}>
          <div className="welcome-brand-hero-split">
            <div className="welcome-brand-crest">
              <img
                src="./images/rk-logo.jpg"
                alt=""
                className="welcome-brand-logo-img"
              />
            </div>

            <div className="welcome-brand-copy">
              <h1 className="welcome-glass-title">{TA.brand.name}</h1>
              <p className="welcome-glass-role">{TA.brand.role}</p>
              <p className="welcome-glass-tagline">{TA.brand.tagline}</p>
            </div>
          </div>

          <div className="welcome-glass-divider" aria-hidden="true" />

          <div className="welcome-user-hero-block">
            <h2 className="welcome-portal-headline">{TA.welcome.headline}</h2>
            <p className="welcome-portal-subtext">{TA.welcome.subtext}</p>

            <button
              type="button"
              className={`welcome-user-hero-btn ${openingOrder ? 'welcome-order-pressed' : 'welcome-stagger-3'}`}
              onClick={enterOrder}
              aria-disabled={openingOrder}
              aria-label={`${TA.welcome.userPortalCta} — ${TA.welcome.startNewOrderCta}`}
            >
              <span className="glass-portal-sheen" aria-hidden="true" />

              <span className="welcome-user-btn-left">
                <span className="welcome-user-btn-icon" aria-hidden="true">
                  <Icon name="plus" size={20} />
                </span>
                <span className="welcome-user-btn-text">
                  <span className="welcome-user-btn-title">{TA.welcome.startNewOrderCta}</span>
                </span>
              </span>

              <span className="welcome-user-btn-right" aria-hidden="true">
                <span className="glass-pill-arrow">→</span>
              </span>
            </button>
            <button type="button" className="welcome-menu-glass-btn welcome-stagger-3" onClick={onBrowseMenu}>
              <Icon name="utensils" size={17} />
              <span>{TA.summary.goHomeButton}</span>
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
