import React, { useState } from 'react';
import Icon from '../../Icon';
import { signInOperator, signUpOperator, sendPasswordReset, updateMyPassword } from '../../../services/warehouseApi';
import { isLegajoIdentifier, isValidAuthEmail } from '../../../services/supabaseClient';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const LAST_USER_KEY = 'baroid_last_login_identifier_v1';
const RECENT_USERS_KEY = 'baroid_recent_logins_v1';

const readLastUser = () => {
  try {
    return localStorage.getItem(LAST_USER_KEY) || '';
  } catch (e) {
    return '';
  }
};

const readRecentUsers = () => {
  try {
    const raw = localStorage.getItem(RECENT_USERS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch (e) {
    return [];
  }
};

const persistRememberedUser = (rawId, shouldRemember) => {
  const clean = String(rawId || '').trim();
  try {
    if (!shouldRemember || !clean) {
      localStorage.removeItem(LAST_USER_KEY);
      return;
    }
    localStorage.setItem(LAST_USER_KEY, clean);
    const prev = readRecentUsers().filter((u) => u.toLowerCase() !== clean.toLowerCase());
    localStorage.setItem(RECENT_USERS_KEY, JSON.stringify([clean, ...prev].slice(0, 4)));
  } catch (e) {}
};

const removeRememberedUser = (rawId) => {
  const clean = String(rawId || '').trim().toLowerCase();
  try {
    const next = readRecentUsers().filter((u) => u.toLowerCase() !== clean);
    localStorage.setItem(RECENT_USERS_KEY, JSON.stringify(next));
    if (readLastUser().trim().toLowerCase() === clean) {
      localStorage.removeItem(LAST_USER_KEY);
    }
    return next;
  } catch (e) {
    return [];
  }
};

const AuthScreen = ({
  lang = 'es',
  isSwitchMode = false,
  onSuccess,
  onContinueLocal,
  onClose
}) => {
  const tw = useWarehouseI18n(lang);
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'reset' | 'change_password'
  const [signupStep, setSignupStep] = useState(1);
  const [identifier, setIdentifier] = useState(() => (isSwitchMode ? '' : readLastUser()));
  const [rememberUser, setRememberUser] = useState(true);
  const [recentUsers, setRecentUsers] = useState(() => readRecentUsers());
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [optionalEmployeeId, setOptionalEmployeeId] = useState('');
  const [company, setCompany] = useState('Baroid / Halliburton');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEscapeStack(Boolean(isSwitchMode && onClose), onClose, 40);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (mode === 'signup' && signupStep === 1) {
      const cleanId = identifier.trim().replace(/\s+/g, '');
      if (!firstName.trim() || !cleanId) {
        setErrorMsg(lang === 'es' ? 'Completa tu nombre y correo o legajo.' : 'Enter your name and email or employee ID.');
        return;
      }
      if (!isLegajoIdentifier(cleanId) && !isValidAuthEmail(cleanId)) {
        setErrorMsg(tw('invalidEmailError'));
        return;
      }
      setSignupStep(2);
      return;
    }

    if (mode === 'reset') {
      const cleanId = identifier.trim().replace(/\s+/g, '');
      if (!cleanId || isLegajoIdentifier(cleanId)) {
        setErrorMsg(tw('resetLegajoError'));
        return;
      }
      if (!isValidAuthEmail(cleanId)) {
        setErrorMsg(tw('invalidEmailError'));
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await signInOperator({ identifier, password });
        persistRememberedUser(identifier.trim().replace(/\s+/g, ''), rememberUser);
        setRecentUsers(readRecentUsers());
        if (onSuccess) onSuccess(res.user);
      } else if (mode === 'signup') {
        if (password.length < 8) {
          setErrorMsg(lang === 'es' ? 'La contraseña debe tener al menos 8 caracteres.' : 'Password must be at least 8 characters.');
          setBusy(false);
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg(tw('passwordMismatchError'));
          setBusy(false);
          return;
        }
        const res = await signUpOperator({
          firstName,
          lastName,
          identifier,
          employeeId: optionalEmployeeId,
          password,
          company
        });
        persistRememberedUser(identifier.trim().replace(/\s+/g, ''), true);
        setRecentUsers(readRecentUsers());
        if (res.session && onSuccess) {
          onSuccess(res.user);
        } else {
          // Si Supabase requiere confirmación por email
          setInfoMsg(
            lang === 'es'
              ? 'Cuenta creada. Si ingresaste un correo real, verificá tu bandeja de entrada o iniciá sesión.'
              : 'Account created. Please check your inbox if email verification is enabled, or sign in.'
          );
          setMode('login');
        }
      } else if (mode === 'change_password') {
        if (password.length < 8) {
          setErrorMsg(lang === 'es' ? 'La contraseña debe tener al menos 8 caracteres.' : 'Password must be at least 8 characters.');
          setBusy(false);
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg(tw('passwordMismatchError'));
          setBusy(false);
          return;
        }
        await updateMyPassword(password);
        setPassword('');
        setConfirmPassword('');
        setInfoMsg(tw('passwordUpdatedMsg'));
      } else if (mode === 'reset') {
        await sendPasswordReset(identifier);
        setInfoMsg(tw('resetSentMsg'));
        setMode('login');
      }
    } catch (err) {
      const msg = String(err?.message || err);
      const low = msg.toLowerCase();
      if (msg === 'INVALID_EMAIL' || low.includes('unable to validate email')) {
        setErrorMsg(tw('invalidEmailError'));
      } else if (low.includes('invalid login')) {
        setErrorMsg(lang === 'es' ? 'Correo/legajo o contraseña incorrectos.' : 'Invalid email/employee ID or password.');
      } else if (low.includes('already registered')) {
        setErrorMsg(lang === 'es' ? 'Ese usuario ya está registrado. Ingresá con tu clave.' : 'That user is already registered. Please sign in.');
      } else if (low.includes('failed to fetch') || low.includes('networkerror') || low.includes('network request failed')) {
        setErrorMsg(
          lang === 'es'
            ? 'No se pudo conectar a la nube. Esta red Wi-Fi puede estar bloqueando la conexión o sin salida a internet (probá con datos móviles o sin VPN).'
            : 'Could not reach the cloud server. This Wi-Fi network may be blocking the connection or offline (try mobile data or disable VPN).'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const cardContent = (
    <div
      data-form-container
      className="w-full max-w-md bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in"
    >
      <div className="h-2 bg-halliburton-red w-full" />

      <div className="p-7 sm:p-8 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-halliburton-red text-white flex items-center justify-center shadow-lg">
              <Icon name={isSwitchMode ? 'users' : 'warehouse'} size={22} />
            </div>
            <div>
              <h2 className="title-font text-xl font-black uppercase italic tracking-tight text-zinc-900 dark:text-white leading-tight">
                {isSwitchMode ? tw('switchOperatorTitle') : tw('authTitle')}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5 leading-snug">
                {isSwitchMode ? tw('switchOperatorDesc') : tw('authSubtitle')}
              </p>
            </div>
          </div>
          {isSwitchMode && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-slate-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
              title={tw('closeBtn')}
            >
              <Icon name="x" size={18} />
            </button>
          )}
        </div>

        {/* Mode Tabs (Switch Operator vs Change My Password when logged in) */}
        {isSwitchMode && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setMode('login'); setErrorMsg(''); setInfoMsg(''); setPassword(''); setConfirmPassword(''); }}
              className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                mode === 'login'
                  ? 'bg-halliburton-red text-white shadow-md'
                  : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tw('switchUserTab')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('change_password'); setErrorMsg(''); setInfoMsg(''); setPassword(''); setConfirmPassword(''); }}
              className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                mode === 'change_password'
                  ? 'bg-halliburton-red text-white shadow-md'
                  : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tw('changePasswordTab')}
            </button>
          </div>
        )}

        {/* Mode Tabs */}
        {!isSwitchMode && mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setMode('login'); setErrorMsg(''); }}
              className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                mode === 'login'
                  ? 'bg-halliburton-red text-white shadow-md'
                  : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tw('loginTab')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setSignupStep(1); setErrorMsg(''); }}
              className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                mode === 'signup'
                  ? 'bg-halliburton-red text-white shadow-md'
                  : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tw('signupTab')}
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
            <Icon name="alert-circle" size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <Icon name="check-circle" size={16} className="shrink-0" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-halliburton-red">
              <span>{signupStep === 1 ? tw('signupStep1') : tw('signupStep2')}</span>
              <div className="flex gap-1">
                <span className={`w-6 h-1.5 rounded-full ${signupStep >= 1 ? 'bg-halliburton-red' : 'bg-zinc-200 dark:bg-slate-700'}`} />
                <span className={`w-6 h-1.5 rounded-full ${signupStep >= 2 ? 'bg-halliburton-red' : 'bg-zinc-200 dark:bg-slate-700'}`} />
              </div>
            </div>
          )}

          {mode === 'signup' && signupStep === 1 && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('firstNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-base font-semibold"
                    placeholder="Xavier"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('lastNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-base font-semibold"
                    placeholder="Rinaudo"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
                    {tw('identifierLabel')}
                  </label>
                  {identifier.trim() && (
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-slate-800 text-[10px] font-black uppercase text-halliburton-red">
                      {isLegajoIdentifier(identifier) ? tw('loginModeLegajoBadge') : tw('loginModeEmailBadge')}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  onKeyDown={handleKeyDownEnterNext}
                  className="w-full min-h-[44px] input-style text-base font-semibold"
                  placeholder={tw('identifierPlaceholder')}
                />
              </div>
              {identifier.includes('@') && (
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('optionalEmployeeIdLabel')}
                  </label>
                  <input
                    type="text"
                    value={optionalEmployeeId}
                    onChange={(e) => setOptionalEmployeeId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-base font-mono font-bold uppercase"
                    placeholder={tw('optionalEmployeeIdPlaceholder')}
                  />
                </div>
              )}
            </>
          )}

          {((mode === 'signup' && signupStep === 2) || mode === 'change_password') && (
            <>
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('companyLabel')}
                  </label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-base font-semibold"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  {tw('passwordLabel')}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    name="new-password"
                    autoComplete="new-password"
                    required
                    autoFocus
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-base font-semibold pr-12"
                    placeholder={tw('passwordPlaceholder')}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white p-1"
                  >
                    <Icon name={showPass ? 'eye-off' : 'eye'} size={18} />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  {tw('confirmPasswordLabel')}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onKeyDown={(e) => handleKeyDownEnterNext(e, { onLastFieldSubmit: handleSubmit })}
                    data-submit-on-enter="true"
                    className={`w-full min-h-[44px] input-style text-base font-semibold pr-12 ${
                      confirmPassword.length > 0
                        ? password === confirmPassword
                          ? 'border-emerald-500'
                          : 'border-red-500'
                        : ''
                    }`}
                    placeholder={tw('passwordPlaceholder')}
                  />
                </div>
                {confirmPassword.length > 0 && (
                  <p
                    className={`mt-1 text-xs font-bold flex items-center gap-1 ${
                      password === confirmPassword ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    <Icon name={password === confirmPassword ? 'check-circle' : 'alert-circle'} size={13} />
                    <span>{password === confirmPassword ? tw('passwordMatchOk') : tw('passwordMismatchError')}</span>
                  </p>
                )}
              </div>
            </>
          )}

          {(mode === 'login' || mode === 'reset') && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
                  {tw('identifierLabel')}
                </label>
                {identifier.trim() && (
                  <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-slate-800 text-[10px] font-black uppercase text-halliburton-red">
                    {isLegajoIdentifier(identifier) ? tw('loginModeLegajoBadge') : tw('loginModeEmailBadge')}
                  </span>
                )}
              </div>
              <input
                type="text"
                name="username"
                autoComplete="username"
                required
                autoFocus={!identifier}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[44px] input-style text-base font-semibold"
                placeholder={tw('identifierPlaceholder')}
              />
              {mode === 'login' && recentUsers.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    {tw('recentUsersLabel')}
                  </span>
                  {recentUsers.map((uId) => (
                    <span
                      key={uId}
                      className={`inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-[11px] font-mono font-black border transition-colors ${
                        identifier.toLowerCase() === uId.toLowerCase()
                          ? 'bg-halliburton-red text-white border-halliburton-red'
                          : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-slate-200 border-zinc-200 dark:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setIdentifier(uId)}
                        className="truncate max-w-[180px]"
                      >
                        {uId}
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => {
                          const next = removeRememberedUser(uId);
                          setRecentUsers(next);
                          if (identifier.toLowerCase() === uId.toLowerCase()) setIdentifier('');
                        }}
                        className="opacity-70 hover:opacity-100 p-0.5"
                        title={tw('removeRecentUserTitle')}
                      >
                        <Icon name="x" size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'login' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  {tw('passwordLabel')}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    autoFocus={Boolean(identifier)}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => handleKeyDownEnterNext(e, { onLastFieldSubmit: handleSubmit })}
                    data-submit-on-enter="true"
                    className="w-full min-h-[44px] input-style text-base font-semibold pr-12"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white p-1"
                  >
                    <Icon name={showPass ? 'eye-off' : 'eye'} size={18} />
                  </button>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberUser}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberUser(checked);
                    if (!checked) persistRememberedUser('', false);
                  }}
                  className="w-4 h-4 rounded border-zinc-300 text-halliburton-red focus:ring-halliburton-red cursor-pointer"
                />
                <span className="text-xs font-bold text-zinc-600 dark:text-slate-300">
                  {tw('rememberUserLabel')}
                </span>
              </label>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            {mode === 'signup' && signupStep === 2 && (
              <button
                type="button"
                onClick={() => setSignupStep(1)}
                className="min-h-[46px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200"
              >
                {tw('backStepBtn')}
              </button>
            )}
            <button
              type="submit"
              disabled={busy || (((mode === 'signup' && signupStep === 2) || mode === 'change_password') && (password.length < 8 || password !== confirmPassword))}
              className="flex-1 min-h-[46px] btn-primary rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg flex items-center justify-center gap-2 disabled:opacity-40"
            >
              {busy ? (
                <span>{tw('loadingLabel')}</span>
              ) : mode === 'signup' && signupStep === 1 ? (
                <>
                  <span>{tw('nextStepBtn')}</span>
                  <Icon name="arrow-right" size={16} />
                </>
              ) : mode === 'signup' ? (
                <>
                  <Icon name="user-plus" size={16} />
                  <span>{tw('signUpBtn')}</span>
                </>
              ) : mode === 'change_password' ? (
                <>
                  <Icon name="key" size={16} />
                  <span>{tw('updatePasswordBtn')}</span>
                </>
              ) : mode === 'reset' ? (
                <span>{tw('forgotPasswordBtn')}</span>
              ) : (
                <>
                  <Icon name="log-in" size={16} />
                  <span>{tw('signInBtn')}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Secondary links */}
        {!isSwitchMode && (
          <div className="pt-3 border-t border-zinc-200 dark:border-slate-800 flex flex-col gap-2 text-center">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => { setMode('reset'); setErrorMsg(''); }}
                className="text-xs font-bold text-zinc-500 hover:text-halliburton-red transition-colors"
              >
                {tw('forgotPasswordBtn')}
              </button>
            ) : mode === 'reset' ? (
              <button
                type="button"
                onClick={() => { setMode('login'); setErrorMsg(''); }}
                className="text-xs font-bold text-zinc-500 hover:text-halliburton-red transition-colors"
              >
                {tw('backStepBtn')}
              </button>
            ) : null}

            {onContinueLocal && (
              <button
                type="button"
                onClick={onContinueLocal}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-xs font-extrabold text-zinc-600 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors"
              >
                <Icon name="wifi-off" size={14} />
                <span>{tw('continueOfflineBtn')}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (isSwitchMode) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
        {cardContent}
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      {cardContent}
    </div>
  );
};

export default AuthScreen;
