import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import WellboreVisualSchematic from './WellboreVisualSchematic';
import { translations } from '../data/translations';
import { calculateWellboreVolumetrics, CONSTANTS } from '../utils/volumetricEngine';
import { handleKeyDownEnterNext } from '../utils/keyboardNavigation';

const STORAGE_KEY = 'baroid_wellbore_volumetrics_v1';

const defaultParams = {
  dpOd: '5.0',
  dpId: '4.276',
  totalDepth: '3200',
  pitsVolumeM3: '45',
  includePits: true, // Toggle whether surface pits are included in primary active cycle
  pumpFlowrate: '650',
  pumpRateUnit: 'gpm', // 'gpm' or 'l_min'
  pumpOutput: '0.119',
  pumpOutputUnit: 'bbl_stk', // 'bbl_stk' or 'l_stk'
  sections: [
    { type: 'casing', from: '0', to: '1500', diameter: '8.681' },
    { type: 'open_hole', from: '1500', to: '3200', diameter: '8.500' }
  ]
};

const WellboreVolumetrics = ({ lang = 'es', unitMode = 'metric' }) => {
  const t = translations[lang] || translations['es'];
  const isMetric = unitMode === 'metric';

  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          // Backward compatibility check for pumpOutput / pumpFlowrate
          const pumpOut = parsed.pumpOutput !== undefined ? parsed.pumpOutput : (parsed.pumpOutputBblStk || '0.119');
          const pumpRate = parsed.pumpFlowrate !== undefined ? parsed.pumpFlowrate : (parsed.pumpFlowrateGpm || '650');

          return {
            ...defaultParams,
            ...parsed,
            pumpOutput: pumpOut,
            pumpFlowrate: pumpRate,
            pumpOutputUnit: parsed.pumpOutputUnit || 'bbl_stk',
            pumpRateUnit: parsed.pumpRateUnit || 'gpm',
            includePits: parsed.includePits !== undefined ? parsed.includePits : true,
            sections: Array.isArray(parsed.sections) && parsed.sections.length > 0
              ? parsed.sections
              : defaultParams.sections
          };
        }
      }
    } catch (e) {
      console.warn('Error reading saved wellbore state:', e);
    }
    return defaultParams;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }, [state]);

  const updateSection = (index, field, value) => {
    setState(prev => {
      const newSecs = [...prev.sections];
      newSecs[index] = { ...newSecs[index], [field]: value };
      
      // Auto-sync subsequent section 'from' if shoe depth changed
      if (field === 'to' && index < newSecs.length - 1) {
        newSecs[index + 1] = { ...newSecs[index + 1], from: value };
      }
      return { ...prev, sections: newSecs };
    });
  };

  const addCasingSection = () => {
    setState(prev => {
      const secs = [...prev.sections];
      const lastSec = secs[secs.length - 1];
      const prevCsg = secs[secs.length - 2] || secs[0];

      const splitDepth = Math.round((Number(prevCsg.to) + Number(prev.totalDepth)) / 2);

      // Insert intermediate casing before open hole
      const newCsg = {
        type: 'casing',
        from: prevCsg.to,
        to: String(splitDepth),
        diameter: '8.535'
      };

      const updatedOpenHole = {
        ...lastSec,
        from: String(splitDepth),
        to: prev.totalDepth
      };

      secs.splice(secs.length - 1, 1, newCsg, updatedOpenHole);
      return { ...prev, sections: secs };
    });
  };

  const removeSection = (index) => {
    if (state.sections.length <= 2) return; // Keep at least 1 casing + 1 open hole
    setState(prev => {
      const secs = prev.sections.filter((_, i) => i !== index);
      // Re-link depths
      for (let i = 1; i < secs.length; i++) {
        secs[i].from = secs[i - 1].to;
      }
      secs[secs.length - 1].to = prev.totalDepth;
      return { ...prev, sections: secs };
    });
  };

  // Keep open hole 'to' locked to Total Depth
  useEffect(() => {
    setState(prev => {
      const secs = [...prev.sections];
      if (secs.length > 0) {
        const lastIdx = secs.length - 1;
        if (secs[lastIdx].to !== prev.totalDepth) {
          secs[lastIdx] = { ...secs[lastIdx], to: prev.totalDepth };
          return { ...prev, sections: secs };
        }
      }
      return prev;
    });
  }, [state.totalDepth]);

  // Unit toggles for pump output (bbl/stk <-> L/stk)
  const handleTogglePumpOutputUnit = (targetUnit) => {
    if (state.pumpOutputUnit === targetUnit) return;
    const currentVal = Number(state.pumpOutput) || 0;
    let convertedVal = '';
    if (currentVal > 0) {
      if (targetUnit === 'l_stk') {
        // bbl/stk -> L/stk
        convertedVal = (currentVal * CONSTANTS.BBL_STK_TO_L_STK).toFixed(2);
      } else {
        // L/stk -> bbl/stk
        convertedVal = (currentVal / CONSTANTS.BBL_STK_TO_L_STK).toFixed(4);
      }
    }
    setState(prev => ({
      ...prev,
      pumpOutputUnit: targetUnit,
      pumpOutput: convertedVal
    }));
  };

  // Unit toggles for pump flow rate (gpm <-> L/min)
  const handleTogglePumpRateUnit = (targetUnit) => {
    if (state.pumpRateUnit === targetUnit) return;
    const currentVal = Number(state.pumpFlowrate) || 0;
    let convertedVal = '';
    if (currentVal > 0) {
      if (targetUnit === 'l_min') {
        // gpm -> L/min
        convertedVal = Math.round(currentVal * CONSTANTS.GPM_TO_LMIN);
      } else {
        // L/min -> gpm
        convertedVal = Math.round(currentVal * CONSTANTS.LMIN_TO_GPM);
      }
    }
    setState(prev => ({
      ...prev,
      pumpRateUnit: targetUnit,
      pumpFlowrate: String(convertedVal)
    }));
  };

  // Normalize pump parameters for calculation engine
  const normalizedPumpBblStk = state.pumpOutputUnit === 'l_stk'
    ? (Number(state.pumpOutput) || 0) / CONSTANTS.BBL_STK_TO_L_STK
    : (Number(state.pumpOutput) || 0);

  const normalizedFlowrateGpm = state.pumpRateUnit === 'l_min'
    ? (Number(state.pumpFlowrate) || 0) * CONSTANTS.LMIN_TO_GPM
    : (Number(state.pumpFlowrate) || 0);

  // Execute calculations
  const volumetrics = calculateWellboreVolumetrics({
    dpOd: state.dpOd,
    dpId: state.dpId,
    totalDepth: state.totalDepth,
    sections: state.sections,
    pitsVolumeM3: state.pitsVolumeM3,
    pumpFlowrateGpm: normalizedFlowrateGpm,
    pumpOutputBblStk: normalizedPumpBblStk
  });

  const volUnit = isMetric ? 'm³' : 'bbl';
  const formatVol = (m3, bbl) => {
    const val = isMetric ? m3 : bbl;
    return val !== undefined && val !== null ? Number(val).toFixed(1) : '0.0';
  };

  // Determine current active display values based on includePits toggle
  const currentCirculating = state.includePits ? volumetrics.activeTotal : volumetrics.wellTotal;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in" data-form-container>
      {/* Left Column: Geometric & Hydraulic Inputs (5 cols) */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-800/60 p-8 lg:p-10 rounded-[3.5rem] card-shadow border border-zinc-200 dark:border-slate-700/70 space-y-8">
        {/* Section 1: Drillstring & Total Depth */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-slate-700/60 pb-3">
            <h4 className="text-[13px] font-black text-halliburton-red uppercase tracking-widest italic flex items-center gap-2">
              <Icon name="cylinder" size={16} />
              {t.volWellParams}
            </h4>
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
              {isMetric ? 'Métrico / In' : 'Field / In'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1.5 block">
                {t.volDrillpipeOd}
              </label>
              <input
                type="number"
                step="0.001"
                value={state.dpOd}
                onChange={e => setState({ ...state, dpOd: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-base sm:text-lg font-bold"
                placeholder="5.000"
              />
            </div>
            <div>
              <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1.5 block">
                {t.volDrillpipeId}
              </label>
              <input
                type="number"
                step="0.001"
                value={state.dpId}
                onChange={e => setState({ ...state, dpId: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-base sm:text-lg font-bold"
                placeholder="4.276"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1.5 block">
              {t.volTotalDepth} ({isMetric ? 'm' : 'ft'})
            </label>
            <input
              type="number"
              step="1"
              value={state.totalDepth}
              onChange={e => setState({ ...state, totalDepth: e.target.value })}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full input-style text-xl sm:text-2xl font-black text-halliburton-red"
              placeholder="3200"
            />
          </div>

          {/* Validation Alert for DP ID >= OD */}
          {Number(state.dpId) >= Number(state.dpOd) && Number(state.dpOd) > 0 && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center gap-2 text-red-500 text-xs font-bold">
              <Icon name="alert-triangle" size={16} className="shrink-0" />
              <span>{t.volErrorDpIdGeOd}</span>
            </div>
          )}
        </div>

        {/* Section 2: Annular Sections */}
        <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-slate-700/60">
          <div className="flex items-center justify-between">
            <h4 className="text-[13px] font-black text-halliburton-red uppercase tracking-widest italic flex items-center gap-2">
              <Icon name="layers" size={16} />
              {t.volSectionsTitle}
            </h4>
            {state.sections.length < 4 && (
              <button
                type="button"
                onClick={addCasingSection}
                className="text-[10px] font-black uppercase tracking-wider text-halliburton-red hover:text-red-700 bg-red-500/10 px-3 py-1.5 rounded-xl transition-all shadow-sm"
              >
                {t.volAddCasing}
              </button>
            )}
          </div>

          <div className="space-y-3">
            {state.sections.map((sec, idx) => {
              const isCasing = sec.type === 'casing' || idx < state.sections.length - 1;
              const isLast = idx === state.sections.length - 1;
              const hasOdError = Number(sec.diameter) <= Number(state.dpOd) && Number(sec.diameter) > 0;
              const hasDepthError = Number(sec.from) >= Number(sec.to);

              return (
                <div
                  key={`sec-input-${idx}`}
                  className={`p-4 rounded-2xl border transition-all ${
                    hasOdError || hasDepthError
                      ? 'bg-red-500/5 border-red-500/40'
                      : 'bg-zinc-50 dark:bg-slate-900/60 border-zinc-200 dark:border-slate-700/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500 dark:text-slate-400">
                      {isCasing ? `${t.volCasingLabel} #${idx + 1}` : t.volOpenHoleLabel}
                    </span>
                    {!isLast && state.sections.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeSection(idx)}
                        className="text-zinc-400 hover:text-red-500 transition-colors p-1"
                        title={t.volRemoveSection}
                      >
                        <Icon name="trash-2" size={14} />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <span className="text-[9px] font-black text-zinc-400 uppercase block mb-1">
                        {lang === 'es' ? 'Desde (m)' : 'From (m)'}
                      </span>
                      <input
                        type="number"
                        value={sec.from}
                        disabled={idx === 0}
                        onChange={e => updateSection(idx, 'from', e.target.value)}
                        onKeyDown={handleKeyDownEnterNext}
                        className="w-full input-style py-2 px-2.5 text-sm font-bold text-center"
                      />
                    </div>
                    <div>
                      <span className="text-[9px] font-black text-zinc-400 uppercase block mb-1">
                        {isLast ? (lang === 'es' ? 'Fondo (m)' : 'TD (m)') : (lang === 'es' ? 'Zapato (m)' : 'Shoe (m)')}
                      </span>
                      <input
                        type="number"
                        value={sec.to}
                        disabled={isLast}
                        onChange={e => updateSection(idx, 'to', e.target.value)}
                        onKeyDown={handleKeyDownEnterNext}
                        className="w-full input-style py-2 px-2.5 text-sm font-bold text-center"
                      />
                    </div>
                    <div>
                      <span className="text-[9px] font-black text-zinc-400 uppercase block mb-1">
                        {isCasing ? t.volCasingId : t.volOpenHoleDiam}
                      </span>
                      <input
                        type="number"
                        step="0.001"
                        value={sec.diameter}
                        onChange={e => updateSection(idx, 'diameter', e.target.value)}
                        onKeyDown={handleKeyDownEnterNext}
                        className={`w-full input-style py-2 px-2.5 text-sm font-bold text-center ${
                          hasOdError ? 'border-red-500 text-red-500' : ''
                        }`}
                        placeholder="8.500"
                      />
                    </div>
                  </div>

                  {hasOdError && (
                    <p className="text-[9px] text-red-500 font-bold mt-2">
                      {t.volErrorOdGeId}
                    </p>
                  )}
                  {hasDepthError && (
                    <p className="text-[9px] text-red-500 font-bold mt-2">
                      {t.volErrorInvertedDepth}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 3: Surface Pits & Pump Hydraulics with Unit Selectors */}
        <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-slate-700/60">
          <div className="flex items-center justify-between">
            <h4 className="text-[13px] font-black text-halliburton-red uppercase tracking-widest italic flex items-center gap-2">
              <Icon name="gauge" size={16} />
              {t.volSurfacePits} & {lang === 'es' ? 'Bombas' : 'Pumps'}
            </h4>

            {/* Toggle to include or exclude surface active volume */}
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={state.includePits}
                onChange={e => setState({ ...state, includePits: e.target.checked })}
                className="w-4 h-4 rounded text-halliburton-red focus:ring-halliburton-red accent-halliburton-red cursor-pointer"
              />
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                {state.includePits ? t.volPitsIncluded : t.volPitsExcluded}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Pits Volume */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest block">
                  {t.volSurfacePits} ({volUnit})
                </label>
                <span className={`text-[8px] font-black uppercase px-1.5 py-0.5 rounded ${state.includePits ? 'bg-sky-500/10 text-sky-400' : 'bg-zinc-500/10 text-zinc-400'}`}>
                  {state.includePits ? (lang === 'es' ? 'Activo' : 'Active') : 'Standby'}
                </span>
              </div>
              <input
                type="number"
                step="0.5"
                value={state.pitsVolumeM3}
                onChange={e => setState({ ...state, pitsVolumeM3: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className={`w-full input-style text-base font-bold ${!state.includePits ? 'opacity-60 border-dashed' : ''}`}
                placeholder="45.0"
              />
            </div>

            {/* Pump Flow Rate with Unit Toggle (gpm / L/min) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest block">
                  {t.volPumpRate}
                </label>
                <div className="flex bg-zinc-200 dark:bg-slate-700/80 rounded-lg p-0.5 shadow-inner">
                  <button
                    type="button"
                    onClick={() => handleTogglePumpRateUnit('gpm')}
                    className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md transition-all ${
                      state.pumpRateUnit === 'gpm'
                        ? 'bg-halliburton-red text-white shadow-sm'
                        : 'text-zinc-600 dark:text-slate-300 hover:text-white'
                    }`}
                  >
                    gpm
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePumpRateUnit('l_min')}
                    className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md transition-all ${
                      state.pumpRateUnit === 'l_min'
                        ? 'bg-halliburton-red text-white shadow-sm'
                        : 'text-zinc-600 dark:text-slate-300 hover:text-white'
                    }`}
                  >
                    L/min
                  </button>
                </div>
              </div>
              <input
                type="number"
                step="1"
                value={state.pumpFlowrate}
                onChange={e => setState({ ...state, pumpFlowrate: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-base font-bold text-center sm:text-left"
                placeholder={state.pumpRateUnit === 'gpm' ? '650' : '2460'}
              />
            </div>

            {/* Pump Displacement with Unit Toggle (bbl/stk / L/stk) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest block">
                  {t.volPumpOutput}
                </label>
                <div className="flex bg-zinc-200 dark:bg-slate-700/80 rounded-lg p-0.5 shadow-inner">
                  <button
                    type="button"
                    onClick={() => handleTogglePumpOutputUnit('bbl_stk')}
                    className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md transition-all ${
                      state.pumpOutputUnit === 'bbl_stk'
                        ? 'bg-halliburton-red text-white shadow-sm'
                        : 'text-zinc-600 dark:text-slate-300 hover:text-white'
                    }`}
                  >
                    bbl/stk
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePumpOutputUnit('l_stk')}
                    className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md transition-all ${
                      state.pumpOutputUnit === 'l_stk'
                        ? 'bg-halliburton-red text-white shadow-sm'
                        : 'text-zinc-600 dark:text-slate-300 hover:text-white'
                    }`}
                  >
                    L/stk
                  </button>
                </div>
              </div>
              <input
                type="number"
                step="0.001"
                value={state.pumpOutput}
                onChange={e => setState({ ...state, pumpOutput: e.target.value })}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full input-style text-base font-bold text-center sm:text-left"
                placeholder={state.pumpOutputUnit === 'bbl_stk' ? '0.119' : '18.92'}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Visual SVG Schematic & KPI Results (7 cols) */}
      <div className="lg:col-span-7 space-y-6">
        {/* Dynamic SVG Schematic */}
        <WellboreVisualSchematic
          volumetrics={volumetrics}
          totalDepth={state.totalDepth}
          dpOd={state.dpOd}
          dpId={state.dpId}
          sections={state.sections}
          pitsVolumeM3={state.pitsVolumeM3}
          includePits={state.includePits}
          lang={lang}
          unitMode={unitMode}
        />

        {/* Primary KPI Results Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card 1: Target Circulation Cycle (Reacts to includePits toggle) */}
          <div className="p-6 bg-gradient-to-br from-slate-800/95 via-slate-900 to-slate-950 rounded-[2.5rem] border border-slate-700/80 text-white shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-300">
                  {state.includePits ? t.volFullCircuit : t.volWellOnly}
                </span>
                <span className={`w-2.5 h-2.5 rounded-full ${state.includePits ? 'bg-sky-400 animate-pulse' : 'bg-emerald-400'}`}></span>
              </div>
              <div className="flex items-baseline gap-2">
                <h3 className="text-4xl md:text-5xl font-black italic text-white tracking-tight">
                  {formatVol(currentCirculating.volumeM3, currentCirculating.volumeBbl)}
                </h3>
                <span className="text-lg font-bold text-slate-300 uppercase">{volUnit}</span>
              </div>
              <span className="text-xs text-slate-400 font-bold">
                {isMetric ? `${currentCirculating.volumeBbl.toFixed(1)} bbl` : `${currentCirculating.volumeM3.toFixed(1)} m³`}
                {state.includePits ? ` (${lang === 'es' ? 'con piletas' : 'with pits'})` : ` (${lang === 'es' ? 'sin piletas' : 'no pits'})`}
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-700/80 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[9px] font-black text-slate-400 uppercase block">{t.volStrokes}</span>
                <span className="text-base font-black italic text-white">
                  {currentCirculating.strokes ? currentCirculating.strokes.toLocaleString() : '--'}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-black text-slate-400 uppercase block">{t.volMinutes}</span>
                <span className="text-base font-black italic text-slate-200">
                  {currentCirculating.timeMin ? currentCirculating.timeMin.toFixed(1) : '--'} min
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Fondo a Zaranda (Bottoms Up) */}
          <div className="p-6 bg-gradient-to-br from-slate-800/95 via-slate-900 to-slate-950 rounded-[2.5rem] border border-slate-700/80 text-white shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-halliburton-red">
                  {t.volBottomsUp}
                </span>
                <Icon name="arrow-up-circle" size={16} className="text-halliburton-red" />
              </div>
              <div className="flex items-baseline gap-2">
                <h3 className="text-4xl md:text-5xl font-black italic text-white tracking-tight">
                  {formatVol(volumetrics.annular.volumeM3, volumetrics.annular.volumeBbl)}
                </h3>
                <span className="text-lg font-bold text-slate-300 uppercase">{volUnit}</span>
              </div>
              <span className="text-xs text-slate-400 font-bold">
                {volumetrics.annular.percentage.toFixed(1)}% {lang === 'es' ? 'del pozo' : 'of well'}
              </span>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-700/80 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[9px] font-black text-slate-400 uppercase block">{t.volStrokes}</span>
                <span className="text-base font-black italic text-halliburton-red">
                  {volumetrics.annular.strokes ? volumetrics.annular.strokes.toLocaleString() : '--'}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-black text-slate-400 uppercase block">{t.volMinutes}</span>
                <span className="text-base font-black italic text-slate-200">
                  {volumetrics.annular.timeMin ? volumetrics.annular.timeMin.toFixed(1) : '--'} min
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Complete 4-Phase Hydraulic Circulation Matrix */}
        <div className="bg-white dark:bg-slate-800/60 p-5 rounded-[2.5rem] border border-zinc-200 dark:border-slate-700/70 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-slate-700/60 pb-2">
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-500 dark:text-slate-300">
              {t.volPhaseBreakdown}
            </span>
            <span className="text-[9px] font-bold text-halliburton-red uppercase tracking-wider">
              {lang === 'es' ? 'Bomba' : 'Pump'}: {state.pumpFlowrate} {state.pumpRateUnit === 'gpm' ? 'gpm' : 'L/min'} | {state.pumpOutput} {state.pumpOutputUnit === 'bbl_stk' ? 'bbl/stk' : 'L/stk'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Phase 1: Surface to Bit (Interior) */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/70 rounded-2xl border border-zinc-200 dark:border-slate-700/80">
              <span className="text-[8px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 block mb-1">
                1. {t.volSurfaceToBit}
              </span>
              <span className="text-base font-black italic text-zinc-900 dark:text-white block">
                {formatVol(volumetrics.interior.volumeM3, volumetrics.interior.volumeBbl)} {volUnit}
              </span>
              <div className="mt-2 pt-2 border-t border-zinc-200 dark:border-slate-800 text-[10px] font-bold text-zinc-500 dark:text-slate-400 flex justify-between">
                <span>{volumetrics.interior.strokes || '--'} stk</span>
                <span className="text-zinc-400 dark:text-slate-500">{volumetrics.interior.timeMin?.toFixed(1) || '--'} min</span>
              </div>
            </div>

            {/* Phase 2: Bottoms Up (Annulus) */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/70 rounded-2xl border border-zinc-200 dark:border-slate-700/80">
              <span className="text-[8px] font-black uppercase tracking-wider text-halliburton-red block mb-1">
                2. {t.volBottomsUp}
              </span>
              <span className="text-base font-black italic text-zinc-900 dark:text-white block">
                {formatVol(volumetrics.annular.volumeM3, volumetrics.annular.volumeBbl)} {volUnit}
              </span>
              <div className="mt-2 pt-2 border-t border-zinc-200 dark:border-slate-800 text-[10px] font-bold text-zinc-500 dark:text-slate-400 flex justify-between">
                <span className="text-halliburton-red">{volumetrics.annular.strokes || '--'} stk</span>
                <span className="text-zinc-400 dark:text-slate-500">{volumetrics.annular.timeMin?.toFixed(1) || '--'} min</span>
              </div>
            </div>

            {/* Phase 3: Total Wellbore Only (Interior + Annulus) */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/70 rounded-2xl border border-zinc-200 dark:border-slate-700/80">
              <span className="text-[8px] font-black uppercase tracking-wider text-emerald-500 block mb-1">
                3. {t.volWellOnly}
              </span>
              <span className="text-base font-black italic text-zinc-900 dark:text-white block">
                {formatVol(volumetrics.wellTotal.volumeM3, volumetrics.wellTotal.volumeBbl)} {volUnit}
              </span>
              <div className="mt-2 pt-2 border-t border-zinc-200 dark:border-slate-800 text-[10px] font-bold text-zinc-500 dark:text-slate-400 flex justify-between">
                <span className="text-emerald-500">{volumetrics.wellTotal.strokes || '--'} stk</span>
                <span className="text-zinc-400 dark:text-slate-500">{volumetrics.wellTotal.timeMin?.toFixed(1) || '--'} min</span>
              </div>
            </div>

            {/* Phase 4: Complete System (Well + Pits) */}
            <div className={`p-3.5 rounded-2xl border transition-all ${state.includePits ? 'bg-sky-500/10 border-sky-500/40' : 'bg-slate-50 dark:bg-slate-900/40 border-zinc-200 dark:border-slate-800 opacity-60'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[8px] font-black uppercase tracking-wider text-sky-400 block">
                  4. {t.volFullCircuit}
                </span>
                <span className="text-[7px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                  {state.includePits ? (lang === 'es' ? 'Activo' : 'Active') : 'Standby'}
                </span>
              </div>
              <span className="text-base font-black italic text-zinc-900 dark:text-white block">
                {formatVol(volumetrics.activeTotal.volumeM3, volumetrics.activeTotal.volumeBbl)} {volUnit}
              </span>
              <div className="mt-2 pt-2 border-t border-zinc-200 dark:border-slate-800 text-[10px] font-bold text-zinc-500 dark:text-slate-400 flex justify-between">
                <span className="text-sky-400">{volumetrics.activeTotal.strokes || '--'} stk</span>
                <span className="text-zinc-400 dark:text-slate-500">{volumetrics.activeTotal.timeMin?.toFixed(1) || '--'} min</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WellboreVolumetrics;
