import React, { useState } from 'react';
import Icon from '../../Icon';
import { confirmTransferReceiptCloud } from '../../../services/warehouseApi';
import { formatQty } from '../../../utils/decimalUtils';
import { useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const findFreeSlotsForSector = (sector, pallets = [], neededZone = 'mixto') => {
  if (!sector) return [];
  const zones = sector.layout_config?.zones || {};
  const zoneKey = sector.sector_type === 'dual' ? (neededZone === 'liquidos' ? 'liquidos' : 'solidos') : 'mixto';
  const zCfg = zones[zoneKey] || Object.values(zones)[0];
  if (!zCfg) return [];

  const overrides = sector.layout_config?.cell_overrides || {};
  const occupied = new Set(
    pallets
      .filter((p) => p.sector_id === sector.id && (p.status === 'full' || p.status === 'partial'))
      .map((p) => `${p.zone}:${p.col_id}:${p.row_id}`)
  );

  const free = [];
  for (const r of zCfg.row_ids || []) {
    for (const c of zCfg.col_ids || []) {
      const k = `${zoneKey}:${c.id}:${r.id}`;
      const ov = overrides[k];
      if (ov === 'dead' || ov === 'aisle' || ov === 'blocked' || ov === 'pillar') continue;
      if (occupied.has(k)) continue;
      free.push({
        sector_id: sector.id,
        zone: zoneKey,
        col_id: c.id,
        row_id: r.id,
        col_label: c.label,
        row_label: r.label
      });
    }
  }
  return free;
};

const IncomingTransfersModal = ({
  isOpen,
  onClose,
  transfers = [],
  sectors = [],
  pallets = [],
  catalog = [],
  canEdit = true,
  onProcessed,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [busyId, setBusyId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  if (!isOpen) return null;

  const handleAcceptAll = async (tr) => {
    setErrorMsg('');
    const primarySector = sectors[0];
    if (!primarySector) return;

    const items = tr.stock_transfer_items || [];
    const usedSlots = new Set();
    const placements = [];

    for (const item of items) {
      const cat = catalog.find((c) => c.id === item.product_id);
      const neededZone = (cat?.product_type || (item.unit === 'LT' ? 'liquido' : 'solido')) === 'liquido' ? 'liquidos' : 'solidos';
      const candidates = findFreeSlotsForSector(primarySector, pallets, neededZone);
      const chosen = candidates.find((slot) => !usedSlots.has(`${slot.zone}:${slot.col_id}:${slot.row_id}`));

      if (!chosen) {
        setErrorMsg(
          lang === 'es'
            ? `No hay suficientes celdas libres en zona ${neededZone} para auto-ubicar todos los pallets.`
            : `Not enough free slots in ${neededZone} zone to auto-slot all pallets.`
        );
        return;
      }

      usedSlots.add(`${chosen.zone}:${chosen.col_id}:${chosen.row_id}`);
      placements.push({
        item_id: item.id,
        received_qty: Number(item.dispatched_qty),
        ...chosen
      });
    }

    setBusyId(tr.id);
    try {
      await confirmTransferReceiptCloud({
        transferId: tr.id,
        action: 'ACCEPT_ALL',
        placements
      });
      if (onProcessed) onProcessed(tw('transferAcceptedToast'));
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (tr) => {
    const reason = window.prompt(lang === 'es' ? 'Motivo del rechazo del remito:' : 'Reason for rejecting waybill:');
    if (reason === null) return;
    setBusyId(tr.id);
    setErrorMsg('');
    try {
      await confirmTransferReceiptCloud({
        transferId: tr.id,
        action: 'REJECT',
        placements: [],
        notes: reason
      });
      if (onProcessed) onProcessed(lang === 'es' ? 'Remito rechazado.' : 'Waybill rejected.');
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in max-h-[88vh] flex flex-col">
        <div className="h-1.5 bg-blue-600 w-full" />
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Icon name="truck" size={20} className="text-blue-600" />
            <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white">
              {tw('incomingModalTitle')} ({transfers.length})
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800">
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {transfers.length === 0 ? (
            <div className="p-8 text-center text-sm font-bold text-zinc-400">
              {tw('noIncomingTransfers')}
            </div>
          ) : (
            transfers.map((tr) => {
              const hoursAgo = Math.floor((Date.now() - new Date(tr.dispatched_at).getTime()) / (1000 * 60 * 60));
              const slaRed = hoursAgo >= 24;
              const slaAmber = !slaRed && hoursAgo >= 12;

              return (
                <div
                  key={tr.id}
                  className="p-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <span className="font-mono text-sm font-black text-zinc-900 dark:text-white">
                        {tr.remito_number || tr.transfer_code}
                      </span>
                      <span className="ml-2 text-xs text-zinc-500 dark:text-slate-400">
                        {tr.dispatched_by_name} &bull; {new Date(tr.dispatched_at).toLocaleString()}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase ${
                        slaRed
                          ? 'bg-red-100 text-red-700 border border-red-300'
                          : slaAmber
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-blue-100 text-blue-700 border border-blue-300'
                      }`}
                    >
                      IN TRANSIT · {hoursAgo}h
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
                    {(tr.stock_transfer_items || []).map((it) => (
                      <div key={it.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-black text-zinc-900 dark:text-white">{it.product_name}</span>
                          <span className="ml-2 font-mono font-bold text-amber-600 dark:text-amber-400">L: {it.lot_number}</span>
                        </div>
                        <span className="font-mono font-black text-zinc-900 dark:text-white">
                          {formatQty(it.dispatched_qty, lang)} {it.unit}
                        </span>
                      </div>
                    ))}
                  </div>

                  {canEdit && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={busyId === tr.id}
                        onClick={() => handleReject(tr)}
                        className="px-3.5 py-2 rounded-xl bg-zinc-200 hover:bg-zinc-300 dark:bg-slate-800 text-xs font-black uppercase text-zinc-700 dark:text-slate-300"
                      >
                        {tw('rejectTransferBtn')}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tr.id}
                        onClick={() => handleAcceptAll(tr)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow flex items-center gap-1.5"
                      >
                        <Icon name="check" size={14} />
                        <span>{busyId === tr.id ? tw('loadingLabel') : tw('acceptAllAutoSlotBtn')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default IncomingTransfersModal;
