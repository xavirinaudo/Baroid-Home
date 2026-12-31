import React, { useState, useEffect } from 'react';
import Icon from '../../Icon';
import { joinWarehouseByPasscode } from '../../../services/warehouseApi';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const JoinWarehouseModal = ({ isOpen, onClose, onJoined, lang = 'es' }) => {
  const tw = useWarehouseI18n(lang);
  const [code, setCode] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 30);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    if (!code.trim() || !passcode.trim()) return;
    setBusy(true);
    try {
      const res = await joinWarehouseByPasscode({ code: code.trim().toUpperCase(), passcode: passcode.trim() });
      setCode('');
      setPasscode('');
      if (onJoined) onJoined(res);
      if (onClose) onClose();
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-form-container
        className="w-full max-w-md bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in"
      >
        <div className="h-1.5 bg-halliburton-red w-full" />
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-halliburton-red/10 text-halliburton-red flex items-center justify-center">
                <Icon name="key" size={20} />
              </div>
              <div>
                <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white leading-tight">
                  {tw('joinModalTitle')}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">
                  {tw('joinModalSubtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800 hover:text-zinc-800 dark:hover:text-white"
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <Icon name="shield-alert" size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                {tw('warehouseCodeLabel')}
              </label>
              <input
                type="text"
                name="warehouse_code"
                autoComplete="off"
                spellCheck={false}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[46px] input-style text-lg font-mono font-black tracking-widest uppercase text-center"
                placeholder={tw('warehouseCodePlaceholder')}
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                {tw('warehousePasscodeLabel')}
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  name="warehouse_passcode"
                  autoComplete="one-time-code"
                  spellCheck={false}
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  onKeyDown={(e) => handleKeyDownEnterNext(e, { onLastFieldSubmit: handleSubmit })}
                  data-submit-on-enter="true"
                  className="w-full min-h-[46px] input-style text-base font-bold pr-12"
                  placeholder={tw('warehousePasscodePlaceholder')}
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
              <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1.5">
                {tw('joinPasscodeHint')}
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
              >
                {tw('cancelBtn')}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[44px] btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Icon name="unlock" size={15} />
                <span>{busy ? tw('loadingLabel') : tw('joinConfirmBtn')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default JoinWarehouseModal;
