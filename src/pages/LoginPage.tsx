import React, { useEffect, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import type { AppRoute, UserRole } from '../types';

interface LoginPageProps {
  requiredRole?: UserRole;
  targetRoute?: AppRoute;
}

export function LoginPage({ requiredRole, targetRoute }: LoginPageProps) {
  const {
    authUser,
    users,
    isDark,
    toggleTheme,
    navigate,
    isFreshStoreMode,
    loginWithMultiMethod,
    completeInvitedUserPassword,
    registerMerchantAccount,
    logout,
    branding,
    systemSettings,
  } = useAppState();

  const [mode, setMode] = useState<'signin' | 'register' | 'invite'>('signin');
  const [loginMethod, setLoginMethod] = useState<'email' | 'mobile'>('email');
  const [email, setEmail] = useState<string>('');
  const [mobileNumber, setMobileNumber] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [credLoading, setCredLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Invited user password setup state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [showInvitePassword, setShowInvitePassword] = useState(false);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regStoreName, setRegStoreName] = useState('');
  const [regWhatsapp, setRegWhatsapp] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenParam = params.get('invite')?.trim() || '';
    const emailParam = params.get('email')?.trim() || '';
    if (tokenParam && emailParam) {
      setInviteToken(tokenParam);
      setInviteEmail(emailParam);
      setMode('invite');
    }
    setErrorMsg(null);
  }, [requiredRole, targetRoute]);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCredLoading(true);
    try {
      const identifier = loginMethod === 'email' ? email : mobileNumber;
      const res = await loginWithMultiMethod({
        method: loginMethod,
        identifier,
        password,
        targetRoute,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Authentication failed');
      }
    } finally {
      setCredLoading(false);
    }
  };

  const handleInvitePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (invitePassword.trim() !== inviteConfirmPassword.trim()) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    const res = completeInvitedUserPassword(inviteEmail, inviteToken, invitePassword);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not set password for this invite.');
    }
  };

  const exitInviteMode = () => {
    window.history.replaceState({}, '', '/login');
    setInviteToken('');
    setInviteEmail('');
    setInvitePassword('');
    setInviteConfirmPassword('');
    setErrorMsg(null);
    setMode('signin');
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = registerMerchantAccount({
      name: regName,
      email: regEmail,
      password: regPassword,
      storeName: regStoreName,
      whatsappNumber: regWhatsapp,
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Registration failed');
    }
  };

  const isInsufficientRole =
    authUser && requiredRole === 'SUPER_ADMIN' && authUser.role !== 'SUPER_ADMIN';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-7xl mx-auto px-page-margin py-gutter-md flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-gutter-sm text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary cursor-pointer"
          >
            <div className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                storefront
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface leading-tight">
                {systemSettings.platformName}
              </span>
              <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                Identity &amp; Access Gate
              </span>
            </div>
          </button>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high font-label text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                phone_iphone
              </span>
              <span>Public Storefront App</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-page-margin py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left 7 Cols: Login / Register Form */}
        <section className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg shadow-sm">
          {/* Protected Route Callout Banner */}
          {targetRoute && targetRoute !== '/login' && (
            <div className="p-gutter-md rounded bg-light-primary-container/50 dark:bg-dark-primary-container/40 border border-light-primary/30 dark:border-dark-primary/30 flex items-start gap-gutter-sm">
              <span
                className="material-symbols-outlined text-light-primary dark:text-dark-primary text-title-lg shrink-0"
                aria-hidden="true"
              >
                lock
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Authentication Required for <code className="font-mono">{targetRoute}</code>
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {requiredRole === 'SUPER_ADMIN'
                    ? 'Please sign in with a Super Admin account to access platform administration.'
                    : 'Please sign in with your Merchant or Staff credentials to access the store workspace.'}
                </span>
              </div>
            </div>
          )}

          {/* Insufficient Role Warning if signed in as Merchant trying to open /admin */}
          {isInsufficientRole && authUser && (
            <div className="p-gutter-md rounded bg-warning-container text-on-warning-container flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-lg">
                  Signed in as {authUser.name} ({authUser.role})
                </span>
                <span className="font-mono text-mono-sm">SUPER_ADMIN REQUIRED</span>
              </div>
              <p className="font-body text-body-md">
                Your current session is scoped to <strong>{authUser.tenantStore}</strong>. Switch to a Super Admin account below or return to your Merchant Dashboard.
              </p>
              <div className="flex flex-wrap gap-gutter-sm pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/merchant')}
                  className="px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-on-surface font-label text-label-md cursor-pointer"
                >
                  Back to Merchant Dashboard
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="px-gutter-md py-gutter-xs rounded border border-current font-label text-label-md cursor-pointer"
                >
                  Sign Out Current Session
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                {mode === 'invite'
                  ? 'Set Password for Invited Email'
                  : mode === 'signin'
                    ? `Sign In to ${isFreshStoreMode ? branding.storeName : 'GrocerFlow'}`
                    : 'Register Merchant Store'}
              </h1>
              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                {mode === 'invite' ? 'INVITE SETUP' : 'RBAC AUTH'}
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {mode === 'invite'
                ? 'Create your workspace password to activate your invited email account and sign in.'
                : mode === 'signin'
                  ? 'Access your Merchant CMS, Real-Time Order Manager, or Super Admin Portal.'
                  : 'Launch a brand-new empty white-label grocery store ready to set up from scratch.'}
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          {mode !== 'invite' && (
            <div className="grid grid-cols-2 p-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                }}
                className={`py-gutter-xs rounded font-label text-label-lg transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={`py-gutter-xs rounded font-label text-label-lg transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Create Merchant Store
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-gutter-md rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md flex items-center gap-gutter-sm"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'invite' ? (
            <form onSubmit={handleInvitePasswordSubmit} className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="invite-email" className="font-label text-label-md">
                  Invited Email Address
                </label>
                <input
                  id="invite-email"
                  type="email"
                  readOnly
                  value={inviteEmail}
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="invite-new-password" className="font-label text-label-md">
                    New Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInvitePassword((prev) => !prev)}
                    className="font-label text-label-md text-light-primary dark:text-dark-primary cursor-pointer"
                  >
                    {showInvitePassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  id="invite-new-password"
                  type={showInvitePassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={invitePassword}
                  onChange={(e) => setInvitePassword(e.target.value)}
                  placeholder="Minimum 4 characters"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="invite-confirm-password" className="font-label text-label-md">
                  Confirm Password
                </label>
                <input
                  id="invite-confirm-password"
                  type={showInvitePassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={inviteConfirmPassword}
                  onChange={(e) => setInviteConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-95 font-label text-label-lg transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  key
                </span>
                <span>Save Password &amp; Sign In</span>
              </button>

              <button
                type="button"
                onClick={exitInviteMode}
                className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface text-center cursor-pointer"
              >
                Back to Standard Sign In
              </button>
            </form>
          ) : mode === 'signin' ? (
            <div className="flex flex-col gap-gutter-md">
              {/* Credential Method Switcher: Email & Password vs Mobile Number */}
              <div
                role="tablist"
                aria-label="Sign-in credential method"
                className="grid grid-cols-2 p-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginMethod === 'email'}
                  onClick={() => {
                    setLoginMethod('email');
                    setErrorMsg(null);
                  }}
                  className={`py-gutter-xs px-gutter-sm rounded-sm font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginMethod === 'email'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    mail
                  </span>
                  <span>Email &amp; Password</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginMethod === 'mobile'}
                  onClick={() => {
                    setLoginMethod('mobile');
                    setErrorMsg(null);
                  }}
                  className={`py-gutter-xs px-gutter-sm rounded-sm font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    loginMethod === 'mobile'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    smartphone
                  </span>
                  <span>Mobile Number</span>
                </button>
              </div>

              <form onSubmit={(e) => void handleSignInSubmit(e)} className="flex flex-col gap-gutter-md">
                {loginMethod === 'email' ? (
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="login-email" className="font-label text-label-md">
                      Work Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@yourstore.com"
                      className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between">
                      <label htmlFor="login-mobile" className="font-label text-label-md">
                        Mobile Number
                      </label>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        e.g. +974 5555 0101
                      </span>
                    </div>
                    <input
                      id="login-mobile"
                      type="tel"
                      required
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value)}
                      placeholder="+974 5555 0101 or 8-digit number"
                      className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                    />
                  </div>
                )}

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <label htmlFor="login-password" className="font-label text-label-md">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="font-label text-label-md text-light-primary dark:text-dark-primary cursor-pointer"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </div>

                <button
                  type="submit"
                  disabled={credLoading}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-95 font-label text-label-lg transition-opacity disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    login
                  </span>
                  <span>
                    {credLoading
                      ? 'Verifying Credentials...'
                      : loginMethod === 'mobile'
                        ? 'Sign In with Mobile Number'
                        : 'Sign In to Workspace'}
                  </span>
                </button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reg-name" className="font-label text-label-md">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Owner Full Name"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reg-email" className="font-label text-label-md">
                    Work Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="owner@yourstore.com"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reg-store" className="font-label text-label-md">
                    Grocery Store Name
                  </label>
                  <input
                    id="reg-store"
                    type="text"
                    required
                    value={regStoreName}
                    onChange={(e) => setRegStoreName(e.target.value)}
                    placeholder="Your Grocery Store"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="reg-whatsapp" className="font-label text-label-md">
                    WhatsApp Order Number
                  </label>
                  <input
                    id="reg-whatsapp"
                    type="text"
                    required
                    value={regWhatsapp}
                    onChange={(e) => setRegWhatsapp(e.target.value)}
                    placeholder="+974 5000 1234"
                    className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-mono text-mono-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="reg-password" className="font-label text-label-md">
                  Create Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 4 characters"
                  className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-95 font-label text-label-lg transition-opacity cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  rocket_launch
                </span>
                <span>Create Store &amp; Launch Merchant Portal</span>
              </button>
            </form>
          )}
        </section>

        {/* Right 5 Cols: Role-Based Workspace Access & Security Overview */}
        <aside className="lg:col-span-5 flex flex-col gap-gutter-md">
          <div className="bg-light-surface-container-low dark:bg-dark-surface-container rounded-md border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                Workspace Access Levels
              </h2>
              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                RBAC PROTECTED
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              GrocerFlow enforces strict role-based access control across all portals:
            </p>

            <div className="flex flex-col gap-gutter-sm">
              {/* Storefront App Info Card */}
              <div className="w-full p-gutter-md rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Storefront App (/store)
                  </span>
                  <span className="px-gutter-xs py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm">
                    CUSTOMER
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Customers can sign in on the storefront with Google, Email &amp; Password, or their Qatar (+974) mobile number and 4-digit PIN for WhatsApp checkout and order tracking. Customers cannot access Merchant or Super Admin routes.
                </span>
              </div>

              {/* Merchant Portal Info Card */}
              <div className="w-full p-gutter-md rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Merchant Portal (/merchant &amp; /orders)
                  </span>
                  <span className="px-gutter-xs py-0.5 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm">
                    MERCHANT
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Manage categories, subcategories, product catalog, pricing, Google Sheets sync, branding, and real-time Kanban WhatsApp orders for {branding.storeName}.
                </span>
              </div>

              {/* Super Admin Portal Info Card */}
              <div className="w-full p-gutter-md rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
                <div className="flex items-center justify-between gap-gutter-xs">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Super Admin Portal (/admin)
                  </span>
                  <span className="px-gutter-xs py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">
                    SUPER_ADMIN
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Provision new grocery tenants, manage SaaS subscription plans, control user access, and configure platform-wide settings.
                </span>
              </div>
            </div>

            <div className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-label text-label-md">
                Active Platform Users: {users.filter((u) => u.status === 'ACTIVE').length}
              </span>
              <span className="font-mono text-mono-sm">Session Auth Active</span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
