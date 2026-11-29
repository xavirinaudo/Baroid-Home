/**
 * Volumetric, Hydraulics, Trip Sheet & Solids Control Calculation Engine
 * Designed for Baroid / Halliburton Technical Standards.
 */

// Universal Oilfield Constants
export const CONSTANTS = {
  BBL_TO_M3: 0.158987,
  M3_TO_BBL: 6.28981077,
  M3_TO_GAL: 264.172,
  BBL_TO_GAL: 42.0,
  M_TO_FT: 3.28084,
  FT_TO_M: 0.3048,
  IN_TO_M: 0.0254,
  M_TO_IN: 39.3700787,
  GPM_TO_LMIN: 3.78541,
  LMIN_TO_GPM: 0.264172,
  BBL_STK_TO_L_STK: 158.987,
  CAP_FACTOR_M3_M: 0.000506707479, // (ID^2 / 1029.4) * (0.158987 / 0.3048)
  CAP_FACTOR_BBL_FT: 1 / 1029.4,
  ROCK_DENSITY_KG_M3: 2600 // Average density of formation rock (2.60 g/cm3)
};

/**
 * Calculates pipe capacity in m3/m and bbl/ft.
 * @param {number} idInches - Pipe internal diameter in inches
 */
export const getPipeCapacity = (idInches) => {
  const id = Number(idInches);
  if (!id || id <= 0) return { bbl_ft: 0, m3_m: 0, l_m: 0 };
  const bbl_ft = (id ** 2) * CONSTANTS.CAP_FACTOR_BBL_FT;
  const m3_m = (id ** 2) * CONSTANTS.CAP_FACTOR_M3_M;
  return {
    bbl_ft,
    m3_m,
    l_m: m3_m * 1000
  };
};

/**
 * Calculates annular capacity between section ID and drillpipe OD in m3/m and bbl/ft.
 * @param {number} idSectionInches - Outer casing or hole diameter in inches
 * @param {number} odPipeInches - Drillpipe outer diameter in inches
 */
export const getAnnularCapacity = (idSectionInches, odPipeInches) => {
  const idSec = Number(idSectionInches);
  const odDp = Number(odPipeInches);
  if (!idSec || !odDp || idSec <= odDp) {
    return { bbl_ft: 0, m3_m: 0, l_m: 0, isInvalid: odDp >= idSec };
  }
  const diffSq = (idSec ** 2) - (odDp ** 2);
  const bbl_ft = diffSq * CONSTANTS.CAP_FACTOR_BBL_FT;
  const m3_m = diffSq * CONSTANTS.CAP_FACTOR_M3_M;
  return {
    bbl_ft,
    m3_m,
    l_m: m3_m * 1000,
    isInvalid: false
  };
};

/**
 * Calculates complete wellbore volumetrics, annular distribution, and pump hydraulics.
 */
export const calculateWellboreVolumetrics = ({
  dpOd = 5.0,
  dpId = 4.276,
  totalDepth = 3200,
  sections = [],
  pitsVolumeM3 = 45,
  pumpFlowrateGpm = 650,
  pumpOutputBblStk = 0.119
}) => {
  const errors = [];
  const dpOdNum = Number(dpOd) || 0;
  const dpIdNum = Number(dpId) || 0;
  const tdNum = Number(totalDepth) || 0;
  const pitsVolM3 = Math.max(0, Number(pitsVolumeM3) || 0);
  const flowGpm = Math.max(0, Number(pumpFlowrateGpm) || 0);
  const pumpBblStk = Math.max(0, Number(pumpOutputBblStk) || 0);

  if (dpOdNum <= 0) errors.push('invalid_dp_od');
  if (dpIdNum <= 0) errors.push('invalid_dp_id');
  if (dpIdNum >= dpOdNum) errors.push('dp_id_ge_od');
  if (tdNum <= 0) errors.push('invalid_td');

  // Drillstring Interior Volume
  const dpCap = getPipeCapacity(dpIdNum);
  const volInteriorM3 = tdNum * dpCap.m3_m;
  const volInteriorBbl = volInteriorM3 * CONSTANTS.M3_TO_BBL;

  // Process Annular Sections
  let processedSections = [];
  let volAnnularTotalM3 = 0;

  sections.forEach((sec, index) => {
    const fromDepth = Math.max(0, Number(sec.from) || 0);
    const toDepth = Math.min(tdNum, Math.max(0, Number(sec.to) || 0));
    const diamInches = Number(sec.diameter) || 0;
    const length = Math.max(0, toDepth - fromDepth);

    let secError = null;
    if (diamInches <= dpOdNum) {
      secError = 'od_ge_id';
      errors.push(`section_${index}_od_ge_id`);
    } else if (fromDepth >= toDepth) {
      secError = 'inverted_depth';
      errors.push(`section_${index}_inverted_depth`);
    }

    const annCap = diamInches > dpOdNum ? getAnnularCapacity(diamInches, dpOdNum) : { bbl_ft: 0, m3_m: 0 };
    const secVolM3 = length * annCap.m3_m;
    const secVolBbl = secVolM3 * CONSTANTS.M3_TO_BBL;

    volAnnularTotalM3 += secVolM3;

    processedSections.push({
      ...sec,
      index,
      from: fromDepth,
      to: toDepth,
      length,
      diameter: diamInches,
      capacityM3_m: annCap.m3_m,
      capacityBbl_ft: annCap.bbl_ft,
      volumeM3: secVolM3,
      volumeBbl: secVolBbl,
      error: secError
    });
  });

  const volAnnularTotalBbl = volAnnularTotalM3 * CONSTANTS.M3_TO_BBL;
  const volWellTotalM3 = volInteriorM3 + volAnnularTotalM3;
  const volWellTotalBbl = volWellTotalM3 * CONSTANTS.M3_TO_BBL;
  const volActiveTotalM3 = volWellTotalM3 + pitsVolM3;
  const volActiveTotalBbl = volActiveTotalM3 * CONSTANTS.M3_TO_BBL;

  // Calculate percentages
  const pctInterior = volWellTotalM3 > 0 ? (volInteriorM3 / volWellTotalM3) * 100 : 0;
  const pctAnnular = volWellTotalM3 > 0 ? (volAnnularTotalM3 / volWellTotalM3) * 100 : 0;

  processedSections = processedSections.map(sec => ({
    ...sec,
    pctOfAnnular: volAnnularTotalM3 > 0 ? (sec.volumeM3 / volAnnularTotalM3) * 100 : 0,
    pctOfWell: volWellTotalM3 > 0 ? (sec.volumeM3 / volWellTotalM3) * 100 : 0
  }));

  // Pump Hydraulics & Times
  const strokesInterior = pumpBblStk > 0 ? Math.round(volInteriorBbl / pumpBblStk) : null;
  const timeInteriorMin = flowGpm > 0 ? (volInteriorM3 * CONSTANTS.M3_TO_GAL) / flowGpm : null;

  const strokesAnnular = pumpBblStk > 0 ? Math.round(volAnnularTotalBbl / pumpBblStk) : null;
  const timeAnnularMin = flowGpm > 0 ? (volAnnularTotalM3 * CONSTANTS.M3_TO_GAL) / flowGpm : null;

  const strokesWellTotal = pumpBblStk > 0 ? Math.round(volWellTotalBbl / pumpBblStk) : null;
  const timeWellTotalMin = flowGpm > 0 ? (volWellTotalM3 * CONSTANTS.M3_TO_GAL) / flowGpm : null;

  const strokesTotalCircuit = pumpBblStk > 0 ? Math.round(volActiveTotalBbl / pumpBblStk) : null;
  const timeTotalCircuitMin = flowGpm > 0 ? (volActiveTotalM3 * CONSTANTS.M3_TO_GAL) / flowGpm : null;

  const strokesPits = pumpBblStk > 0 ? Math.round((pitsVolM3 * CONSTANTS.M3_TO_BBL) / pumpBblStk) : null;
  const timePitsMin = flowGpm > 0 ? (pitsVolM3 * CONSTANTS.M3_TO_GAL) / flowGpm : null;

  return {
    errors,
    isValid: errors.length === 0,
    interior: {
      volumeM3: volInteriorM3,
      volumeBbl: volInteriorBbl,
      percentage: pctInterior,
      capacityM3_m: dpCap.m3_m,
      capacityBbl_ft: dpCap.bbl_ft,
      strokes: strokesInterior,
      timeMin: timeInteriorMin
    },
    annular: {
      volumeM3: volAnnularTotalM3,
      volumeBbl: volAnnularTotalBbl,
      percentage: pctAnnular,
      sections: processedSections,
      strokes: strokesAnnular,
      timeMin: timeAnnularMin // Bottoms Up
    },
    wellTotal: {
      volumeM3: volWellTotalM3,
      volumeBbl: volWellTotalBbl,
      strokes: strokesWellTotal,
      timeMin: timeWellTotalMin
    },
    pitsOnly: {
      volumeM3: pitsVolM3,
      volumeBbl: pitsVolM3 * CONSTANTS.M3_TO_BBL,
      strokes: strokesPits,
      timeMin: timePitsMin
    },
    activeTotal: {
      volumeM3: volActiveTotalM3,
      volumeBbl: volActiveTotalBbl,
      pitsVolumeM3: pitsVolM3,
      pitsVolumeBbl: pitsVolM3 * CONSTANTS.M3_TO_BBL,
      strokes: strokesTotalCircuit,
      timeMin: timeTotalCircuitMin
    }
  };
};

/**
 * Calculates steel displacement for drillpipe (dry vs wet).
 * @param {number} od - Drillpipe outer diameter (in)
 * @param {number} id - Drillpipe inner diameter (in)
 * @param {string} mode - 'dry' (metal displacement only) or 'wet' (closed end displacement)
 */
export const calculateTripDisplacement = (od, id, mode = 'dry') => {
  const odNum = Number(od) || 0;
  const idNum = Number(id) || 0;

  if (odNum <= 0) return { l_m: 0, bbl_ft: 0, gal_m: 0 };

  let dispBblFt = 0;
  if (mode === 'dry') {
    const idSafe = Math.min(idNum, odNum);
    dispBblFt = Math.max(0, (odNum ** 2) - (idSafe ** 2)) * CONSTANTS.CAP_FACTOR_BBL_FT;
  } else {
    // Wet pipe: entire OD volume displaced
    dispBblFt = (odNum ** 2) * CONSTANTS.CAP_FACTOR_BBL_FT;
  }

  const dispM3M = dispBblFt * (CONSTANTS.BBL_TO_M3 / CONSTANTS.FT_TO_M);
  const dispLM = dispM3M * 1000;
  const dispGalM = dispM3M * CONSTANTS.M3_TO_GAL;

  return {
    bbl_ft: dispBblFt,
    m3_m: dispM3M,
    l_m: dispLM,
    gal_m: dispGalM
  };
};

/**
 * Evaluates trip sheet rows and accumulates differences and status flags.
 */
export const evaluateTripSheet = (rows = [], tankCalibLcm = 16.6) => {
  let accumDiffL = 0;
  const calib = Math.max(0.1, Number(tankCalibLcm) || 16.6);

  const evaluatedRows = rows.map((row, idx) => {
    const standNum = row.standNumber || idx + 1;
    const lengthPulled = Number(row.lengthPulled) || 0;
    const theoVolL = Number(row.theoreticalVolL) || 0;
    
    // Tank level measured in cm or direct volume in L
    const tankLevelCm = row.tankLevelCm !== undefined ? Number(row.tankLevelCm) : null;
    let realVolL = 0;
    
    if (row.realVolL !== undefined && row.realVolL !== '') {
      realVolL = Number(row.realVolL) || 0;
    } else if (tankLevelCm !== null && row.prevTankLevelCm !== undefined) {
      // Calculate from difference in cm
      const deltaCm = Math.max(0, Number(row.prevTankLevelCm) - tankLevelCm);
      realVolL = Math.round(deltaCm * calib);
    } else {
      realVolL = theoVolL; // Default fallback
    }

    const diffL = realVolL - theoVolL;
    accumDiffL += diffL;

    let status = 'normal';
    if (accumDiffL < -150) {
      status = 'kick_warning'; // Tank delivered LESS fluid than expected: well is pushing fluid
    } else if (accumDiffL > 150) {
      status = 'loss_warning'; // Tank delivered MORE fluid than expected: well is taking fluid
    }

    return {
      ...row,
      standNumber: standNum,
      lengthPulled,
      theoreticalVolL: Math.round(theoVolL),
      realVolL: Math.round(realVolL),
      diffL: Math.round(diffL),
      accumDiffL: Math.round(accumDiffL),
      status
    };
  });

  const overallStatus = accumDiffL < -150 ? 'kick_warning' : accumDiffL > 150 ? 'loss_warning' : 'normal';

  return {
    rows: evaluatedRows,
    accumDiffL: Math.round(accumDiffL),
    overallStatus
  };
};

/**
 * Calculates Solids Control mechanical efficiency and useful mud wasted.
 */
export const calculateSolidsControl = ({
  bitDiameterIn = 8.5,
  ropMh = 25,
  dischargeFlowLmin = 18,
  dischargeDensityGcm3 = 2.15,
  retortSolidsPct = 48,
  equipmentType = 'centrifuge'
}) => {
  const bitDiam = Math.max(0, Number(bitDiameterIn) || 0);
  const rop = Math.max(0, Number(ropMh) || 0);
  const flowDesc = Math.max(0, Number(dischargeFlowLmin) || 0);
  const densDesc = Math.max(0, Number(dischargeDensityGcm3) || 0); // g/cm3 = kg/L
  const retortSolids = Math.min(100, Math.max(0, Number(retortSolidsPct) || 0));

  // 1. Rock generated by the bit (m3/h and kg/h)
  const bitDiamMeters = bitDiam * CONSTANTS.IN_TO_M;
  const volRockM3h = (Math.PI / 4) * (bitDiamMeters ** 2) * rop;
  const massRockGenKgh = volRockM3h * CONSTANTS.ROCK_DENSITY_KG_M3;

  // 2. Total mass discharged by equipment (kg/h)
  // Flow in L/min * 60 min/h = L/h. Since density is kg/L (g/cm3), Mass = Vol (L) * dens (kg/L)
  const massDischargeTotalKgh = flowDesc * 60 * densDesc;

  // 3. Dry solids eliminated (kg/h)
  const drySolidsElimKgh = massDischargeTotalKgh * (retortSolids / 100);

  // 4. Removal Efficiency (%)
  const removalEfficiencyPct = massRockGenKgh > 0 ? (drySolidsElimKgh / massRockGenKgh) * 100 : 0;

  // 5. Useful liquid / mud discarded attached to solids
  const liquidWastedLh = flowDesc * 60 * ((100 - retortSolids) / 100);
  const liquidWastedM3h = liquidWastedLh / 1000;
  const liquidWastedBblh = liquidWastedM3h * CONSTANTS.M3_TO_BBL;

  // Diagnostic grading
  let status = 'optimal';
  if (removalEfficiencyPct < 50) {
    status = 'critical';
  } else if (removalEfficiencyPct < 75) {
    status = 'attention';
  }

  return {
    rock: {
      volumeM3h: volRockM3h,
      massKgh: massRockGenKgh
    },
    discharge: {
      totalMassKgh: massDischargeTotalKgh,
      drySolidsKgh: drySolidsElimKgh,
      retortSolidsPct: retortSolids
    },
    efficiency: {
      pct: removalEfficiencyPct,
      status
    },
    liquidWasted: {
      lh: liquidWastedLh,
      m3h: liquidWastedM3h,
      bblh: liquidWastedBblh
    },
    equipmentType
  };
};
