import React, { useState, useEffect, useMemo } from 'react';
import Icon from '../../Icon';
import { searchGlobalLotsCloud } from '../../../services/warehouseApi';
import { formatQty } from '../../../utils/decimalUtils';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const MOVEMENT_BADGES = {
  RECEPTION: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300',
  BULK_IMPORT: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300',
  TRANSFER_OUT: 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300',
  TRANSFER_IN: 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300',
  CONSUMPTION: 'bg-red-100 dark:bg-red-950/50 text-halliburton-red border-red-300',
  DEPLETE: 'bg-red-100 dark:bg-red-950/50 text-halliburton-red border-red-300',
  LOSS_DAMAGE: 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300',
  RECONCILIATION_ADJ: 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300',
  MOVE_SLOT: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300',
  SWAP_SLOT: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300'
};

const LotTraceabilityView = ({ initialQuery = '', onJumpToWarehouse, lang = 'es' }) => {
  const tw = useWarehouseI18n(lang);
  const [query, setQuery] = useState(initialQuery || '');
  const [result, setResult] = useState({ live_pallets: [], movements: [] });
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [typeFilter, setTypeFilter] = useState('ALL');

  const runSearch = async (qStr) => {
    const clean = String(qStr ?? query).trim();
    if (clean.length < 2) return;
    setLoading(true);
    setHasSearched(true);
    try {
      const res = await searchGlobalLotsCloud(clean, 150);
      setResult(res || { live_pallets: [], movements: [] });
    } catch (e) {
      console.warn('Lot trace search error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim().length >= 2) {
      setQuery(initialQuery);
      runSearch(initialQuery);
    }
  }, [initialQuery]);

  const metrics = useMemo(() => {
    let inPlant = 0;
    let inRigs = 0;
    let received = 0;
    let consumed = 0;
    const unit = result.live_pallets?.[0]?.unit || result.movements?.[0]?.unit || 'KG';

    (result.live_pallets || []).forEach((p) => {
      if (p.warehouse_type === 'plant') inPlant += Number(p.qty || 0);
      else inRigs += Number(p.qty || 0);
    });

    (result.movements || []).forEach((m) => {
      if (m.movement_type === 'RECEPTION' || m.movement_type === 'BULK_IMPORT') {
        received += Math.abs(Number(m.delta_qty || 0));
      } else if (m.movement_type === 'CONSUMPTION' || m.movement_type === 'DEPLETE' || m.movement_type === 'LOSS_DAMAGE') {
        consumed += Math.abs(Number(m.delta_qty || 0));
      }
    });

    return { inPlant, inRigs, received, consumed, unit };
  }, [result]);

  const filteredMovements = useMemo(() => {
    const list = result.movements || [];
    if (typeFilter === 'ALL') return list;
    return list.filter((m) => m.movement_type === typeFilter);
  }, [result.movements, typeFilter]);

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Search Bar */}
      <div className="bg-white dark:bg-[#151c2c] p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
          <div>
            <h2 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white leading-none">
              {tw('traceTitle')}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">{tw('traceSubtitle')}</p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tw('traceSearchPlaceholder')}
            className="flex-1 min-h-[46px] input-style text-base font-mono font-bold"
          />
          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="min-h-[46px] px-5 btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-2 disabled:opacity-40"
          >
            <Icon name="search" size={16} />
            <span>{loading ? tw('loadingLabel') : tw('traceSearchBtn')}</span>
          </button>
        </form>
      </div>

      {hasSearched && (
        <>
          {/* Closed Mass Balance Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-black uppercase text-zinc-500">{tw('receivedMetric')}</span>
              <div className="title-font text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {formatQty(metrics.received, lang)} <span className="text-xs">{metrics.unit}</span>
              </div>
            </div>
            <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-black uppercase text-zinc-500">{tw('inPlantMetric')}</span>
              <div className="title-font text-2xl font-black tabular-nums text-zinc-900 dark:text-white mt-1">
                {formatQty(metrics.inPlant, lang)} <span className="text-xs">{metrics.unit}</span>
              </div>
            </div>
            <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-black uppercase text-zinc-500">{tw('inRigsMetric')}</span>
              <div className="title-font text-2xl font-black tabular-nums text-blue-600 dark:text-blue-400 mt-1">
                {formatQty(metrics.inRigs, lang)} <span className="text-xs">{metrics.unit}</span>
              </div>
            </div>
            <div className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-black uppercase text-zinc-500">{tw('consumedMetric')}</span>
              <div className="title-font text-2xl font-black tabular-nums text-halliburton-red mt-1">
                {formatQty(metrics.consumed, lang)} <span className="text-xs">{metrics.unit}</span>
              </div>
            </div>
          </div>

          {/* Live Stock Distribution */}
          <div className="bg-white dark:bg-[#151c2c] p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
              {tw('liveLocationsTitle')} ({result.live_pallets?.length || 0})
            </h3>
            {(result.live_pallets || []).length === 0 ? (
              <p className="text-xs font-bold text-zinc-400 py-3">{tw('noResults')}</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-slate-800">
                {result.live_pallets.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <span className="text-sm font-black text-zinc-900 dark:text-white">{p.warehouse_name}</span>
                      <span className="ml-2 text-xs font-bold text-zinc-500">
                        {p.sector_name} · Pos <span className="font-mono font-black text-halliburton-red">{p.col_label}{p.row_label}</span>
                      </span>
                      <div className="text-xs text-zinc-600 dark:text-slate-300">
                        {p.product_name} &bull; {lang === 'en' ? 'Lot' : 'Lote'} <span className="font-mono font-black text-amber-600 dark:text-amber-400">{p.lot_number}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-black tabular-nums text-zinc-900 dark:text-white">
                        {formatQty(p.qty, lang)} {p.unit}
                      </span>
                      {onJumpToWarehouse && (
                        <button
                          type="button"
                          onClick={() => onJumpToWarehouse(p.warehouse_id, p.lot_number)}
                          className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-halliburton-red hover:text-white dark:bg-slate-800 text-xs font-black uppercase transition-colors"
                        >
                          {tw('openMapBtn')} &rarr;
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Immutable Ledger Timeline */}
          <div className="bg-white dark:bg-[#151c2c] p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                {tw('ledgerTimelineTitle')} ({filteredMovements.length})
              </h3>
              <div className="flex gap-1 flex-wrap">
                {['ALL', 'RECEPTION', 'CONSUMPTION', 'TRANSFER_OUT', 'TRANSFER_IN', 'RECONCILIATION_ADJ'].map((tKey) => (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => setTypeFilter(tKey)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                      typeFilter === tKey ? 'bg-halliburton-red text-white' : 'bg-zinc-100 dark:bg-slate-800 text-zinc-500'
                    }`}
                  >
                    {tKey}
                  </button>
                ))}
              </div>
            </div>

            {filteredMovements.length === 0 ? (
              <p className="text-xs font-bold text-zinc-400 py-3">{tw('noResults')}</p>
            ) : (
              <div className="space-y-2.5">
                {filteredMovements.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black uppercase ${MOVEMENT_BADGES[m.movement_type] || 'bg-zinc-200 text-zinc-700'}`}>
                          {m.movement_type}
                        </span>
                        <span className="text-xs font-black text-zinc-900 dark:text-white">{m.warehouse_name}</span>
                        <span className="text-[11px] text-zinc-400">
                          {new Date(m.created_at).toLocaleString()} ({m.shift_code})
                        </span>
                      </div>
                      <div className="text-xs font-bold text-zinc-700 dark:text-slate-200">
                        {m.product_name} &bull; {lang === 'en' ? 'Lot' : 'Lote'} <span className="font-mono text-amber-600 dark:text-amber-400">{m.lot_number}</span>
                        {m.well_name && <span className="ml-2 text-blue-600 dark:text-blue-400">· {m.well_name}</span>}
                        {m.remito_number && <span className="ml-2 font-mono text-zinc-500">· {lang === 'en' ? 'Ref' : 'Rem'}: {m.remito_number}</span>}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-slate-400">
                        {m.actor_name_snapshot}
                        {m.from_slot && ` · ${m.from_slot}`}
                        {m.to_slot && ` → ${m.to_slot}`}
                        {m.notes && ` · "${m.notes}"`}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={`font-mono text-base font-black tabular-nums ${Number(m.delta_qty) < 0 ? 'text-halliburton-red' : Number(m.delta_qty) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500'}`}>
                        {Number(m.delta_qty) > 0 ? '+' : ''}{formatQty(m.delta_qty, lang)} {m.unit}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400">
                        {formatQty(m.before_qty, lang)} &rarr; {formatQty(m.after_qty, lang)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default LotTraceabilityView;
