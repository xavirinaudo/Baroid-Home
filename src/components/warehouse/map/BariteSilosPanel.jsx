import React, { useState, useEffect, useMemo, useRef } from 'react';
import Icon from '../../Icon';
import { formatQty, parseFieldNumber, sanitizeDecimalInput } from '../../../utils/decimalUtils';

/**
 * Panel compacto de Silos de Barita en Locación (debajo del mapa de pallets):
 * - Carga rápida en TONELADAS (TN) con navegación directa entre silos usando Tab o Enter.
 * - Convierte automáticamente a KILOGRAMOS (× 1000) para persistir en Supabase y proyectar
 *   en Conciliación de Inventario / WellSight ("BARITA EN SILO" en KG para cobro exacto).
 * - Protección "Dedo Gordo" (Factor 4x / 0,25x) inline ante un cero de más o de menos.
 */
const BariteSilosPanel = ({ silos = [], canEdit = true, onSaveSilos, lang = 'es' }) => {
  const [drafts, setDrafts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [fatFingerGuard, setFatFingerGuard] = useState(null); // { id, prevTn, nextTn }
  const inputRefs = useRef({});
  const draftsRef = useRef([]);
  const focusedSiloIdRef = useRef(null);

  const savedKgMap = useMemo(() => {
    const m = new Map();
    if (Array.isArray(silos)) {
      silos.forEach((s, idx) => m.set(s.id || `silo_${idx + 1}`, Number(s.kg) || 0));
    }
    return m;
  }, [silos]);

  const kgToCleanTnStr = (kg) => {
    const tn = Math.round(((Number(kg) || 0) / 1000) * 1000) / 1000;
    return String(tn);
  };

  useEffect(() => {
    const prevById = new Map(draftsRef.current.map((d) => [d.id, d]));
    const normalized = Array.isArray(silos)
      ? silos.map((s, idx) => {
          const id = s.id || `silo_${idx + 1}`;
          // Preservar lo que el operador está tipeando activamente si llega un eco Realtime del silo anterior
          if (focusedSiloIdRef.current === id && prevById.has(id)) {
            return prevById.get(id);
          }
          const kg = Number(s.kg) || 0;
          const tn = Math.round((kg / 1000) * 1000) / 1000;
          return {
            id,
            name: s.name || `Silo ${idx + 1}`,
            tn,
            kg,
            rawTn: kgToCleanTnStr(kg)
          };
        })
      : [];
    setDrafts(normalized);
    draftsRef.current = normalized;
    setFatFingerGuard(null);
  }, [silos]);

  const totalKg = useMemo(
    () => drafts.reduce((acc, s) => acc + (Number(s.kg) || 0), 0),
    [drafts]
  );
  const totalTn = totalKg / 1000;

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
    const newId = `silo_${Date.now()}`;
    const next = [
      ...drafts,
      {
        id: newId,
        name: `Silo ${nextNum}`,
        tn: 0,
        kg: 0,
        rawTn: '0'
      }
    ];
    setDrafts(next);
    draftsRef.current = next;
    persistList(next);
    setTimeout(() => {
      const el = inputRefs.current[newId];
      if (el) {
        el.focus();
        el.select();
      }
    }, 60);
  };

  const handleRemoveSilo = (id) => {
    if (!canEdit) return;
    const next = drafts.filter((s) => s.id !== id);
    setDrafts(next);
    draftsRef.current = next;
    persistList(next);
  };

  const handleNameChange = (id, val) => {
    setDrafts((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, name: val } : s));
      draftsRef.current = next;
      return next;
    });
  };

  const handleTnInput = (id, val) => {
    const clean = sanitizeDecimalInput(val);
    const parsed = parseFieldNumber(clean);
    const tnNum = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const kgNum = Math.round(tnNum * 1000 * 100) / 100;
    if (fatFingerGuard?.id === id) setFatFingerGuard(null);
    setDrafts((prev) => {
      const next = prev.map((s) =>
        s.id === id ? { ...s, rawTn: clean, tn: tnNum, kg: kgNum } : s
      );
      draftsRef.current = next;
      return next;
    });
  };

  const commitSiloIfChanged = (siloId) => {
    const list = draftsRef.current;
    const current = list.find((s) => s.id === siloId);
    if (!current) return;

    const prevKg = savedKgMap.get(siloId) ?? 0;
    const prevName = (Array.isArray(silos) ? silos.find((s, i) => (s.id || `silo_${i + 1}`) === siloId)?.name : null) || current.name;

    // Si no cambió ni el nombre ni los kg, no disparar guardado redundante al navegar con Tab/Enter
    if (Math.abs(current.kg - prevKg) < 0.01 && String(current.name).trim() === String(prevName).trim()) {
      return;
    }

    const prevTn = prevKg / 1000;
    if (prevTn >= 2 && current.tn > 0) {
      const ratio = current.tn / prevTn;
      if (ratio >= 4 || ratio <= 0.25) {
        setFatFingerGuard({ id: siloId, prevTn, nextTn: current.tn });
        return;
      }
    }
    persistList(list);
  };

  // Navegación fluida con Enter (y Shift+Enter) entre silos — Tab funciona de forma nativa
  const handleTnKeyDown = (siloId, idx, e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const targetIdx = e.shiftKey ? idx - 1 : idx + 1;
      const nextSilo = draftsRef.current[targetIdx];
      if (nextSilo && inputRefs.current[nextSilo.id]) {
        inputRefs.current[nextSilo.id].focus();
        inputRefs.current[nextSilo.id].select();
      } else {
        e.currentTarget.blur();
      }
    }
  };

  const handleRestoreSilo = (id, prevTn) => {
    const prevKg = Math.round(prevTn * 1000 * 100) / 100;
    setDrafts((prev) => {
      const next = prev.map((s) =>
        s.id === id ? { ...s, tn: prevTn, kg: prevKg, rawTn: kgToCleanTnStr(prevKg) } : s
      );
      draftsRef.current = next;
      return next;
    });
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
              <span className="font-mono tabular-nums">{formatQty(totalTn, lang, 2)} TN</span>
              <span className="text-zinc-400 font-mono text-[11px]">
                ({formatQty(totalKg, lang, 0)} KG)
              </span>
            </div>
          )}

          {totalKg > 0 && (
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider">
              {lang === 'es' ? '✓ Envía en KG a Conciliación / WellSight' : '✓ Synced in KG to Conciliation / WellSight'}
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
            tabIndex={-1}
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
          {drafts.map((silo, idx) => {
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
                    tabIndex={-1}
                    value={silo.name}
                    disabled={!canEdit}
                    onChange={(e) => handleNameChange(silo.id, e.target.value)}
                    onBlur={() => commitSiloIfChanged(silo.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="w-full bg-transparent text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white focus:outline-none focus:border-b focus:border-halliburton-red"
                    placeholder="Silo"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => handleRemoveSilo(silo.id)}
                      className="p-1 rounded-lg text-zinc-400 hover:text-halliburton-red hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      title={lang === 'es' ? 'Eliminar silo' : 'Remove silo'}
                    >
                      <Icon name="x" size={13} />
                    </button>
                  )}
                </div>

                {/* Carga directa en TONELADAS (Tab / Enter salta al siguiente silo) */}
                <div className="relative">
                  <input
                    ref={(el) => {
                      if (el) inputRefs.current[silo.id] = el;
                      else delete inputRefs.current[silo.id];
                    }}
                    type="text"
                    inputMode="decimal"
                    disabled={!canEdit}
                    value={silo.rawTn}
                    onChange={(e) => handleTnInput(silo.id, e.target.value)}
                    onBlur={() => {
                      if (focusedSiloIdRef.current === silo.id) focusedSiloIdRef.current = null;
                      commitSiloIfChanged(silo.id);
                    }}
                    onKeyDown={(e) => handleTnKeyDown(silo.id, idx, e)}
                    onWheel={(e) => e.currentTarget.blur()}
                    onFocus={(e) => {
                      focusedSiloIdRef.current = silo.id;
                      e.currentTarget.select();
                    }}
                    placeholder="0"
                    className="w-full min-h-[42px] px-3 pr-10 rounded-xl bg-white dark:bg-[#151c2c] border-2 border-zinc-200 dark:border-slate-700 focus:border-halliburton-red focus:outline-none text-base font-mono font-black tabular-nums text-right text-zinc-900 dark:text-white"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-black text-halliburton-red">
                    TN
                  </span>
                </div>

                {guard ? (
                  <div className="space-y-1.5 text-[11px]">
                    <p className="font-bold text-amber-800 dark:text-amber-200 leading-tight">
                      {lang === 'es'
                        ? `⚠ Cambio brusco (antes ${formatQty(guard.prevTn, lang, 2)} TN). ¿Confirmar ${formatQty(guard.nextTn, lang, 2)} TN?`
                        : `⚠ Large jump (was ${formatQty(guard.prevTn, lang, 2)} TN). Confirm ${formatQty(guard.nextTn, lang, 2)} TN?`}
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRestoreSilo(silo.id, guard.prevTn)}
                        className="flex-1 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 dark:bg-slate-800 text-zinc-700 dark:text-slate-200 font-black uppercase text-[10px]"
                      >
                        {lang === 'es' ? 'Corregir' : 'Revert'}
                      </button>
                      <button
                        type="button"
                        onClick={() => persistList(draftsRef.current)}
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
                      {formatQty(silo.kg, lang, 0)} KG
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
