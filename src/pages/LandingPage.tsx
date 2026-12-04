import { useState } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { useAppState } from '../context/AppStateContext';
import { HERO_IMAGE_URL } from '../data/initialData';

export function LandingPage() {
  const { navigate, isDark, toggleTheme, authUser, logout, setPendingRedirectRoute } =
    useAppState();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  const hasMerchantAccess =
    Boolean(authUser) && (authUser?.role === 'MERCHANT' || authUser?.role === 'SUPER_ADMIN');

  const handleOpenMerchantRoute = (target: '/merchant' | '/orders') => {
    if (hasMerchantAccess) {
      navigate(target);
    } else {
      setPendingRedirectRoute(target);
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-7xl mx-auto px-page-margin py-gutter-md flex items-center justify-between gap-gutter-lg">
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-gutter-sm shrink-0 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                storefront
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface leading-tight whitespace-nowrap">
                GrocerFlow
              </span>
              <span className="font-label text-label-md text-light-primary dark:text-dark-primary whitespace-nowrap">
                WhatsApp Store SaaS
              </span>
            </div>
          </button>

          {/* Center Navigation Links */}
          <nav aria-label="Landing page navigation" className="hidden md:flex items-center gap-gutter-xl">
            <a
              href="#features"
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="font-label text-label-lg">Capabilities</span>
            </a>
            <a
              href="#workflow"
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="font-label text-label-lg">How It Works</span>
            </a>
            <a
              href="#pricing"
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
            >
              <span className="font-label text-label-lg">Pricing</span>
            </a>
          </nav>

          {/* Right Prototype Actions */}
          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/store')}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                phone_iphone
              </span>
              <span className="font-label text-label-lg">Storefront App</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenMerchantRoute('/merchant')}
              className="hidden sm:inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="font-label text-label-lg">Merchant Portal</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="hidden sm:inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="font-label text-label-lg">Super Admin</span>
            </button>

            {authUser ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  logout
                </span>
                <span className="font-label text-label-lg">Log Out ({authUser.name.split(' ')[0]})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  login
                </span>
                <span className="font-label text-label-lg">Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {/* Hero Section */}
        <section className="bg-light-surface dark:bg-dark-surface py-section border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="max-w-7xl mx-auto px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            {/* Left Copy & Actions */}
            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <div className="flex items-center gap-gutter-sm flex-wrap">
                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container">
                  <span className="font-label text-label-md">0% ORDER COMMISSION</span>
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  WHITE-LABEL APP
                </span>
              </div>

              <h1 className="font-headline text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                Launch your white-label WhatsApp grocery store in minutes.
              </h1>

              <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
                Give local grocers, organic markets, and multi-branch chains a custom-branded App storefront with weight-variant pricing, instant WhatsApp checkout, and a real-time Kanban order desk.
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md">
                <button
                  type="button"
                  onClick={() => navigate('/store')}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    storefront
                  </span>
                  <span className="font-label text-label-lg">
                    Open Storefront App (store.dailyessentials.com)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenMerchantRoute('/merchant')}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    rocket_launch
                  </span>
                  <span className="font-label text-label-lg">Open Merchant Portal</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenMerchantRoute('/orders')}
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="font-label text-label-lg">Try Order Kanban</span>
                </button>
              </div>

              {/* Proof Metrics */}
              <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-3 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    240+
                  </span>
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Active Storefronts
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    $1.42M
                  </span>
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Monthly WhatsApp GMV
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-headline text-headline-md tabular-nums text-light-primary dark:text-dark-primary">
                    15+
                  </span>
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Localized Languages
                  </span>
                </div>
              </div>
            </div>

            {/* Right Hero Visual */}
            <div className="lg:col-span-6">
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
                <ResilientImage
                  src={HERO_IMAGE_URL}
                  alt="GrocerFlow mobile WhatsApp grocery storefront alongside the real-time merchant order dashboard"
                  className="w-full h-80 object-cover rounded-md"
                  fallbackLabel="GrocerFlow Mobile Storefront & Real-Time Kanban Preview"
                />
                <div className="flex items-center justify-between gap-gutter-md px-gutter-xs flex-wrap">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                      store.dailyessentials.com
                    </span>
                  </div>
                  <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                    WhatsApp + Stripe + COD Ready
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Section */}
        <section
          id="features"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low py-section border-b border-light-outline-variant dark:border-dark-outline-variant"
        >
          <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
            <div className="flex flex-col gap-gutter-sm max-w-2xl">
              <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                Everything required to run a multi-tenant grocery SaaS.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                Built for platform operators and independent grocers alike—from custom domain white-labeling to instant WhatsApp order fulfillment.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="w-10 h-10 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      chat
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    WHATSAPP + KANBAN
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Instant WhatsApp Checkout &amp; Order Desk
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Shoppers build carts in a fast mobile App and submit itemized orders straight to WhatsApp, while staff track New, Packing, Out for Delivery, and Delivered stages in real time.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="w-10 h-10 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      palette
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    WHITE-LABEL ENGINE
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Custom Domains, Logos &amp; Dual Themes
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Every merchant gets custom subdomains or CNAME domains, light/dark logos, favicons, brand accent colors, and RTL or multi-language localization out of the box.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="w-10 h-10 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      inventory_2
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    GROCERY CMS
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Weight Variants, Slide Banners &amp; Coupons
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Manage 500g, 1kg, and 2kg produce SKUs, schedule promotional hero banners, configure regional delivery fees, and launch promo codes like FRESH15 in seconds.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="w-10 h-10 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      auto_awesome
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                    AI WRITER + PAYMENTS
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Built-In AI Copywriter &amp; Global Gateways
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Generate localized product descriptions with the built-in AI writer and accept Stripe, PayPal, Razorpay, Paystack, Telegram, or Cash on Delivery per plan tier.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="workflow"
          className="bg-light-surface dark:bg-dark-surface py-section border-b border-light-outline-variant dark:border-dark-outline-variant"
        >
          <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
            <div className="flex flex-col gap-gutter-sm max-w-2xl">
              <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                From onboarding to first WhatsApp order in three steps.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  STEP 01
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Provision &amp; Brand Store
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Assign a subscription plan, connect a custom domain or slug, upload light/dark logos, and activate your WhatsApp Business number.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  STEP 02
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Publish Catalog &amp; Banners
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Add weight-variant grocery SKUs, write descriptions with the Built-In AI Writer, and publish weekend produce banners and promo codes.
                </p>
              </article>

              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  STEP 03
                </span>
                <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Fulfill on Real-Time Kanban
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                  Receive structured WhatsApp orders, move cards across Packing and Delivery columns, and message customers directly in one click.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Subscription Pricing Section */}
        <section
          id="pricing"
          className="bg-light-surface-container-low dark:bg-dark-surface-container-low py-section border-b border-light-outline-variant dark:border-dark-outline-variant"
        >
          <div className="max-w-7xl mx-auto px-page-margin flex flex-col gap-gutter-xl">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-sm">
                <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                  Transparent SaaS Plans
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Feature-gated tiers managed directly from the Super Admin Portal.
                </p>
              </div>

              {/* Billing Cycle Toggle */}
              <div className="inline-flex items-center p-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    billingCycle === 'monthly'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-gutter-md py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    billingCycle === 'annual'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Annual (Save 20%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
              {/* Basic / Free Plan */}
              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        Basic / Free
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Starter neighborhood store
                      </p>
                    </div>
                    <span className="font-headline text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      $0/mo
                    </span>
                  </header>
                  <div className="flex flex-col gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <p className="font-body text-body-md">Up to 15 products &amp; 2 staff</p>
                    <p className="font-body text-body-md">WhatsApp Checkout &amp; COD</p>
                    <p className="font-body text-body-md">GrocerFlow subdomain included</p>
                  </div>
                </div>
                <footer className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <button
                    type="button"
                    onClick={() => handleOpenMerchantRoute('/merchant')}
                    className="w-full inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-state-change font-label text-label-lg cursor-pointer"
                  >
                    Start Free Trial
                  </button>
                </footer>
              </article>

              {/* Pro Plan */}
              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border-2 border-light-primary dark:border-dark-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        Pro
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Growing multi-category grocers
                      </p>
                    </div>
                    <span className="font-headline text-title-lg tabular-nums text-light-primary dark:text-dark-primary">
                      {billingCycle === 'annual' ? '$39/mo' : '$49/mo'}
                    </span>
                  </header>
                  <div className="flex flex-col gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <p className="font-body text-body-md">Up to 150 products &amp; 10 staff</p>
                    <p className="font-body text-body-md">Built-In AI Writer &amp; Coupons</p>
                    <p className="font-body text-body-md">Custom domain + Stripe &amp; PayPal</p>
                  </div>
                </div>
                <footer className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <button
                    type="button"
                    onClick={() => handleOpenMerchantRoute('/merchant')}
                    className="w-full inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-colors duration-state-change font-label text-label-lg cursor-pointer"
                  >
                    Launch Pro Store
                  </button>
                </footer>
              </article>

              {/* Enterprise Plan */}
              <article className="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                        Enterprise
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Multi-branch chains &amp; franchises
                      </p>
                    </div>
                    <span className="font-headline text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {billingCycle === 'annual' ? '$119/mo' : '$149/mo'}
                    </span>
                  </header>
                  <div className="flex flex-col gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <p className="font-body text-body-md">Unlimited products &amp; staff</p>
                    <p className="font-body text-body-md">Full White-Label &amp; AI Writer</p>
                    <p className="font-body text-body-md">All 7 global payment gateways</p>
                  </div>
                </div>
                <footer className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <button
                    type="button"
                    onClick={() => navigate('/admin')}
                    className="w-full inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-state-change font-label text-label-lg"
                  >
                    Explore Super Admin
                  </button>
                </footer>
              </article>
            </div>
          </div>
        </section>

        {/* Bottom Callout Banner */}
        <section className="bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container py-section">
          <div className="max-w-7xl mx-auto px-page-margin flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs max-w-xl">
              <h2 className="font-headline text-headline-lg text-balance">
                Ready to explore the live platform?
              </h2>
              <p className="font-body text-body-lg text-pretty">
                Jump directly into the Super Admin Portal, Merchant CMS, or Real-Time Order Manager.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface hover:opacity-90 transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Super Admin
              </button>
              <button
                type="button"
                onClick={() => handleOpenMerchantRoute('/merchant')}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-on-primary-container dark:border-dark-on-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Merchant Portal
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant py-gutter-xl">
        <div className="max-w-7xl mx-auto px-page-margin flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              GrocerFlow
            </span>
            <span aria-hidden="true" className="text-light-outline">
              ·
            </span>
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              White-Label WhatsApp Store Builder
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-lg">
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-md cursor-pointer"
            >
              Storefront App
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-md cursor-pointer"
            >
              Super Admin
            </button>
            <button
              type="button"
              onClick={() => handleOpenMerchantRoute('/merchant')}
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-md cursor-pointer"
            >
              Merchant Dashboard
            </button>
            <button
              type="button"
              onClick={() => handleOpenMerchantRoute('/orders')}
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-md cursor-pointer"
            >
              Order Manager
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/settings')}
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary font-label text-label-md cursor-pointer"
            >
              System Settings
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
