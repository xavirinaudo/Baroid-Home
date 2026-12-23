import React, { useState, useEffect, useMemo } from 'react';
import Icon from '../../Icon';
import { formatQty, parseFieldNumber, sanitizeDecimalInput } from '../../../utils/decimalUtils';

/**
 * Panel compacto de Silos de Barita en Locación (debajo del mapa de pallets):
 * - Permite agregar / renombrar / eliminar silos de barita en 1 clic.
 * - Carga directa de kg por silo (acepta coma o punto), calcula el total en KG y TN al instante.
 * - Protección "Dedo Gordo" (Factor 4x / 0,25x) inline ante un cero de más o de menos.
 * - Persiste en tiempo real en Supabase (`warehouses.metadata.barite_silos`) y se sincroniza
 *   automáticamente como "BARITA EN SILO" en Conciliación de Inventario / WellSight.
 */
const BariteSilosPanel = ({ silos = [], canEdit = true, onSaveSilos, lang = 'es' }) => {
  const [drafts, setDrafts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [fatFingerGuard, setFatFingerGuard] = useState(null); // { id, prevKg, nextKg }

  const savedKgMap = useMemo(() => {
    const m = new Map();
    if (Array.isArray(silos)) {
      silos.forEach((s, idx) => m.set(s.id || `silo_${idx + 1}`, Number(s.kg) || 0));
    }
    return m;
  }, [silos]);

  useEffect(() => {
    const normalized = Array.isArray(silos)
      ? silos.map((s, idx) => ({
          id: s.id || `silo_${idx + 1}`,
          name: s.name || `Silo ${idx + 1}`,
          kg: Number(s.kg) || 0,
          rawKg: String(Number(s.kg) || 0)
        }))
      : [];
    setDrafts(normalized);
    setFatFingerGuard(null);
  }, [silos]);

  const totalKg = useMemo(
    () => drafts.reduce((acc, s) => acc + (Number(s.kg) || 0), 0),
    [drafts]
  );

  const persistList = async (nextDrafts) => {
    if (!canEdit || !onSaveSilos) return;
    setSaving(true);
    setFatFingerGuard(null);
    try {
      const cleanPayload = nextDrafts.map((s, idx) => ({
        id: s.id || `silo_${idx + 1}`,
        name: String(s.name || `Silo ${idx + 1}`).trim() || `Silo ${idx + 1}`,
        kg: Math.max(0, Math.round((Number(s.kg) || 0) * 100) / 100)
      }));
      await onSaveSilos(cleanPayload);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSilo = () => {
    if (!canEdit) return;
    const nextNum = drafts.length + 1;
    const next = [
      ...drafts,
      {
        id: `silo_${Date.now()}`,
        name: `Silo ${nextNum}`,
        kg: 0,
        rawKg: '0'
      }
    ];
    setDrafts(next);
    persistList(next);
  };

  const handleRemoveSilo = (id) => {
    if (!canEdit) return;
    const next = drafts.filter((s) => s.id !== id);
    setDrafts(next);
    persistList(next);
  };

  const handleNameChange = (id, val) => {
    setDrafts((prev) => prev.map((s) => (s.id === id ? { ...s, name: val } : s)));
  };

  const handleKgInput = (id, val) => {
    const clean = sanitizeDecimalInput(val);
    const parsed = parseFieldNumber(clean);
    const num = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    if (fatFingerGuard?.id === id) setFatFingerGuard(null);
    setDrafts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, rawKg: clean, kg: num } : s))
    );
  };

  const handleCommit = (siloId, e) => {
    if (e && e.key && e.key !== 'Enter') return;
    if (e && e.key === 'Enter') {
      e.currentTarget.blur();
      return;
    }

    const current = drafts.find((s) => s.id === siloId);
    const prevKg = savedKgMap.get(siloId) || 0;
    if (current && prevKg >= 2000 && current.kg > 0) {
      const ratio = current.kg / prevKg;
      if (ratio >= 4 || ratio <= 0.25) {
        setFatFingerGuard({ id: siloId, prevKg, nextKg: current.kg });
        return;
      }
    }
    persistList(drafts);
  };

  const handleRestoreSilo = (id, prevKg) => {
    setDrafts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, kg: prevKg, rawKg: String(prevKg) } : s))
    );
    setFatFingerGuard(null);
  };

  return (
    <div className="bg-white dark:bg-[#151c2c] p-4 sm:p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-3 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-1.5 h-5 bg-zinc-700 dark:bg-slate-400 rounded-full" />
          <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white flex items-center gap-2">
            <Icon name="database" size={15} className="text-halliburton-red" />
            <span>{lang === 'es' ? 'Silos de Barita en Locación' : 'Barite Silos on Location'}</span>
          </h3>

          {drafts.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-zinc-900 dark:bg-slate-800 text-white text-xs font-black">
              <span className="text-zinc-400 uppercase text-[10px]">Total:</span>
              <span className="font-mono tabular-nums">{formatQty(totalKg, lang, 0)} KG</span>
              <span className="text-zinc-400 font-mono text-[11px]">
                ({formatQty(totalKg / 1000, lang, 2)} TN)
              </span>
            </div>
          )}

          {totalKg > 0 && (
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider">
              {lang === 'es' ? '✓ Vinculado a Conciliación / WellSight' : '✓ Linked to Conciliation / WellSight'}
            </span>
          )}

          {saving && (
            <span className="text-[11px] font-bold text-zinc-400 animate-pulse">
              {lang === 'es' ? 'Guardando...' : 'Saving...'}
            </span>
          )}
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={handleAddSilo}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-800 dark:text-white text-xs font-black uppercase tracking-wider transition-all"
          >
            <Icon name="plus" size={14} className="text-halliburton-red" />
            <span>{lang === 'es' ? 'Agregar Silo' : 'Add Silo'}</span>
          </button>
        )}
      </div>

      {drafts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-1">
          {drafts.map((silo) => {
            const guard = fatFingerGuard?.id === silo.id ? fatFingerGuard : null;
            return (
              <div
                key={silo.id}
                className={`p-3.5 rounded-2xl border flex flex-col gap-2.5 transition-all ${
                  guard
                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-400 ring-2 ring-amber-400/40'
                    : 'bg-zinc-50 dark:bg-slate-900/70 border-zinc-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={silo.name}
                    disabled={!canEdit}
                    onChange={(e) => handleNameChange(silo.id, e.target.value)}
                    onBlur={(e) => handleCommit(silo.id, e)}
                    onKeyDown={(e) => handleCommit(silo.id, e)}
                    className="w-full bg-transparent text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white focus:outline-none focus:border-b focus:border-halliburton-red"
                    placeholder="Silo"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSilo(silo.id)}
                      className="p-1 rounded-lg text-zinc-400 hover:text-halliburton-red hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      title={lang === 'es' ? 'Eliminar silo' : 'Remove silo'}
                    >
                      <Icon name="x" size={13} />
                    </button>
                  )}
                </div>

                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    disabled={!canEdit}
                    value={silo.rawKg}
                    onChange={(e) => handleKgInput(silo.id, e.target.value)}
                    onBlur={(e) => handleCommit(silo.id, e)}
                    onKeyDown={(e) => handleCommit(silo.id, e)}
                    onWheel={(e) => e.currentTarget.blur()}
                    onFocus={(e) => e.currentTarget.select()}
                    placeholder="0"
                    className="w-full min-h-[42px] px-3 pr-10 rounded-xl bg-white dark:bg-[#151c2c] border-2 border-zinc-200 dark:border-slate-700 focus:border-halliburton-red focus:outline-none text-base font-mono font-black tabular-nums text-right text-zinc-900 dark:text-white"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-black text-zinc-400">
                    KG
                  </span>
                </div>

                {guard ? (
                  <div className="space-y-1.5 text-[11px]">
                    <p className="font-bold text-amber-800 dark:text-amber-200 leading-tight">
                      {lang === 'es'
                        ? `⚠ Cambio brusco (antes ${formatQty(guard.prevKg, lang, 0)} kg). ¿Confirmar ${formatQty(guard.nextKg, lang, 0)} kg?`
                        : `⚠ Large jump (was ${formatQty(guard.prevKg, lang, 0)} kg). Confirm ${formatQty(guard.nextKg, lang, 0)} kg?`}
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRestoreSilo(silo.id, guard.prevKg)}
                        className="flex-1 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 dark:bg-slate-800 text-zinc-700 dark:text-slate-200 font-black uppercase text-[10px]"
                      >
                        {lang === 'es' ? 'Corregir' : 'Revert'}
                      </button>
                      <button
                        type="button"
                        onClick={() => persistList(drafts)}
                        className="flex-1 py-1 rounded-lg bg-halliburton-red hover:bg-red-700 text-white font-black uppercase text-[10px]"
                      >
                        {lang === 'es' ? 'Confirmar' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-400 px-0.5">
                    <span>BAROID®</span>
                    <span className="font-mono tabular-nums text-zinc-600 dark:text-slate-300">
                      {formatQty((Number(silo.kg) || 0) / 1000, lang, 2)} TN
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BariteSilosPanel;
