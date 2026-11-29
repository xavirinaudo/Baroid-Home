import React, { useState } from 'react';
import Icon from './Icon';
import { CONSTANTS } from '../utils/volumetricEngine';

/**
 * Interactive Didactic Wellbore Visual Cross-Section (SVG)
 * Features an intelligent spotlight focus on hover, illuminated annular highlighting,
 * bright metallic casing geometry, and high-visibility volume inspection.
 */
const WellboreVisualSchematic = ({
  volumetrics,
  totalDepth = 3200,
  dpOd = 5.0,
  dpId = 4.276,
  sections = [],
  pitsVolumeM3 = 45,
  includePits = true,
  lang = 'es',
  unitMode = 'metric'
}) => {
  const [hoveredElement, setHoveredElement] = useState(null);
  const [pinnedIndex, setPinnedIndex] = useState(null);

  const td = Math.max(100, Number(totalDepth) || 3200);
  const svgWidth = 470;
  const svgHeight = 590;

  // Geometry layout coordinates
  const topSurfaceY = 56;
  const bottomWellY = 525;
  const wellHeight = bottomWellY - topSurfaceY;
  const centerX = 205; // Positioned to leave generous space for right-side illuminated volume tags

  // Helper to map depth (m) to SVG Y coordinate
  const depthToY = (depthM) => {
    const clampedDepth = Math.max(0, Math.min(td, Number(depthM) || 0));
    return topSurfaceY + (clampedDepth / td) * wellHeight;
  };

  // Calculate pipe and hole visual widths (scaled for readability)
  const pipeOuterRadius = 10;
  const pipeInnerRadius = 6.5;

  const getSectionRadius = (diamInches) => {
    const diam = Number(diamInches) || 8.5;
    return Math.max(pipeOuterRadius + 8, Math.min(62, (diam / 8.5) * 34));
  };

  const isMetric = unitMode === 'metric';
  const volUnit = isMetric ? 'm³' : 'bbl';
  const formatVol = (m3, bbl) => {
    const val = isMetric ? m3 : bbl;
    return val !== undefined && val !== null ? Number(val).toFixed(1) : '0.0';
  };

  const processedSections = volumetrics?.annular?.sections || [];
  const activeHover = hoveredElement !== null ? hoveredElement : (pinnedIndex !== null ? processedSections[pinnedIndex] : null);
  const hasAnyHover = activeHover !== null;

  return (
    <div className="bg-gradient-to-b from-slate-800/95 via-slate-900 to-zinc-950 rounded-[3rem] p-6 lg:p-8 text-white border border-slate-700/80 shadow-2xl relative overflow-hidden flex flex-col justify-between backdrop-blur-xl transition-all">
      {/* Top Ambient Glow Line */}
      <div className="absolute top-0 left-1/4 right-1/4 h-[2px] bg-gradient-to-r from-transparent via-blue-400/40 to-transparent pointer-events-none"></div>

      {/* Header with High-Contrast Badges */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-700/80 pb-4 mb-3 gap-3">
        <div className="flex items-center gap-3">
          <div className="w-3.5 h-3.5 rounded-full bg-halliburton-red animate-pulse shadow-md shadow-red-500/50"></div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-300 block">
              {lang === 'es' ? 'Visualización Didáctica' : 'Didactic Cross-Section'}
            </span>
            <h5 className="text-lg font-black italic text-white flex items-center gap-2 tracking-wide">
              {lang === 'es' ? 'Perfil Hidráulico de Pozo' : 'Wellbore Hydraulics Profile'}
            </h5>
          </div>
        </div>

        {/* Legend pills */}
        <div className="flex flex-wrap items-center gap-2 text-[9px] font-black uppercase tracking-wider">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/90 text-slate-200 border border-slate-600 shadow-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 shadow-sm"></span> Casing
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/90 text-slate-200 border border-slate-600 shadow-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-[#b48050] shadow-sm"></span> {lang === 'es' ? 'Hoyo Abierto' : 'Open Hole'}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/90 text-slate-200 border border-slate-600 shadow-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-halliburton-red shadow-sm"></span> {lang === 'es' ? 'Sondeo' : 'Drillpipe'}
          </span>
        </div>
      </div>

      {/* SVG Container */}
      <div className="relative flex justify-center items-center my-1">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full max-w-[465px] h-auto select-none overflow-visible"
        >
          <defs>
            {/* Luminous chamber backdrop */}
            <radialGradient id="chamberGlow" cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#1e293b" stopOpacity="0.75" />
              <stop offset="70%" stopColor="#0f172a" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#090d16" stopOpacity="0.98" />
            </radialGradient>

            {/* Normal active fluid gradient */}
            <linearGradient id="fluidGradientActive" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.85" />
            </linearGradient>

            {/* Spotlight Highlight fluid gradient for hovered annular section */}
            <linearGradient id="fluidGradientSpotlight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="1" />
              <stop offset="30%" stopColor="#38bdf8" stopOpacity="1" />
              <stop offset="70%" stopColor="#67e8f9" stopOpacity="1" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="1" />
            </linearGradient>

            {/* Standby pits fluid gradient */}
            <linearGradient id="fluidGradientStandby" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#334155" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#475569" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#334155" stopOpacity="0.8" />
            </linearGradient>

            {/* Drillpipe Steel gradient (Luminous Red) */}
            <linearGradient id="dpSteel" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#c41230" />
              <stop offset="35%" stopColor="#f87171" />
              <stop offset="70%" stopColor="#c41230" />
              <stop offset="100%" stopColor="#7a0a1a" />
            </linearGradient>

            {/* Drillpipe Inner Bore gradient */}
            <linearGradient id="dpInner" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#090d16" />
              <stop offset="50%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#090d16" />
            </linearGradient>

            {/* Casing Steel gradient (Bright Platinum / Silver) */}
            <linearGradient id="casingSteelBright" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="30%" stopColor="#e2e8f0" />
              <stop offset="60%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>

            {/* Open Hole Rock Pattern with warmer earth tones */}
            <pattern id="rockPatternWarm" width="12" height="12" patternUnits="userSpaceOnUse">
              <line x1="0" y1="12" x2="12" y2="0" stroke="#8c6239" strokeWidth="1.2" strokeOpacity="0.6" />
              <circle cx="6" cy="6" r="1.2" fill="#b48050" opacity="0.5" />
            </pattern>

            {/* Luminous Glow Filter for Highlighted Section */}
            <filter id="spotlightGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Wellbore Chamber Background */}
          <rect
            x="48"
            y={topSurfaceY}
            width={centerX * 2 - 48 + 30}
            height={wellHeight + 20}
            rx="16"
            fill="url(#chamberGlow)"
            stroke="#334155"
            strokeWidth="1"
            opacity="0.8"
          />

          {/* Depth Scale Grid on Left */}
          <g className="text-[9px] font-mono fill-slate-400">
            <line x1="22" y1={topSurfaceY} x2="48" y2={topSurfaceY} stroke="#475569" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={topSurfaceY + 3} textAnchor="end">0 m</text>

            <line x1="22" y1={depthToY(td * 0.25)} x2="48" y2={depthToY(td * 0.25)} stroke="#334155" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={depthToY(td * 0.25) + 3} textAnchor="end">{Math.round(td * 0.25)} m</text>

            <line x1="22" y1={depthToY(td * 0.5)} x2="48" y2={depthToY(td * 0.5)} stroke="#334155" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={depthToY(td * 0.5) + 3} textAnchor="end">{Math.round(td * 0.5)} m</text>

            <line x1="22" y1={depthToY(td * 0.75)} x2="48" y2={depthToY(td * 0.75)} stroke="#334155" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={depthToY(td * 0.75) + 3} textAnchor="end">{Math.round(td * 0.75)} m</text>

            <line x1="22" y1={bottomWellY} x2="48" y2={bottomWellY} stroke="#ef4444" strokeWidth="1.2" strokeDasharray="2 2" />
            <text x="18" y={bottomWellY + 3} textAnchor="end" className="fill-red-400 font-bold">{td} m</text>
          </g>

          {/* Surface Pits Representation at Top */}
          <g
            className="cursor-pointer transition-all"
            onMouseEnter={() => setHoveredElement({
              type: 'pits',
              title: lang === 'es' ? 'Piletas de Superficie' : 'Surface Mud Pits',
              volM3: volumetrics?.activeTotal?.pitsVolumeM3 || pitsVolumeM3,
              volBbl: volumetrics?.activeTotal?.pitsVolumeBbl || (pitsVolumeM3 * CONSTANTS.M3_TO_BBL),
              detail: includePits
                ? (lang === 'es' ? 'Piletas Activas en Circulación de Pozo' : 'Active Surface Circulating Pits')
                : (lang === 'es' ? 'Piletas en Espera (Excluidas del Circuito)' : 'Pits in Standby (Excluded from Cycle)')
            })}
            onMouseLeave={() => setHoveredElement(null)}
          >
            <rect
              x={centerX - 138}
              y={7}
              width={276}
              height={32}
              rx={12}
              fill="#0f172a"
              stroke={includePits ? '#38bdf8' : '#64748b'}
              strokeWidth={includePits ? 2 : 1}
              strokeDasharray={includePits ? 'none' : '4 3'}
              className="transition-all"
            />
            {/* Fluid fill inside pits */}
            <rect
              x={centerX - 134}
              y={13}
              width={268}
              height={20}
              rx={8}
              fill={includePits ? "url(#fluidGradientActive)" : "url(#fluidGradientStandby)"}
              opacity={includePits ? 0.95 : 0.45}
            />
            <text
              x={centerX}
              y={27}
              textAnchor="middle"
              className="text-[10px] font-black uppercase tracking-widest fill-white pointer-events-none drop-shadow"
            >
              {includePits ? (lang === 'es' ? 'Piletas Activas' : 'Active Pits') : (lang === 'es' ? 'Piletas (Excluidas)' : 'Pits (Excluded)')}: {formatVol(volumetrics?.activeTotal?.pitsVolumeM3 || pitsVolumeM3, volumetrics?.activeTotal?.pitsVolumeBbl)} {volUnit}
            </text>
          </g>

          {/* Annular Sections (Casings and Open Hole) */}
          {processedSections.map((sec, i) => {
            const startY = depthToY(sec.from);
            const endY = depthToY(sec.to);
            const secHeight = Math.max(8, endY - startY);
            const outerRadius = getSectionRadius(sec.diameter);
            const isCasing = sec.type === 'casing' || i < processedSections.length - 1;

            const isHovered = activeHover && activeHover.index === i;
            const isDimmed = hasAnyHover && !isHovered;

            return (
              <g
                key={`ann-sec-${i}`}
                className="cursor-pointer transition-all duration-200"
                style={{ opacity: isDimmed ? 0.35 : 1.0 }}
                onClick={() => setPinnedIndex(pinnedIndex === i ? null : i)}
                onMouseEnter={() => setHoveredElement({
                  index: i,
                  type: isCasing ? 'casing' : 'open_hole',
                  title: isCasing
                    ? `${lang === 'es' ? 'Casing' : 'Casing'} ${sec.diameter}" (${sec.from} - ${sec.to} m)`
                    : `${lang === 'es' ? 'Hoyo Abierto' : 'Open Hole'} ${sec.diameter}" (${sec.from} - ${sec.to} m)`,
                  volM3: sec.volumeM3,
                  volBbl: sec.volumeBbl,
                  pct: sec.pctOfAnnular?.toFixed(1),
                  capacity: isMetric ? `${(sec.capacityM3_m * 1000).toFixed(2)} L/m` : `${sec.capacityBbl_ft.toFixed(4)} bbl/ft`,
                  detail: `${lang === 'es' ? 'Tramo' : 'Interval'}: ${sec.from} a ${sec.to} m (${sec.length} m) | ${sec.pctOfAnnular?.toFixed(1)}% ${lang === 'es' ? 'del anular' : 'of annular'}`
                })}
                onMouseLeave={() => setHoveredElement(null)}
              >
                {/* Outer Wall Background / Textures */}
                {isCasing ? (
                  // Casing Section
                  <g>
                    {/* Annular fluid column with Spotlight Glow */}
                    <rect
                      x={centerX - outerRadius}
                      y={startY}
                      width={outerRadius * 2}
                      height={secHeight}
                      fill={isHovered ? "url(#fluidGradientSpotlight)" : "url(#fluidGradientActive)"}
                      opacity={isHovered ? 1.0 : 0.85}
                      stroke={isHovered ? "#38bdf8" : "none"}
                      strokeWidth={isHovered ? 2.5 : 0}
                      filter={isHovered ? "url(#spotlightGlow)" : "none"}
                    />

                    {/* Left Casing Wall (Bright Silver Steel) */}
                    <rect
                      x={centerX - outerRadius - 5}
                      y={startY}
                      width={5}
                      height={secHeight}
                      fill="url(#casingSteelBright)"
                      stroke={isHovered ? '#ffffff' : '#475569'}
                      strokeWidth={isHovered ? 1.2 : 0.5}
                    />
                    {/* Right Casing Wall */}
                    <rect
                      x={centerX + outerRadius}
                      y={startY}
                      width={5}
                      height={secHeight}
                      fill="url(#casingSteelBright)"
                      stroke={isHovered ? '#ffffff' : '#475569'}
                      strokeWidth={isHovered ? 1.2 : 0.5}
                    />

                    {/* Casing Shoe Chamfer / Guide at Shoe Depth */}
                    <g>
                      <polygon
                        points={`${centerX - outerRadius - 6},${endY} ${centerX - outerRadius + 2},${endY + 7} ${centerX - outerRadius},${endY}`}
                        fill="#ffffff"
                        stroke="#0f172a"
                        strokeWidth="0.8"
                      />
                      <polygon
                        points={`${centerX + outerRadius + 6},${endY} ${centerX + outerRadius - 2},${endY + 7} ${centerX + outerRadius},${endY}`}
                        fill="#ffffff"
                        stroke="#0f172a"
                        strokeWidth="0.8"
                      />
                      {/* Depth Guide line for Shoe */}
                      <line
                        x1={centerX - outerRadius - 6}
                        y1={endY}
                        x2="48"
                        y2={endY}
                        stroke={isHovered ? "#38bdf8" : "#94a3b8"}
                        strokeWidth={isHovered ? 1.5 : 1}
                        strokeDasharray={isHovered ? "none" : "2 2"}
                        opacity={isHovered ? 1.0 : 0.75}
                      />
                      <rect
                        x="48"
                        y={endY - 9}
                        width="70"
                        height="18"
                        rx="5"
                        fill={isHovered ? "#0369a1" : "#1e293b"}
                        stroke={isHovered ? "#38bdf8" : "#64748b"}
                        strokeWidth={isHovered ? 1.5 : 0.8}
                      />
                      <text
                        x="83"
                        y={endY + 3}
                        textAnchor="middle"
                        className={`text-[8px] font-black uppercase tracking-wider ${isHovered ? 'fill-white' : 'fill-slate-200'}`}
                      >
                        {lang === 'es' ? 'Zap.' : 'Shoe'} {sec.to}m
                      </text>
                    </g>
                  </g>
                ) : (
                  // Open Hole Section
                  <g>
                    {/* Warm Earth textured backing */}
                    <rect
                      x={centerX - outerRadius - 9}
                      y={startY}
                      width={outerRadius * 2 + 18}
                      height={secHeight}
                      fill="url(#rockPatternWarm)"
                    />
                    {/* Annular fluid column with Spotlight Glow */}
                    <rect
                      x={centerX - outerRadius}
                      y={startY}
                      width={outerRadius * 2}
                      height={secHeight}
                      fill={isHovered ? "url(#fluidGradientSpotlight)" : "url(#fluidGradientActive)"}
                      opacity={isHovered ? 1.0 : 0.88}
                      stroke={isHovered ? "#38bdf8" : "none"}
                      strokeWidth={isHovered ? 2.5 : 0}
                      filter={isHovered ? "url(#spotlightGlow)" : "none"}
                    />
                    {/* Borehole formation rock wall (warm dashed line) */}
                    <line
                      x1={centerX - outerRadius}
                      y1={startY}
                      x2={centerX - outerRadius}
                      y2={endY}
                      stroke={isHovered ? "#38bdf8" : "#d97706"}
                      strokeWidth={isHovered ? 3 : 2.5}
                      strokeDasharray="4 2"
                    />
                    <line
                      x1={centerX + outerRadius}
                      y1={startY}
                      x2={centerX + outerRadius}
                      y2={endY}
                      stroke={isHovered ? "#38bdf8" : "#d97706"}
                      strokeWidth={isHovered ? 3 : 2.5}
                      strokeDasharray="4 2"
                    />

                    {/* Bottom Well Guide line to TD */}
                    <line
                      x1={centerX - outerRadius}
                      y1={endY}
                      x2="48"
                      y2={endY}
                      stroke="#ef4444"
                      strokeWidth={isHovered ? 1.5 : 1}
                      strokeDasharray={isHovered ? "none" : "2 2"}
                      opacity="0.9"
                    />
                    <rect
                      x="48"
                      y={endY - 9}
                      width="70"
                      height="18"
                      rx="5"
                      fill="#7f1d1d"
                      stroke="#ef4444"
                      strokeWidth="1"
                    />
                    <text
                      x="83"
                      y={endY + 3}
                      textAnchor="middle"
                      className="text-[8px] font-black uppercase tracking-wider fill-white"
                    >
                      {lang === 'es' ? 'Fondo' : 'TD'} {td}m
                    </text>
                  </g>
                )}

                {/* Upward Annular Flow Chevrons */}
                <path
                  d={`M ${centerX + outerRadius - 9} ${startY + secHeight * 0.6} L ${centerX + outerRadius - 5} ${startY + secHeight * 0.6 - 5} L ${centerX + outerRadius - 1} ${startY + secHeight * 0.6}`}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  fill="none"
                  opacity={isHovered ? 1.0 : 0.7}
                />

                {/* Synchronized Section Volume Tag on Right */}
                <g className="transition-all duration-200">
                  {/* Connecting Line to Tag */}
                  <line
                    x1={centerX + outerRadius + 6}
                    y1={startY + secHeight / 2}
                    x2={centerX + outerRadius + 24}
                    y2={startY + secHeight / 2}
                    stroke={isHovered ? "#38bdf8" : "#94a3b8"}
                    strokeWidth={isHovered ? 2.5 : 1}
                  />

                  {/* Volume Tag Card */}
                  <rect
                    x={centerX + outerRadius + 26}
                    y={startY + secHeight / 2 - 14}
                    width={140}
                    height={28}
                    rx={8}
                    fill={isHovered ? "#0369a1" : "#1e293b"}
                    stroke={isHovered ? '#38bdf8' : (isCasing ? '#64748b' : '#b48050')}
                    strokeWidth={isHovered ? 2 : 1}
                    filter={isHovered ? "url(#spotlightGlow)" : "none"}
                    className="transition-colors"
                  />
                  <text
                    x={centerX + outerRadius + 34}
                    y={startY + secHeight / 2 + 4}
                    className="text-[10px] font-black fill-white select-none"
                  >
                    {isCasing ? 'Csg' : 'OH'} {sec.diameter}": <tspan className={`${isHovered ? 'fill-yellow-300 font-black text-[11px]' : 'fill-white font-black'}`}>{formatVol(sec.volumeM3, sec.volumeBbl)} {volUnit}</tspan>
                  </text>
                </g>
              </g>
            );
          })}

          {/* Drillstring Center Assembly */}
          <g
            className="cursor-pointer"
            onMouseEnter={() => setHoveredElement({
              type: 'drillpipe',
              title: `${lang === 'es' ? 'Sarta Interior' : 'Drillpipe Interior'} (${dpOd}" OD x ${dpId}" ID)`,
              volM3: volumetrics?.interior?.volumeM3,
              volBbl: volumetrics?.interior?.volumeBbl,
              pct: volumetrics?.interior?.percentage?.toFixed(1),
              capacity: isMetric ? `${(volumetrics?.interior?.capacityM3_m * 1000)?.toFixed(2)} L/m` : `${volumetrics?.interior?.capacityBbl_ft?.toFixed(4)} bbl/ft`,
              detail: `${lang === 'es' ? 'Emboladas Sup-Trépano' : 'Surface to Bit Strokes'}: ${volumetrics?.interior?.strokes || '--'} (${volumetrics?.interior?.timeMin?.toFixed(1) || '--'} min)`
            })}
            onMouseLeave={() => setHoveredElement(null)}
          >
            {/* Outer Pipe Steel */}
            <rect
              x={centerX - pipeOuterRadius}
              y={topSurfaceY}
              width={pipeOuterRadius * 2}
              height={wellHeight}
              fill="url(#dpSteel)"
              stroke={activeHover?.type === 'drillpipe' ? '#ffffff' : 'none'}
              strokeWidth={1}
            />

            {/* Inner Pipe Bore with Mud stream */}
            <rect
              x={centerX - pipeInnerRadius}
              y={topSurfaceY}
              width={pipeInnerRadius * 2}
              height={wellHeight}
              fill="url(#dpInner)"
            />

            {/* Downward flow arrows in drillpipe */}
            <path
              d={`M ${centerX - 2} ${topSurfaceY + 50} L ${centerX} ${topSurfaceY + 54} L ${centerX + 2} ${topSurfaceY + 50}`}
              stroke="#ffffff"
              strokeWidth="1.4"
              fill="none"
              opacity="0.9"
            />
            <path
              d={`M ${centerX - 2} ${topSurfaceY + 180} L ${centerX} ${topSurfaceY + 184} L ${centerX + 2} ${topSurfaceY + 180}`}
              stroke="#ffffff"
              strokeWidth="1.4"
              fill="none"
              opacity="0.9"
            />
            <path
              d={`M ${centerX - 2} ${topSurfaceY + 310} L ${centerX} ${topSurfaceY + 314} L ${centerX + 2} ${topSurfaceY + 310}`}
              stroke="#ffffff"
              strokeWidth="1.4"
              fill="none"
              opacity="0.9"
            />

            {/* Drill Bit at Bottom */}
            <polygon
              points={`${centerX - pipeOuterRadius - 4},${bottomWellY} ${centerX + pipeOuterRadius + 4},${bottomWellY} ${centerX + pipeOuterRadius + 1},${bottomWellY + 9} ${centerX - pipeOuterRadius - 1},${bottomWellY + 9}`}
              fill="#c41230"
              stroke="#ffffff"
              strokeWidth="1"
            />
            {/* Jet Nozzles */}
            <circle cx={centerX - 5} cy={bottomWellY + 7} r={1.5} fill="#ffffff" />
            <circle cx={centerX} cy={bottomWellY + 8} r={1.5} fill="#ffffff" />
            <circle cx={centerX + 5} cy={bottomWellY + 7} r={1.5} fill="#ffffff" />
          </g>
        </svg>
      </div>

      {/* High-Visibility Interactive Tooltip / Element Inspector */}
      <div className={`min-h-[82px] mt-3 p-4 rounded-2xl border-2 transition-all duration-200 flex items-center shadow-lg ${
        activeHover
          ? 'bg-gradient-to-r from-slate-800 via-slate-850 to-slate-800 border-sky-400/80 shadow-sky-950/40'
          : 'bg-slate-800/80 border-slate-700/80 shadow-inner'
      }`}>
        {activeHover ? (
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-ping"></span>
                <span className="text-[12px] font-black uppercase tracking-wider text-white">
                  {activeHover.title}
                </span>
                {pinnedIndex !== null && (
                  <span className="text-[8px] font-black uppercase bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded">
                    Fijado
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 font-medium">
                {activeHover.detail}
                {activeHover.capacity ? ` • Capacidad: ${activeHover.capacity}` : ''}
              </p>
            </div>
            <div className="text-left sm:text-right pl-0 sm:pl-4 shrink-0 flex sm:flex-col items-baseline sm:items-end justify-between">
              <span className="text-2xl md:text-3xl font-black text-white italic tracking-tight drop-shadow">
                {formatVol(activeHover.volM3, activeHover.volBbl)} {volUnit}
              </span>
              {activeHover.pct && (
                <span className="block text-[11px] font-black text-sky-400 tracking-wide">
                  {activeHover.pct}% {lang === 'es' ? 'del anular' : 'of annular'}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="w-full flex items-center justify-center gap-2 text-slate-400 text-[11px] font-bold uppercase tracking-widest text-center">
            <Icon name="info" size={16} className="text-sky-400 shrink-0" />
            <span>{lang === 'es' ? 'Posicione el cursor sobre cualquier sección anular, sarta o piletas para resaltar e inspeccionar su volumen exacto' : 'Hover over any annular section, string or pits to spotlight and inspect its exact volume'}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default WellboreVisualSchematic;
