import React, { useState, useEffect, useCallback } from 'react';
import Icon from './Icon';
import {
  fetchHubAuditAndTrash,
  restoreHubLink,
  restoreHubSector,
  restoreHubSubsector,
  rollbackLinkFromAudit
} from '../services/linksHubApi';

const formatShortDate = (iso, lang) => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString(lang === 'en' ? 'en-US' : 'es-AR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return '';
  }
};

const ACTION_META = {
  CREATE: { es: 'Agregado', en: 'Added', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  UPDATE: { es: 'Actualizado', en: 'Updated', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  ARCHIVE: { es: 'Archivado', en: 'Archived', cls: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30' },
  RESTORE: { es: 'Restaurado', en: 'Restored', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' },
  REPORT_BROKEN: { es: 'Reportado caído', en: 'Reported broken', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  MARK_FIXED: { es: 'Corregido', en: 'Fixed', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
};

const LinkActivityModal = ({ onClose, onCatalogChanged, isSuperAdmin = false, lang = 'es' }) => {
  const isEn = lang === 'en';
  const [tab, setTab] = useState('audit'); // 'audit' | 'trash'
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');
  const [data, setData] = useState({
    auditLogs: [],
    archivedLinks: [],
    archivedSubsectors: [],
    archivedSectors: []
  });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchHubAuditAndTrash(50);
      setData(res);
    } catch (err) {
      setErrorMsg(
        err?.code === 'AUTH_REQUIRED'
          ? (isEn ? 'Sign in to view audit history & trash.' : 'Iniciá sesión para ver el historial y la papelera.')
          : String(err?.message || err)
      );
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalTrash =
    (data.archivedLinks?.length || 0) +
    (data.archivedSubsectors?.length || 0) +
    (data.archivedSectors?.length || 0);

  const handleRollback = async (auditRow) => {
    setBusyId(`rb_${auditRow.id}`);
    setErrorMsg('');
    try {
      await rollbackLinkFromAudit(auditRow);
      setFeedback(isEn ? 'Previous version restored live for all users.' : 'Versión anterior restaurada en vivo para todos.');
      if (onCatalogChanged) await onCatalogChanged();
      await loadData();
    } catch (err) {
      setErrorMsg(String(err?.message || err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (kind, id) => {
    setBusyId(`res_${kind}_${id}`);
    setErrorMsg('');
    try {
      if (kind === 'link') await restoreHubLink(id);
      else if (kind === 'subsector') await restoreHubSubsector(id);
      else if (kind === 'sector') await restoreHubSector(id);
      setFeedback(isEn ? 'Item restored live for all users.' : 'Elemento restaurado en vivo para todos.');
      if (onCatalogChanged) await onCatalogChanged();
      await loadData();
    } catch (err) {
      setErrorMsg(String(err?.message || err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in text-left">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#151c2c] w-full max-w-2xl max-h-[86vh] rounded-3xl shadow-2xl border border-zinc-200 dark:border-slate-800 overflow-hidden flex flex-col animate-modal-in">
        <div className="h-1.5 w-full bg-halliburton-red shrink-0" />

        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/40 text-halliburton-red flex items-center justify-center">
              <Icon name="history" size={20} />
            </div>
            <div>
              <h3 className="title-font text-lg font-black uppercase italic tracking-tight text-zinc-900 dark:text-white leading-tight">
                {isEn ? 'Links Activity & Recovery' : 'Novedades, Auditoría y Papelera'}
              </h3>
              <p className="text-[11px] font-bold text-zinc-500 dark:text-slate-400">
                {isEn
                  ? 'Every link edit is logged in real time. Nothing is permanently deleted.'
                  : 'Cada cambio queda registrado en tiempo real. Ningún enlace se borra de forma definitiva.'}
              </p>
            </div>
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
        <div className="px-6 pt-3 pb-2 border-b border-zinc-100 dark:border-slate-800/80 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                tab === 'audit' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {isEn ? `Recent Changes (${data.auditLogs.length})` : `Cambios Recientes (${data.auditLogs.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('trash')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                tab === 'trash' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {isEn ? `Trash / Archived (${totalTrash})` : `Papelera (${totalTrash})`}
            </button>
          </div>

          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase text-zinc-600 dark:text-slate-300 flex items-center gap-1.5"
          >
            <Icon name="refresh-cw" size={12} />
            <span>{isEn ? 'Refresh' : 'Actualizar'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-3">
          {feedback && (
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              ✓ {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs font-black uppercase tracking-widest text-zinc-400 animate-pulse">
              {isEn ? 'Loading history...' : 'Cargando historial...'}
            </div>
          ) : tab === 'audit' ? (
            data.auditLogs.length === 0 ? (
              <div className="py-12 text-center text-xs font-bold text-zinc-400">
                {isEn ? 'No collaborative changes recorded yet.' : 'Todavía no hay cambios colaborativos registrados.'}
              </div>
            ) : (
              data.auditLogs.map((row) => {
                const meta = ACTION_META[row.action] || ACTION_META.UPDATE;
                const title = row.after_data?.name_es || row.before_data?.name_es || row.entity_id;
                const oldUrl = row.before_data?.url;
                const newUrl = row.after_data?.url;
                const urlChanged = oldUrl && newUrl && oldUrl !== newUrl;
                const canRollback =
                  row.entity_type === 'link' &&
                  Boolean(row.before_data) &&
                  (row.action === 'UPDATE' || row.action === 'ARCHIVE' || isSuperAdmin);

                return (
                  <div
                    key={row.id}
                    className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase ${meta.cls}`}>
                          {isEn ? meta.en : meta.es}
                        </span>
                        <span className="text-xs font-black text-zinc-900 dark:text-white">{title}</span>
                      </div>
                      <span className="text-[10px] font-bold text-zinc-400">
                        {row.actor_name} · {formatShortDate(row.created_at, lang)}
                      </span>
                    </div>

                    {urlChanged && (
                      <div className="text-[11px] font-mono space-y-0.5 bg-white dark:bg-slate-950/60 p-2 rounded-xl border border-zinc-200/80 dark:border-slate-800 break-all">
                        <div className="text-red-500 line-through opacity-80">{oldUrl}</div>
                        <div className="text-emerald-600 dark:text-emerald-400">{newUrl}</div>
                      </div>
                    )}

                    {row.action === 'REPORT_BROKEN' && row.after_data?.broken_report_note && (
                      <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        🚩 {row.after_data.broken_report_note}
                      </div>
                    )}

                    {canRollback && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          disabled={busyId === `rb_${row.id}`}
                          onClick={() => handleRollback(row)}
                          className="px-3 py-1 rounded-xl bg-white hover:bg-halliburton-red hover:text-white dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 text-[10px] font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200 transition-colors"
                        >
                          ↩ {isEn ? 'Restore previous version' : 'Restaurar versión anterior'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : totalTrash === 0 ? (
            <div className="py-12 text-center text-xs font-bold text-zinc-400">
              {isEn ? 'Trash is empty. No archived links.' : 'La papelera está vacía. No hay enlaces archivados.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.archivedLinks.map((l) => (
                <div
                  key={l.id}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-zinc-900 dark:text-white truncate">{l.name_es}</div>
                    <div className="text-[10px] font-mono text-zinc-400 truncate">{l.url}</div>
                    <div className="text-[10px] font-bold text-zinc-400 mt-0.5">
                      {isEn ? 'Archived by' : 'Archivado por'} {l.updated_by_name || 'Operador'} · {formatShortDate(l.archived_at, lang)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `res_link_${l.id}`}
                    onClick={() => handleRestore('link', l.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0"
                  >
                    ↩ {isEn ? 'Restore' : 'Restaurar'}
                  </button>
                </div>
              ))}

              {data.archivedSubsectors.map((sub) => (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase text-zinc-400">{isEn ? 'Subsector' : 'Subsector'}</div>
                    <div className="text-xs font-black text-zinc-900 dark:text-white truncate">{sub.name_es}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `res_subsector_${sub.id}`}
                    onClick={() => handleRestore('subsector', sub.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0"
                  >
                    ↩ {isEn ? 'Restore' : 'Restaurar'}
                  </button>
                </div>
              ))}

              {data.archivedSectors.map((sec) => (
                <div
                  key={sec.id}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase text-zinc-400">{isEn ? 'Sector' : 'Sector'}</div>
                    <div className="text-xs font-black text-zinc-900 dark:text-white truncate">{sec.name_es}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `res_sector_${sec.id}`}
                    onClick={() => handleRestore('sector', sec.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider shrink-0"
                  >
                    ↩ {isEn ? 'Restore' : 'Restaurar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LinkActivityModal;
