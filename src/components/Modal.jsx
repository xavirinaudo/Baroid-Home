import React, { useState, useEffect, useMemo } from 'react';
import Icon from './Icon';
import AccurisGuideModal from './AccurisGuideModal';
import PayslipWarningModal from './PayslipWarningModal';
import LinkActivityModal from './LinkActivityModal';
import QuickGuideModal from './QuickGuideModal';
import AuthScreen from './warehouse/auth/AuthScreen';
import { validateAndNormalizeLinkUrl, findDuplicateLink } from '../services/linksHubApi';

const ModalFormBody = ({
  showModal,
  setShowModal,
  modalData,
  sectors = [],
  addSector,
  addSubsector,
  addLink,
  updateItem,
  reportLinkBroken,
  lang
}) => {
  const isEn = lang === 'en';
  const isLinkMode = showModal === 'add-link' || (showModal === 'edit-item' && modalData?.type === 'link');
  const isReportMode = showModal === 'report-broken';

  // Default subsector selection if opening "+ Aportar Link" from sector header without subsid
  const defaultSid = modalData?.sid || sectors[0]?.id || '';
  const defaultSecObj = sectors.find((s) => s.id === defaultSid) || sectors[0];
  const defaultSubsid = modalData?.subsid || defaultSecObj?.subsectors?.[0]?.id || '';

  const [form, setForm] = useState({
    name: modalData?.name_es || modalData?.name || '',
    nameEn: modalData?.name_en || '',
    url: modalData?.url || '',
    description: modalData?.description || '',
    icon: modalData?.icon || 'folder',
    sid: defaultSid,
    subsid: defaultSubsid,
    reportNote: ''
  });
  const [showEnField, setShowEnField] = useState(Boolean(modalData?.name_en));
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setShowModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setShowModal]);

  const urlCheck = useMemo(() => {
    if (!isLinkMode || !form.url.trim()) return null;
    return validateAndNormalizeLinkUrl(form.url, lang);
  }, [isLinkMode, form.url, lang]);

  const duplicateHit = useMemo(() => {
    if (!isLinkMode) return null;
    const urlToTest = urlCheck?.ok ? urlCheck.normalizedUrl : form.url;
    return findDuplicateLink(sectors, urlToTest, form.name, showModal === 'edit-item' ? modalData?.id : null);
  }, [isLinkMode, sectors, urlCheck, form.url, form.name, showModal, modalData?.id]);

  const selectedSector = useMemo(
    () => sectors.find((s) => s.id === form.sid) || sectors[0] || null,
    [sectors, form.sid]
  );

  const submit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (isReportMode) {
      setBusy(true);
      try {
        await reportLinkBroken(modalData.id, form.reportNote);
        setShowModal(null);
      } catch (err) {
        setErrorMsg(String(err?.message || err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isLinkMode) {
      const check = validateAndNormalizeLinkUrl(form.url, lang);
      if (!check.ok) {
        setErrorMsg(check.error);
        return;
      }
      if (!form.subsid) {
        setErrorMsg(isEn ? 'Select a category / subsector.' : 'Seleccioná una categoría / subsector.');
        return;
      }
      setBusy(true);
      try {
        if (showModal === 'add-link') {
          await addLink(form.sid, form.subsid, form.name.trim(), check.normalizedUrl, {
            nameEn: form.nameEn.trim() || null,
            description: form.description.trim() || null,
            resolvedGapTerm: modalData?.resolvedGapTerm || null
          });
        } else {
          await updateItem('link', modalData.id, form.name.trim(), check.normalizedUrl, null, {
            subsectorId: form.subsid,
            nameEn: form.nameEn.trim() || null,
            description: form.description.trim() || null
          });
        }
        setShowModal(null);
      } catch (err) {
        setErrorMsg(String(err?.message || err));
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      if (showModal === 'add-sector') await addSector(form.name.trim(), form.icon, form.nameEn.trim() || null);
      if (showModal === 'add-subsector') await addSubsector(modalData.sid, form.name.trim(), form.nameEn.trim() || null);
      if (showModal === 'edit-item') {
        await updateItem(modalData.type, modalData.id, form.name.trim(), form.url, form.icon, {
          nameEn: form.nameEn.trim() || null
        });
      }
      setShowModal(null);
    } catch (err) {
      setErrorMsg(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  };

  const titleText = isReportMode
    ? (isEn ? 'Report Broken Link' : 'Reportar Link Roto')
    : showModal === 'add-link'
      ? (isEn ? 'Add Shared Link' : 'Aportar Nuevo Link')
      : showModal === 'edit-item' && modalData?.type === 'link'
        ? (isEn ? 'Update Shared Link' : 'Actualizar Link')
        : showModal === 'add-sector'
          ? (isEn ? 'New Sector' : 'Nuevo Sector')
          : showModal === 'add-subsector'
            ? (isEn ? 'New Category' : 'Nueva Categoría')
            : (isEn ? 'Manage Element' : 'Gestionar Elemento');

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in text-left">
      <div className="absolute inset-0" onClick={() => setShowModal(null)} />
      <div className="relative bg-white dark:bg-[#151c2c] w-full max-w-lg rounded-3xl shadow-2xl border border-zinc-200 dark:border-slate-800 overflow-hidden animate-modal-in max-h-[92vh] flex flex-col">
        <div className={`h-1.5 w-full ${isReportMode ? 'bg-amber-500' : 'bg-halliburton-red'}`} />

        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="title-font text-lg font-black text-zinc-900 dark:text-white uppercase italic tracking-tight">
              {titleText}
            </h3>
            <p className="text-[11px] font-bold text-zinc-400">
              {isReportMode
                ? (modalData?.name || '')
                : (isEn ? 'Updates in real time for all users' : 'Se actualiza en tiempo real para todos los usuarios')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(null)}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <Icon name="alert-circle" size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isReportMode ? (
            <div className="space-y-3">
              <p className="text-xs font-bold text-zinc-600 dark:text-slate-300 leading-relaxed">
                {isEn
                  ? 'Flag this link so any teammate with the updated URL can fix it in 1 click.'
                  : 'Marcá este enlace para que cualquier compañero que tenga la nueva URL pueda actualizarlo en 1 clic.'}
              </p>
              <div>
                <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
                  {isEn ? 'Short note (optional)' : 'Motivo breve (opcional)'}
                </label>
                <input
                  type="text"
                  autoFocus
                  className="w-full min-h-[44px] input-style text-sm font-bold"
                  placeholder={isEn ? 'e.g. 404 error, updated KB in ServiceNow...' : 'Ej: Error 404, cambió el código KB en ServiceNow...'}
                  value={form.reportNote}
                  onChange={(e) => setForm({ ...form, reportNote: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <>
              {/* Nombre */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider">
                    {isEn ? 'Title / Name' : 'Nombre'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowEnField((v) => !v)}
                    className="text-[10px] font-black uppercase text-zinc-400 hover:text-halliburton-red"
                  >
                    {showEnField
                      ? (isEn ? 'Hide EN title' : 'Ocultar inglés')
                      : (isEn ? '+ English title (optional)' : '+ Nombre en inglés (opcional)')}
                  </button>
                </div>
                <input
                  type="text"
                  autoFocus
                  required
                  className="w-full min-h-[44px] input-style text-sm font-bold"
                  placeholder={isLinkMode ? (isEn ? 'e.g. JSA Barite Big Bag Hoisting' : 'Ej: JSA Izaje de Bolsones de Barita') : ''}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              {showEnField && (
                <div>
                  <label className="text-[11px] font-extrabold text-zinc-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">
                    {isEn ? 'English Title (optional)' : 'Nombre en Inglés (opcional)'}
                  </label>
                  <input
                    type="text"
                    className="w-full min-h-[42px] input-style text-sm font-semibold"
                    value={form.nameEn}
                    onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                  />
                </div>
              )}

              {/* URL + Probar + Validaciones */}
              {isLinkMode && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider">
                        URL
                      </label>
                      {urlCheck?.ok && (
                        <a
                          href={urlCheck.normalizedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-black uppercase text-halliburton-red hover:underline flex items-center gap-1"
                        >
                          <span>{isEn ? 'Test URL' : 'Probar URL'}</span>
                          <Icon name="external-link" size={11} />
                        </a>
                      )}
                    </div>
                    <input
                      type="text"
                      required
                      className={`w-full min-h-[44px] input-style text-sm font-bold ${
                        urlCheck && !urlCheck.ok ? 'border-red-500' : ''
                      }`}
                      placeholder="https://halliburton.service-now.com/..."
                      value={form.url}
                      onChange={(e) => setForm({ ...form, url: e.target.value })}
                    />
                    {urlCheck && !urlCheck.ok && (
                      <p className="mt-1 text-[11px] font-bold text-red-600 dark:text-red-400">{urlCheck.error}</p>
                    )}
                    {urlCheck?.ok && urlCheck.isPersonalShareWarning && (
                      <p className="mt-1.5 p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                        ⚠ {isEn
                          ? 'Personal Drive/OneDrive link detected: make sure sharing permissions are open to the team.'
                          : 'Enlace personal de OneDrive/Drive detectado: verificá que tenga permisos compartidos para todo el equipo.'}
                      </p>
                    )}
                    {duplicateHit && (
                      <p className="mt-1.5 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                        ⚠ {isEn
                          ? `Similar link already exists in ${duplicateHit.sectorName} → ${duplicateHit.subsectorName}: "${duplicateHit.link.name_es || duplicateHit.link.name}".`
                          : `Ya existe un enlace similar en ${duplicateHit.sectorName} → ${duplicateHit.subsectorName}: "${duplicateHit.link.name_es || duplicateHit.link.name}".`}
                      </p>
                    )}
                  </div>

                  {/* Selector de Sector y Categoría */}
                  {sectors.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider mb-1 block">
                          {isEn ? 'Tab / Sector' : 'Pestaña / Sector'}
                        </label>
                        <select
                          value={form.sid}
                          onChange={(e) => {
                            const nextSid = e.target.value;
                            const nextSec = sectors.find((s) => s.id === nextSid);
                            setForm({
                              ...form,
                              sid: nextSid,
                              subsid: nextSec?.subsectors?.[0]?.id || ''
                            });
                          }}
                          className="w-full min-h-[42px] input-style text-xs font-bold"
                        >
                          {sectors.map((s) => (
                            <option key={s.id} value={s.id}>
                              {isEn ? (s.name_en || s.name) : (s.name_es || s.name)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider mb-1 block">
                          {isEn ? 'Category' : 'Categoría'}
                        </label>
                        <select
                          value={form.subsid}
                          onChange={(e) => setForm({ ...form, subsid: e.target.value })}
                          className="w-full min-h-[42px] input-style text-xs font-bold"
                        >
                          {(selectedSector?.subsectors || []).map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {isEn ? (sub.name_en || sub.name) : (sub.name_es || sub.name)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Nota opcional */}
                  <div>
                    <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider mb-1 block">
                      {isEn ? 'Short note (optional)' : 'Nota breve (opcional)'}
                    </label>
                    <input
                      type="text"
                      className="w-full min-h-[42px] input-style text-xs font-semibold"
                      placeholder={isEn ? 'e.g. Updated 2026 · Requires Halliburton VPN' : 'Ej: Vigente 2026 · Requiere red Halliburton'}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                  </div>
                </>
              )}
            </>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowModal(null)}
              className="min-h-[44px] px-5 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
            >
              {isEn ? 'Cancel' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={busy || (isLinkMode && urlCheck && !urlCheck.ok)}
              className={`flex-1 min-h-[44px] rounded-2xl font-black uppercase text-xs tracking-wider shadow-lg disabled:opacity-40 ${
                isReportMode ? 'bg-amber-500 hover:bg-amber-600 text-slate-950' : 'btn-primary'
              }`}
            >
              {busy
                ? (isEn ? 'Saving...' : 'Guardando...')
                : isReportMode
                  ? (isEn ? 'Flag as Broken' : 'Reportar Caído')
                  : (isEn ? 'Save Live for Everyone' : 'Guardar en Vivo para Todos')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Modal = ({
  showModal,
  setShowModal,
  modalData,
  sectors = [],
  addSector,
  addSubsector,
  addLink,
  updateItem,
  reportLinkBroken,
  onCatalogChanged,
  onCreateLinkFromGap,
  onNavigate,
  onAuthSuccess,
  isSuperAdmin = false,
  lang
}) => {
  if (!showModal) return null;

  if (showModal === 'quick-guide') {
    return (
      <QuickGuideModal
        onClose={() => setShowModal(null)}
        onNavigate={(target) => {
          if (onNavigate) onNavigate(target);
        }}
        lang={lang}
      />
    );
  }

  if (showModal === 'accuris-guide') {
    return <AccurisGuideModal setShowModal={setShowModal} lang={lang} />;
  }

  if (showModal === 'payslip-warning') {
    return <PayslipWarningModal setShowModal={setShowModal} modalData={modalData} lang={lang} />;
  }

  if (showModal === 'link-activity') {
    return (
      <LinkActivityModal
        initialTab={modalData?.initialTab || 'radar'}
        sectors={sectors}
        onClose={() => setShowModal(null)}
        onCatalogChanged={onCatalogChanged}
        onCreateLinkFromGap={onCreateLinkFromGap}
        isSuperAdmin={isSuperAdmin}
        lang={lang}
      />
    );
  }

  if (showModal === 'quick-auth') {
    return (
      <AuthScreen
        lang={lang}
        isSwitchMode
        onClose={() => setShowModal(null)}
        onSuccess={() => {
          setShowModal(null);
          if (onAuthSuccess) onAuthSuccess();
        }}
      />
    );
  }

  return (
    <ModalFormBody
      showModal={showModal}
      setShowModal={setShowModal}
      modalData={modalData}
      sectors={sectors}
      addSector={addSector}
      addSubsector={addSubsector}
      addLink={addLink}
      updateItem={updateItem}
      reportLinkBroken={reportLinkBroken}
      lang={lang}
    />
  );
};

export default Modal;
