import React, { useState, useEffect } from 'react';
import Icon from '../../Icon';
import {
  fetchWarehouseMembers,
  grantWarehouseAccess,
  revokeWarehouseAccess,
  updateWarehousePasscode
} from '../../../services/warehouseApi';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const generateStrongPasscode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
};

/**
 * Modal de Acceso y Permisos (Solo Owner/Admin):
 * - Pestaña 1: Clave de Almacén con One-Time Reveal (nunca se recupera texto plano por bcrypt).
 * - Pestaña 2: Autorización directa por correo/legajo y revocación inmediata.
 */
const SharePermissionsModal = ({ isOpen, onClose, warehouse, onToast, onUpdated, lang = 'es' }) => {
  const tw = useWarehouseI18n(lang);
  const [tab, setTab] = useState('passcode'); // 'passcode' | 'members'
  const [allowJoin, setAllowJoin] = useState(true);
  const [defaultRole, setDefaultRole] = useState('viewer');
  const [newPasscode, setNewPasscode] = useState('');
  const [revealedPasscode, setRevealedPasscode] = useState(null);
  const [members, setMembers] = useState([]);
  const [inviteId, setInviteId] = useState('');
  const [inviteRole, setInviteRole] = useState('viewer');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 30);

  useEffect(() => {
    if (!isOpen || !warehouse) return;
    setAllowJoin(warehouse.allow_passcode_join !== false);
    setDefaultRole(warehouse.passcode_default_role || 'viewer');
    setNewPasscode('');
    setRevealedPasscode(null);
    setErrorMsg('');
    loadMembers();
  }, [isOpen, warehouse?.id]);

  const loadMembers = async () => {
    if (!warehouse?.id) return;
    try {
      const list = await fetchWarehouseMembers(warehouse.id);
      setMembers(list);
    } catch (e) {
      console.warn('Error loading members:', e);
    }
  };

  if (!isOpen || !warehouse) return null;

  const handleSavePasscode = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const passTrimmed = newPasscode.trim();
      await updateWarehousePasscode({
        warehouseId: warehouse.id,
        newPasscode: passTrimmed || null,
        defaultRole,
        allowJoin
      });
      if (passTrimmed) {
        setRevealedPasscode(passTrimmed);
        setNewPasscode('');
      }
      if (onUpdated) onUpdated();
      if (onToast) onToast(lang === 'es' ? 'Configuración de clave guardada.' : 'Passcode settings saved.');
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async (passToCopy) => {
    const roleText = defaultRole === 'editor' ? tw('roleEditor') : tw('roleViewer');
    const msg =
      lang === 'es'
        ? `Acceso al almacén "${warehouse.name}" en Baroid Hub:\n• Código: ${warehouse.code}\n• Clave: ${passToCopy}\n• Permiso: ${roleText}`
        : `Access to warehouse "${warehouse.name}" on Baroid Hub:\n• Code: ${warehouse.code}\n• Passcode: ${passToCopy}\n• Role: ${roleText}`;
    try {
      await navigator.clipboard.writeText(msg);
      if (onToast) onToast(tw('inviteCopiedToast'));
    } catch (e) {
      setErrorMsg(msg);
    }
  };

  const handleAddMember = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    if (!inviteId.trim()) return;
    setBusy(true);
    try {
      const res = await grantWarehouseAccess({
        warehouseId: warehouse.id,
        identifier: inviteId.trim(),
        role: inviteRole
      });
      setInviteId('');
      await loadMembers();
      if (onToast) onToast(tw('memberAddedToast', { name: res.name || inviteId, role: inviteRole }));
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  const handleChangeRole = async (member, nextRole) => {
    setErrorMsg('');
    setBusy(true);
    try {
      await grantWarehouseAccess({
        warehouseId: warehouse.id,
        identifier: member.email || member.employee_id,
        role: nextRole
      });
      await loadMembers();
      const memberName = `${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email || member.employee_id;
      const roleLabel = nextRole === 'owner' ? tw('roleOwner') : nextRole === 'editor' ? tw('roleEditor') : tw('roleViewer');
      if (onToast) onToast(tw('memberRoleUpdatedToast', { name: memberName, role: roleLabel }));
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (member) => {
    const fullName = `${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email;
    if (!window.confirm(tw('revokeMemberConfirm', { name: fullName }))) return;
    setErrorMsg('');
    try {
      await revokeWarehouseAccess({ warehouseId: warehouse.id, targetUserId: member.user_id });
      await loadMembers();
      if (onToast) onToast(tw('memberRevokedToast'));
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-form-container
        className="w-full max-w-xl bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in max-h-[90vh] flex flex-col"
      >
        <div className="h-1.5 bg-halliburton-red w-full" />

        <div className="p-6 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white">
              {tw('shareModalTitle')}
            </h3>
            <p className="text-xs font-bold text-zinc-500 dark:text-slate-400">
              {warehouse.name} &bull; <span className="font-mono text-halliburton-red">{warehouse.code}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setTab('passcode')}
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                tab === 'passcode' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {tw('passcodeTab')}
            </button>
            <button
              type="button"
              onClick={() => setTab('members')}
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                tab === 'members' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {tw('membersTab')} ({members.length})
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {tab === 'passcode' ? (
            <form onSubmit={handleSavePasscode} className="space-y-4">
              {/* Code Box */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500">
                    {tw('warehouseCodeLabel')}
                  </span>
                  <div className="text-xl font-mono font-black tracking-widest text-zinc-900 dark:text-white">
                    {warehouse.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(warehouse.code);
                      if (onToast) onToast(tw('codeCopiedToast'));
                    } catch (e) {}
                  }}
                  className="px-3 py-1.5 rounded-xl bg-zinc-200/80 hover:bg-zinc-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-black uppercase text-zinc-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  <Icon name="copy" size={13} />
                  <span>{tw('copyCodeBtn')}</span>
                </button>
              </div>

              {/* One-Time Reveal Banner */}
              {revealedPasscode && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-800 dark:text-amber-300">
                    <Icon name="shield-check" size={16} />
                    <span>{tw('oneTimeRevealTitle')}</span>
                  </div>
                  <p className="text-xs text-amber-800/90 dark:text-amber-200/90">
                    {tw('oneTimeRevealWarn')}
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-300">
                    <span className="font-mono text-lg font-black tracking-widest text-zinc-900 dark:text-white">
                      {revealedPasscode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyInvite(revealedPasscode)}
                      className="px-3.5 py-2 rounded-xl bg-halliburton-red hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                    >
                      <Icon name="copy" size={14} />
                      <span>{tw('copyInviteBtn')}</span>
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/50 border border-zinc-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowJoin}
                  onChange={(e) => setAllowJoin(e.target.checked)}
                  className="w-4 h-4 accent-halliburton-red"
                />
                <span className="text-xs font-bold text-zinc-800 dark:text-slate-200">
                  {tw('allowPasscodeJoinLabel')}
                </span>
              </label>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1.5">
                  {tw('passcodeRoleLabel')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {['viewer', 'editor'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setDefaultRole(r)}
                      className={`py-2.5 px-3 rounded-xl border-2 text-xs font-black uppercase tracking-wider transition-all ${
                        defaultRole === r
                          ? 'border-halliburton-red bg-red-50 dark:bg-red-950/30 text-halliburton-red'
                          : 'border-zinc-200 dark:border-slate-700 text-zinc-600 dark:text-slate-400'
                      }`}
                    >
                      {r === 'viewer' ? tw('roleViewer') : tw('roleEditor')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  {tw('newPasscodeLabel')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="flex-1 min-h-[44px] input-style text-base font-mono font-bold"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setNewPasscode(generateStrongPasscode())}
                    className="px-3.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200 border border-zinc-200 dark:border-slate-700"
                    title={tw('rotatePasscodeBtn')}
                  >
                    <Icon name="refresh-cw" size={14} />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-md disabled:opacity-50"
              >
                {busy ? tw('loadingLabel') : tw('savePasscodeBtn')}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleAddMember} className="space-y-2.5 p-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
                  {tw('addMemberLabel')}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={inviteId}
                    onChange={(e) => setInviteId(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="flex-1 min-h-[44px] input-style text-sm font-semibold"
                    placeholder={tw('addMemberPlaceholder')}
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="min-h-[44px] input-style text-xs font-black uppercase"
                  >
                    <option value="viewer">{tw('roleViewer')}</option>
                    <option value="editor">{tw('roleEditor')}</option>
                    <option value="owner">{tw('roleOwner')}</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-4 btn-primary rounded-xl text-xs font-black uppercase tracking-wider"
                  >
                    {tw('addMemberBtn')}
                  </button>
                </div>
              </form>

              <div className="divide-y divide-zinc-200 dark:divide-slate-800 rounded-2xl border border-zinc-200 dark:border-slate-800 overflow-hidden">
                {members.map((m) => (
                  <div key={m.user_id} className="p-3.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-900/40">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-full text-white text-xs font-black flex items-center justify-center shrink-0"
                        style={{ backgroundColor: m.avatar_color || '#CC0000' }}
                      >
                        {m.initials || 'OP'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                          {`${m.first_name || ''} ${m.last_name || ''}`.trim() || m.email}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-slate-400 truncate">
                          {m.employee_id ? `${m.employee_id} · ` : ''}{m.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={m.role}
                        onChange={(e) => handleChangeRole(m, e.target.value)}
                        className="py-1.5 px-2.5 rounded-xl bg-zinc-100 dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 text-xs font-bold text-zinc-800 dark:text-slate-200"
                      >
                        <option value="viewer">{tw('roleViewer')}</option>
                        <option value="editor">{tw('roleEditor')}</option>
                        <option value="owner">{tw('roleOwner')}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRevoke(m)}
                        className="p-2 rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title={tw('revokeMemberBtnTitle')}
                      >
                        <Icon name="trash-2" size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SharePermissionsModal;
