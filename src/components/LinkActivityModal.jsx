import React, { useState, useEffect, useCallback } from 'react';
import Icon from './Icon';
import {
  fetchHubAuditAndTrash,
  restoreHubLink,
  restoreHubSector,
  restoreHubSubsector,
  rollbackLinkFromAudit
} from '../services/linksHubApi';
import { fetchRadarAnalytics, updateSearchGapStatus } from '../services/telemetryApi';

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

const LinkActivityModal = ({
  initialTab = 'radar',
  sectors = [],
  onClose,
  onCatalogChanged,
  onCreateLinkFromGap,
  isSuperAdmin = false,
  lang = 'es'
}) => {
  const isEn = lang === 'en';
  const [tab, setTab] = useState(initialTab || 'radar'); // 'radar' | 'audit' | 'trash'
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
  const [radar, setRadar] = useState({
    openGaps: [],
    resolvedGaps: [],
    topLinks: [],
    topCalcs: [],
    topModules: [],
    allUsageIds: new Set()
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
      const [auditRes, radarRes] = await Promise.all([
        fetchHubAuditAndTrash(50),
        fetchRadarAnalytics().catch(() => ({
          openGaps: [],
          resolvedGaps: [],
          topLinks: [],
          topCalcs: [],
          topModules: [],
          allUsageIds: new Set()
        }))
      ]);
      setData(auditRes);
      setRadar(radarRes);
    } catch (err) {
      setErrorMsg(
        err?.code === 'AUTH_REQUIRED'
          ? (isEn ? 'Sign in to view Radar, history & trash.' : 'Iniciá sesión para ver el Radar, historial y papelera.')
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

  const totalActiveLinks = sectors.reduce(
    (acc, s) => acc + (s.subsectors || []).reduce((a2, sub) => a2 + (sub.links || []).length, 0),
    0
  );
  const brokenLinksCount = sectors.reduce(
    (acc, s) =>
      acc +
      (s.subsectors || []).reduce(
        (a2, sub) => a2 + (sub.links || []).filter((l) => l.health_status === 'broken_reported').length,
        0
      ),
    0
  );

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

  const handleDismissGap = async (termNormalized) => {
    setBusyId(`gap_${termNormalized}`);
    setErrorMsg('');
    try {
      await updateSearchGapStatus(termNormalized, 'dismissed');
      setRadar((prev) => ({
        ...prev,
        openGaps: prev.openGaps.filter((g) => g.term_normalized !== termNormalized)
      }));
    } catch (err) {
      setErrorMsg(String(err?.message || err));
    } finally {
      setBusyId(null);
    }
  };

  const maxLinkHits = Math.max(1, ...(radar.topLinks || []).map((x) => Number(x.total_hits) || 1));
  const maxCalcHits = Math.max(1, ...(radar.topCalcs || []).map((x) => Number(x.total_hits) || 1));

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in text-left">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#151c2c] w-full max-w-3xl max-h-[88vh] rounded-3xl shadow-2xl border border-zinc-200 dark:border-slate-800 overflow-hidden flex flex-col animate-modal-in">
        <div className="h-1.5 w-full bg-halliburton-red shrink-0" />

        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/40 text-halliburton-red flex items-center justify-center">
              <Icon name={tab === 'radar' ? 'bar-chart-3' : 'history'} size={20} />
            </div>
            <div>
              <h3 className="title-font text-lg font-black uppercase italic tracking-tight text-zinc-900 dark:text-white leading-tight">
                {isEn ? 'Usage Radar, Activity & Recovery' : 'Radar de Mejora, Novedades y Papelera'}
              </h3>
              <p className="text-[11px] font-bold text-zinc-500 dark:text-slate-400">
                {isEn
                  ? 'Zero-result searches, team heatmap (Day/Night shifts), audit log & 1-click recovery.'
                  : 'Búsquedas sin resultados, mapa de calor Día/Noche, historial de cambios y papelera reversible.'}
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
          <div className="flex gap-1 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('radar')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'radar' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              <Icon name="bar-chart-3" size={13} />
              <span>{isEn ? `Radar (${radar.openGaps.length})` : `Radar (${radar.openGaps.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                tab === 'audit' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {isEn ? `Changes (${data.auditLogs.length})` : `Cambios (${data.auditLogs.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('trash')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                tab === 'trash' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {isEn ? `Trash (${totalTrash})` : `Papelera (${totalTrash})`}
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
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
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
              {isEn ? 'Loading telemetry & history...' : 'Cargando radar e historial...'}
            </div>
          ) : tab === 'radar' ? (
            <div className="space-y-6">
              {/* KPI Strip: Salud del Directorio */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800">
                  <span className="text-[10px] font-black uppercase text-zinc-400 block">{isEn ? 'Active Links' : 'Links Activos'}</span>
                  <span className="text-2xl font-black text-zinc-900 dark:text-white tabular-nums">{totalActiveLinks}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
                  <span className="text-[10px] font-black uppercase text-halliburton-red block">{isEn ? 'Unmet Searches' : 'Búsquedas sin Hallar'}</span>
                  <span className="text-2xl font-black text-halliburton-red tabular-nums">{radar.openGaps.length}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
                  <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 block">{isEn ? 'Flagged Broken' : 'Reportados Caídos'}</span>
                  <span className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">{brokenLinksCount}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                  <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 block">{isEn ? 'Gaps Resolved' : 'Brechas Resueltas'}</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{radar.resolvedGaps.length}</span>
                </div>
              </div>

              {/* Bloque 1: Búsquedas Fallidas (Zero-Result Queries) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-halliburton-red" />
                    <span>{isEn ? 'Top Zero-Result Searches (What Engineers Look For)' : 'Búsquedas Sin Resultados (Lo que pide el campo)'}</span>
                  </h4>
                </div>
                {radar.openGaps.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-slate-900/50 border border-dashed border-zinc-200 dark:border-slate-800 text-center text-xs font-bold text-zinc-400">
                    {isEn
                      ? 'No unmet searches recorded yet. When someone searches for a missing JSA or link, it will appear here automatically.'
                      : 'Todavía no hay búsquedas sin resultados. Cada vez que alguien busque un JSA o enlace que no existe, aparecerá acá automáticamente.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {radar.openGaps.map((g) => (
                      <div
                        key={g.term_normalized}
                        className="p-3 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-zinc-900 dark:text-white">
                              &ldquo;{g.sample_query}&rdquo;
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-red-100 dark:bg-red-950/60 text-halliburton-red text-[10px] font-black tabular-nums">
                              {g.hit_count} {g.hit_count === 1 ? (isEn ? 'search' : 'búsqueda') : (isEn ? 'searches' : 'búsquedas')}
                            </span>
                            <span className="text-[10px] font-bold text-zinc-400">
                              ☀ {g.day_hits || 0} · 🌙 {g.night_hits || 0}
                            </span>
                          </div>
                          <div className="text-[10px] font-bold text-zinc-400 mt-0.5">
                            {isEn ? 'Last searched:' : 'Última vez:'} {formatShortDate(g.last_seen_at, lang)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onCreateLinkFromGap && (
                            <button
                              type="button"
                              onClick={() => onCreateLinkFromGap(g)}
                              className="px-3 py-1.5 rounded-xl btn-primary text-[10px] font-black uppercase tracking-wider flex items-center gap-1"
                            >
                              <Icon name="plus" size={11} />
                              <span>{isEn ? 'Create Link' : 'Crear Link'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === `gap_${g.term_normalized}`}
                            onClick={() => handleDismissGap(g.term_normalized)}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-zinc-200 dark:border-slate-700 text-[10px] font-black uppercase text-zinc-500"
                            title={isEn ? 'Ignore typo or irrelevant search' : 'Descartar error de tipeo'}
                          >
                            {isEn ? 'Dismiss' : 'Descartar'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bloque 2: Mapa de Calor de Uso (Links + Calculadoras por Turno Día/Noche) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white flex items-center gap-1.5">
                    <Icon name="flame" size={14} className="text-halliburton-red" />
                    <span>{isEn ? 'Most Used Links' : 'Links Más Usados'}</span>
                  </h4>
                  {radar.topLinks.length === 0 ? (
                    <p className="text-xs font-bold text-zinc-400">
                      {isEn ? 'Clicks will populate here as the team uses the hub.' : 'Se irá completando a medida que el equipo use los enlaces.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {radar.topLinks.map((u) => {
                        const pct = Math.max(8, Math.round((Number(u.total_hits) / maxLinkHits) * 100));
                        return (
                          <div key={u.resource_id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-zinc-800 dark:text-slate-200 truncate">{u.resource_label}</span>
                              <span className="font-mono font-black text-zinc-900 dark:text-white shrink-0 tabular-nums">
                                {u.total_hits} <span className="text-[9px] text-zinc-400 font-sans">(☀{u.day_hits} 🌙{u.night_hits})</span>
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-halliburton-red rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white flex items-center gap-1.5">
                    <Icon name="calculator" size={14} className="text-sky-600 dark:text-sky-400" />
                    <span>{isEn ? 'Most Used Tools & Calculators' : 'Calculadoras y Módulos Más Usados'}</span>
                  </h4>
                  {radar.topCalcs.length === 0 && radar.topModules.length === 0 ? (
                    <p className="text-xs font-bold text-zinc-400">
                      {isEn ? 'Usage stats will appear here automatically.' : 'Las estadísticas de uso aparecerán aquí automáticamente.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {[...radar.topCalcs, ...radar.topModules]
                        .sort((a, b) => b.total_hits - a.total_hits)
                        .slice(0, 10)
                        .map((u) => {
                          const maxTool = Math.max(maxCalcHits, ...(radar.topModules || []).map((m) => m.total_hits || 1));
                          const pct = Math.max(8, Math.round((Number(u.total_hits) / maxTool) * 100));
                          return (
                            <div key={`${u.resource_type}_${u.resource_id}`} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-zinc-800 dark:text-slate-200 truncate">{u.resource_label}</span>
                                <span className="font-mono font-black text-zinc-900 dark:text-white shrink-0 tabular-nums">
                                  {u.total_hits} <span className="text-[9px] text-zinc-400 font-sans">(☀{u.day_hits} 🌙{u.night_hits})</span>
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-slate-800 overflow-hidden">
                                <div className="h-full bg-sky-500 rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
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
                    <div className="text-[10px] font-black uppercase text-zinc-400">Subsector</div>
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
                    <div className="text-[10px] font-black uppercase text-zinc-400">Sector</div>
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
