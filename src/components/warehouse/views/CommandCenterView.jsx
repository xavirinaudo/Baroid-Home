import React, { useState, useMemo } from 'react';
import Icon from '../../Icon';
import { formatQty } from '../../../utils/decimalUtils';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const CommandCenterView = ({
  summary,
  loading,
  localLegacyCount = 0,
  onOpenWarehouse,
  onOpenJoinModal,
  onOpenNewWarehouse,
  onOpenShareModal,
  onImportLocalToActive,
  onJumpToLotTrace,
  onRefresh,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [quickQuery, setQuickQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'plant' | 'rig'

  const warehouses = summary?.warehouses || [];
  const productMatrix = summary?.product_matrix || [];

  const filteredWarehouses = useMemo(() => {
    if (typeFilter === 'all') return warehouses;
    return warehouses.filter((w) => w.warehouse_type === typeFilter);
  }, [warehouses, typeFilter]);

  const totals = useMemo(() => {
    let pallets = 0;
    let solidsKg = 0;
    let liquidsLt = 0;
    let alerts = summary?.total_in_transit || 0;
    warehouses.forEach((w) => {
      pallets += Number(w.active_pallets || 0);
      solidsKg += Number(w.total_solids_kg || 0);
      liquidsLt += Number(w.total_liquids_lt || 0);
      alerts += Number(w.expiring_pallets || 0);
    });
    return { pallets, solidsKg, liquidsLt, alerts };
  }, [warehouses, summary?.total_in_transit]);

  // Agrupación de Matriz Producto x Almacén
  const matrixRows = useMemo(() => {
    const map = new Map();
    productMatrix.forEach((row) => {
      const key = `${row.product_name}__${row.unit}`;
      if (!map.has(key)) {
        map.set(key, {
          product_name: row.product_name,
          unit: row.unit,
          byWh: {},
          total: 0
        });
      }
      const entry = map.get(key);
      const q = Number(row.total_qty || 0);
      entry.byWh[row.warehouse_id] = (entry.byWh[row.warehouse_id] || 0) + q;
      entry.total += q;
    });
    return Array.from(map.values()).sort((a, b) => a.product_name.localeCompare(b.product_name));
  }, [productMatrix]);

  const quickMatches = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return matrixRows.filter((r) => r.product_name.toLowerCase().includes(q));
  }, [matrixRows, quickQuery]);

  const handleExportMatrixCsv = () => {
    if (matrixRows.length === 0) return;
    const headers = [tw('productCol'), 'Unit', ...warehouses.map((w) => `${w.name} (${w.code})`), tw('networkTotalCol')];
    const lines = [headers.join(';')];
    matrixRows.forEach((r) => {
      const rowCells = [
        `"${r.product_name}"`,
        r.unit,
        ...warehouses.map((w) => Number(r.byWh[w.id] || 0)),
        r.total
      ];
      lines.push(rowCells.join(';'));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = `Baroid_Matriz_Almacenes_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const getSiteBadge = (type) => {
    if (type === 'plant') return { label: tw('sitePlant'), cls: 'bg-red-100 dark:bg-red-950/50 text-halliburton-red border-red-200 dark:border-red-900', icon: 'factory' };
    if (type === 'rig') return { label: tw('siteRig'), cls: 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900', icon: 'layers' };
    return { label: tw('siteBase'), cls: 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900', icon: 'package' };
  };

  const getRoleLabel = (role) => {
    if (role === 'owner') return tw('roleOwner');
    if (role === 'editor') return tw('roleEditor');
    return tw('roleViewer');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            {tw('kpiWarehouses')}
          </span>
          <div className="title-font text-3xl font-black tabular-nums text-zinc-900 dark:text-white mt-1">
            {warehouses.length}
          </div>
          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            {totals.pallets} {tw('kpiPallets').toLowerCase()}
          </span>
        </div>

        <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            {tw('kpiTotalSolids')}
          </span>
          <div className="title-font text-3xl font-black tabular-nums text-zinc-900 dark:text-white mt-1">
            {formatQty(totals.solidsKg, lang, 0)}{' '}
            <span className="text-sm text-halliburton-red">KG</span>
          </div>
          <span className="text-[11px] font-bold text-zinc-400">
            {(totals.solidsKg / 1000).toFixed(1)} TN
          </span>
        </div>

        <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            {tw('kpiTotalLiquids')}
          </span>
          <div className="title-font text-3xl font-black tabular-nums text-zinc-900 dark:text-white mt-1">
            {formatQty(totals.liquidsLt, lang, 0)}{' '}
            <span className="text-sm text-purple-600 dark:text-purple-400">LT</span>
          </div>
          <span className="text-[11px] font-bold text-zinc-400">
            {(totals.liquidsLt / 1000).toFixed(1)} m³
          </span>
        </div>

        <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
            {tw('kpiAlerts')}
          </span>
          <div className={`title-font text-3xl font-black tabular-nums mt-1 ${totals.alerts > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {totals.alerts}
          </div>
          <span className="text-[11px] font-bold text-zinc-400">
            {summary?.total_in_transit || 0} IN TRANSIT
          </span>
        </div>
      </div>

      {/* 1-Click Local Legacy Migration Banner */}
      {localLegacyCount > 0 && warehouses.length > 0 && onImportLocalToActive && (
        <div className="p-4 rounded-3xl bg-emerald-50 dark:bg-emerald-950/30 border-2 border-emerald-300 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Icon name="upload-cloud" size={20} />
            </div>
            <div>
              <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                {tw('importLocalBannerTitle', { count: localLegacyCount })}
              </h4>
              <p className="text-xs font-semibold text-emerald-800/80 dark:text-emerald-300/80">
                {tw('importLocalBannerDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onImportLocalToActive}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow shrink-0"
          >
            {tw('importLocalBtn')}
          </button>
        </div>
      )}

      {/* Instant Search "Where do I have X?" */}
      <div className="bg-white dark:bg-[#151c2c] p-4 sm:p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
              {tw('whereDoIHaveTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onJumpToLotTrace && onJumpToLotTrace(quickQuery)}
            className="text-xs font-black uppercase tracking-wider text-halliburton-red hover:underline flex items-center gap-1 self-start sm:self-auto"
          >
            <Icon name="search" size={13} />
            <span>{tw('tabLotTrace')} &rarr;</span>
          </button>
        </div>

        <input
          type="text"
          value={quickQuery}
          onChange={(e) => setQuickQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && quickQuery.trim().length >= 2 && onJumpToLotTrace) {
              onJumpToLotTrace(quickQuery.trim());
            }
          }}
          placeholder={tw('whereDoIHavePlaceholder')}
          className="w-full min-h-[44px] input-style text-sm font-bold"
        />

        {quickMatches.length > 0 && (
          <div className="space-y-2 pt-1">
            {quickMatches.slice(0, 6).map((row) => (
              <div
                key={`${row.product_name}-${row.unit}`}
                className="p-3 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-2"
              >
                <div className="font-black text-sm text-zinc-900 dark:text-white">
                  {row.product_name}{' '}
                  <span className="text-halliburton-red font-mono">
                    ({formatQty(row.total, lang)} {row.unit})
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {warehouses
                    .filter((w) => (row.byWh[w.id] || 0) > 0)
                    .map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => onOpenWarehouse(w.id, row.product_name)}
                        className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 hover:border-halliburton-red text-xs font-bold text-zinc-700 dark:text-slate-200 transition-colors"
                      >
                        {w.name}: <span className="font-mono font-black text-halliburton-red">{formatQty(row.byWh[w.id], lang)} {row.unit}</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Authorized Warehouses Grid */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
              {tw('authorizedWarehousesTitle')}
            </h3>
            <div className="flex gap-1 ml-2">
              {['all', 'plant', 'rig'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTypeFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                    typeFilter === f ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900' : 'bg-zinc-100 dark:bg-slate-800 text-zinc-500'
                  }`}
                >
                  {f === 'all' ? (lang === 'es' ? 'Todos' : 'All') : f === 'plant' ? 'LMP' : (lang === 'es' ? 'Equipos' : 'Rigs')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase text-zinc-700 dark:text-slate-200 flex items-center gap-1.5"
            >
              <Icon name="refresh-cw" size={13} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onOpenJoinModal}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm"
            >
              <Icon name="key" size={13} />
              <span>{tw('joinWithPasscodeBtn')}</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewWarehouse}
              className="px-4 py-2 rounded-xl bg-halliburton-red hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md"
            >
              <Icon name="plus-circle" size={14} />
              <span>{tw('newWarehouseBtn')}</span>
            </button>
          </div>
        </div>

        {filteredWarehouses.length === 0 ? (
          <div className="bg-white dark:bg-[#151c2c] p-10 rounded-[2.5rem] border-2 border-dashed border-zinc-300 dark:border-slate-700 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-halliburton-red/10 text-halliburton-red flex items-center justify-center mx-auto">
              <Icon name="warehouse" size={28} />
            </div>
            <div>
              <h4 className="title-font text-xl font-black uppercase italic text-zinc-900 dark:text-white">
                {tw('emptyWarehousesTitle')}
              </h4>
              <p className="text-sm text-zinc-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                {tw('emptyWarehousesDesc')}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={onOpenNewWarehouse}
                className="px-5 py-3 btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg flex items-center gap-2"
              >
                <Icon name="plus-circle" size={16} />
                <span>{tw('newWarehouseBtn')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenJoinModal}
                className="px-5 py-3 rounded-2xl bg-zinc-900 dark:bg-slate-800 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2"
              >
                <Icon name="key" size={16} />
                <span>{tw('joinWithPasscodeBtn')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredWarehouses.map((w) => {
              const badge = getSiteBadge(w.warehouse_type);
              return (
                <div
                  key={w.id}
                  className="bg-white dark:bg-[#151c2c] rounded-3xl border border-zinc-200 dark:border-slate-800 p-5 card-shadow flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-mono text-[11px] font-black text-zinc-400">{w.code}</span>
                          {w.allow_passcode_join && (
                            <Icon name="lock" size={12} className="text-zinc-400" />
                          )}
                        </div>
                        <h4 className="title-font text-lg font-black text-zinc-900 dark:text-white truncate mt-1">
                          {w.name}
                        </h4>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase shrink-0 ${
                          w.my_role === 'owner'
                            ? 'bg-red-50 dark:bg-red-950/40 text-halliburton-red'
                            : w.my_role === 'editor'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {getRoleLabel(w.my_role)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center p-3 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200/80 dark:border-slate-800">
                      <div>
                        <span className="text-[10px] font-black uppercase text-zinc-400 block">Pallets</span>
                        <span className="text-base font-black tabular-nums text-zinc-900 dark:text-white">
                          {w.active_pallets || 0}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-zinc-400 block">Sólidos</span>
                        <span className="text-sm font-black tabular-nums text-zinc-900 dark:text-white">
                          {formatQty(w.total_solids_kg || 0, lang, 0)} kg
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-black uppercase text-zinc-400 block">Líquidos</span>
                        <span className="text-sm font-black tabular-nums text-purple-700 dark:text-purple-300">
                          {formatQty(w.total_liquids_lt || 0, lang, 0)} L
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold">
                      {Number(w.partial_pallets || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                          ⚠ {w.partial_pallets} {tw('partialsBtn').toLowerCase()}
                        </span>
                      )}
                      {Number(w.incoming_transfers || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 animate-pulse">
                          🚚 {w.incoming_transfers} IN TRANSIT
                        </span>
                      )}
                      <span className="text-zinc-400 ml-auto">
                        👥 {w.members_count || 1}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onOpenWarehouse(w.id)}
                      className="flex-1 py-2.5 px-4 btn-primary rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5"
                    >
                      <span>{tw('openMapBtn')}</span>
                      <Icon name="arrow-right" size={14} />
                    </button>
                    {w.my_role === 'owner' && onOpenShareModal && (
                      <button
                        type="button"
                        onClick={() => onOpenShareModal(w)}
                        className="p-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-600 dark:text-slate-300"
                        title={tw('sharePermissionsBtn')}
                      >
                        <Icon name="settings" size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cross-Warehouse Comparison Matrix */}
      {matrixRows.length > 0 && warehouses.length > 0 && (
        <div className="bg-white dark:bg-[#151c2c] rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
              <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
                {tw('criticalMatrixTitle')}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleExportMatrixCsv}
              className="px-3.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200 flex items-center gap-1.5"
            >
              <Icon name="download" size={13} />
              <span>{tw('exportCsvBtn')}</span>
            </button>
          </div>

          <div className="overflow-x-auto custom-scrollbar-thick">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-zinc-50 dark:bg-slate-900/80 border-b border-zinc-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                  <th className="py-3 px-4 sticky left-0 bg-zinc-50 dark:bg-slate-900 z-10">{tw('productCol')}</th>
                  {warehouses.map((w) => (
                    <th key={w.id} className="py-3 px-3 text-right whitespace-nowrap">
                      {w.name}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right text-halliburton-red">{tw('networkTotalCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-slate-800">
                {matrixRows.map((row) => (
                  <tr key={`${row.product_name}-${row.unit}`} className="hover:bg-zinc-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-bold text-zinc-900 dark:text-white sticky left-0 bg-white dark:bg-[#151c2c] whitespace-nowrap">
                      {row.product_name}
                    </td>
                    {warehouses.map((w) => {
                      const val = Number(row.byWh[w.id] || 0);
                      return (
                        <td
                          key={w.id}
                          onClick={() => val > 0 && onOpenWarehouse(w.id, row.product_name)}
                          className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                            val === 0
                              ? 'text-zinc-300 dark:text-slate-700'
                              : 'font-bold text-zinc-800 dark:text-slate-200 cursor-pointer hover:text-halliburton-red'
                          }`}
                        >
                          {val > 0 ? `${formatQty(val, lang, 0)} ${row.unit}` : '—'}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 text-right font-mono font-black tabular-nums text-halliburton-red whitespace-nowrap">
                      {formatQty(row.total, lang, 0)} {row.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default CommandCenterView;
