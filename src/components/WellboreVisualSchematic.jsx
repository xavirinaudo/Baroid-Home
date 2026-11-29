import React, { useState } from 'react';
import Icon from './Icon';
import { CONSTANTS } from '../utils/volumetricEngine';

/**
 * Interactive Didactic Wellbore Visual Cross-Section (SVG)
 * Illustrates drillpipe, casing sections, open hole, shoes, and fluid volumes with tooltips.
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

  const td = Math.max(100, Number(totalDepth) || 3200);
  const svgWidth = 460;
  const svgHeight = 580;

  // Geometry layout coordinates
  const topSurfaceY = 55;
  const bottomWellY = 520;
  const wellHeight = bottomWellY - topSurfaceY;
  const centerX = 205; // Placed slightly left to leave room for staggered tags on right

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
    // Base scale: 8.5" -> 34px radius, 9.625" -> 38px, 12.25" -> 46px, etc.
    return Math.max(pipeOuterRadius + 8, Math.min(62, (diam / 8.5) * 34));
  };

  const isMetric = unitMode === 'metric';
  const volUnit = isMetric ? 'm³' : 'bbl';
  const formatVol = (m3, bbl) => {
    const val = isMetric ? m3 : bbl;
    return val !== undefined && val !== null ? Number(val).toFixed(1) : '0.0';
  };

  const processedSections = volumetrics?.annular?.sections || [];

  return (
    <div className="bg-zinc-900 rounded-[3rem] p-6 lg:p-8 text-white border border-zinc-800 shadow-2xl relative overflow-hidden flex flex-col justify-between">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-800/80 pb-4 mb-3 gap-3">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-halliburton-red animate-pulse"></div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-zinc-400 block">
              {lang === 'es' ? 'Visualización Didáctica' : 'Didactic Cross-Section'}
            </span>
            <h5 className="text-lg font-black italic text-white flex items-center gap-2">
              {lang === 'es' ? 'Perfil Hidráulico de Pozo' : 'Wellbore Hydraulics Profile'}
            </h5>
          </div>
        </div>

        {/* Legend pills */}
        <div className="flex flex-wrap items-center gap-2 text-[9px] font-black uppercase tracking-wider">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
            <span className="w-2 h-2 rounded-full bg-slate-400"></span> Casing
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
            <span className="w-2 h-2 rounded-full bg-[#8c6239]"></span> {lang === 'es' ? 'Hoyo Abierto' : 'Open Hole'}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
            <span className="w-2 h-2 rounded-full bg-halliburton-red"></span> {lang === 'es' ? 'Sondeo' : 'Drillpipe'}
          </span>
        </div>
      </div>

      {/* SVG Container */}
      <div className="relative flex justify-center items-center my-1">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full max-w-[450px] h-auto select-none overflow-visible"
        >
          <defs>
            {/* Fluid gradient */}
            <linearGradient id="fluidGradientActive" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1e3a5f" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#2563eb" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#1e3a5f" stopOpacity="0.9" />
            </linearGradient>

            <linearGradient id="fluidGradientStandby" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#27272a" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#3f3f46" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#27272a" stopOpacity="0.8" />
            </linearGradient>

            {/* Drillpipe Steel gradient */}
            <linearGradient id="dpSteel" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#c41230" />
              <stop offset="35%" stopColor="#e53e3e" />
              <stop offset="70%" stopColor="#c41230" />
              <stop offset="100%" stopColor="#7a0a1a" />
            </linearGradient>

            {/* Drillpipe Inner Bore gradient */}
            <linearGradient id="dpInner" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#090d16" />
              <stop offset="50%" stopColor="#172554" />
              <stop offset="100%" stopColor="#090d16" />
            </linearGradient>

            {/* Casing Steel gradient */}
            <linearGradient id="casingSteel" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="40%" stopColor="#94a3b8" />
              <stop offset="70%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>

            {/* Open Hole Rock Pattern */}
            <pattern id="rockPattern" width="12" height="12" patternUnits="userSpaceOnUse">
              <line x1="0" y1="12" x2="12" y2="0" stroke="#5c4033" strokeWidth="1.2" strokeOpacity="0.5" />
              <circle cx="6" cy="6" r="1" fill="#8c6239" opacity="0.4" />
            </pattern>
          </defs>

          {/* Depth Scale Grid on Left */}
          <g className="text-[9px] font-mono fill-zinc-500">
            <line x1="22" y1={topSurfaceY} x2="42" y2={topSurfaceY} stroke="#3f3f46" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={topSurfaceY + 3} textAnchor="end">0 m</text>

            <line x1="22" y1={depthToY(td * 0.25)} x2="42" y2={depthToY(td * 0.25)} stroke="#27272a" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={depthToY(td * 0.25) + 3} textAnchor="end">{Math.round(td * 0.25)} m</text>

            <line x1="22" y1={depthToY(td * 0.5)} x2="42" y2={depthToY(td * 0.5)} stroke="#27272a" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={depthToY(td * 0.5) + 3} textAnchor="end">{Math.round(td * 0.5)} m</text>

            <line x1="22" y1={depthToY(td * 0.75)} x2="42" y2={depthToY(td * 0.75)} stroke="#27272a" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={depthToY(td * 0.75) + 3} textAnchor="end">{Math.round(td * 0.75)} m</text>

            <line x1="22" y1={bottomWellY} x2="42" y2={bottomWellY} stroke="#3f3f46" strokeWidth="1" strokeDasharray="2 2" />
            <text x="18" y={bottomWellY + 3} textAnchor="end" className="fill-halliburton-red font-bold">{td} m</text>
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
                ? (lang === 'es' ? 'Piletas Activas en Circulación' : 'Active Surface Circulating Pits')
                : (lang === 'es' ? 'Piletas en Espera (Excluidas de Bombeo)' : 'Pits in Standby (Excluded from Cycle)')
            })}
            onMouseLeave={() => setHoveredElement(null)}
          >
            <rect
              x={centerX - 135}
              y={8}
              width={270}
              height={30}
              rx={10}
              fill="#18181b"
              stroke={includePits ? '#3b82f6' : '#52525b'}
              strokeWidth={includePits ? 1.5 : 1}
              strokeDasharray={includePits ? 'none' : '4 3'}
            />
            {/* Fluid fill inside pits */}
            <rect
              x={centerX - 132}
              y={14}
              width={264}
              height={20}
              rx={7}
              fill={includePits ? "url(#fluidGradientActive)" : "url(#fluidGradientStandby)"}
              opacity={includePits ? 0.9 : 0.4}
            />
            <text
              x={centerX}
              y={28}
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
            const isHovered = hoveredElement && hoveredElement.index === i;

            return (
              <g
                key={`ann-sec-${i}`}
                className="cursor-pointer group"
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
                  detail: `${lang === 'es' ? 'Longitud' : 'Length'}: ${sec.length} m | ${sec.pctOfAnnular?.toFixed(1)}% ${lang === 'es' ? 'del anular' : 'of annular'}`
                })}
                onMouseLeave={() => setHoveredElement(null)}
              >
                {/* Outer Wall Background / Textures */}
                {isCasing ? (
                  // Casing Wall (Left & Right Steel Plates)
                  <g>
                    {/* Annular fluid column */}
                    <rect
                      x={centerX - outerRadius}
                      y={startY}
                      width={outerRadius * 2}
                      height={secHeight}
                      fill="url(#fluidGradientActive)"
                      opacity={isHovered ? 1.0 : 0.85}
                    />

                    {/* Left Casing Wall */}
                    <rect
                      x={centerX - outerRadius - 4}
                      y={startY}
                      width={4}
                      height={secHeight}
                      fill="url(#casingSteel)"
                      stroke={isHovered ? '#ffffff' : 'none'}
                      strokeWidth={0.5}
                    />
                    {/* Right Casing Wall */}
                    <rect
                      x={centerX + outerRadius}
                      y={startY}
                      width={4}
                      height={secHeight}
                      fill="url(#casingSteel)"
                      stroke={isHovered ? '#ffffff' : 'none'}
                      strokeWidth={0.5}
                    />

                    {/* Casing Shoe Chamfer / Terminal Guide at Shoe Depth */}
                    <g>
                      <polygon
                        points={`${centerX - outerRadius - 5},${endY} ${centerX - outerRadius + 2},${endY + 6} ${centerX - outerRadius},${endY}`}
                        fill="#cbd5e1"
                        stroke="#475569"
                        strokeWidth="0.5"
                      />
                      <polygon
                        points={`${centerX + outerRadius + 5},${endY} ${centerX + outerRadius - 2},${endY + 6} ${centerX + outerRadius},${endY}`}
                        fill="#cbd5e1"
                        stroke="#475569"
                        strokeWidth="0.5"
                      />
                      {/* Guide line and depth badge for Casing Shoe */}
                      <line
                        x1={centerX - outerRadius - 5}
                        y1={endY}
                        x2="46"
                        y2={endY}
                        stroke="#94a3b8"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                        opacity="0.8"
                      />
                      <rect
                        x="48"
                        y={endY - 9}
                        width="68"
                        height="18"
                        rx="4"
                        fill="#1e293b"
                        stroke="#64748b"
                        strokeWidth="0.8"
                      />
                      <text
                        x="82"
                        y={endY + 3}
                        textAnchor="middle"
                        className="text-[8px] font-black uppercase tracking-wider fill-slate-300"
                      >
                        {lang === 'es' ? 'Zap.' : 'Shoe'} {sec.to}m
                      </text>
                    </g>
                  </g>
                ) : (
                  // Open Hole Formation Wall
                  <g>
                    {/* Earth textured backing */}
                    <rect
                      x={centerX - outerRadius - 8}
                      y={startY}
                      width={outerRadius * 2 + 16}
                      height={secHeight}
                      fill="url(#rockPattern)"
                    />
                    {/* Fluid column */}
                    <rect
                      x={centerX - outerRadius}
                      y={startY}
                      width={outerRadius * 2}
                      height={secHeight}
                      fill="url(#fluidGradientActive)"
                      opacity={isHovered ? 1.0 : 0.9}
                    />
                    {/* Dashed borehole rock wall */}
                    <line
                      x1={centerX - outerRadius}
                      y1={startY}
                      x2={centerX - outerRadius}
                      y2={endY}
                      stroke="#8c6239"
                      strokeWidth="2.5"
                      strokeDasharray="4 2"
                    />
                    <line
                      x1={centerX + outerRadius}
                      y1={startY}
                      x2={centerX + outerRadius}
                      y2={endY}
                      stroke="#8c6239"
                      strokeWidth="2.5"
                      strokeDasharray="4 2"
                    />

                    {/* Bottom Well Guide line to TD */}
                    <line
                      x1={centerX - outerRadius}
                      y1={endY}
                      x2="46"
                      y2={endY}
                      stroke="#c41230"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                      opacity="0.8"
                    />
                    <rect
                      x="48"
                      y={endY - 9}
                      width="68"
                      height="18"
                      rx="4"
                      fill="#7a0a1a"
                      stroke="#c41230"
                      strokeWidth="0.8"
                    />
                    <text
                      x="82"
                      y={endY + 3}
                      textAnchor="middle"
                      className="text-[8px] font-black uppercase tracking-wider fill-white"
                    >
                      {lang === 'es' ? 'Fondo' : 'TD'} {td}m
                    </text>
                  </g>
                )}

                {/* Upward Annular Flow Chevrons (Bottoms Up Indicator) */}
                <path
                  d={`M ${centerX + outerRadius - 8} ${startY + secHeight * 0.6} L ${centerX + outerRadius - 5} ${startY + secHeight * 0.6 - 4} L ${centerX + outerRadius - 2} ${startY + secHeight * 0.6}`}
                  stroke="#ffffff"
                  strokeWidth="1.2"
                  fill="none"
                  opacity="0.6"
                />

                {/* Section Tag Indicator on Right Side */}
                <g className={`transition-opacity ${isHovered ? 'opacity-100 scale-105' : 'opacity-80'}`}>
                  <line
                    x1={centerX + outerRadius + 6}
                    y1={startY + secHeight / 2}
                    x2={centerX + outerRadius + 22}
                    y2={startY + secHeight / 2}
                    stroke="#71717a"
                    strokeWidth="1"
                  />
                  <rect
                    x={centerX + outerRadius + 24}
                    y={startY + secHeight / 2 - 12}
                    width={128}
                    height={25}
                    rx={7}
                    fill={isHovered ? "#27272a" : "#18181b"}
                    stroke={isHovered ? '#c41230' : (isCasing ? '#64748b' : '#8c6239')}
                    strokeWidth={isHovered ? 1.5 : 1}
                  />
                  <text
                    x={centerX + outerRadius + 30}
                    y={startY + secHeight / 2 + 4}
                    className="text-[9px] font-bold fill-zinc-200"
                  >
                    {isCasing ? 'Csg' : 'OH'} {sec.diameter}": <tspan className="fill-white font-black">{formatVol(sec.volumeM3, sec.volumeBbl)} {volUnit}</tspan>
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
              d={`M ${centerX - 2} ${topSurfaceY + 45} L ${centerX} ${topSurfaceY + 49} L ${centerX + 2} ${topSurfaceY + 45}`}
              stroke="#ffffff"
              strokeWidth="1.2"
              fill="none"
              opacity="0.8"
            />
            <path
              d={`M ${centerX - 2} ${topSurfaceY + 160} L ${centerX} ${topSurfaceY + 164} L ${centerX + 2} ${topSurfaceY + 160}`}
              stroke="#ffffff"
              strokeWidth="1.2"
              fill="none"
              opacity="0.8"
            />
            <path
              d={`M ${centerX - 2} ${topSurfaceY + 280} L ${centerX} ${topSurfaceY + 284} L ${centerX + 2} ${topSurfaceY + 280}`}
              stroke="#ffffff"
              strokeWidth="1.2"
              fill="none"
              opacity="0.8"
            />

            {/* Drill Bit Representation at Bottom */}
            <polygon
              points={`${centerX - pipeOuterRadius - 4},${bottomWellY} ${centerX + pipeOuterRadius + 4},${bottomWellY} ${centerX + pipeOuterRadius + 1},${bottomWellY + 9} ${centerX - pipeOuterRadius - 1},${bottomWellY + 9}`}
              fill="#c41230"
              stroke="#ffffff"
              strokeWidth="0.8"
            />
            {/* Jet Nozzles */}
            <circle cx={centerX - 5} cy={bottomWellY + 7} r={1.5} fill="#ffffff" />
            <circle cx={centerX} cy={bottomWellY + 8} r={1.5} fill="#ffffff" />
            <circle cx={centerX + 5} cy={bottomWellY + 7} r={1.5} fill="#ffffff" />
          </g>
        </svg>
      </div>

      {/* Interactive Tooltip Card / Element Inspector */}
      <div className="min-h-[76px] mt-2 p-3.5 bg-zinc-800/80 rounded-2xl border border-zinc-700/60 backdrop-blur-sm transition-all flex items-center">
        {hoveredElement ? (
          <div className="w-full flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-halliburton-red"></span>
                <span className="text-[11px] font-black uppercase tracking-wider text-white">
                  {hoveredElement.title}
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
                {hoveredElement.detail}
                {hoveredElement.capacity ? ` • Cap: ${hoveredElement.capacity}` : ''}
              </p>
            </div>
            <div className="text-right pl-3">
              <span className="text-lg font-black text-white italic">
                {formatVol(hoveredElement.volM3, hoveredElement.volBbl)} {volUnit}
              </span>
              {hoveredElement.pct && (
                <span className="block text-[10px] font-bold text-halliburton-red">
                  {hoveredElement.pct}% {lang === 'es' ? 'del total' : 'of total'}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="w-full flex items-center justify-center gap-2 text-zinc-500 text-[10px] font-bold uppercase tracking-widest text-center">
            <Icon name="info" size={14} className="text-zinc-500 shrink-0" />
            <span>{lang === 'es' ? 'Pase el cursor sobre el pozo, sarta o piletas para inspeccionar volúmenes' : 'Hover over wellbore, pipe or pits to inspect section volumes'}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default WellboreVisualSchematic;
