import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import { translations } from '../data/translations';
import { calculateSolidsControl, CONSTANTS } from '../utils/volumetricEngine';
import { handleKeyDownEnterNext } from '../utils/keyboardNavigation';

const STORAGE_KEY = 'baroid_solids_audit_v1';

const defaultAuditState = {
  equipmentType: 'centrifuge', // 'centrifuge', 'desilter', 'desander', 'shaker'
  bitDiameterIn: '8.5',
  ropMh: '25',
  dischargeFlowLmin: '18',
  dischargeDensityGcm3: '2.15',
  retortSolidsPct: '48'
};

const SolidsControlAudit = ({ lang = 'es', unitMode = 'metric' }) => {
  const t = translations[lang] || translations['es'];
  const isMetric = unitMode === 'metric';

  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return { ...defaultAuditState, ...parsed };
        }
      }
    } catch (e) {}
    return defaultAuditState;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }, [state]);

  const auditResult = calculateSolidsControl({
    bitDiameterIn: state.bitDiameterIn,
    ropMh: state.ropMh,
    dischargeFlowLmin: state.dischargeFlowLmin,
    dischargeDensityGcm3: state.dischargeDensityGcm3,
    retortSolidsPct: state.retortSolidsPct,
    equipmentType: state.equipmentType
  });

  const getEquipmentName = (type) => {
    switch (type) {
      case 'centrifuge': return t.solidsEquipCentrifuge;
      case 'desilter': return t.solidsEquipDesilter;
      case 'desander': return t.solidsEquipDesander;
      case 'shaker': return t.solidsEquipShaker;
      default: return type;
    }
  };

  const getRecommendation = () => {
    switch (state.equipmentType) {
      case 'centrifuge': return t.solidsRecCentrifuge;
      case 'desilter': return t.solidsRecDesilter;
      case 'desander': return t.solidsRecDesander;
      case 'shaker': return t.solidsRecShaker;
      default: return '';
    }
  };

  const efficiencyPct = auditResult.efficiency.pct;
  const isOptimal = auditResult.efficiency.status === 'optimal';
  const isAttention = auditResult.efficiency.status === 'attention';
  const isCritical = auditResult.efficiency.status === 'critical';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in" data-form-container>
      {/* Left Column: Form & Equipment Selection (5 cols) */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-800/40 p-8 lg:p-10 rounded-[3.5rem] card-shadow border border-zinc-200 dark:border-zinc-800/50 space-y-6">
        <div>
          <span className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 block mb-1">
            {t.solidsAuditTitle}
          </span>
          <h4 className="text-xl font-black italic text-halliburton-red flex items-center gap-2">
            <Icon name="filter" size={20} />
            {t.solidsEquipSelector}
          </h4>
        </div>

        {/* Equipment Selector Pills */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'centrifuge', label: t.solidsEquipCentrifuge, icon: 'refresh-cw' },
            { id: 'shaker', label: t.solidsEquipShaker, icon: 'layers' },
            { id: 'desilter', label: t.solidsEquipDesilter, icon: 'zap' },
            { id: 'desander', label: t.solidsEquipDesander, icon: 'sliders' }
          ].map(eq => (
            <button
              key={eq.id}
              type="button"
              onClick={() => setState({ ...state, equipmentType: eq.id })}
              className={`p-3 rounded-2xl text-left border transition-all flex items-center gap-2.5 ${
                state.equipmentType === eq.id
                  ? 'bg-zinc-900 text-white border-zinc-900 shadow-lg dark:bg-white dark:text-zinc-950'
                  : 'bg-zinc-50 dark:bg-zinc-900/50 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-halliburton-red'
              }`}
            >
              <Icon name={eq.icon} size={14} className={state.equipmentType === eq.id ? 'text-halliburton-red' : ''} />
              <span className="text-[10px] font-black uppercase tracking-wider leading-tight">{eq.label}</span>
            </button>
          ))}
        </div>

        {/* Well Parameters Section */}
        <div className="space-y-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <h5 className="text-[12px] font-black uppercase tracking-widest text-zinc-500 italic">
            {t.solidsWellParams}
          </h5>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
                {t.solidsBitDiam} (in)
              </label>
              <input
                type="number"
                step="0.125"
                value={state.bitDiameterIn}
                onChange={e => setState({ ...state, bitDiameterIn: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-base font-bold"
                placeholder="8.5"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
                {t.solidsRop} (m/h)
              </label>
              <input
                type="number"
                step="1"
                value={state.ropMh}
                onChange={e => setState({ ...state, ropMh: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-base font-bold"
                placeholder="25"
              />
            </div>
          </div>
        </div>

        {/* Direct Field Measurements */}
        <div className="space-y-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <h5 className="text-[12px] font-black uppercase tracking-widest text-halliburton-red italic">
            {t.solidsMeasurement}
          </h5>

          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
                {t.solidsDischargeFlow} (L/min)
              </label>
              <input
                type="number"
                step="0.5"
                value={state.dischargeFlowLmin}
                onChange={e => setState({ ...state, dischargeFlowLmin: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-lg font-black text-halliburton-red"
                placeholder="18"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
                  {t.solidsDischargeDens} (g/cm³)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={state.dischargeDensityGcm3}
                  onChange={e => setState({ ...state, dischargeDensityGcm3: e.target.value })}
                  onKeyDown={handleKeyDownEnterNext}
                  className="w-full input-style text-sm font-bold"
                  placeholder="2.15"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
                  {t.solidsRetortPct} (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  value={state.retortSolidsPct}
                  onChange={e => setState({ ...state, retortSolidsPct: e.target.value })}
                  onKeyDown={handleKeyDownEnterNext}
                  className="w-full input-style text-sm font-bold"
                  placeholder="48"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: KPI Metrics, Gauges & Diagnostic (7 cols) */}
      <div className="lg:col-span-7 space-y-6">
        {/* Main Efficiency Highlight Card */}
        <div className="bg-zinc-900 rounded-[3.5rem] p-8 lg:p-10 text-white border border-zinc-800 shadow-2xl relative overflow-hidden flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5 mb-6">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 block">
                {t.solidsAuditTitle} • {getEquipmentName(state.equipmentType)}
              </span>
              <h3 className="text-2xl font-black italic text-white mt-1">
                {t.solidsEfficiency}
              </h3>
            </div>

            {/* Status Pill */}
            <div
              className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-wider flex items-center gap-2 ${
                isOptimal
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : isAttention
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-red-500/20 text-red-400 border border-red-500/40'
              }`}
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isOptimal ? 'bg-emerald-400' : isAttention ? 'bg-amber-400' : 'bg-red-500 animate-pulse'
                }`}
              ></span>
              {isOptimal ? t.solidsEfficiencyOptimal : isAttention ? t.solidsEfficiencyAttention : t.solidsEfficiencyCritical}
            </div>
          </div>

          {/* Efficiency Number & Progress Meter */}
          <div className="space-y-4 my-2">
            <div className="flex items-baseline gap-3">
              <span
                className={`text-6xl md:text-8xl font-black italic tracking-tighter ${
                  isOptimal ? 'text-emerald-400' : isAttention ? 'text-amber-400' : 'text-red-500'
                }`}
              >
                {efficiencyPct.toFixed(1)}%
              </span>
              <span className="text-zinc-500 text-sm font-bold uppercase tracking-widest">
                {lang === 'es' ? 'de remoción teórica' : 'theoretical removal'}
              </span>
            </div>

            {/* Custom Progress Bar */}
            <div className="w-full h-4 bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-zinc-700/60">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isOptimal
                    ? 'bg-gradient-to-r from-emerald-500 to-green-400'
                    : isAttention
                    ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                    : 'bg-gradient-to-r from-red-600 to-red-400'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, efficiencyPct))}%` }}
              ></div>
            </div>
          </div>

          {/* Key Solids Mass Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-6 border-t border-zinc-800 text-xs">
            <div className="p-4 bg-zinc-800/60 rounded-2xl border border-zinc-700/60">
              <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block mb-1">
                {t.solidsGenPerHour}
              </span>
              <span className="text-2xl font-black italic text-zinc-200">
                {auditResult.rock.massKgh.toFixed(1)} kg/h
              </span>
              <span className="block text-[10px] text-zinc-500 font-bold mt-0.5">
                Volumen: {(auditResult.rock.volumeM3h * 1000).toFixed(1)} L/h
              </span>
            </div>

            <div className="p-4 bg-zinc-800/60 rounded-2xl border border-zinc-700/60">
              <span className="text-[9px] font-black uppercase tracking-wider text-halliburton-red block mb-1">
                {t.solidsDiscardedPerHour}
              </span>
              <span className="text-2xl font-black italic text-halliburton-red">
                {auditResult.discharge.drySolidsKgh.toFixed(1)} kg/h
              </span>
              <span className="block text-[10px] text-zinc-500 font-bold mt-0.5">
                {t.solidsHourlyMass}: {auditResult.discharge.totalMassKgh.toFixed(1)} kg/h
              </span>
            </div>
          </div>
        </div>

        {/* Mud Waste & Operational Diagnostic Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card: Useful Mud Wasted */}
          <div className="p-6 bg-white dark:bg-slate-800/40 rounded-[2.5rem] border border-zinc-200 dark:border-zinc-800 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400">
                  {t.solidsLiquidWasted}
                </span>
                <Icon name="droplets" size={16} className="text-halliburton-red" />
              </div>
              <div className="flex items-baseline gap-2">
                <h4 className="text-3xl sm:text-4xl font-black italic text-zinc-900 dark:text-white">
                  {auditResult.liquidWasted.lh.toFixed(0)}
                </h4>
                <span className="text-sm font-bold text-zinc-400 uppercase">L/h</span>
              </div>
              <span className="text-xs font-bold text-zinc-500">
                {auditResult.liquidWasted.m3h.toFixed(2)} m³/h ({auditResult.liquidWasted.bblh.toFixed(2)} bbl/h)
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[10px] text-zinc-400 font-bold">
              <span>{lang === 'es' ? 'Fase líquida/lodo descartada con los cortes' : 'Liquid phase discarded with cuttings'}</span>
            </div>
          </div>

          {/* Card: Equipment Operational Recommendation */}
          <div className="p-6 bg-white dark:bg-slate-800/40 rounded-[2.5rem] border border-zinc-200 dark:border-zinc-800 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-halliburton-red">
                  {t.solidsDiagnosticTitle}
                </span>
                <Icon name="info" size={16} className="text-halliburton-red" />
              </div>
              <p className="text-xs font-bold text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {getRecommendation()}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-[10px] font-bold text-zinc-400 flex items-center gap-1.5">
              <Icon name="check-circle" size={12} className="text-emerald-500" />
              <span>Baroid Control Point • API RP 13C Standard</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SolidsControlAudit;
