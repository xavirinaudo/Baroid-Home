import React, { useState } from 'react';
import Icon from '../../Icon';
import { WAREHOUSE_TEMPLATES, buildDefaultZoneConfig } from '../../../data/baroidProductCatalog';
import { createWarehouseCloud } from '../../../services/warehouseApi';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const genPass = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
};

const NewWarehouseWizard = ({ isOpen, onClose, onCreated, onToast, lang = 'es' }) => {
  const tw = useWarehouseI18n(lang);
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [warehouseType, setWarehouseType] = useState('rig');
  const [passcode, setPasscode] = useState(genPass());
  const [passcodeRole, setPasscodeRole] = useState('viewer');
  const [templateId, setTemplateId] = useState('rig_compact');
  const [customRows, setCustomRows] = useState(4);
  const [customCols, setCustomCols] = useState(8);
  const [createdInfo, setCreatedInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  if (!isOpen) return null;

  const handleNameChange = (val) => {
    setName(val);
    if (!code || code === name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)) {
      setCode(val.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12));
    }
  };

  const handleCreate = async () => {
    setErrorMsg('');
    if (!name.trim() || code.trim().length < 3) {
      setErrorMsg(lang === 'es' ? 'Ingresá nombre y código (mín. 3 caracteres).' : 'Enter name and code (min 3 chars).');
      return;
    }
    if (passcode.trim().length > 0 && passcode.trim().length < 6) {
      setErrorMsg(lang === 'es' ? 'La contraseña debe tener al menos 6 caracteres.' : 'Passcode must be at least 6 characters.');
      return;
    }

    const tpl = WAREHOUSE_TEMPLATES.find((t) => t.id === templateId) || WAREHOUSE_TEMPLATES[1];
    let sectors = JSON.parse(JSON.stringify(tpl.sectors));
    if (templateId === 'blank_custom') {
      sectors = [
        {
          legacy_key: 'principal',
          name: tw('defaultSectorName'),
          sector_type: 'mixto',
          layout_config: {
            zones: { mixto: buildDefaultZoneConfig(Number(customRows) || 4, Number(customCols) || 8) },
            cell_overrides: {}
          }
        }
      ];
    }

    setBusy(true);
    try {
      const res = await createWarehouseCloud({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        warehouseType,
        passcode: passcode.trim() || null,
        passcodeDefaultRole: passcodeRole,
        sectors
      });
      setCreatedInfo({ ...res, plainPasscode: passcode.trim() });
      if (onCreated) onCreated(res);
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!createdInfo) return;
    const roleLabel = passcodeRole === 'editor' ? tw('roleEditor') : tw('roleViewer');
    const txt =
      lang === 'es'
        ? `Acceso al almacén "${createdInfo.name}" en Baroid Hub:\n• Código: ${createdInfo.code}\n• Clave: ${createdInfo.plainPasscode}\n• Permiso: ${roleLabel}`
        : `Access to "${createdInfo.name}" on Baroid Hub:\n• Code: ${createdInfo.code}\n• Passcode: ${createdInfo.plainPasscode}\n• Role: ${roleLabel}`;
    try {
      await navigator.clipboard.writeText(txt);
      if (onToast) onToast(tw('inviteCopiedToast'));
    } catch (e) {}
  };

  const resetAndClose = () => {
    setStep(1);
    setName('');
    setCode('');
    setPasscode(genPass());
    setCreatedInfo(null);
    setErrorMsg('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-form-container
        className="w-full max-w-xl bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in max-h-[92vh] flex flex-col"
      >
        <div className="h-1.5 bg-halliburton-red w-full" />

        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white">
            {tw('newWarehouseBtn')}
          </h3>
          <button type="button" onClick={resetAndClose} className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800">
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {createdInfo ? (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border-2 border-emerald-400 space-y-2 text-center">
                <Icon name="check-circle" size={32} className="text-emerald-600 mx-auto" />
                <h4 className="title-font text-xl font-black text-emerald-900 dark:text-emerald-200">
                  {createdInfo.name}
                </h4>
                <p className="text-xs font-mono font-black text-emerald-700 dark:text-emerald-300">
                  {tw('codeShortLabel')}: {createdInfo.code}
                </p>
              </div>

              {createdInfo.plainPasscode && (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 space-y-2.5">
                  <div className="text-xs font-black uppercase text-amber-800 dark:text-amber-300">
                    {tw('oneTimeRevealTitle')}
                  </div>
                  <p className="text-xs text-amber-800/90 dark:text-amber-200/90">{tw('oneTimeRevealWarn')}</p>
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-300">
                    <span className="font-mono text-lg font-black tracking-widest text-zinc-900 dark:text-white">
                      {createdInfo.plainPasscode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="px-3.5 py-2 rounded-xl bg-halliburton-red hover:bg-red-700 text-white text-xs font-black uppercase flex items-center gap-1.5"
                    >
                      <Icon name="copy" size={14} />
                      <span>{tw('copyInviteBtn')}</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full min-h-[46px] btn-primary rounded-2xl text-xs font-black uppercase tracking-wider"
              >
                {tw('openMapBtn')} &rarr;
              </button>
            </div>
          ) : step === 1 ? (
            <div className="space-y-4">
              <div className="text-xs font-black uppercase tracking-wider text-halliburton-red">{tw('wizardStep1')}</div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {lang === 'es' ? 'Nombre del Almacén / Equipo' : 'Warehouse / Rig Name'}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-sm font-bold"
                    placeholder="Ej: Planta LMP o Equipo DLS-168"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('warehouseCodeLabel')}
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24))}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-sm font-mono font-black uppercase text-center"
                    placeholder="DLS-168"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1.5">
                  {lang === 'es' ? 'Tipo de Sitio' : 'Site Type'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'plant', label: tw('sitePlant') },
                    { id: 'rig', label: tw('siteRig') },
                    { id: 'base', label: tw('siteBase') }
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setWarehouseType(st.id)}
                      className={`py-2.5 px-2 rounded-xl border-2 text-xs font-black uppercase ${
                        warehouseType === st.id
                          ? 'border-halliburton-red bg-red-50 dark:bg-red-950/30 text-halliburton-red'
                          : 'border-zinc-200 dark:border-slate-700 text-zinc-600 dark:text-slate-400'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('warehousePasscodeLabel')}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      onKeyDown={handleKeyDownEnterNext}
                      className="flex-1 min-h-[44px] input-style text-sm font-mono font-black"
                    />
                    <button
                      type="button"
                      onClick={() => setPasscode(genPass())}
                      className="px-3 rounded-xl bg-zinc-100 dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 text-zinc-600 dark:text-slate-300"
                    >
                      <Icon name="refresh-cw" size={14} />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('passcodeRoleLabel')}
                  </label>
                  <select
                    value={passcodeRole}
                    onChange={(e) => setPasscodeRole(e.target.value)}
                    className="w-full min-h-[44px] input-style text-xs font-black uppercase"
                  >
                    <option value="viewer">{tw('roleViewer')}</option>
                    <option value="editor">{tw('roleEditor')}</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="min-h-[44px] px-4 rounded-2xl bg-zinc-100 dark:bg-slate-800 text-xs font-black uppercase text-zinc-600 dark:text-slate-300"
                >
                  {tw('cancelBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-5 btn-primary rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                >
                  <span>{tw('nextStepBtn')}</span>
                  <Icon name="arrow-right" size={15} />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-xs font-black uppercase tracking-wider text-halliburton-red">{tw('wizardStep2')}</div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'lmp_dual', title: tw('tplLmpDual'), desc: tw('tplLmpDualDesc') },
                  { id: 'rig_compact', title: tw('tplRigCompact'), desc: tw('tplRigCompactDesc') },
                  { id: 'chem_container', title: tw('tplContainer'), desc: tw('tplContainerDesc') },
                  { id: 'blank_custom', title: tw('tplBlank'), desc: tw('tplBlankDesc') }
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplateId(tpl.id)}
                    className={`p-4 rounded-2xl border-2 text-left transition-all ${
                      templateId === tpl.id
                        ? 'border-halliburton-red bg-red-50/60 dark:bg-red-950/30 shadow'
                        : 'border-zinc-200 dark:border-slate-700 hover:border-zinc-400'
                    }`}
                  >
                    <div className="text-sm font-black text-zinc-900 dark:text-white">{tpl.title}</div>
                    <div className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{tpl.desc}</div>
                  </button>
                ))}
              </div>

              {templateId === 'blank_custom' && (
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-bold text-zinc-500 mb-1">{tw('rowsRangeLabel')}</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={customRows}
                      onChange={(e) => setCustomRows(e.target.value)}
                      className="w-full min-h-[42px] input-style text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-500 mb-1">{tw('colsRangeLabel')}</label>
                    <input
                      type="number"
                      min={1}
                      max={26}
                      value={customCols}
                      onChange={(e) => setCustomCols(e.target.value)}
                      className="w-full min-h-[42px] input-style text-center font-bold"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-4 rounded-2xl bg-zinc-100 dark:bg-slate-800 text-xs font-black uppercase text-zinc-700 dark:text-slate-300"
                >
                  {tw('backStepBtn')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreate}
                  className="flex-1 min-h-[44px] btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg disabled:opacity-40"
                >
                  {busy ? tw('loadingLabel') : tw('newWarehouseBtn')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default NewWarehouseWizard;
