import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import { translations } from '../data/translations';
import { calculateTripDisplacement, evaluateTripSheet, CONSTANTS } from '../utils/volumetricEngine';
import { handleKeyDownEnterNext } from '../utils/keyboardNavigation';

const STORAGE_KEY = 'baroid_trip_sheet_data_v1';

const defaultTripConfig = {
  dpOd: '5.0',
  dpId: '4.276',
  standLength: '28.5',
  pipeType: 'dry', // 'dry' or 'wet'
  tankCalibLcm: '16.6',
  initialDepth: '3200',
  initialLevelCm: '200'
};

const defaultInitialRows = [
  {
    standNumber: 1,
    depth: 3171.5,
    lengthPulled: 28.5,
    theoreticalVolL: 97,
    prevTankLevelCm: 200,
    tankLevelCm: 194.2,
    realVolL: 96,
    diffL: -1,
    accumDiffL: -1,
    status: 'normal'
  },
  {
    standNumber: 2,
    depth: 3143.0,
    lengthPulled: 28.5,
    theoreticalVolL: 97,
    prevTankLevelCm: 194.2,
    tankLevelCm: 188.3,
    realVolL: 98,
    diffL: 1,
    accumDiffL: 0,
    status: 'normal'
  }
];

const TripSheetMonitor = ({ lang = 'es', unitMode = 'metric' }) => {
  const t = translations[lang] || translations['es'];

  const [config, setConfig] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_config`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return { ...defaultTripConfig, ...parsed };
        }
      }
    } catch (e) {}
    return defaultTripConfig;
  });

  const [rows, setRows] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_rows`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {}
    return defaultInitialRows;
  });

  // Persist configuration
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_config`, JSON.stringify(config));
    } catch (e) {}
  }, [config]);

  // Persist rows
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_rows`, JSON.stringify(rows));
    } catch (e) {}
  }, [rows]);

  // Theoretical displacement per meter and per stand
  const displacement = calculateTripDisplacement(config.dpOd, config.dpId, config.pipeType);
  const standLen = Number(config.standLength) || 28.5;
  const theoStandVolL = Math.round(standLen * displacement.l_m);

  // Evaluate table
  const evaluation = evaluateTripSheet(rows, config.tankCalibLcm);

  // Summary Metrics for KPI Pills
  const totalStands = evaluation.rows.length;
  const totalMeters = Math.round(evaluation.rows.reduce((sum, r) => sum + (Number(r.lengthPulled) || 0), 0) * 10) / 10;
  const totalTheoL = Math.round(evaluation.rows.reduce((sum, r) => sum + (Number(r.theoreticalVolL) || 0), 0));
  const totalRealL = Math.round(evaluation.rows.reduce((sum, r) => sum + (Number(r.realVolL) || 0), 0));

  const handleAddStand = () => {
    const lastRow = rows[rows.length - 1];
    const prevDepth = lastRow ? Number(lastRow.depth) : Number(config.initialDepth);
    const prevLevel = lastRow ? Number(lastRow.tankLevelCm) : Number(config.initialLevelCm);
    const newDepth = Math.max(0, prevDepth - standLen);

    // Expected drop in cm
    const expectedDropCm = config.tankCalibLcm > 0 ? theoStandVolL / Number(config.tankCalibLcm) : 0;
    const estimatedNewLevel = Math.max(0, Math.round((prevLevel - expectedDropCm) * 10) / 10);

    const newRow = {
      standNumber: rows.length + 1,
      depth: Math.round(newDepth * 10) / 10,
      lengthPulled: standLen,
      theoreticalVolL: theoStandVolL,
      prevTankLevelCm: prevLevel,
      tankLevelCm: estimatedNewLevel,
      realVolL: theoStandVolL
    };

    setRows([...rows, newRow]);
  };

  const handleUpdateRow = (index, field, value) => {
    const updated = [...rows];
    const row = { ...updated[index], [field]: value };

    // If tank level in cm is changed, update real volume in L
    if (field === 'tankLevelCm') {
      const currentLevel = Number(value);
      const prevLevel = Number(row.prevTankLevelCm);
      const calib = Number(config.tankCalibLcm) || 16.6;
      if (!isNaN(currentLevel) && !isNaN(prevLevel)) {
        const deltaCm = Math.max(0, prevLevel - currentLevel);
        row.realVolL = Math.round(deltaCm * calib);
      }
    }

    // Auto update next row's prevTankLevelCm if this row's tankLevelCm changes
    updated[index] = row;
    if (field === 'tankLevelCm' && index < updated.length - 1) {
      updated[index + 1] = {
        ...updated[index + 1],
        prevTankLevelCm: value
      };
    }

    setRows(updated);
  };

  const handleDeleteRow = (index) => {
    const filtered = rows.filter((_, i) => i !== index).map((r, i) => ({
      ...r,
      standNumber: i + 1
    }));
    setRows(filtered);
  };

  const handleResetSheet = () => {
    if (window.confirm(t.tripResetConfirm)) {
      setRows([]);
    }
  };

  const exportCSV = () => {
    let csv = "data:text/csv;charset=utf-8,\uFEFF";
    const isEn = lang === 'en';
    csv += `${t.tripSheetTitle}\r\n`;
    csv += isEn
      ? `Drillpipe OD: ${config.dpOd} in, ID: ${config.dpId} in, Condition: ${config.pipeType === 'dry' ? t.tripDryPipe : t.tripWetPipe}\r\n`
      : `OD Sondeo: ${config.dpOd} in, ID: ${config.dpId} in, Condicion: ${config.pipeType === 'dry' ? t.tripDryPipe : t.tripWetPipe}\r\n`;
    csv += isEn
      ? `Trip Tank Calibration: ${config.tankCalibLcm} L/cm, Theoretical Displacement: ${displacement.l_m.toFixed(2)} L/m\r\n\r\n`
      : `Calibracion Trip Tank: ${config.tankCalibLcm} L/cm, Desplazamiento Teorico: ${displacement.l_m.toFixed(2)} L/m\r\n\r\n`;
    csv += `${t.tripStandNumber},${t.tripDepth},${t.tripStandLengthCol},${t.tripTheoreticalCol},${t.tripTankLevelCol},${t.tripRealCol},${t.tripDiffCol},${t.tripAccumCol},${t.tripStatusCol}\r\n`;

    evaluation.rows.forEach(r => {
      csv += `${r.standNumber},${r.depth},${r.lengthPulled},${r.theoreticalVolL},${r.tankLevelCm},${r.realVolL},${r.diffL},${r.accumDiffL},${r.status}\r\n`;
    });

    const uri = encodeURI(csv);
    const a = document.createElement("a");
    a.setAttribute("href", uri);
    a.setAttribute("download", `trip_sheet_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-8 animate-fade-in" data-form-container>
      {/* Alert Banner based on overallStatus */}
      {evaluation.overallStatus === 'kick_warning' && (
        <div className="p-6 bg-red-600 text-white rounded-[2.5rem] shadow-2xl border-2 border-red-400 flex flex-col sm:flex-row items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 rounded-2xl shrink-0">
              <Icon name="alert-triangle" size={32} className="text-white" />
            </div>
            <div>
              <span className="text-[11px] font-black uppercase tracking-[0.25em] text-red-200 block">
                {t.tripStatusKick}
              </span>
              <h3 className="text-xl sm:text-2xl font-black italic tracking-wide">
                {t.tripKickAlertMsg}
              </h3>
            </div>
          </div>
          <div className="px-5 py-2.5 bg-black/30 rounded-2xl text-center shrink-0">
            <span className="text-[9px] font-bold uppercase tracking-widest text-red-200 block">{t.tripDeviation}</span>
            <span className="text-2xl font-black italic text-white">{evaluation.accumDiffL} L</span>
          </div>
        </div>
      )}

      {evaluation.overallStatus === 'loss_warning' && (
        <div className="p-6 bg-amber-500 text-zinc-950 rounded-[2.5rem] shadow-2xl border-2 border-amber-300 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-black/10 rounded-2xl shrink-0">
              <Icon name="alert-circle" size={32} className="text-zinc-950" />
            </div>
            <div>
              <span className="text-[11px] font-black uppercase tracking-[0.25em] text-amber-950 block">
                {t.tripStatusLoss}
              </span>
              <h3 className="text-xl sm:text-2xl font-black italic tracking-wide">
                {t.tripLossAlertMsg}
              </h3>
            </div>
          </div>
          <div className="px-5 py-2.5 bg-black/10 rounded-2xl text-center shrink-0">
            <span className="text-[9px] font-bold uppercase tracking-widest text-amber-950 block">{t.tripDeviation}</span>
            <span className="text-2xl font-black italic text-zinc-950">+{evaluation.accumDiffL} L</span>
          </div>
        </div>
      )}

      {evaluation.overallStatus === 'normal' && (
        <div className="p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-[2.5rem] flex items-center justify-between gap-4 text-emerald-600 dark:text-emerald-400">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 rounded-xl">
              <Icon name="shield-check" size={24} />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.25em] block">{t.tripStatusOk}</span>
              <p className="text-xs font-bold text-zinc-600 dark:text-zinc-300">{t.tripNormalMsg}</p>
            </div>
          </div>
          <div className="px-4 py-2 bg-emerald-500/10 rounded-xl text-right">
            <span className="text-[9px] font-black uppercase tracking-wider block text-zinc-400">{t.tripDeviation}</span>
            <span className="text-lg font-black italic text-emerald-500">
              {evaluation.accumDiffL > 0 ? `+${evaluation.accumDiffL}` : evaluation.accumDiffL} L
            </span>
          </div>
        </div>
      )}

      {/* Top Configuration Bar */}
      <div className="bg-white dark:bg-slate-800/40 p-6 lg:p-8 rounded-[3rem] card-shadow border border-zinc-200 dark:border-zinc-800/50 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 block">
              {t.tripConfigTitle}
            </span>
            <h4 className="text-xl font-black italic text-halliburton-red flex items-center gap-2">
              <Icon name="clipboard-list" size={20} />
              {t.tripSheetTitle}
            </h4>
          </div>

          {/* Quick Stats Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="px-3.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
              <span className="text-[9px] font-black text-zinc-400 uppercase block">{t.tripTheoreticalDispl}</span>
              <span className="font-black text-zinc-800 dark:text-white italic">
                {displacement.l_m.toFixed(2)} L/m ({theoStandVolL} L / {t.tripStandLength})
              </span>
            </div>
            <button
              type="button"
              onClick={exportCSV}
              disabled={rows.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 text-[10px] font-black uppercase tracking-wider hover:scale-105 transition-transform disabled:opacity-40"
            >
              <Icon name="download" size={14} />
              {t.tripExportCsv}
            </button>
            <button
              type="button"
              onClick={handleResetSheet}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/10 text-halliburton-red text-[10px] font-black uppercase tracking-wider hover:bg-red-500/20 transition-colors"
            >
              <Icon name="rotate-ccw" size={14} />
              {t.tripReset}
            </button>
          </div>
        </div>

        {/* Input Parameters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
              {t.volDrillpipeOd}
            </label>
            <input
              type="number"
              step="0.001"
              value={config.dpOd}
              onChange={e => setConfig({ ...config, dpOd: e.target.value })}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full input-style text-sm font-bold"
              placeholder="5.0"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
              {t.volDrillpipeId}
            </label>
            <input
              type="number"
              step="0.001"
              value={config.dpId}
              onChange={e => setConfig({ ...config, dpId: e.target.value })}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full input-style text-sm font-bold"
              placeholder="4.276"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
              {t.tripPipeType}
            </label>
            <select
              value={config.pipeType}
              onChange={e => setConfig({ ...config, pipeType: e.target.value })}
              className="w-full input-style text-xs font-bold"
            >
              <option value="dry">{t.tripDryPipe}</option>
              <option value="wet">{t.tripWetPipe}</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
              {t.tripTankCalibration}
            </label>
            <input
              type="number"
              step="0.1"
              value={config.tankCalibLcm}
              onChange={e => setConfig({ ...config, tankCalibLcm: e.target.value })}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full input-style text-sm font-bold"
              placeholder="16.6"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
              {t.tripStandLength}
            </label>
            <input
              type="number"
              step="0.1"
              value={config.standLength}
              onChange={e => setConfig({ ...config, standLength: e.target.value })}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full input-style text-sm font-bold"
              placeholder="28.5"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-1 block">
              {t.tripInitialLevel}
            </label>
            <input
              type="number"
              step="0.5"
              value={config.initialLevelCm}
              onChange={e => setConfig({ ...config, initialLevelCm: e.target.value })}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full input-style text-sm font-bold"
              placeholder="200"
            />
          </div>
        </div>
      </div>

      {/* Real-time Tripping KPI Summary Viñetas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* 1. Stands Pulled */}
        <div className="bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[10px] font-black uppercase tracking-wider">{t.tripSummaryStands}</span>
            <Icon name="layers" size={14} className="text-halliburton-red" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black italic text-zinc-900 dark:text-white">{totalStands}</span>
            <span className="text-xs text-zinc-400 font-bold uppercase">{t.tripUnitStands}</span>
          </div>
        </div>

        {/* 2. Total Meters */}
        <div className="bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[10px] font-black uppercase tracking-wider">{t.tripSummaryMeters}</span>
            <Icon name="arrow-up" size={14} className="text-blue-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black italic text-zinc-900 dark:text-white">{totalMeters}</span>
            <span className="text-xs text-zinc-400 font-bold uppercase">m</span>
          </div>
        </div>

        {/* 3. Theoretical Cumulative */}
        <div className="bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[10px] font-black uppercase tracking-wider">{t.tripSummaryTheo}</span>
            <Icon name="clipboard-check" size={14} className="text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black italic text-zinc-900 dark:text-white">{totalTheoL}</span>
            <span className="text-xs text-zinc-400 font-bold uppercase">L</span>
          </div>
        </div>

        {/* 4. Real Cumulative */}
        <div className="bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[10px] font-black uppercase tracking-wider">{t.tripSummaryReal}</span>
            <Icon name="droplets" size={14} className="text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-black italic text-zinc-900 dark:text-white">{totalRealL}</span>
            <span className="text-xs text-zinc-400 font-bold uppercase">L</span>
          </div>
        </div>

        {/* 5. Cumulative Deviation with status indicator */}
        <div className={`p-4 rounded-2xl border shadow-sm flex flex-col justify-between col-span-2 sm:col-span-1 ${
          evaluation.overallStatus === 'kick_warning'
            ? 'bg-red-500/10 border-red-500/30'
            : evaluation.overallStatus === 'loss_warning'
            ? 'bg-amber-500/10 border-amber-500/30'
            : 'bg-emerald-500/10 border-emerald-500/30'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">{t.tripDeviation}</span>
            <span className={`w-2.5 h-2.5 rounded-full ${
              evaluation.overallStatus === 'kick_warning'
                ? 'bg-red-500 animate-pulse'
                : evaluation.overallStatus === 'loss_warning'
                ? 'bg-amber-500'
                : 'bg-emerald-500'
            }`}></span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className={`text-2xl font-black italic ${
              evaluation.accumDiffL < -150 ? 'text-red-500' : evaluation.accumDiffL > 150 ? 'text-amber-500' : 'text-emerald-500'
            }`}>
              {evaluation.accumDiffL > 0 ? `+${evaluation.accumDiffL}` : evaluation.accumDiffL}
            </span>
            <span className="text-xs text-zinc-400 font-bold uppercase">L</span>
          </div>
        </div>
      </div>

      {/* Main Table: Trip Sheet Rows */}
      <div className="bg-white dark:bg-slate-800/40 p-4 sm:p-6 lg:p-7 rounded-3xl card-shadow border border-zinc-200 dark:border-zinc-800/50 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-[13px] font-black text-zinc-900 dark:text-white uppercase tracking-widest italic flex items-center gap-2">
            <Icon name="table" size={16} className="text-halliburton-red" />
            {t.tripTableTitle} ({evaluation.rows.length} {t.tripStandsWord})
          </h4>

          <button
            type="button"
            onClick={handleAddStand}
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-halliburton-red text-white text-[11px] font-black uppercase tracking-wider hover:bg-red-700 transition-all shadow-lg hover:scale-105"
          >
            <Icon name="plus" size={16} />
            {t.tripAddStand}
          </button>
        </div>

        {/* Responsive Table Container */}
        <div className="overflow-x-auto rounded-3xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-100 dark:bg-zinc-900/80 text-[10px] font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="py-3 px-3 text-center">#</th>
                <th className="py-3 px-3">{t.tripDepth}</th>
                <th className="py-3 px-3">{t.tripStandLengthCol}</th>
                <th className="py-3 px-3 text-right">{t.tripTheoreticalCol}</th>
                <th className="py-3 px-3">{t.tripTankLevelCol}</th>
                <th className="py-3 px-3 text-right">{t.tripRealCol}</th>
                <th className="py-3 px-3 text-right">{t.tripDiffCol}</th>
                <th className="py-3 px-3 text-right">{t.tripAccumCol}</th>
                <th className="py-3 px-3 text-center">{t.tripStatusCol}</th>
                <th className="py-3 px-3 text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60 font-bold">
              {evaluation.rows.length === 0 ? (
                <tr>
                  <td colSpan="10" className="py-8 text-center text-zinc-400 text-xs">
                    {t.tripEmptyRowsMsg}
                  </td>
                </tr>
              ) : (
                evaluation.rows.map((row, idx) => {
                  const isKick = row.status === 'kick_warning';
                  const isLoss = row.status === 'loss_warning';

                  return (
                    <tr
                      key={`trip-row-${idx}`}
                      className={`hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors ${
                        isKick ? 'bg-red-500/5' : isLoss ? 'bg-amber-500/5' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3 text-center text-zinc-400 font-mono text-sm">
                        {row.standNumber}
                      </td>
                      <td className="py-3.5 px-3">
                        <input
                          type="number"
                          step="0.1"
                          value={row.depth}
                          onChange={e => handleUpdateRow(idx, 'depth', e.target.value)}
                          onKeyDown={handleKeyDownEnterNext}
                          className="w-24 input-style py-1.5 px-2.5 text-sm font-bold text-center"
                        />
                      </td>
                      <td className="py-3.5 px-3 text-sm font-bold text-zinc-600 dark:text-zinc-300">
                        {row.lengthPulled} m
                      </td>
                      <td className="py-3.5 px-3 text-right text-sm text-zinc-500 dark:text-zinc-400 font-mono">
                        {row.theoreticalVolL} L
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.1"
                            value={row.tankLevelCm}
                            onChange={e => handleUpdateRow(idx, 'tankLevelCm', e.target.value)}
                            onKeyDown={handleKeyDownEnterNext}
                            className="w-24 input-style py-1.5 px-2.5 text-sm font-black text-center text-zinc-900 dark:text-white"
                          />
                          <span className="text-[11px] font-bold text-zinc-400">cm</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-black italic text-sm text-zinc-900 dark:text-white">
                        {row.realVolL} L
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <span
                          className={`font-mono text-sm font-black ${
                            row.diffL < -5
                              ? 'text-red-500'
                              : row.diffL > 5
                              ? 'text-amber-500'
                              : 'text-zinc-400'
                          }`}
                        >
                          {row.diffL > 0 ? `+${row.diffL}` : row.diffL} L
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <span
                          className={`text-base font-black italic ${
                            row.accumDiffL < -150
                              ? 'text-red-500'
                              : row.accumDiffL > 150
                              ? 'text-amber-500'
                              : 'text-emerald-500'
                          }`}
                        >
                          {row.accumDiffL > 0 ? `+${row.accumDiffL}` : row.accumDiffL} L
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        {isKick ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500 text-white animate-pulse shadow-sm">
                            <Icon name="alert-triangle" size={11} /> {t.tripBadgeKick || 'INFLUJO'}
                          </span>
                        ) : isLoss ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-zinc-950 shadow-sm">
                            <Icon name="alert-circle" size={11} /> {t.tripBadgeLoss || 'PÉRDIDA'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                            <Icon name="check" size={11} /> {t.tripBadgeOk || 'ESTABLE'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(idx)}
                          className="text-zinc-400 hover:text-red-500 transition-colors p-1.5 rounded-lg hover:bg-red-500/10"
                          title={t.tripDeleteStand}
                        >
                          <Icon name="x" size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default TripSheetMonitor;
