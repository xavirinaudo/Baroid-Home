import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import { translations } from '../data/translations';
import WellboreVolumetrics from './WellboreVolumetrics';
import TripSheetMonitor from './TripSheetMonitor';
import SolidsControlAudit from './SolidsControlAudit';
import { recordUsageHit } from '../services/telemetryApi';

const FluidCalculator = ({ isEditing, lang, unitMode, setUnitMode, requestedSubTab, onConsumeRequestedSubTab, favCalculators = [], toggleFavCalculator }) => {
  const t = translations[lang] || translations['es'];
  const [copiedSummary, setCopiedSummary] = useState(false);

  const getTabLabel = (tabId) => {
    switch (tabId) {
      case 'volumetrics': return t.tabWellVol;
      case 'trip_sheet': return t.tabTripSheet;
      case 'solids_audit': return t.tabSolidsAudit;
      case 'conv': return t.tabConv;
      case 'barite': return t.tabBarite;
      case 'rheology': return t.tabRheology;
      case 'mixing': return t.tabMixing;
      case 'lgs_retort': return t.tabLgsRetort;
      case 'lgs': return t.tabLgs;
      case 'owr': return t.tabOwr;
      case 'eng': return t.tabEng;
      case 'slug': return t.tabSlug;
      case 'fit': return t.tabFit;
      case 'pfmf': return t.tabPfMf;
      case 'wps_adjust': return t.tabWpsAdjust;

      default: return '';
    }
  };

  const getTreatmentLabel = (treatId) => {
    switch (treatId) {
      case 'lime': return t.pfMfLime;
      case 'sodaAsh': return t.pfMfSodaAsh;
      case 'sodiumBicarb': return t.pfMfSodiumBicarb;
      default: return '';
    }
  };
  const [activeSubTab, setActiveSubTab] = useState(() => {
    try {
      return localStorage.getItem('baroid_fluid_calc_active_subtab_v2') || 'rheology';
    } catch (e) {
      return 'rheology';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('baroid_fluid_calc_active_subtab_v2', activeSubTab);
    } catch (e) {}
    if (activeSubTab) {
      recordUsageHit('calculator', activeSubTab, getTabLabel(activeSubTab) || activeSubTab);
    }
  }, [activeSubTab]);

  // Navegación directa desde el Buscador Universal
  useEffect(() => {
    if (requestedSubTab) {
      setActiveSubTab(requestedSubTab);
      if (onConsumeRequestedSubTab) onConsumeRequestedSubTab();
    }
  }, [requestedSubTab, onConsumeRequestedSubTab]);


  // Engineering State
  const [eng, setEng] = useState({ dens: '', depth: '', diam: '' });

  // Barite State
  const [barite, setBarite] = useState({ vol: '', d1: '', d2: '', sg: '4.2' });

  // Mixing State
  const [mix, setMix] = useState([
    { vol: '', dens: '' },
    { vol: '', dens: '' },
    { vol: '', dens: '' }
  ]);

  // Slug State
  const [slug, setSlug] = useState({ lengthSeca: '', idDP: '', densMud: '', densSlug: '', safetyPressure: '200', valveResist: '', mpdSBP: '', volToPrepare: '' });
  const [showAdvancedSlug, setShowAdvancedSlug] = useState(false);

  // OWR State
  const [owr, setOwr] = useState({ vOil: '', vWater: '', targetRatio: '80', volCondition: '' });

  // FIT State
  const [fit, setFit] = useState({ targetEMW: '', currentMW: '', shoeTVD: '' });

  // Pf/Mf State
  const [titration, setTitration] = useState({ pf: '', mf: '', ca: '', pom: '' });

  // LGS Dilution State
  const [lgs, setLgs] = useState(() => {
    try {
      const saved = localStorage.getItem('baroid_lgs_dilution_inputs_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return { v1: '', c1: '', c2: '', cf: '' };
  });

  useEffect(() => {
    try {
      localStorage.setItem('baroid_lgs_dilution_inputs_v1', JSON.stringify(lgs));
    } catch (e) {}
  }, [lgs]);

  // LGS Advanced Retort State (Persistente con últimos valores de Retorta y Titulación)
  const [lgsRetort, setLgsRetort] = useState(() => {
    try {
      const saved = localStorage.getItem('baroid_lgs_retort_inputs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            vWater: parsed.vWater !== undefined ? parsed.vWater : '30',
            vOil: parsed.vOil !== undefined ? parsed.vOil : '50',
            mudWeight: parsed.mudWeight !== undefined ? parsed.mudWeight : (unitMode === 'metric' ? '1200' : '10.0'),
            mlAgNo3: parsed.mlAgNo3 !== undefined ? parsed.mlAgNo3 : '12.0',
            normality: parsed.normality !== undefined ? parsed.normality : '0.282',
            mlSample: parsed.mlSample !== undefined ? parsed.mlSample : '2.0',
            mlEdta: parsed.mlEdta !== undefined ? parsed.mlEdta : '2.5',
            mlSampleCa: parsed.mlSampleCa !== undefined ? parsed.mlSampleCa : '2.0',
            sgLgs: parsed.sgLgs !== undefined ? parsed.sgLgs : '2.60',
            sgBarite: parsed.sgBarite !== undefined ? parsed.sgBarite : '4.20',
            sgOil: parsed.sgOil !== undefined ? parsed.sgOil : '0.84',
            hasBarite: parsed.hasBarite !== undefined ? parsed.hasBarite : true
          };
        }
      }
    } catch (e) {
      console.warn('Error reading saved lgsRetort state:', e);
    }
    return {
      vWater: '30',
      vOil: '50',
      mudWeight: unitMode === 'metric' ? '1200' : '10.0',
      mlAgNo3: '12.0',
      normality: '0.282',
      mlSample: '2.0',
      mlEdta: '2.5',
      mlSampleCa: '2.0',
      sgLgs: '2.60',
      sgBarite: '4.20',
      sgOil: '0.84',
      hasBarite: true
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem('baroid_lgs_retort_inputs_v1', JSON.stringify(lgsRetort));
    } catch (e) {}
  }, [lgsRetort]);

  // WPS Salinity Adjustment State (Persistente con últimos valores de Ajuste WPS)
  const [wpsAdj, setWpsAdj] = useState(() => {
    try {
      const saved = localStorage.getItem('baroid_wps_adj_inputs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            systemVol: parsed.systemVol !== undefined ? parsed.systemVol : '',
            currentWps: parsed.currentWps !== undefined ? parsed.currentWps : '',
            desiredWps: parsed.desiredWps !== undefined ? parsed.desiredWps : '',
            retortWater: parsed.retortWater !== undefined ? parsed.retortWater : '',
            retortOil: parsed.retortOil !== undefined ? parsed.retortOil : '',
            saltPurity: parsed.saltPurity !== undefined ? parsed.saltPurity : '97',
            sackWeightSalt: parsed.sackWeightSalt !== undefined ? parsed.sackWeightSalt : (unitMode === 'metric' ? '25' : '80'),
            sackWeightBarite: parsed.sackWeightBarite !== undefined ? parsed.sackWeightBarite : (unitMode === 'metric' ? '50' : '100'),
            targetOilRatio: parsed.targetOilRatio !== undefined ? parsed.targetOilRatio : '80',
            dieselDensity: parsed.dieselDensity !== undefined ? parsed.dieselDensity : (unitMode === 'metric' ? '0.84' : '7.0'),
            mudWeight: parsed.mudWeight !== undefined ? parsed.mudWeight : '',
            maintainOwr: parsed.maintainOwr !== undefined ? parsed.maintainOwr : true
          };
        }
      }
    } catch (e) {}
    return {
      systemVol: '',
      currentWps: '',
      desiredWps: '',
      retortWater: '',
      retortOil: '',
      saltPurity: '97',
      sackWeightSalt: unitMode === 'metric' ? '25' : '80',
      sackWeightBarite: unitMode === 'metric' ? '50' : '100',
      targetOilRatio: '80',
      dieselDensity: unitMode === 'metric' ? '0.84' : '7.0',
      mudWeight: '',
      maintainOwr: true
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem('baroid_wps_adj_inputs_v1', JSON.stringify(wpsAdj));
    } catch (e) {}
  }, [wpsAdj]);



  // Mixing Densification State
  const [mixTargetDens, setMixTargetDens] = useState('');
  const [mixBariteSg, setMixBariteSg] = useState('4.2');

  // Rheology State
  const [rheo, setRheo] = useState({ vp: '20', yp: '15', tau0: '6' });
  const [rheoSelectedRpm, setRheoSelectedRpm] = useState(600);
  const [rheoActiveX, setRheoActiveX] = useState('rate'); // 'rate' or 'rpm'
  const [rheoInputMode, setRheoInputMode] = useState('params'); // 'params' or 'readings'
  const [rheoReadings, setRheoReadings] = useState({
    theta600: '35',
    theta300: '20',
    theta200: '15',
    theta100: '10',
    theta6: '4',
    theta3: '3'
  });

  // Treatment Visibility State
  const [treatmentConfig, setTreatmentConfig] = useState(() => {
    const DEFAULT_TREATMENT = [
      { id: 'lime', label: 'Cal (Limpiar Carb.)', visible: true },
      { id: 'sodaAsh', label: 'Soda Ash (Rem. Ca++)', visible: true },
      { id: 'sodiumBicarb', label: 'Bicarb. (Rem. Ca++)', visible: true }
    ];
    const saved = localStorage.getItem('baroid_treatment_config');
    if (!saved) return DEFAULT_TREATMENT;
    try {
      const parsed = JSON.parse(saved).filter(t => t.id !== 'formulation');
      const merged = [...parsed];
      DEFAULT_TREATMENT.forEach(defTreat => {
        if (!merged.some(t => t.id === defTreat.id)) {
          merged.push(defTreat);
        }
      });
      return merged;
    } catch (e) {
      return DEFAULT_TREATMENT;
    }
  });

  const [tabsConfig, setTabsConfig] = useState(() => {
    const DEFAULT_TABS = [
      { id: 'volumetrics', label: 'Volúmenes de Pozo & Bomba', icon: 'cylinder', visible: true },
      { id: 'mixing', label: 'Mezcla (Balance Masa)', icon: 'blend', visible: true },
      { id: 'rheology', label: 'Perfil Reológico', icon: 'trending-up', visible: true },
      { id: 'barite', label: 'Ajuste de Densidad', icon: 'arrow-up-circle', visible: true },
      { id: 'lgs_retort', label: 'Cálculo LGS y WPS', icon: 'percent', visible: true },
      { id: 'wps_adjust', label: 'Ajuste de WPS', icon: 'zap', visible: true },
      { id: 'owr', label: 'Relación Aceite/Agua', icon: 'droplets', visible: true },
      { id: 'lgs', label: 'Dilución LGS', icon: 'sliders', visible: true },
      { id: 'slug', label: 'Píldoras (Slugs)', icon: 'flask-conical', visible: true },
      { id: 'trip_sheet', label: 'Planilla de Llenado (Trip Tank)', icon: 'clipboard-list', visible: true },
      { id: 'solids_audit', label: 'Control de Sólidos', icon: 'filter', visible: true },
      { id: 'fit', label: 'Integridad (FIT)', icon: 'shield-check', visible: true },
      { id: 'eng', label: 'Hidrostática & Capacidad', icon: 'droplet', visible: true },
      { id: 'pfmf', label: 'Pf/Mf & Tratamiento', icon: 'beaker', visible: true },
      { id: 'conv', label: 'Conversor de Unidades', icon: 'repeat', visible: true }
    ];
    const saved = localStorage.getItem('baroid_calc_tabs_v10');
    if (!saved) return DEFAULT_TABS;
    try {
      const parsed = JSON.parse(saved).filter(t => t.id !== 'formulation');
      const merged = [...parsed];
      DEFAULT_TABS.forEach(defTab => {
        if (!merged.some(t => t.id === defTab.id)) {
          merged.push(defTab);
        }
      });
      return merged;
    } catch (e) {
      return DEFAULT_TABS;
    }
  });

  useEffect(() => {
    localStorage.setItem('baroid_treatment_config', JSON.stringify(treatmentConfig));
  }, [treatmentConfig]);

  useEffect(() => {
    localStorage.setItem('baroid_calc_tabs_v10', JSON.stringify(tabsConfig));
  }, [tabsConfig]);

  // Special Hybrid Units for Mixing and Barite
  const [mixUnits, setMixUnits] = useState({
    vol: unitMode === 'metric' ? 'm3' : 'bbl',
    dens: unitMode === 'metric' ? 'gL' : 'ppg'
  });

  const [bariteUnits, setBariteUnits] = useState({
    vol: unitMode === 'metric' ? 'm3' : 'bbl',
    dens: unitMode === 'metric' ? 'gL' : 'ppg'
  });

  useEffect(() => {
    const volUnit = unitMode === 'metric' ? 'm3' : 'bbl';
    const densUnit = unitMode === 'metric' ? 'gL' : 'ppg';
    setMixUnits({ vol: volUnit, dens: densUnit });
    setBariteUnits({ vol: volUnit, dens: densUnit });
  }, [unitMode]);

  // Conversion State
  const [conv, setConv] = useState({
    density: { ppg: '10', sg: '1.198', gl: '1198.3', lbft3: '74.80' },
    volume: { bbl: '100', m3: '15.90', gal: '4200', L: '15898.7' },
    mass: { lb: '1000', kg: '453.59', tn: '0.454' },
    pressure: { psi: '1000', kgcm2: '70.31', bar: '68.95', kpa: '6894.76' },
    length: { ft: '3280.84', m: '1000', inch: '39370.08', mm: '1000000' },
    flow: { gpm: '100', bpm: '2.38', lmin: '378.54', m3h: '22.71' },
    rop: { mh: '10', fth: '32.81', ftmin: '0.55' },
    temp: { f: '212', c: '100' },
    yield: { lb100ft2: '15', pa: '7.18' }
  });

  const updateConv = (category, field, value) => {
    const num = parseFloat(value);
    
    if (isNaN(num)) {
      setConv(prev => {
        const nextCat = { ...prev[category] };
        Object.keys(nextCat).forEach(k => {
          nextCat[k] = k === field ? value : '';
        });
        return { ...prev, [category]: nextCat };
      });
      return;
    }

    setConv(prev => {
      const nextCat = { ...prev[category] };
      nextCat[field] = value;

      if (category === 'density') {
        let ppg = 0, sg = 0, gl = 0, lbft3 = 0;
        if (field === 'ppg') {
          ppg = num;
          sg = ppg / 8.345;
          gl = sg * 1000;
          lbft3 = ppg * 7.4805;
        } else if (field === 'sg') {
          sg = num;
          ppg = sg * 8.345;
          gl = sg * 1000;
          lbft3 = ppg * 7.4805;
        } else if (field === 'gl') {
          gl = num;
          sg = gl / 1000;
          ppg = sg * 8.345;
          lbft3 = ppg * 7.4805;
        } else if (field === 'lbft3') {
          lbft3 = num;
          ppg = lbft3 / 7.4805;
          sg = ppg / 8.345;
          gl = sg * 1000;
        }
        if (field !== 'ppg') nextCat.ppg = ppg.toFixed(3);
        if (field !== 'sg') nextCat.sg = sg.toFixed(3);
        if (field !== 'gl') nextCat.gl = gl.toFixed(1);
        if (field !== 'lbft3') nextCat.lbft3 = lbft3.toFixed(2);
      }
      
      else if (category === 'volume') {
        let bbl = 0, m3 = 0, gal = 0, L = 0;
        if (field === 'bbl') {
          bbl = num;
          m3 = bbl * 0.1589873;
          gal = bbl * 42;
          L = bbl * 158.9873;
        } else if (field === 'm3') {
          m3 = num;
          bbl = m3 / 0.1589873;
          gal = bbl * 42;
          L = m3 * 1000;
        } else if (field === 'gal') {
          gal = num;
          bbl = gal / 42;
          m3 = bbl * 0.1589873;
          L = gal * 3.78541178;
        } else if (field === 'L') {
          L = num;
          m3 = L / 1000;
          bbl = m3 / 0.1589873;
          gal = bbl * 42;
        }
        if (field !== 'bbl') nextCat.bbl = bbl.toFixed(2);
        if (field !== 'm3') nextCat.m3 = m3.toFixed(2);
        if (field !== 'gal') nextCat.gal = gal.toFixed(1);
        if (field !== 'L') nextCat.L = L.toFixed(1);
      }

      else if (category === 'mass') {
        let lb = 0, kg = 0, tn = 0;
        if (field === 'lb') {
          lb = num;
          kg = lb * 0.45359237;
          tn = kg / 1000;
        } else if (field === 'kg') {
          kg = num;
          lb = kg / 0.45359237;
          tn = kg / 1000;
        } else if (field === 'tn') {
          tn = num;
          kg = tn * 1000;
          lb = kg / 0.45359237;
        }
        if (field !== 'lb') nextCat.lb = lb.toFixed(2);
        if (field !== 'kg') nextCat.kg = kg.toFixed(2);
        if (field !== 'tn') nextCat.tn = tn.toFixed(3);
      }

      else if (category === 'pressure') {
        let psi = 0, kgcm2 = 0, bar = 0, kpa = 0;
        if (field === 'psi') {
          psi = num;
          kgcm2 = psi * 0.070307;
          bar = psi * 0.0689476;
          kpa = psi * 6.89476;
        } else if (field === 'kgcm2') {
          kgcm2 = num;
          psi = kgcm2 / 0.070307;
          bar = psi * 0.0689476;
          kpa = psi * 6.89476;
        } else if (field === 'bar') {
          bar = num;
          psi = bar / 0.0689476;
          kgcm2 = psi * 0.070307;
          kpa = bar * 100;
        } else if (field === 'kpa') {
          kpa = num;
          psi = kpa / 6.89476;
          kgcm2 = psi * 0.070307;
          bar = kpa / 100;
        }
        if (field !== 'psi') nextCat.psi = psi.toFixed(1);
        if (field !== 'kgcm2') nextCat.kgcm2 = kgcm2.toFixed(2);
        if (field !== 'bar') nextCat.bar = bar.toFixed(2);
        if (field !== 'kpa') nextCat.kpa = kpa.toFixed(2);
      }

      else if (category === 'length') {
        let ft = 0, m = 0, inch = 0, mm = 0;
        if (field === 'ft') {
          ft = num;
          m = ft * 0.3048;
          inch = ft * 12;
          mm = inch * 25.4;
        } else if (field === 'm') {
          m = num;
          ft = m / 0.3048;
          inch = ft * 12;
          mm = m * 1000;
        } else if (field === 'inch') {
          inch = num;
          ft = inch / 12;
          m = ft * 0.3048;
          mm = inch * 25.4;
        } else if (field === 'mm') {
          mm = num;
          inch = mm / 25.4;
          ft = inch / 12;
          m = ft * 0.3048;
        }
        if (field !== 'ft') nextCat.ft = ft.toFixed(2);
        if (field !== 'm') nextCat.m = m.toFixed(2);
        if (field !== 'inch') nextCat.inch = inch.toFixed(2);
        if (field !== 'mm') nextCat.mm = mm.toFixed(1);
      }

      else if (category === 'flow') {
        let gpm = 0, bpm = 0, lmin = 0, m3h = 0;
        if (field === 'gpm') {
          gpm = num;
          bpm = gpm / 42;
          lmin = gpm * 3.78541178;
          m3h = gpm * 0.2271247;
        } else if (field === 'bpm') {
          bpm = num;
          gpm = bpm * 42;
          lmin = gpm * 3.78541178;
          m3h = gpm * 0.2271247;
        } else if (field === 'lmin') {
          lmin = num;
          gpm = lmin / 3.78541178;
          bpm = gpm / 42;
          m3h = lmin * 0.06;
        } else if (field === 'm3h') {
          m3h = num;
          gpm = m3h / 0.2271247;
          bpm = gpm / 42;
          lmin = m3h / 0.06;
        }
        if (field !== 'gpm') nextCat.gpm = gpm.toFixed(2);
        if (field !== 'bpm') nextCat.bpm = bpm.toFixed(3);
        if (field !== 'lmin') nextCat.lmin = lmin.toFixed(2);
        if (field !== 'm3h') nextCat.m3h = m3h.toFixed(2);
      }

      else if (category === 'rop') {
        let mh = 0, fth = 0, ftmin = 0;
        if (field === 'mh') {
          mh = num;
          fth = mh * 3.28084;
          ftmin = fth / 60;
        } else if (field === 'fth') {
          fth = num;
          mh = fth / 3.28084;
          ftmin = fth / 60;
        } else if (field === 'ftmin') {
          ftmin = num;
          fth = ftmin * 60;
          mh = fth / 3.28084;
        }
        if (field !== 'mh') nextCat.mh = mh.toFixed(2);
        if (field !== 'fth') nextCat.fth = fth.toFixed(2);
        if (field !== 'ftmin') nextCat.ftmin = ftmin.toFixed(3);
      }

      else if (category === 'temp') {
        let f = 0, c = 0;
        if (field === 'f') {
          f = num;
          c = (f - 32) * 5 / 9;
        } else if (field === 'c') {
          c = num;
          f = c * 9 / 5 + 32;
        }
        if (field !== 'f') nextCat.f = f.toFixed(1);
        if (field !== 'c') nextCat.c = c.toFixed(1);
      }

      else if (category === 'yield') {
        let lb100ft2 = 0, pa = 0;
        if (field === 'lb100ft2') {
          lb100ft2 = num;
          pa = lb100ft2 * 0.4788026;
        } else if (field === 'pa') {
          pa = num;
          lb100ft2 = pa / 0.4788026;
        }
        if (field !== 'lb100ft2') nextCat.lb100ft2 = lb100ft2.toFixed(2);
        if (field !== 'pa') nextCat.pa = pa.toFixed(2);
      }

      return { ...prev, [category]: nextCat };
    });
  };

  // Helpers
  const ppgToGL = (val) => val * 119.826;
  const glToPPG = (val) => val / 119.826;
  const mToFt = (val) => val * 3.28084;
  const ftToM = (val) => val / 3.28084;
  const bblToM3 = (val) => val * 0.158987;
  const m3ToBbl = (val) => val / 0.158987;
  const psiToKgCm2 = (val) => val * 0.070307;

  const getHydrostatic = () => {
    if (!eng.dens || !eng.depth) return 0;
    const densVal = parseFloat(eng.dens);
    const depthVal = parseFloat(eng.depth);
    if (isNaN(densVal) || isNaN(depthVal)) return 0;
    const dppg = unitMode === 'field' ? densVal : glToPPG(densVal);
    const dft = unitMode === 'field' ? depthVal : mToFt(depthVal);
    return (0.052 * dppg * dft).toFixed(2);
  };

  const getBariteTons = () => {
    const { vol, d1, d2 } = barite;
    if (!vol || !d1 || !d2) return 0;

    let v_m3 = bariteUnits.vol === 'm3' ? parseFloat(vol) : bblToM3(parseFloat(vol));
    let sg1 = bariteUnits.dens === 'gL' ? parseFloat(d1) / 1000 : parseFloat(d1) / 8.33;
    let sg2 = bariteUnits.dens === 'gL' ? parseFloat(d2) / 1000 : parseFloat(d2) / 8.33;

    if (isNaN(v_m3) || isNaN(sg1) || isNaN(sg2)) return 0;
    if (sg2 <= sg1) return 0;
    const sgB = parseFloat(barite.sg) || 4.2;
    if (isNaN(sgB) || sg2 >= sgB) return 0;

    const tons = v_m3 * (sg2 - sg1) / (sgB - sg2) * sgB;
    return tons.toFixed(2);
  };

  const getSlugResult = () => {
    const { lengthSeca, idDP, densMud, densSlug, safetyPressure, valveResist, mpdSBP, volToPrepare } = slug;

    let c = 0;
    let c_val = 0;
    let cField_local = 0;
    if (idDP && !isNaN(parseFloat(idDP))) {
      const id = parseFloat(idDP);
      cField_local = (id ** 2) / 1029.4;
      const cMetric = cField_local * 0.52161;
      c_val = unitMode === 'field' ? cField_local : cMetric;
      c = c_val.toFixed(5);
    }

    if (!lengthSeca || !idDP || !densMud || !densSlug) {
      return { volReq: 0, volFinal: 0, tons: 0, volInitial: 0, currentCap: c };
    }

    const dm = parseFloat(densMud);
    const ds = parseFloat(densSlug);
    const l = parseFloat(lengthSeca);

    const pressFactor = unitMode === 'field' ? 1 : 14.2233;
    const pSafe = (parseFloat(safetyPressure) || 0) * pressFactor;
    const pValve = (parseFloat(valveResist) || 0) * pressFactor;
    const pMPD = (parseFloat(mpdSBP) || 0) * pressFactor;
    const totalExtraPressure = (isNaN(pSafe) ? 0 : pSafe) + (isNaN(pValve) ? 0 : pValve) + (isNaN(pMPD) ? 0 : pMPD);

    if (isNaN(dm) || isNaN(ds) || isNaN(l) || ds <= dm) {
      return { volReq: 0, volFinal: 0, tons: 0, volInitial: 0, currentCap: c };
    }

    const dm_ppg = unitMode === 'field' ? dm : glToPPG(dm);
    const ds_ppg = unitMode === 'field' ? ds : glToPPG(ds);
    const l_ft = unitMode === 'field' ? l : mToFt(l);

    const denominator = 0.052 * (ds_ppg - dm_ppg);
    if (denominator <= 0) return { volReq: 0, volFinal: 0, tons: 0, volInitial: 0, currentCap: c };

    const hSlug_ft = (l_ft * dm_ppg * 0.052 + totalExtraPressure) / denominator;
    const vSlugReq_bbl = hSlug_ft * cField_local;

    const vSlugReq = unitMode === 'field' ? vSlugReq_bbl : bblToM3(vSlugReq_bbl);
    const vFinal = parseFloat(volToPrepare) || vSlugReq;

    const sg_slug = ds_ppg / 8.33;
    const sg_mud = dm_ppg / 8.33;
    const sg_barite = 4.2;

    const denInitial = sg_barite - sg_mud;
    const volInitial = denInitial <= 0 ? 0 : vFinal * (sg_barite - sg_slug) / denInitial;

    const denLbs = 35.0 - ds_ppg;
    const lbsPerBbl = denLbs <= 0 ? 0 : (1470 * (ds_ppg - dm_ppg)) / denLbs;
    const vol_bbl_initial = unitMode === 'field' ? volInitial : m3ToBbl(volInitial);
    const totalLbs = lbsPerBbl * vol_bbl_initial;
    const totalTons = totalLbs / 2204.62;

    return {
      volReq: isNaN(vSlugReq) ? 0 : vSlugReq.toFixed(2),
      volFinal: isNaN(vFinal) ? 0 : vFinal.toFixed(2),
      tons: isNaN(totalTons) ? 0 : totalTons.toFixed(2),
      volInitial: isNaN(volInitial) ? 0 : volInitial.toFixed(2),
      currentCap: c
    };
  };

  const getOWRResult = () => {
    const { vOil, vWater, targetRatio, volCondition } = owr;
    if (!vOil && !vWater) return { current: '0/0', addOil: 0, addWater: 0, solids: '-', finalVol: 0 };

    const vo = parseFloat(vOil) || 0;
    const vw = parseFloat(vWater) || 0;
    const volCond = parseFloat(volCondition) || 1; // Default to 1 to show unit factor if not specified

    const solids = (100 - vo - vw).toFixed(1);
    const total = vo + vw;
    if (total === 0) return { current: '0/0', addOil: 0, addWater: 0, solids: '100', finalVol: 0 };

    const currentRatioOil = (vo / total) * 100;
    const currentRatioWater = (vw / total) * 100;

    const target = parseFloat(targetRatio) || 80;
    const targetPerm = 100 - target;

    const rw = vw / total;
    const ro = vo / total;
    const pw = targetPerm / 100;
    const po = target / 100;

    const addOilFactor = pw <= 0 ? 0 : Math.max(0, (rw / pw) - rw - ro);
    const addWaterFactor = po <= 0 ? 0 : Math.max(0, (ro / po) - rw - ro);

    const actualAddOil = addOilFactor * volCond;
    const actualAddWater = addWaterFactor * volCond;
    const finalVol = volCondition ? (volCond + actualAddOil + actualAddWater) : 0;

    return {
      current: `${currentRatioOil.toFixed(1)}/${currentRatioWater.toFixed(1)}`,
      addOil: actualAddOil.toFixed(2),
      addWater: actualAddWater.toFixed(2),
      oilPct: currentRatioOil,
      waterPct: currentRatioWater,
      solids: solids,
      finalVol: finalVol.toFixed(2),
      invalid: false
    };
  };

  const getPfMfResult = () => {
    const pf = parseFloat(titration.pf) || 0;
    const mf = parseFloat(titration.mf) || 0;
    const ca = parseFloat(titration.ca) || 0;

    if (isNaN(pf) || isNaN(mf) || isNaN(ca) || pf < 0 || mf < 0 || ca < 0 || pf > mf) {
      return {
        oh: '-',
        co3: '-',
        hco3: '-',
        lime: '-',
        sodaAsh: '-',
        sodiumBicarb: '-',
        invalid: true
      };
    }

    let oh = 0, co3 = 0, hco3 = 0;

    if (pf === 0) {
      hco3 = 1220 * mf;
    } else if (2 * pf < mf) {
      co3 = 1200 * pf;
      hco3 = 1220 * (mf - 2 * pf);
    } else if (2 * pf === mf) {
      co3 = 1200 * pf;
    } else if (2 * pf > mf && pf < mf) {
      oh = 340 * (2 * pf - mf);
      co3 = 1200 * (mf - pf);
    } else if (pf === mf) {
      oh = 340 * mf;
    }

    const factor = unitMode === 'field' ? 1 : 2.853;

    return {
      oh: oh.toFixed(0),
      co3: co3.toFixed(0),
      hco3: hco3.toFixed(0),
      lime: (0.00043 * (co3 + hco3) * factor).toFixed(3),
      sodaAsh: (0.000925 * ca * factor).toFixed(3),
      sodiumBicarb: (0.000734 * ca * factor).toFixed(3),
      invalid: false
    };
  };

  const getFITResult = () => {
    const { targetEMW: temw, currentMW: cmw, shoeTVD: tvd } = fit;
    if (!temw || !cmw || !tvd) return { surface: 0, total: 0, hydrostatic: 0, surfacePSI: 0 };

    const target = parseFloat(temw);
    const current = parseFloat(cmw);
    const depth = parseFloat(tvd);

    if (isNaN(target) || isNaN(current) || isNaN(depth) || target <= current) {
      return { surface: 0, total: 0, hydrostatic: 0, surfacePSI: 0 };
    }

    let surface = 0;
    let hydro = 0;
    let surfacePSI = 0;

    if (unitMode === 'field') {
      surface = (target - current) * 0.052 * depth;
      hydro = current * 0.052 * depth;
      surfacePSI = surface;
    } else {
      surface = (target - current) * depth * 0.0001;
      hydro = current * depth * 0.0001;
      surfacePSI = surface / 0.070307;
    }

    return {
      surface: surface.toFixed(1),
      hydrostatic: hydro.toFixed(1),
      total: (surface + hydro).toFixed(1),
      surfacePSI: surfacePSI.toFixed(1)
    };
  };

  const getMixingResult = () => {
    let totalVol = 0;
    let totalMass = 0;
    mix.forEach(f => {
      if (f.vol && f.dens) {
        const v = parseFloat(f.vol);
        const d = parseFloat(f.dens);
        if (!isNaN(v) && !isNaN(d) && v >= 0 && d >= 0) {
          totalVol += v;
          totalMass += v * d;
        }
      }
    });
    if (totalVol === 0) return { dens: 0, vol: 0 };
    return { dens: (totalMass / totalVol).toFixed(2), vol: totalVol.toFixed(2) };
  };

  const getMixDensificationTons = () => {
    const mixRes = getMixingResult();
    const vol = parseFloat(mixRes.vol) || 0;
    const d1 = parseFloat(mixRes.dens) || 0;
    const d2 = parseFloat(mixTargetDens) || 0;
    const sgB = parseFloat(mixBariteSg) || 4.2;

    if (vol <= 0 || d1 <= 0 || d2 <= 0 || isNaN(vol) || isNaN(d1) || isNaN(d2) || isNaN(sgB)) return 0;
    if (d2 <= d1) return 0;

    let v_m3 = mixUnits.vol === 'm3' ? vol : bblToM3(vol);
    let sg1 = mixUnits.dens === 'gL' ? d1 / 1000 : d1 / 8.33;
    let sg2 = mixUnits.dens === 'gL' ? d2 / 1000 : d2 / 8.33;

    if (sg2 <= sg1 || sg2 >= sgB) return 0;

    const tons = v_m3 * (sg2 - sg1) / (sgB - sg2) * sgB;
    return tons.toFixed(2);
  };

  const getMixDensificationVolFinal = () => {
    const mixRes = getMixingResult();
    const vol = parseFloat(mixRes.vol) || 0;
    const tons = parseFloat(getMixDensificationTons()) || 0;
    if (tons <= 0) return vol.toFixed(2);
    const sgB = parseFloat(mixBariteSg) || 4.2;
    const addedVol = (tons / sgB) * (mixUnits.vol === 'bbl' ? 6.2898 : 1);
    return (vol + addedVol).toFixed(2);
  };  const getLgsRetortResult = () => {
    const { vWater, vOil, mudWeight, mlAgNo3, normality, mlSample, mlEdta, mlSampleCa, sgLgs, sgBarite, sgOil, hasBarite } = lgsRetort;

    const phi_W = parseFloat(vWater);
    const phi_NAF = parseFloat(vOil);
    const mw = parseFloat(mudWeight);
    const ml = parseFloat(mlAgNo3);
    const norm = parseFloat(normality);
    const mls = parseFloat(mlSample);
    const mledta = parseFloat(mlEdta);
    const mlsca = parseFloat(mlSampleCa);
    
    // Constantes por defecto estándar Baroid
    const rho_NAF = parseFloat(sgOil) || 0.84;
    const rho_WM = parseFloat(sgBarite) || 4.20;
    const rho_LG = parseFloat(sgLgs) || 2.60;

    if (
      isNaN(phi_W) || isNaN(phi_NAF) || isNaN(mw) || 
      isNaN(ml) || isNaN(norm) || isNaN(mls) || mls <= 0 || 
      isNaN(mledta) || isNaN(mlsca) || mlsca <= 0 ||
      isNaN(rho_NAF) || isNaN(rho_WM) || isNaN(rho_LG)
    ) {
      return { invalid: true, msg: lang === 'es' ? 'Ingrese valores numéricos válidos (Volumen de muestra debe ser mayor a 0).' : 'Enter valid numerical values (Sample volume must be greater than 0).' };
    }

    if (phi_W < 0 || phi_NAF < 0 || mw < 0 || ml < 0 || norm < 0 || mledta < 0 || mlsca < 0 || rho_NAF < 0 || rho_WM < 0 || rho_LG < 0) {
      return { invalid: true, msg: lang === 'es' ? 'Los valores no pueden ser negativos.' : 'Values cannot be negative.' };
    }

    if (phi_W + phi_NAF > 100) {
      return { invalid: true, msg: lang === 'es' ? 'La suma de Agua% y Aceite% no puede superar el 100%.' : 'The sum of Water% and Oil% cannot exceed 100%.' };
    }

    if (phi_W <= 0) {
      return { invalid: true, msg: lang === 'es' ? 'El porcentaje de agua (Vw) debe ser mayor a 0 para calcular la salinidad.' : 'Water percentage (Vw) must be greater than 0 to calculate salinity.' };
    }

    // FASE A: Especiación Estequiométrica de Sales
    let factor = norm * 35450;
    if (Math.abs(norm - 0.282) < 0.005) factor = 10000;
    else if (Math.abs(norm - 0.0282) < 0.0005) factor = 1000;

    // c_Cl_df: Cloruros en lodo entero (mg/L)
    const c_Cl_df = (ml * factor) / mls;
    
    // c_Ca_df: Calcio en lodo entero (mg/L) mediante titulación con EDTA 0.1 M
    const c_Ca_df = (mledta * 4000.0) / mlsca;

    const c_Cl_theoretical = 1.769 * c_Ca_df;
    let c_NaCl_df = 0.0;
    let c_CaCl2_df = 0.0;

    if (c_Cl_df <= c_Cl_theoretical) {
      c_NaCl_df = 0.0;
      c_CaCl2_df = 1.565 * c_Cl_df;
    } else {
      const c_Cl_NaCl = c_Cl_df - c_Cl_theoretical;
      c_CaCl2_df = 2.769 * c_Ca_df;
      c_NaCl_df = 1.648 * c_Cl_NaCl;
    }

    // FASE B: Fracción en Peso en la Fase Acuosa (Redondeo a 2 Decimales)
    const water_mass_factor = 10000.0 * phi_W;
    const denom = c_CaCl2_df + c_NaCl_df + water_mass_factor;
    
    const w_CaCl2 = Math.round((c_CaCl2_df / denom) * 100 * 100) / 100;
    const w_NaCl = Math.round((c_NaCl_df / denom) * 100 * 100) / 100;
    const w_total = w_CaCl2 + w_NaCl;

    // FASE C: Salinidad (WPS) y Densidad de Salmuera (Redondeo a 5 Decimales)
    const WPS = w_total * 10000.0;
    const rho_B_raw = 0.99707 + (0.006504 * w_NaCl) + (0.007923 * w_CaCl2) + 
                      (0.00008334 * w_NaCl * w_CaCl2) + (0.00004395 * Math.pow(w_NaCl, 2)) + 
                      (0.00004964 * Math.pow(w_CaCl2, 2));
    const rho_B = Math.round(rho_B_raw * 100000) / 100000;

    // FASE D: Corrección Volumétrica (Redondeo a 2 Decimales)
    const phi_B_raw = ((phi_W * 100.0) / (100.0 - w_total)) * (1.0 / rho_B);
    const phi_B = Math.round(phi_B_raw * 100) / 100;
    
    const phi_DS_raw = 100.0 - (phi_NAF + phi_B);
    const phi_DS = Math.round(phi_DS_raw * 100) / 100;

    // FASE E: Gravedad Específica de Sólidos (ASG) (Redondeo a 3 Decimales)
    const rho_df_ppg = unitMode === 'field' ? mw : glToPPG(mw);
    const rho_SS_raw = ((rho_df_ppg * 11.98) - (rho_NAF * phi_NAF) - (rho_B * phi_B)) / phi_DS;
    const ASG = Math.round(rho_SS_raw * 1000) / 1000;

    // FASE F: Desglose de Sólidos HGS/LGS (Redondeo a 2 Decimales)
    let phi_WM = 0.0;
    let phi_LG = 0.0;

    if (hasBarite) {
      if (ASG < rho_LG) {
        phi_WM = 0.0;
        phi_LG = phi_DS;
      } else if (ASG > rho_WM) {
        phi_WM = phi_DS;
        phi_LG = 0.0;
      } else {
        const phi_WM_raw = phi_DS * ((ASG - rho_LG) / (rho_WM - rho_LG));
        phi_WM = Math.round(phi_WM_raw * 100) / 100;
        phi_LG = Math.round((phi_DS - phi_WM) * 100) / 100;
      }
    } else {
      phi_WM = 0.0;
      phi_LG = phi_DS;
    }

    // FASE G: Conversión a Concentraciones ppb (Redondeo a 2 Decimales)
    const HGS_ppb = Math.round((phi_WM * rho_WM * 3.505) * 100) / 100;
    const LGS_ppb = Math.round((phi_LG * rho_LG * 3.505) * 100) / 100;

    const lgs_mass = unitMode === 'field' ? LGS_ppb : Math.round((LGS_ppb * 2.853) * 100) / 100;
    const barite_mass = unitMode === 'field' ? HGS_ppb : Math.round((HGS_ppb * 2.853) * 100) / 100;

    // Relación Aceite/Agua (OWR)
    const totalLiquid = phi_NAF + phi_W;
    const owr_oil = totalLiquid > 0 ? (phi_NAF / totalLiquid) * 100 : 0;
    const owr_water = totalLiquid > 0 ? (phi_W / totalLiquid) * 100 : 0;
    const owr = totalLiquid > 0 ? `${owr_oil.toFixed(1)} / ${owr_water.toFixed(1)}` : '0 / 0';

    return {
      invalid: false,
      cl_mgL: c_Cl_df,
      c_Cl_df,
      c_Ca_df,
      c_NaCl_df,
      c_CaCl2_df,
      w_CaCl2,
      w_NaCl,
      w_total,
      wps: WPS,
      rho_brine: rho_B,
      v_sal: Math.round((phi_B - phi_W) * 100) / 100,
      v_ss: phi_DS,
      v_brine: phi_B,
      asg: ASG,
      pctLgs: phi_LG,
      pctBarite: phi_WM,
      lgs_mass,
      barite_mass,
      owr,
      owr_oil,
      owr_water
    };
  };

  const getWpsAdjustResult = () => {
    const {
      systemVol, currentWps, desiredWps, retortWater, retortOil,
      saltPurity, sackWeightSalt, sackWeightBarite, targetOilRatio,
      dieselDensity, mudWeight, maintainOwr
    } = wpsAdj;

    if (!systemVol || !currentWps || !desiredWps || !retortWater || !retortOil || !saltPurity || !sackWeightSalt || !sackWeightBarite || !mudWeight) {
      return { invalid: true, msg: lang === 'es' ? 'Ingrese todos los campos requeridos.' : 'Please enter all required fields.' };
    }

    const volSys = parseFloat(systemVol);
    const wpsCurr = parseFloat(currentWps);
    const wpsDes = parseFloat(desiredWps);
    const retW = parseFloat(retortWater);
    const retO = parseFloat(retortOil);
    const purity = parseFloat(saltPurity);
    const sackS = parseFloat(sackWeightSalt);
    const sackB = parseFloat(sackWeightBarite);
    const targetO = parseFloat(targetOilRatio);
    const dieselD = parseFloat(dieselDensity) || (unitMode === 'field' ? 7.0 : 0.84);
    const mudW = parseFloat(mudWeight);

    if (isNaN(volSys) || isNaN(wpsCurr) || isNaN(wpsDes) || isNaN(retW) || isNaN(retO) || isNaN(purity) || isNaN(sackS) || isNaN(sackB) || isNaN(mudW)) {
      return { invalid: true, msg: lang === 'es' ? 'Los valores ingresados deben ser numéricos.' : 'All values must be numeric.' };
    }

    if (volSys <= 0 || wpsCurr <= 0 || wpsDes <= 0 || retW <= 0 || purity <= 0 || sackS <= 0 || sackB <= 0 || mudW <= 0) {
      return { invalid: true, msg: lang === 'es' ? 'Los valores de control deben ser mayores a cero.' : 'Control values must be greater than zero.' };
    }

    if (purity > 100) {
      return { invalid: true, msg: lang === 'es' ? 'La pureza de la sal no puede superar el 100%.' : 'Salt purity cannot exceed 100%.' };
    }

    if (retW + retO > 100) {
      return { invalid: true, msg: lang === 'es' ? 'La suma de retorta agua y aceite no puede superar el 100%.' : 'Water and oil retort sum cannot exceed 100%.' };
    }

    // CONVERSIONES A UNIDADES API PARA EL CÁLCULO INTERNO
    let v_sys_bbl = volSys;
    let mw_ppg = mudW;
    let diesel_ppg = dieselD;
    let sack_salt_lb = sackS;
    let sack_barite_lb = sackB;

    if (unitMode === 'metric') {
      v_sys_bbl = volSys * 6.28981; // m3 to bbl
      mw_ppg = mudW * 8.345; // SG to ppg
      diesel_ppg = dieselD * 8.345; // SG to ppg
      sack_salt_lb = sackS * 2.20462; // kg to lb
      sack_barite_lb = sackB * 2.20462; // kg to lb
    }

    // TABLA CaCl2 OFICIAL (BAROID HANDBOOK)
    const cacl2BrineTable = [
      { ppm: 150000, saltLbs: 61.21 }, { ppm: 160000, saltLbs: 65.84 }, { ppm: 170000, saltLbs: 70.54 },
      { ppm: 180000, saltLbs: 75.30 }, { ppm: 190000, saltLbs: 80.18 }, { ppm: 200000, saltLbs: 85.10 },
      { ppm: 210000, saltLbs: 90.16 }, { ppm: 220000, saltLbs: 95.22 }, { ppm: 230000, saltLbs: 100.42 },
      { ppm: 240000, saltLbs: 105.62 }, { ppm: 250000, saltLbs: 111.01 }, { ppm: 260000, saltLbs: 116.39 },
      { ppm: 270000, saltLbs: 121.94 }, { ppm: 280000, saltLbs: 127.48 }, { ppm: 290000, saltLbs: 133.21 },
      { ppm: 300000, saltLbs: 138.94 }, { ppm: 310000, saltLbs: 144.83 }, { ppm: 320000, saltLbs: 150.72 },
      { ppm: 330000, saltLbs: 156.81 }, { ppm: 340000, saltLbs: 162.90 }, { ppm: 350000, saltLbs: 169.18 },
      { ppm: 360000, saltLbs: 175.47 }, { ppm: 370000, saltLbs: 181.94 }, { ppm: 380000, saltLbs: 188.41 },
      { ppm: 390000, saltLbs: 195.07 }, { ppm: 400000, saltLbs: 201.74 }
    ];

    const lookupSaltPpb = (wpsPpm) => {
      const w = Math.max(150000, Math.min(400000, wpsPpm));
      for (let i = 0; i < cacl2BrineTable.length - 1; i++) {
        const w1 = cacl2BrineTable[i].ppm;
        const s1 = cacl2BrineTable[i].saltLbs;
        const w2 = cacl2BrineTable[i+1].ppm;
        const s2 = cacl2BrineTable[i+1].saltLbs;
        if (w >= w1 && w <= w2) {
          const factor = (w - w1) / (w2 - w1);
          return s1 + factor * (s2 - s1);
        }
      }
      return cacl2BrineTable[cacl2BrineTable.length - 1].saltLbs;
    };

    let waterToAdd_bbl = 0;
    let oilToAdd_bbl = 0;
    let saltToAdd_lb = 0;
    let bariteToAdd_lb = 0;
    let treatmentType = 'none';

    if (Math.abs(wpsDes - wpsCurr) < 0.1) {
      treatmentType = 'none';
    } else if (wpsDes > wpsCurr) {
      // CASO A: AUMENTO DE SALINIDAD (SAL SECA)
      treatmentType = 'increase';
      const wpsCurrDec = wpsCurr * 1e-6;
      const wpsDesDec = wpsDes * 1e-6;
      const ppb_current = 350.0 * (1.0 / (1.0 / wpsCurrDec - 1.0)) * (retW / 100.0);
      const ppb_desired = 350.0 * (1.0 / (1.0 / wpsDesDec - 1.0)) * (retW / 100.0);
      const ppb_to_add = (ppb_desired - ppb_current) / (purity / 100.0);
      
      saltToAdd_lb = ppb_to_add * v_sys_bbl;
    } else {
      // CASO B: DISMINUCIÓN DE SALINIDAD (DILUCIÓN)
      treatmentType = 'decrease';
      const v_w_init = v_sys_bbl * (retW / 100.0);
      const ppb_salt_brine_current = lookupSaltPpb(wpsCurr);
      const total_salt_lbs = v_w_init * ppb_salt_brine_current;
      const ppb_salt_brine_desired = lookupSaltPpb(wpsDes);
      
      const v_w_desired = total_salt_lbs / ppb_salt_brine_desired;
      waterToAdd_bbl = v_w_desired - v_w_init;
      if (waterToAdd_bbl < 0) waterToAdd_bbl = 0;

      if (maintainOwr) {
        const v_o_init = v_sys_bbl * (retO / 100.0);
        const targetW = 100.0 - targetO;
        if (targetW > 0) {
          oilToAdd_bbl = ((targetO / targetW) * (v_w_init + waterToAdd_bbl)) - v_o_init;
          if (oilToAdd_bbl < 0) oilToAdd_bbl = 0;
        }
      }

      const bariteDenom = 35.05 - mw_ppg;
      if (bariteDenom > 0) {
        const bariteNumer = waterToAdd_bbl * (mw_ppg - 8.345) + oilToAdd_bbl * (mw_ppg - diesel_ppg);
        const v_b_add_bbl = bariteNumer / bariteDenom;
        if (v_b_add_bbl > 0) {
          bariteToAdd_lb = v_b_add_bbl * 1472.0;
        }
      }
    }

    let waterToAdd = waterToAdd_bbl;
    let oilToAdd = oilToAdd_bbl;
    let saltToAdd = saltToAdd_lb;
    let bariteToAdd = bariteToAdd_lb;

    if (unitMode === 'metric') {
      waterToAdd = waterToAdd_bbl / 6.28981;
      oilToAdd = oilToAdd_bbl / 6.28981;
      saltToAdd = saltToAdd_lb * 0.453592;
      bariteToAdd = bariteToAdd_lb * 0.453592;
    }

    const sacksSalt = saltToAdd_lb / (sack_salt_lb || 80);
    const sacksBarite = bariteToAdd_lb / (sack_barite_lb || 100);

    return {
      invalid: false,
      treatmentType,
      waterToAdd,
      oilToAdd,
      saltToAdd,
      bariteToAdd,
      sacksSalt,
      sacksBarite
    };
  };

  const lgsRetortResult = getLgsRetortResult();

  // Unit toggle converter for Retort Mud weight
  useEffect(() => {
    setLgsRetort(prev => {
      const mw = parseFloat(prev.mudWeight);
      if (isNaN(mw) || mw <= 0) return prev;
      if (unitMode === 'metric') {
        if (mw < 30) {
          return { ...prev, mudWeight: (mw * 119.826).toFixed(0) };
        }
      } else {
        if (mw > 30) {
          return { ...prev, mudWeight: (mw / 119.826).toFixed(2) };
        }
      }
      return prev;
    });
  }, [unitMode]);

  // Unit toggle converter for WPS Adjustment inputs
  useEffect(() => {
    setWpsAdj(prev => {
      const vol = parseFloat(prev.systemVol);
      const mw = parseFloat(prev.mudWeight);
      const diesel = parseFloat(prev.dieselDensity);
      const sackSalt = parseFloat(prev.sackWeightSalt);
      const sackBarite = parseFloat(prev.sackWeightBarite);

      const next = { ...prev };

      if (unitMode === 'metric') {
        if (!isNaN(vol)) next.systemVol = (vol / 6.28981).toFixed(1);
        if (!isNaN(mw)) next.mudWeight = (mw / 8.345).toFixed(2);
        
        // Smart defaults swap for round numbers
        next.dieselDensity = (prev.dieselDensity === '7.0' || prev.dieselDensity === '7' || !prev.dieselDensity) ? '0.84' : (diesel / 8.345).toFixed(2);
        next.sackWeightSalt = (prev.sackWeightSalt === '80' || !prev.sackWeightSalt) ? '25' : (sackSalt / 2.20462).toFixed(1);
        next.sackWeightBarite = (prev.sackWeightBarite === '100' || !prev.sackWeightBarite) ? '50' : (sackBarite / 2.20462).toFixed(1);
      } else {
        if (!isNaN(vol)) next.systemVol = (vol * 6.28981).toFixed(1);
        if (!isNaN(mw)) next.mudWeight = (mw * 8.345).toFixed(2);
        
        // Smart defaults swap for round numbers
        next.dieselDensity = (prev.dieselDensity === '0.84' || !prev.dieselDensity) ? '7.0' : (diesel * 8.345).toFixed(2);
        next.sackWeightSalt = (prev.sackWeightSalt === '25' || !prev.sackWeightSalt) ? '80' : (sackSalt * 2.20462).toFixed(1);
        next.sackWeightBarite = (prev.sackWeightBarite === '50' || !prev.sackWeightBarite) ? '100' : (sackBarite * 2.20462).toFixed(1);
      }

      return next;
    });
  }, [unitMode]);

  // Synchronize computed LGS% from retort to LGS Dilution C1 input
  useEffect(() => {
    if (lgsRetortResult && !lgsRetortResult.invalid && lgsRetortResult.pctLgs !== undefined) {
      setLgs(prev => {
        const calculatedVal = lgsRetortResult.pctLgs.toFixed(1);
        if (prev.c1 !== calculatedVal) {
          return { ...prev, c1: calculatedVal };
        }
        return prev;
      });
    }
  }, [lgsRetortResult.pctLgs, lgsRetortResult.invalid]);

  const getLGSResult = () => {
    const { v1, c1, c2, cf } = lgs;
    if (!v1 || !c1 || !c2 || !cf) return { v2: 0, vf: 0, factor: 0, invalid: false, msg: '' };

    const vol1 = parseFloat(v1);
    const con1 = parseFloat(c1);
    const con2 = parseFloat(c2);
    const conf = parseFloat(cf);

    if (isNaN(vol1) || isNaN(con1) || isNaN(con2) || isNaN(conf)) {
      return { v2: 0, vf: 0, factor: 0, invalid: true, msg: lang === 'en' ? 'Enter valid numerical values.' : 'Ingrese valores numéricos válidos.' };
    }
    if (vol1 < 0 || con1 < 0 || con2 < 0 || conf < 0) {
      return { v2: 0, vf: 0, factor: 0, invalid: true, msg: lang === 'en' ? 'Values cannot be negative.' : 'Los valores no pueden ser negativos.' };
    }
    if (con1 <= con2) {
      return { v2: 0, vf: 0, factor: 0, invalid: true, msg: lang === 'en' ? 'Diluent LGS (C2) must be lower than current mud LGS (C1).' : 'La concentración del diluyente (C2) debe ser menor a la del fluido actual (C1).' };
    }
    if (conf <= con2) {
      return { v2: 0, vf: 0, factor: 0, invalid: true, msg: lang === 'en' ? 'Target LGS (Cf) must be greater than diluent LGS (C2).' : 'La concentración objetivo (Cf) no puede ser menor o igual a la del diluyente (C2).' };
    }
    if (conf >= con1) {
      return { v2: 0, vf: 0, factor: 0, invalid: true, msg: lang === 'en' ? 'Target LGS (Cf) must be lower than current mud LGS (C1).' : 'La concentración objetivo (Cf) debe ser menor a la del fluido actual (C1).' };
    }

    const denominator = conf - con2;
    if (denominator <= 0) return { v2: 0, vf: 0, factor: 0, invalid: true, msg: lang === 'en' ? 'Target LGS (Cf) must exceed diluent LGS (C2).' : 'La concentración objetivo (Cf) debe superar la del diluyente (C2).' };

    const factor = (con1 - conf) / denominator;
    const v2 = vol1 * factor;
    const vf = vol1 + v2;

    return {
      v2: v2.toFixed(2),
      vf: vf.toFixed(2),
      factor: factor.toFixed(4),
      invalid: false,
      msg: ''
    };
  };

  const getRheologyResult = () => {
    let vp = parseFloat(rheo.vp);
    let yp = parseFloat(rheo.yp);
    let tau0 = parseFloat(rheo.tau0);
    let isReadingInverted = false;

    if (rheoInputMode === 'readings') {
      const t600 = parseFloat(rheoReadings.theta600) || 0;
      const t300 = parseFloat(rheoReadings.theta300) || 0;
      if (t600 < t300) {
        isReadingInverted = true;
      }
      vp = Math.max(1, t600 - t300);
      yp = Math.max(0, t300 - vp);
      
      const t6 = parseFloat(rheoReadings.theta6) || 0;
      const t3 = parseFloat(rheoReadings.theta3) || 0;
      tau0 = Math.max(0, 2 * t3 - t6);
    }

    if (isNaN(vp) || vp < 1) vp = 20;
    if (isNaN(yp) || yp < 0) yp = 15;
    if (isNaN(tau0) || tau0 < 0) tau0 = 6;

    // Base Bingham values
    const theta300 = vp + yp;
    const theta600 = theta300 + vp;

    // Validation: prevent tau0 from exceeding or equal to theta300 to avoid negative logs
    let adjustedTau0 = tau0;
    let hasAlert = false;
    if (tau0 >= theta300) {
      adjustedTau0 = Math.max(0, theta300 - 0.5);
      hasAlert = true;
    }

    // Herschel-Bulkley parameters n and K
    let logRatio = 0;
    if (theta600 > adjustedTau0 && theta300 > adjustedTau0) {
      logRatio = Math.log10((theta600 - adjustedTau0) / (theta300 - adjustedTau0));
    }
    const n = Math.max(0.01, 3.32 * logRatio);
    const k = (theta300 - adjustedTau0) / Math.pow(511, n);

    const baseViscosimeterFactor = 1.7023;
    const speeds = [600, 300, 200, 100, 6, 3];
    const data = speeds.map(rpm => {
      const gamma = rpm * baseViscosimeterFactor;
      const thetaHB = adjustedTau0 + k * Math.pow(gamma, n);
      const thetaBingham = yp + vp * (rpm / 300);
      const viscAparente = (thetaHB * 300) / rpm;
      
      let actualReading = null;
      if (rheoInputMode === 'readings') {
        if (rpm === 600) actualReading = parseFloat(rheoReadings.theta600) || 0;
        else if (rpm === 300) actualReading = parseFloat(rheoReadings.theta300) || 0;
        else if (rpm === 200) actualReading = parseFloat(rheoReadings.theta200) || 0;
        else if (rpm === 100) actualReading = parseFloat(rheoReadings.theta100) || 0;
        else if (rpm === 6) actualReading = parseFloat(rheoReadings.theta6) || 0;
        else if (rpm === 3) actualReading = parseFloat(rheoReadings.theta3) || 0;
      }

      return {
        rpm,
        gamma,
        thetaHB,
        thetaBingham,
        viscAparente,
        actualReading
      };
    });

    // Determine profile type
    let profileTypeKey = 'rheoProfileTypeBasic';
    if (vp >= 30) {
      profileTypeKey = 'rheoProfileTypeHeavy';
    } else if (yp >= 30 && yp > vp) {
      profileTypeKey = 'rheoProfileTypeHighYield';
    } else if (vp < 20 && yp < 15) {
      profileTypeKey = 'rheoProfileTypeLight';
    }

    return {
      vp,
      yp,
      tau0,
      adjustedTau0,
      hasAlert,
      isReadingInverted,
      n,
      k,
      data,
      profileTypeKey
    };
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      alert(t.copySuccess);
    });
  };

  const toggleTreatment = (id) => {
    setTreatmentConfig(prev => prev.map(t => t.id === id ? { ...t, visible: !t.visible } : t));
  };

  const toggleTab = (id) => {
    setTabsConfig(prev => prev.map(t => t.id === id ? { ...t, visible: !t.visible } : t));
  };

  const moveTab = (index, direction) => {
    const newOrder = [...tabsConfig];
    const targetIndex = index + direction;
    if (targetIndex >= 0 && targetIndex < newOrder.length) {
      [newOrder[index], newOrder[targetIndex]] = [newOrder[targetIndex], newOrder[index]];
      setTabsConfig(newOrder);
    }
  };

  const addMixingFluid = () => {
    setMix([...mix, { vol: '', dens: '' }]);
  };

  // GA4 section_navigated tracking for calculator subtabs
  useEffect(() => {
    let subTabName = activeSubTab;
    switch (activeSubTab) {
      case 'conv': subTabName = 'unit_converter'; break;
      case 'barite': subTabName = 'barite_density_adjust'; break;
      case 'rheology': subTabName = 'rheology_profile'; break;
      case 'mixing': subTabName = 'mass_balance_mixing'; break;
      case 'lgs_retort': subTabName = 'lgs_wps_retort'; break;
      case 'wps_adjust': subTabName = 'wps_adjust'; break;
      case 'lgs': subTabName = 'lgs_dilution'; break;
      case 'owr': subTabName = 'owr_ratio'; break;
      case 'eng': subTabName = 'hydrostatic_capacity'; break;
      case 'slug': subTabName = 'pill_volume'; break;
      case 'fit': subTabName = 'well_integrity_fit'; break;
      case 'pfmf': subTabName = 'pf_mf_titration'; break;
      default: break;
    }

    if (typeof gtag === 'function') {
      gtag('event', 'section_navigated', {
        section_name: subTabName
      });
    }
  }, [activeSubTab]);

  // GA4 calculator_used tracking with 2-second debounce
  const isFirstRender = React.useRef(true);
  const lastTrackedState = React.useRef({
    conv: JSON.stringify(conv),
    barite: JSON.stringify(barite),
    rheo: JSON.stringify({ rheo, rheoReadings, rheoInputMode }),
    mix: JSON.stringify({ mix, mixTargetDens, mixBariteSg }),
    lgsRetort: JSON.stringify(lgsRetort),
    wpsAdj: JSON.stringify(wpsAdj),
    lgs: JSON.stringify(lgs),
    owr: JSON.stringify(owr),
    eng: JSON.stringify(eng),
    slug: JSON.stringify(slug),
    fit: JSON.stringify(fit),
    titration: JSON.stringify(titration)
  });

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timer = setTimeout(() => {
      let name = '';
      let status = 'invalid_inputs';
      let inputsChanged = false;

      switch (activeSubTab) {
        case 'conv': {
          name = 'unit_converter';
          const convStr = JSON.stringify(conv);
          if (lastTrackedState.current.conv !== convStr) {
            lastTrackedState.current.conv = convStr;
            inputsChanged = true;
            const allEmpty = Object.values(conv).every(cat => Object.values(cat).every(val => val === ''));
            status = allEmpty ? 'invalid_inputs' : 'success';
          }
          break;
        }

        case 'barite': {
          name = 'barite_density_adjust';
          const bariteStr = JSON.stringify(barite);
          if (lastTrackedState.current.barite !== bariteStr) {
            lastTrackedState.current.barite = bariteStr;
            inputsChanged = true;
            const tons = parseFloat(getBariteTons());
            status = (!isNaN(tons) && tons > 0) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'rheology': {
          name = 'rheology_profile';
          const rheoStr = JSON.stringify({ rheo, rheoReadings, rheoInputMode });
          if (lastTrackedState.current.rheo !== rheoStr) {
            lastTrackedState.current.rheo = rheoStr;
            inputsChanged = true;
            let invalid = false;
            if (rheoInputMode === 'readings') {
              const t600 = parseFloat(rheoReadings.theta600);
              const t300 = parseFloat(rheoReadings.theta300);
              invalid = isNaN(t600) || isNaN(t300) || t600 < t300;
            } else {
              const vp = parseFloat(rheo.vp);
              const yp = parseFloat(rheo.yp);
              const tau0 = parseFloat(rheo.tau0);
              invalid = isNaN(vp) || isNaN(yp) || isNaN(tau0) || vp < 1 || yp < 0 || tau0 < 0;
            }
            status = invalid ? 'invalid_inputs' : 'success';
          }
          break;
        }

        case 'mixing': {
          name = 'mass_balance_mixing';
          const mixStr = JSON.stringify({ mix, mixTargetDens, mixBariteSg });
          if (lastTrackedState.current.mix !== mixStr) {
            lastTrackedState.current.mix = mixStr;
            inputsChanged = true;
            const hasVolInput = mix.some(f => f.vol !== '' || f.dens !== '');
            const res = getMixingResult();
            const hasTargetDens = mixTargetDens !== '';
            const tons = parseFloat(getMixDensificationTons());
            if (hasTargetDens) {
              status = (tons > 0) ? 'success' : 'invalid_inputs';
            } else if (hasVolInput) {
              status = (res && parseFloat(res.vol) > 0) ? 'success' : 'invalid_inputs';
            } else {
              status = 'invalid_inputs';
            }
          }
          break;
        }

        case 'lgs_retort': {
          name = 'lgs_wps_retort';
          const lgsRetortStr = JSON.stringify(lgsRetort);
          if (lastTrackedState.current.lgsRetort !== lgsRetortStr) {
            lastTrackedState.current.lgsRetort = lgsRetortStr;
            inputsChanged = true;
            const res = getLgsRetortResult();
            status = (res && !res.invalid) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'wps_adjust': {
          name = 'wps_adjust';
          const wpsAdjStr = JSON.stringify(wpsAdj);
          if (lastTrackedState.current.wpsAdj !== wpsAdjStr) {
            lastTrackedState.current.wpsAdj = wpsAdjStr;
            inputsChanged = true;
            const res = getWpsAdjustResult();
            status = (res && !res.invalid) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'lgs': {
          name = 'lgs_dilution';
          const lgsStr = JSON.stringify(lgs);
          if (lastTrackedState.current.lgs !== lgsStr) {
            lastTrackedState.current.lgs = lgsStr;
            inputsChanged = true;
            const res = getLGSResult();
            const hasInputs = lgs.v1 !== '' || lgs.c1 !== '' || lgs.c2 !== '' || lgs.cf !== '';
            status = (hasInputs && res && !res.invalid) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'owr': {
          name = 'owr_ratio';
          const owrStr = JSON.stringify(owr);
          if (lastTrackedState.current.owr !== owrStr) {
            lastTrackedState.current.owr = owrStr;
            inputsChanged = true;
            const res = getOWRResult();
            status = (res && !res.invalid && parseFloat(res.finalVol) > 0) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'eng': {
          name = 'hydrostatic_capacity';
          const engStr = JSON.stringify(eng);
          if (lastTrackedState.current.eng !== engStr) {
            lastTrackedState.current.eng = engStr;
            inputsChanged = true;
            const hydro = parseFloat(getHydrostatic());
            status = (!isNaN(hydro) && hydro > 0) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'slug': {
          name = 'pill_volume';
          const slugStr = JSON.stringify(slug);
          if (lastTrackedState.current.slug !== slugStr) {
            lastTrackedState.current.slug = slugStr;
            inputsChanged = true;
            const res = getSlugResult();
            status = (res && parseFloat(res.volFinal) > 0) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'fit': {
          name = 'well_integrity_fit';
          const fitStr = JSON.stringify(fit);
          if (lastTrackedState.current.fit !== fitStr) {
            lastTrackedState.current.fit = fitStr;
            inputsChanged = true;
            const res = getFITResult();
            status = (res && parseFloat(res.total) > 0) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        case 'pfmf': {
          name = 'pf_mf_titration';
          const titrationStr = JSON.stringify(titration);
          if (lastTrackedState.current.titration !== titrationStr) {
            lastTrackedState.current.titration = titrationStr;
            inputsChanged = true;
            const res = getPfMfResult();
            status = (res && !res.invalid) ? 'success' : 'invalid_inputs';
          }
          break;
        }

        default:
          break;
      }

      if (inputsChanged && name) {
        if (typeof gtag === 'function') {
          gtag('event', 'calculator_used', {
            calculator_name: name,
            status: status
          });
        }
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [
    activeSubTab, eng, barite, mix, slug, owr, fit, titration, lgs, lgsRetort, wpsAdj, rheo, rheoReadings, rheoInputMode, mixTargetDens, mixBariteSg
  ]);

  // Navegación rápida Enter -> siguiente casilla dentro de cualquier calculadora
  const handleCalcKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const target = e.target;
    if (!target || target.tagName !== 'INPUT' || target.type === 'checkbox' || target.type === 'radio') return;
    const container = e.currentTarget;
    const inputs = Array.from(container.querySelectorAll('input:not([disabled]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"])')).filter(
      (el) => el.offsetParent !== null
    );
    const idx = inputs.indexOf(target);
    if (idx === -1) return;
    const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
    if (nextIdx >= 0 && nextIdx < inputs.length) {
      e.preventDefault();
      inputs[nextIdx].focus();
      if (typeof inputs[nextIdx].select === 'function') inputs[nextIdx].select();
    }
  };

  const handleCalcFocus = (e) => {
    const target = e.target;
    if (target && target.tagName === 'INPUT' && (target.type === 'number' || target.type === 'text') && typeof target.select === 'function') {
      target.select();
    }
  };

  const handleResetActiveCalc = () => {
    if (activeSubTab === 'eng') setEng({ dens: '', depth: '', diam: '' });
    else if (activeSubTab === 'barite') setBarite({ vol: '', d1: '', d2: '', sg: '4.2' });
    else if (activeSubTab === 'mixing') { setMix([{ vol: '', dens: '' }, { vol: '', dens: '' }, { vol: '', dens: '' }]); setMixTargetDens(''); }
    else if (activeSubTab === 'slug') setSlug({ lengthSeca: '', idDP: '', densMud: '', densSlug: '', safetyPressure: '200', valveResist: '', mpdSBP: '', volToPrepare: '' });
    else if (activeSubTab === 'owr') setOwr({ vOil: '', vWater: '', targetRatio: '80', volCondition: '' });
    else if (activeSubTab === 'fit') setFit({ targetEMW: '', currentMW: '', shoeTVD: '' });
    else if (activeSubTab === 'pfmf') setTitration({ pf: '', mf: '', ca: '', pom: '' });
    else if (activeSubTab === 'lgs') setLgs({ v1: '', c1: '', c2: '', cf: '' });
    else if (activeSubTab === 'wps_adjust') setWpsAdj((prev) => ({ ...prev, systemVol: '', currentWps: '', desiredWps: '', retortWater: '', retortOil: '', mudWeight: '' }));
  };

  const canResetActiveCalc = ['eng', 'barite', 'mixing', 'slug', 'owr', 'fit', 'pfmf', 'lgs', 'wps_adjust'].includes(activeSubTab);

  const canCopyActiveCalc = !['volumetrics', 'trip_sheet', 'solids_audit'].includes(activeSubTab);

  const handleCopyActiveSummary = () => {
    const isEs = lang !== 'en';
    const vUnit = unitMode === 'metric' ? 'm³' : 'bbl';
    const dUnit = unitMode === 'metric' ? 'g/L' : 'ppg';
    const pUnit = unitMode === 'metric' ? 'kg/cm²' : 'psi';
    const lenUnit = unitMode === 'metric' ? 'm' : 'ft';
    const lines = [`*BAROID HUB — ${getTabLabel(activeSubTab)}*`];

    if (activeSubTab === 'rheology') {
      const r = getRheologyResult();
      const fmtInt = (v) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) ? String(Math.round(Number(v))) : '-');
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      if (rheoInputMode === 'readings') {
        lines.push(`• ${isEs ? 'Lecturas Fann' : 'Fann Readings'}: 600=${fmtInt(rheoReadings.theta600)} | 300=${fmtInt(rheoReadings.theta300)} | 200=${fmtInt(rheoReadings.theta200)} | 100=${fmtInt(rheoReadings.theta100)} | 6=${fmtInt(rheoReadings.theta6)} | 3=${fmtInt(rheoReadings.theta3)}`);
      } else {
        lines.push(`• ${isEs ? 'VP' : 'PV'}: ${fmtInt(rheo.vp)} cP | YP: ${fmtInt(rheo.yp)} lb/100ft² | τ₀: ${fmtInt(rheo.tau0)} lb/100ft²`);
      }
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'VP' : 'PV'}: ${Math.round(r.vp)} cP | YP: ${Math.round(r.yp)} lb/100ft² | τ₀: ${Math.round(r.adjustedTau0)} lb/100ft²`);
      lines.push(`• Herschel-Bulkley: n = ${r.n.toFixed(3)} | K = ${r.k.toFixed(3)}`);
      if (Array.isArray(r.data) && r.data.length > 0) {
        const hbLine = r.data.map((pt) => `${pt.rpm}:${Math.round(pt.thetaHB)}`).join(' | ');
        lines.push(`• ${isEs ? 'Perfil HB (RPM:θ)' : 'H-B Profile (RPM:θ)'}: ${hbLine}`);
      }
    } else if (activeSubTab === 'barite') {
      const tons = parseFloat(getBariteTons()) || 0;
      const sgB = parseFloat(barite.sg) || 4.2;
      const vU = bariteUnits.vol === 'm3' ? 'm³' : 'bbl';
      const dU = bariteUnits.dens === 'gL' ? 'g/L' : 'ppg';
      const volIn = parseFloat(barite.vol) || 0;
      const volAdded = tons > 0 ? (tons / sgB) * (bariteUnits.vol === 'bbl' ? 6.2898 : 1) : 0;
      const volFin = volIn + volAdded;
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? 'Vol. inicial' : 'Initial Vol'}: ${barite.vol || 0} ${vU}`);
      lines.push(`• ${isEs ? 'Densidad' : 'Mud Weight'}: ${barite.d1 || 0} → ${barite.d2 || 0} ${dU} (${isEs ? 'SG Barita' : 'Barite SG'}: ${sgB})`);
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'Barita requerida' : 'Barite Required'}: ${tons.toFixed(2)} ${isEs ? 'TN' : 'MT'} (${Math.round(tons * 1000).toLocaleString(isEs ? 'es-AR' : 'en-US')} kg)`);
      lines.push(`• ${isEs ? 'Bolsones (1,5 TN)' : 'Big Bags (1.5 MT)'}: ${Math.ceil(tons / 1.5)} | ${isEs ? 'Inc. Vol' : 'Vol Gain'}: +${volAdded.toFixed(2)} ${vU}`);
      lines.push(`• ${isEs ? 'Volumen final' : 'Final Volume'}: ${volFin.toFixed(2)} ${vU}`);
    } else if (activeSubTab === 'mixing') {
      const r = getMixingResult();
      const vU = mixUnits.vol === 'm3' ? 'm³' : 'bbl';
      const dU = mixUnits.dens === 'gL' ? 'g/L' : 'ppg';
      lines.push(isEs ? '*Fluidos a mezclar:*' : '*Fluids to Blend:*');
      mix.forEach((f, idx) => {
        if (f.vol || f.dens) {
          lines.push(`• ${isEs ? 'Fluido' : 'Fluid'} ${idx + 1}: ${f.vol || 0} ${vU} @ ${f.dens || 0} ${dU}`);
        }
      });
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'Volumen mezcla' : 'Blended Volume'}: ${r.vol} ${vU}`);
      lines.push(`• ${isEs ? 'Densidad resultante' : 'Blended Mud Weight'}: ${r.dens} ${dU}`);
      const dTons = parseFloat(getMixDensificationTons()) || 0;
      if (mixTargetDens && dTons > 0) {
        lines.push(`• ${isEs ? `Densificar a ${mixTargetDens} ${dU}: ${dTons.toFixed(2)} TN barita (Vol. final: ${getMixDensificationVolFinal()} ${vU})` : `Weight-up to ${mixTargetDens} ${dU}: ${dTons.toFixed(2)} MT barite (Final Vol: ${getMixDensificationVolFinal()} ${vU})`}`);
      }
    } else if (activeSubTab === 'lgs_retort') {
      const r = lgsRetortResult;
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? 'Densidad' : 'Mud Weight'}: ${lgsRetort.mudWeight} ${dUnit} | ${isEs ? `Retorta: Agua ${lgsRetort.vWater}% / Aceite ${lgsRetort.vOil}%` : `Retort: Water ${lgsRetort.vWater}% / Oil ${lgsRetort.vOil}%`}`);
      lines.push(`• ${isEs ? 'Titulación' : 'Titration'}: AgNO₃ ${lgsRetort.mlAgNo3} mL (N=${lgsRetort.normality}) | EDTA ${lgsRetort.mlEdta} mL`);
      if (r && !r.invalid) {
        lines.push(isEs ? '*Resultados:*' : '*Results:*');
        lines.push(`• OWR: ${r.owr}`);
        lines.push(`• WPS: ${Math.round(r.wps || 0).toLocaleString(isEs ? 'es-AR' : 'en-US')} ppm | Cl⁻: ${Math.round(r.c_Cl_df || 0).toLocaleString(isEs ? 'es-AR' : 'en-US')} mg/L | CaCl₂: ${Math.round(r.c_CaCl2_df || 0).toLocaleString(isEs ? 'es-AR' : 'en-US')} mg/L`);
        lines.push(`• LGS: ${(r.pctLgs || 0).toFixed(2)}% | ${isEs ? 'Barita' : 'Barite'} (HGS): ${(r.pctBarite || 0).toFixed(2)}% | ASG: ${(r.asg || 0).toFixed(2)}`);
      }
    } else if (activeSubTab === 'wps_adjust') {
      const r = getWpsAdjustResult();
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? 'Vol. sistema' : 'System Vol'}: ${wpsAdj.systemVol || 0} ${vUnit} | MW: ${wpsAdj.mudWeight || 0} ${dUnit}`);
      lines.push(`• WPS: ${wpsAdj.currentWps || 0} → ${wpsAdj.desiredWps || 0} ppm (${isEs ? `Agua ${wpsAdj.retortWater || 0}% / Aceite ${wpsAdj.retortOil || 0}%` : `Water ${wpsAdj.retortWater || 0}% / Oil ${wpsAdj.retortOil || 0}%`})`);
      if (r && !r.invalid) {
        lines.push(isEs ? '*Resultados:*' : '*Results:*');
        if (r.saltToAdd > 0) lines.push(`• CaCl₂: ${r.saltToAdd.toFixed(1)} ${unitMode === 'metric' ? 'kg' : 'lb'} (${Math.ceil(r.sacksSalt || 0)} ${isEs ? 'bolsas' : 'sacks'})`);
        if (r.waterToAdd > 0) lines.push(`• ${isEs ? 'Agua' : 'Fresh Water'}: ${r.waterToAdd.toFixed(2)} ${vUnit}`);
        if (r.oilToAdd > 0) lines.push(`• ${isEs ? 'Aceite base' : 'Base Oil'}: ${r.oilToAdd.toFixed(2)} ${vUnit}`);
        if (r.bariteToAdd > 0) lines.push(`• ${isEs ? 'Barita' : 'Barite'}: ${r.bariteToAdd.toFixed(1)} ${unitMode === 'metric' ? 'kg' : 'lb'} (${Math.ceil(r.sacksBarite || 0)} ${isEs ? 'bolsas' : 'sacks'})`);
      }
    } else if (activeSubTab === 'owr') {
      const r = getOWRResult();
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? `Retorta: Aceite ${owr.vOil || 0}% / Agua ${owr.vWater || 0}%` : `Retort: Oil ${owr.vOil || 0}% / Water ${owr.vWater || 0}%`} | Vol: ${owr.volCondition || 0} ${vUnit}`);
      lines.push(`• ${isEs ? 'OWR Objetivo' : 'Target OWR'}: ${owr.targetRatio}/${100 - Number(owr.targetRatio || 80)}`);
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'OWR Actual' : 'Current OWR'}: ${r.current} | ${isEs ? 'Sólidos' : 'Solids'}: ${r.solids}%`);
      if (parseFloat(r.addOil) > 0) lines.push(`• ${isEs ? 'Agregar Aceite' : 'Add Base Oil'}: ${r.addOil} ${vUnit}`);
      if (parseFloat(r.addWater) > 0) lines.push(`• ${isEs ? 'Agregar Agua' : 'Add Water'}: ${r.addWater} ${vUnit}`);
      if (parseFloat(r.finalVol) > 0) lines.push(`• ${isEs ? 'Volumen Final' : 'Final Volume'}: ${r.finalVol} ${vUnit}`);
    } else if (activeSubTab === 'lgs') {
      const r = getLGSResult();
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• V1: ${lgs.v1 || 0} ${vUnit} | ${isEs ? 'LGS Actual' : 'Current LGS'} (C1): ${lgs.c1 || 0}% | ${isEs ? 'Diluyente' : 'Diluent'} (C2): ${lgs.c2 || 0}% | ${isEs ? 'Objetivo' : 'Target'} (Cf): ${lgs.cf || 0}%`);
      if (r && !r.invalid) {
        lines.push(isEs ? '*Resultados:*' : '*Results:*');
        lines.push(`• ${isEs ? 'Factor dilución' : 'Dilution Factor'}: ${r.factor}`);
        lines.push(`• ${isEs ? 'Vol. diluyente' : 'Diluent Volume'} (V2): ${r.v2} ${vUnit}`);
        lines.push(`• ${isEs ? 'Volumen Final' : 'Final Volume'} (Vf): ${r.vf} ${vUnit}`);
      }
    } else if (activeSubTab === 'slug') {
      const r = getSlugResult();
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? 'Long. seca' : 'Dry Pipe'}: ${slug.lengthSeca || 0} ${lenUnit} | ${isEs ? 'ID Sondeo' : 'Drillpipe ID'}: ${slug.idDP || 0} in`);
      lines.push(`• ${isEs ? 'Dens. Fluido' : 'Mud Weight'}: ${slug.densMud || 0} ${dUnit} | ${isEs ? 'Dens. Píldora' : 'Slug Weight'}: ${slug.densSlug || 0} ${dUnit}`);
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'Vol. mínimo req' : 'Min. Required Vol'}: ${r.volReq} ${vUnit} | ${isEs ? 'Vol. a preparar' : 'Volume to Mix'}: ${r.volFinal} ${vUnit}`);
      lines.push(`• ${isEs ? 'Fluido base inicial' : 'Base Fluid Needed'}: ${r.volInitial} ${vUnit} | ${isEs ? 'Barita' : 'Barite'}: ${r.tons} ${isEs ? 'TN' : 'MT'}`);
    } else if (activeSubTab === 'fit') {
      const r = getFITResult();
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? 'TVD Zapato' : 'Shoe TVD'}: ${fit.shoeTVD || 0} ${lenUnit} | ${isEs ? 'Dens. Actual' : 'Current MW'}: ${fit.currentMW || 0} ${dUnit} | ${isEs ? 'EMW Objetivo' : 'Target EMW'}: ${fit.targetEMW || 0} ${dUnit}`);
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'Presión en superficie' : 'Surface Pressure'}: ${r.surface} ${pUnit} (${r.surfacePSI} psi)`);
      lines.push(`• ${isEs ? 'Hidrostática' : 'Hydrostatic'}: ${r.hydrostatic} ${pUnit} | ${isEs ? 'Total fondo' : 'Total Bottomhole'}: ${r.total} ${pUnit}`);
    } else if (activeSubTab === 'eng') {
      const hydroPsi = parseFloat(getHydrostatic()) || 0;
      const hydroKg = psiToKgCm2(hydroPsi);
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• ${isEs ? 'Densidad' : 'Mud Weight'}: ${eng.dens || 0} ${dUnit} | ${isEs ? 'Profundidad' : 'Depth'}: ${eng.depth || 0} ${lenUnit}${eng.diam ? ` | ${isEs ? 'Diámetro' : 'Diameter'}: ${eng.diam} in` : ''}`);
      lines.push(isEs ? '*Resultados:*' : '*Results:*');
      lines.push(`• ${isEs ? 'Presión Hidrostática' : 'Hydrostatic Pressure'}: ${hydroPsi.toFixed(1)} psi (${hydroKg.toFixed(1)} kg/cm²)`);
      if (eng.diam && parseFloat(eng.diam) > 0) {
        const capBbl = (parseFloat(eng.diam) ** 2) / 1029.4;
        const capL = capBbl * 521.61;
        lines.push(`• ${isEs ? 'Capacidad' : 'Capacity'}: ${capL.toFixed(2)} L/m (${capBbl.toFixed(4)} bbl/ft)`);
      }
    } else if (activeSubTab === 'pfmf') {
      const r = getPfMfResult();
      const cU = unitMode === 'metric' ? 'kg/m³' : 'lb/bbl';
      lines.push(isEs ? '*Datos ingresados:*' : '*Inputs:*');
      lines.push(`• Pf: ${titration.pf || 0} | Mf: ${titration.mf || 0} | Ca²⁺: ${titration.ca || 0} mg/L`);
      if (r && !r.invalid) {
        lines.push(isEs ? '*Resultados:*' : '*Results:*');
        lines.push(`• OH⁻: ${r.oh} mg/L | CO₃²⁻: ${r.co3} mg/L | HCO₃⁻: ${r.hco3} mg/L`);
        lines.push(`• ${isEs ? 'Tratamientos' : 'Treatments'} (${cU}): ${isEs ? 'Cal' : 'Lime'}=${r.lime} | Soda Ash=${r.sodaAsh} | ${isEs ? 'Bicarb' : 'NaHCO₃'}=${r.sodiumBicarb}`);
      }
    } else if (activeSubTab === 'conv') {
      lines.push(`• ${isEs ? 'Densidad' : 'Density'}: ${conv.density.ppg} ppg = ${conv.density.sg} SG = ${conv.density.gl} g/L`);
      lines.push(`• ${isEs ? 'Volumen' : 'Volume'}: ${conv.volume.bbl} bbl = ${conv.volume.m3} m³ = ${conv.volume.L} L`);
      lines.push(`• ${isEs ? 'Masa' : 'Mass'}: ${conv.mass.kg} kg = ${conv.mass.tn} ${isEs ? 'TN' : 'MT'} = ${conv.mass.lb} lb`);
      lines.push(`• ${isEs ? 'Presión' : 'Pressure'}: ${conv.pressure.psi} psi = ${conv.pressure.kgcm2} kg/cm² = ${conv.pressure.bar} bar`);
      lines.push(`• ${isEs ? 'Caudal' : 'Flow Rate'}: ${conv.flow.gpm} gpm = ${conv.flow.lmin} L/min`);
    }

    if (navigator.clipboard) {
      navigator.clipboard.writeText(lines.join('\n')).then(() => {
        setCopiedSummary(true);
        setTimeout(() => setCopiedSummary(false), 2000);
      }).catch(() => {});
    }
  };

  return (
    <div className="animate-fade-in space-y-5" onKeyDown={handleCalcKeyDown} onFocus={handleCalcFocus}>
      {/* Barra compacta unificada (sin doble título redundante) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-[#151c2c] px-3.5 sm:px-4 py-3 rounded-2xl border border-zinc-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-600 dark:text-slate-300">
            {getTabLabel(activeSubTab)}
          </span>
          {toggleFavCalculator && (
            <button
              type="button"
              onClick={() => toggleFavCalculator(activeSubTab)}
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all border ${
                favCalculators.includes(activeSubTab)
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-600 dark:text-slate-300 border-transparent'
              }`}
              title={lang === 'es' ? 'Fijar en Favoritos' : 'Pin to Favorites'}
            >
              <Icon name="star" size={12} className={favCalculators.includes(activeSubTab) ? 'text-amber-500 fill-amber-400' : 'text-zinc-400'} />
              <span className="hidden sm:inline">{favCalculators.includes(activeSubTab) ? (lang === 'es' ? 'Favorita' : 'Starred') : (lang === 'es' ? 'Favorito' : 'Star')}</span>
            </button>
          )}
          {canResetActiveCalc && (
            <button
              type="button"
              onClick={handleResetActiveCalc}
              className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-black uppercase tracking-wider text-zinc-600 dark:text-slate-300 flex items-center gap-1 transition-colors"
            >
              <Icon name="rotate-ccw" size={12} />
              <span>{lang === 'es' ? 'Limpiar' : 'Clear'}</span>
            </button>
          )}
          {canCopyActiveCalc && (
            <button
              type="button"
              onClick={handleCopyActiveSummary}
              className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-black uppercase tracking-wider text-zinc-600 dark:text-slate-300 flex items-center gap-1 transition-colors"
              title={lang === 'es' ? 'Copiar datos y resultados listos para WhatsApp' : 'Copy inputs & results ready for WhatsApp'}
            >
              <Icon name={copiedSummary ? 'check' : 'copy'} size={12} className={copiedSummary ? 'text-emerald-600' : 'text-halliburton-red'} />
              <span>{copiedSummary ? (lang === 'es' ? 'Copiado ✓' : 'Copied ✓') : (lang === 'es' ? 'Copiar WhatsApp' : 'Copy Summary')}</span>
            </button>
          )}
        </div>
        <div className="flex bg-zinc-100 dark:bg-slate-900 p-1 rounded-xl border border-zinc-200 dark:border-slate-700">
          <button onClick={() => setUnitMode('field')} className={`px-4 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${unitMode === 'field' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-500'}`}>{t.unitField}</button>
          <button onClick={() => setUnitMode('metric')} className={`px-4 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all ${unitMode === 'metric' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-500'}`}>{t.unitMetric}</button>
        </div>
      </div>

      {/* SubTabs Navigation - 2-Row Responsive Multi-Pill Rack with 100% Visibility */}
      <div className="bg-slate-50/80 dark:bg-slate-900/40 p-2.5 sm:p-3 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabsConfig.map((tab, idx) => (
            <div key={tab.id} className={`relative flex items-center group/tab-item ${(tab.visible || isEditing) ? 'block' : 'hidden'}`}>
              {isEditing && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex gap-1 z-20 opacity-0 group-hover/tab-item:opacity-100 transition-opacity">
                  <button onClick={(e) => { e.stopPropagation(); toggleTab(tab.id); }} className={`p-1 rounded-full ${tab.visible ? 'bg-green-500' : 'bg-zinc-600'} text-white shadow-lg`}><Icon name={tab.visible ? "eye" : "eye-off"} size={8} /></button>
                  <button onClick={(e) => { e.stopPropagation(); moveTab(idx, -1); }} className="p-1 bg-zinc-700 rounded-full text-white shadow-lg"><Icon name="chevron-left" size={8} /></button>
                  <button onClick={(e) => { e.stopPropagation(); moveTab(idx, 1); }} className="p-1 bg-zinc-700 rounded-full text-white shadow-lg"><Icon name="chevron-right" size={8} /></button>
                </div>
              )}
              <button
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-[10.5px] sm:text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all border ${!tab.visible ? 'opacity-40 border-dashed bg-transparent' : ''} ${
                  activeSubTab === tab.id
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 border-halliburton-red shadow-md ring-2 ring-halliburton-red/30'
                    : 'bg-white dark:bg-slate-800/80 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-slate-700/80 hover:border-halliburton-red/60 hover:text-halliburton-red dark:hover:text-white'
                }`}
              >
                <Icon
                  name={tab.icon}
                  size={14}
                  className={activeSubTab === tab.id ? 'text-halliburton-red' : 'text-zinc-400 group-hover/tab-item:text-halliburton-red'}
                />
                <span>{getTabLabel(tab.id)}</span>
                {favCalculators.includes(tab.id) && (
                  <Icon name="star" size={11} className="text-amber-400 fill-amber-400 shrink-0" />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Content Sections */}
      {activeSubTab === 'volumetrics' ? (
        <WellboreVolumetrics lang={lang} unitMode={unitMode} />
      ) : activeSubTab === 'trip_sheet' ? (
        <TripSheetMonitor lang={lang} unitMode={unitMode} />
      ) : activeSubTab === 'solids_audit' ? (
        <SolidsControlAudit lang={lang} unitMode={unitMode} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Inputs Side */}
        <div className={`${activeSubTab === 'conv' ? 'lg:col-span-7' : 'lg:col-span-5'} bg-white dark:bg-slate-800/40 p-4 sm:p-6 lg:p-7 rounded-3xl card-shadow border border-zinc-200 dark:border-zinc-800/50`}>
          {activeSubTab === 'eng' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.hydroWellParams}</h4>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.hydroDensity} ({unitMode === 'field' ? 'ppg' : 'g/L'})</label>
                <input type="number" value={eng.dens} onChange={e => setEng({ ...eng, dens: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.hydroDepth} ({unitMode === 'field' ? (lang === 'es' ? 'pies' : 'feet') : (lang === 'es' ? 'metros' : 'meters')})</label>
                <input type="number" value={eng.depth} onChange={e => setEng({ ...eng, depth: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.hydroDiameter}</label>
                <input type="number" value={eng.diam} onChange={e => setEng({ ...eng, diam: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
            </div>
          )}

          {activeSubTab === 'conv' && (
            <div className="space-y-6">
              <div>
                <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest italic mb-1">{t.unitConvTitle}</h4>
                <p className="text-[10px] text-zinc-400 dark:text-zinc-500 font-bold uppercase tracking-wider leading-relaxed mb-6">
                  {t.unitConvDesc}
                </p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                {[
                  {
                    key: 'density',
                    title: t.unitConvDensity,
                    icon: 'droplet',
                    fields: [
                      { key: 'ppg', label: 'ppg' },
                      { key: 'sg', label: 'SG (g/cm³)' },
                      { key: 'gl', label: 'g/L' },
                      { key: 'lbft3', label: 'lb/ft³' }
                    ]
                  },
                  {
                    key: 'volume',
                    title: t.unitConvVolume,
                    icon: 'database',
                    fields: [
                      { key: 'bbl', label: 'bbl' },
                      { key: 'm3', label: 'm³' },
                      { key: 'gal', label: 'gal (US)' },
                      { key: 'L', label: 'Litros' }
                    ]
                  },
                  {
                    key: 'mass',
                    title: t.unitConvMass,
                    icon: 'scale',
                    fields: [
                      { key: 'lb', label: 'lb' },
                      { key: 'kg', label: 'kg' },
                      { key: 'tn', label: 'tn (met)' }
                    ]
                  },
                  {
                    key: 'pressure',
                    title: t.unitConvPressure,
                    icon: 'gauge',
                    fields: [
                      { key: 'psi', label: 'psi' },
                      { key: 'kgcm2', label: 'kg/cm²' },
                      { key: 'bar', label: 'bar' },
                      { key: 'kpa', label: 'kPa' }
                    ]
                  },
                  {
                    key: 'length',
                    title: t.unitConvLength,
                    icon: 'ruler',
                    fields: [
                      { key: 'ft', label: 'ft' },
                      { key: 'm', label: 'm' },
                      { key: 'inch', label: 'in (pulg)' },
                      { key: 'mm', label: 'mm' }
                    ]
                  },
                  {
                    key: 'flow',
                    title: t.unitConvFlow,
                    icon: 'wind',
                    fields: [
                      { key: 'gpm', label: 'gpm' },
                      { key: 'bpm', label: 'bpm' },
                      { key: 'lmin', label: 'L/min' },
                      { key: 'm3h', label: 'm³/h' }
                    ]
                  },
                  {
                    key: 'rop',
                    title: t.unitConvRop,
                    icon: 'zap',
                    fields: [
                      { key: 'mh', label: 'm/h' },
                      { key: 'fth', label: 'ft/h' },
                      { key: 'ftmin', label: 'ft/min' }
                    ]
                  },
                  {
                    key: 'temp',
                    title: t.unitConvTemp,
                    icon: 'thermometer',
                    fields: [
                      { key: 'f', label: '°F' },
                      { key: 'c', label: '°C' }
                    ]
                  },
                  {
                    key: 'yield',
                    title: t.unitConvYield,
                    icon: 'trending-up',
                    fields: [
                      { key: 'lb100ft2', label: 'lb/100ft²' },
                      { key: 'pa', label: 'Pa' }
                    ]
                  }
                ].map(cat => (
                  <div key={cat.key} className="bg-zinc-50/50 dark:bg-slate-900/30 p-5 rounded-[2.5rem] border border-zinc-150 dark:border-zinc-800/40 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center gap-2 border-b border-zinc-150 dark:border-zinc-800/30 pb-2 mb-4">
                      <Icon name={cat.icon} size={15} className="text-halliburton-red" />
                      <span className="text-[11px] font-black text-zinc-600 dark:text-zinc-400 uppercase tracking-widest">{cat.title}</span>
                    </div>
                    <div className="space-y-3">
                      {cat.fields.map(f => (
                        <div key={f.key} className="flex items-center justify-between gap-3">
                          <label className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-wider w-24 truncate">{f.label}</label>
                          <input
                            type="number"
                            value={conv[cat.key][f.key]}
                            onChange={e => updateConv(cat.key, f.key, e.target.value)}
                            className="w-full max-w-[140px] bg-white dark:bg-slate-950 border-2 border-zinc-200 dark:border-zinc-800 focus:border-halliburton-red focus:outline-none rounded-xl py-1 px-3 text-right font-black text-xs text-zinc-800 dark:text-white"
                            placeholder="0.00"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === 'barite' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between mb-6">
                <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest italic">{t.bariteWeightUpTitle}</h4>
                <div className="flex gap-2 bg-zinc-100 dark:bg-slate-900 p-1.5 rounded-2xl">
                  <button onClick={() => setBariteUnits({ ...bariteUnits, vol: bariteUnits.vol === 'm3' ? 'bbl' : 'm3' })} className="px-6 py-2.5 rounded-xl bg-zinc-800 text-white text-[11px] font-black uppercase shadow-lg hover:scale-105 transition-transform active:scale-95">{bariteUnits.vol}</button>
                  <button onClick={() => setBariteUnits({ ...bariteUnits, dens: bariteUnits.dens === 'ppg' ? 'gL' : 'ppg' })} className="px-6 py-2.5 rounded-xl bg-zinc-800 text-white text-[11px] font-black uppercase shadow-lg hover:scale-105 transition-transform active:scale-95">{bariteUnits.dens}</button>
                </div>
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.bariteInitialVol} ({bariteUnits.vol})</label>
                <input type="number" value={barite.vol} onChange={e => setBarite({ ...barite, vol: e.target.value })} className="w-full input-style text-xl font-bold" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.bariteCurrentDens} ({bariteUnits.dens})</label>
                  <input type="number" value={barite.d1} onChange={e => setBarite({ ...barite, d1: e.target.value })} className="w-full input-style" />
                </div>
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.bariteFinalDens} ({bariteUnits.dens})</label>
                  <input type="number" value={barite.d2} onChange={e => setBarite({ ...barite, d2: e.target.value })} className="w-full input-style" />
                </div>
              </div>
              <div>
                <label className="text-[13px] font-black text-halliburton-red uppercase tracking-widest mb-2 block">{t.bariteSg}</label>
                <input type="number" value={barite.sg} onChange={e => setBarite({ ...barite, sg: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="4.2" step="0.01" />
              </div>
            </div>
          )}

          {activeSubTab === 'slug' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.slugHeavyTitle}</h4>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.slugLengthSeca} ({unitMode === 'field' ? 'ft' : 'm'})</label>
                <input type="number" value={slug.lengthSeca} onChange={e => setSlug({ ...slug, lengthSeca: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.slugIdDp}</label>
                  <input type="number" value={slug.idDP} onChange={e => setSlug({ ...slug, idDP: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
                </div>
                <div>
                  <label className="text-[13px] font-black text-halliburton-red uppercase tracking-widest mb-2 block">{t.slugCapCalc}</label>
                  <div className="w-full bg-zinc-100 dark:bg-slate-900 rounded-xl p-3 text-sm font-black text-zinc-400 border border-zinc-200 dark:border-zinc-800 flex items-center h-[52px]">
                    {getSlugResult().currentCap || '0.000'} <small className="ml-1 opacity-50">{unitMode === 'field' ? 'bbl/ft' : 'm³/m'}</small>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.slugDensMud} ({unitMode === 'field' ? 'ppg' : 'g/L'})</label>
                  <input type="number" value={slug.densMud} onChange={e => setSlug({ ...slug, densMud: e.target.value })} className="w-full input-style" />
                </div>
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.slugDensSlug} ({unitMode === 'field' ? 'ppg' : 'g/L'})</label>
                  <input type="number" value={slug.densSlug} onChange={e => setSlug({ ...slug, densSlug: e.target.value })} className="w-full input-style" />
                </div>
              </div>
              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  onClick={() => setShowAdvancedSlug(!showAdvancedSlug)}
                  className="w-full flex justify-between items-center mb-2 group py-2"
                  type="button"
                >
                  <h5 className="text-[10px] font-black text-zinc-400 group-hover:text-halliburton-red uppercase tracking-[0.2em] transition-colors">{t.slugAdvFactors}</h5>
                  <div className={`p-1 rounded-lg transition-all ${showAdvancedSlug ? 'bg-halliburton-red text-white rotate-180' : 'bg-zinc-100 dark:bg-slate-800 text-zinc-400'}`}>
                    <Icon name="chevron-down" size={12} />
                  </div>
                </button>

                {showAdvancedSlug && (
                  <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase mb-2 block">{t.slugValveResist} ({unitMode === 'field' ? 'PSI' : 'kg/cm²'})</label>
                        <input type="number" value={slug.valveResist} onChange={e => setSlug({ ...slug, valveResist: e.target.value })} className="w-full input-style" placeholder="Resorte/Fricción" />
                      </div>
                      <div>
                        <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase mb-2 block">{t.slugMpdSbp} ({unitMode === 'field' ? 'PSI' : 'kg/cm²'})</label>
                        <input type="number" value={slug.mpdSBP} onChange={e => setSlug({ ...slug, mpdSBP: e.target.value })} className="w-full input-style" placeholder="Contrapresión" />
                      </div>
                    </div>
                    <div className="bg-zinc-100/50 dark:bg-slate-900/40 p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800 space-y-3">
                      <div className="flex gap-3">
                        <Icon name="info" size={14} className="text-halliburton-red shrink-0 mt-0.5" />
                        <p className="text-[10px] font-bold text-zinc-500 uppercase leading-normal">
                          {t.slugAdvTip1}
                        </p>
                      </div>
                      <div className="flex gap-3">
                        <Icon name="activity" size={14} className="text-blue-500 shrink-0 mt-0.5" />
                        <p className="text-[10px] font-bold text-zinc-500 uppercase leading-normal">
                          {t.slugAdvTip2}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                <div>
                  <label className="text-[13px] font-black text-halliburton-red uppercase tracking-widest mb-2 block">{t.slugSafetyMargin} ({unitMode === 'field' ? 'PSI' : 'kg/cm²'})</label>
                  <input type="number" value={slug.safetyPressure} onChange={e => setSlug({ ...slug, safetyPressure: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="200" />
                </div>
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.slugVolToPrepare} ({unitMode === 'field' ? 'bbl' : 'm³'})</label>
                  <input type="number" value={slug.volToPrepare} onChange={e => setSlug({ ...slug, volToPrepare: e.target.value })} className="w-full input-style" placeholder="Opcional" />
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'owr' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.owrTitle}</h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.owrVolWater}</label>
                  <input type="number" value={owr.vWater} onChange={e => setOwr({ ...owr, vWater: e.target.value })} className="w-full input-style text-xl font-bold" />
                </div>
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.owrVolOil}</label>
                  <input type="number" value={owr.vOil} onChange={e => setOwr({ ...owr, vOil: e.target.value })} className="w-full input-style text-xl font-bold" />
                </div>
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.owrVolSolids}</label>
                <div className="w-full bg-zinc-100 dark:bg-slate-900 rounded-2xl p-3 text-lg font-bold text-zinc-400 border border-zinc-200 dark:border-zinc-800 flex items-center h-[52px]">
                  {getOWRResult().solids} {getOWRResult().solids !== '-' && getOWRResult().solids !== 'Inválido' ? '%' : ''}
                </div>
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.owrVolCondition} ({unitMode === 'field' ? 'bbl' : 'm³'})</label>
                <input type="number" value={owr.volCondition} onChange={e => setOwr({ ...owr, volCondition: e.target.value })} className="w-full input-style text-xl font-bold" placeholder={unitMode === 'field' ? 'Ej: 1000' : 'Ej: 150'} />
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block italic text-halliburton-red">{t.owrTargetRatio}</label>
                <div className="flex gap-2 mb-3">
                  {['70', '75', '80', '85', '90'].map(r => (
                    <button type="button" tabIndex={-1} key={r} onClick={() => setOwr({ ...owr, targetRatio: r })} className={`flex-1 py-3 rounded-xl text-[10px] font-black transition-all border ${owr.targetRatio === r ? 'bg-halliburton-red text-white border-halliburton-red shadow-lg' : 'bg-zinc-50 dark:bg-slate-900 text-zinc-400 border-zinc-200 dark:border-zinc-800'}`}>
                      {r}/{100 - r}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 bg-zinc-50 dark:bg-slate-900/40 p-4 rounded-3xl border border-zinc-150 dark:border-zinc-800/50">
                  <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest flex-1">{lang === 'es' ? 'Personalizado (% Aceite)' : 'Custom (% Oil)'}</span>
                  <input
                    type="number"
                    min="50"
                    max="99"
                    value={owr.targetRatio}
                    onChange={e => setOwr({ ...owr, targetRatio: e.target.value })}
                    className="w-24 bg-white dark:bg-slate-950 border-2 border-zinc-250 dark:border-zinc-800 focus:border-halliburton-red focus:outline-none rounded-xl py-1 text-center font-black text-sm text-zinc-800 dark:text-white"
                    placeholder="80"
                  />
                  <span className="text-xs font-black text-zinc-400">{owr.targetRatio || '0'}/{100 - (parseFloat(owr.targetRatio) || 0)}</span>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'pfmf' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.pfMfTitle}</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.pfMfPf}</label>
                  <input type="number" value={titration.pf} onChange={e => setTitration({ ...titration, pf: e.target.value })} className="w-full input-style text-xl font-bold" />
                </div>
                <div>
                  <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.pfMfMf}</label>
                  <input type="number" value={titration.mf} onChange={e => setTitration({ ...titration, mf: e.target.value })} className="w-full input-style text-xl font-bold" />
                </div>
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.pfMfCa}</label>
                <input type="number" value={titration.ca} onChange={e => setTitration({ ...titration, ca: e.target.value })} className="w-full input-style text-xl font-bold" />
              </div>
              <div className="p-5 bg-blue-50 dark:bg-blue-900/10 rounded-3xl border border-blue-100 dark:border-blue-900/20 text-[10px] leading-relaxed text-blue-800 dark:text-blue-300 font-bold uppercase tracking-wider">
                <Icon name="info" size={12} className="inline mr-2" />
                {t.pfMfNotice}
              </div>
            </div>
          )}

          {activeSubTab === 'fit' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.fitTitle}</h4>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.fitTargetEmy} ({unitMode === 'field' ? 'ppg' : 'g/L'})</label>
                <input type="number" value={fit.targetEMW} onChange={e => setFit({ ...fit, targetEMW: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.fitCurrentMw} ({unitMode === 'field' ? 'ppg' : 'g/L'})</label>
                <input type="number" value={fit.currentMW} onChange={e => setFit({ ...fit, currentMW: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.fitShoeTvd} ({unitMode === 'field' ? 'ft' : 'm'})</label>
                <input type="number" value={fit.shoeTVD} onChange={e => setFit({ ...fit, shoeTVD: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div className="p-5 bg-zinc-50 dark:bg-slate-900/60 rounded-3xl border border-zinc-100 dark:border-zinc-800/50 text-[10px] leading-relaxed text-zinc-500 font-bold uppercase tracking-wider">
                <Icon name="activity" size={12} className="inline mr-2" />
                {t.fitNotice}
              </div>
            </div>
          )}

          {activeSubTab === 'mixing' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between mb-6">
                <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest italic">{t.mixTitle}</h4>
                <div className="flex gap-2 bg-zinc-100 dark:bg-slate-900 p-1.5 rounded-2xl">
                  <button onClick={() => setMixUnits({ ...mixUnits, vol: mixUnits.vol === 'm3' ? 'bbl' : 'm3' })} className="px-6 py-2.5 rounded-xl bg-zinc-800 text-white text-[11px] font-black uppercase shadow-lg hover:scale-105 transition-transform active:scale-95">{mixUnits.vol}</button>
                  <button onClick={() => setMixUnits({ ...mixUnits, dens: mixUnits.dens === 'ppg' ? 'gL' : 'ppg' })} className="px-6 py-2.5 rounded-xl bg-zinc-800 text-white text-[11px] font-black uppercase shadow-lg hover:scale-105 transition-transform active:scale-95">{mixUnits.dens}</button>
                </div>
              </div>
              <div className="space-y-4">
                {mix.map((f, i) => (
                  <div key={i} className="grid grid-cols-2 gap-4 p-5 bg-zinc-50 dark:bg-slate-900/60 rounded-[2rem] border-2 border-zinc-100 dark:border-zinc-800 shadow-sm relative group/fluid">
                    <div>
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">Vol {i + 1} ({mixUnits.vol})</label>
                      <input type="number" value={f.vol} onChange={e => {
                        const newMix = [...mix];
                        newMix[i].vol = e.target.value;
                        setMix(newMix);
                      }} className="w-full bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl p-3 text-sm font-bold focus:border-halliburton-red outline-none transition-all shadow-inner" />
                    </div>
                    <div>
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">Dens {i + 1} ({mixUnits.dens})</label>
                      <input type="number" value={f.dens} onChange={e => {
                        const newMix = [...mix];
                        newMix[i].dens = e.target.value;
                        setMix(newMix);
                      }} className="w-full bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl p-3 text-sm font-bold focus:border-halliburton-red outline-none transition-all shadow-inner" />
                    </div>
                    {mix.length > 2 && (
                      <button
                        onClick={() => setMix(mix.filter((_, idx) => idx !== i))}
                        className="absolute -right-2 -top-2 w-6 h-6 bg-red-500 text-white rounded-full opacity-0 group-hover/fluid:opacity-100 transition-opacity flex items-center justify-center shadow-lg"
                      >
                        <Icon name="x" size={12} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  onClick={addMixingFluid}
                  className="w-full py-4 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-[2rem] text-zinc-400 hover:text-halliburton-red hover:border-halliburton-red transition-all flex items-center justify-center gap-2 font-black uppercase text-[10px] tracking-widest"
                >
                  <Icon name="plus" size={16} />
                  {t.mixAddFluid}
                </button>

                <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800/50 space-y-4">
                  <h5 className="text-[12px] font-black text-halliburton-red uppercase tracking-widest italic">{t.bariteWeightUpTitle} (Opcional)</h5>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.mixTargetDens} ({mixUnits.dens})</label>
                      <input
                        type="number"
                        value={mixTargetDens}
                        onChange={e => setMixTargetDens(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl p-3 text-sm font-bold focus:border-halliburton-red outline-none transition-all shadow-inner"
                        placeholder="Ej: 10.0"
                      />
                    </div>
                    <div>
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.mixBariteSg}</label>
                      <input
                        type="number"
                        value={mixBariteSg}
                        onChange={e => setMixBariteSg(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl p-3 text-sm font-bold focus:border-halliburton-red outline-none transition-all shadow-inner"
                        placeholder="4.2"
                        step="0.01"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'lgs' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.lgsTitle}</h4>
              <div>
                <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.lgsInitialVol} ({unitMode === 'field' ? 'bbl' : 'm³'})</label>
                <input type="number" value={lgs.v1} onChange={e => setLgs({ ...lgs, v1: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.00" />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.lgsCurrent}</label>
                  <input type="number" value={lgs.c1} onChange={e => setLgs({ ...lgs, c1: e.target.value })} className="w-full input-style text-center" placeholder="7.0" />
                </div>
                <div>
                  <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.lgsDiluent}</label>
                  <input type="number" value={lgs.c2} onChange={e => setLgs({ ...lgs, c2: e.target.value })} className="w-full input-style text-center" placeholder="2.9" />
                </div>
                <div>
                  <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.lgsTarget}</label>
                  <input type="number" value={lgs.cf} onChange={e => setLgs({ ...lgs, cf: e.target.value })} className="w-full input-style text-center" placeholder="3.5" />
                </div>
              </div>
              <div className="p-5 bg-zinc-50 dark:bg-slate-900/60 rounded-3xl border border-zinc-100 dark:border-zinc-800/50 text-[10px] leading-relaxed text-zinc-500 font-bold uppercase tracking-wider">
                <Icon name="activity" size={12} className="inline mr-2" />
                {t.lgsNotice}
              </div>
            </div>
          )}

          {activeSubTab === 'lgs_retort' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest italic">{t.retortTitle}</h4>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(lang === 'es' ? '¿Restablecer los datos de Retorta y Titulación a los valores iniciales de fábrica?' : 'Reset Retort and Titration data to initial factory defaults?')) {
                      setLgsRetort({
                        vWater: '30',
                        vOil: '50',
                        mudWeight: unitMode === 'metric' ? '1200' : '10.0',
                        mlAgNo3: '12.0',
                        normality: '0.282',
                        mlSample: '2.0',
                        mlEdta: '2.5',
                        mlSampleCa: '2.0',
                        sgLgs: '2.60',
                        sgBarite: '4.20',
                        sgOil: '0.84',
                        hasBarite: true
                      });
                    }
                  }}
                  className="px-3 py-1 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-500 rounded-lg text-[10px] font-bold uppercase transition-colors"
                  title={lang === 'es' ? 'Volver a los valores iniciales por defecto' : 'Reset to default values'}
                >
                  <Icon name="refresh-ccw" size={11} className="inline mr-1" />
                  {lang === 'es' ? 'Restablecer Valores' : 'Reset Values'}
                </button>
              </div>
              
              {/* Section 1: Retorta */}
              <div className="space-y-4">
                <h5 className="text-[11px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-zinc-100 dark:border-zinc-800 pb-1">{t.retortDataHeader}</h5>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.owrVolWater} (Vw)</label>
                    <input type="number" value={lgsRetort.vWater} onChange={e => setLgsRetort({ ...lgsRetort, vWater: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="30" />
                  </div>
                  <div>
                    <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.owrVolOil} (Vo)</label>
                    <input type="number" value={lgsRetort.vOil} onChange={e => setLgsRetort({ ...lgsRetort, vOil: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="50" />
                  </div>
                </div>
                <div>
                  <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{lang === 'es' ? 'Densidad Lodo' : 'Mud Weight'} ({unitMode === 'field' ? 'ppg' : 'g/L'})</label>
                  <input type="number" value={lgsRetort.mudWeight} onChange={e => setLgsRetort({ ...lgsRetort, mudWeight: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="10.0" />
                </div>
              </div>

              {/* Section 2: Titulaciones */}
              <div className="space-y-6 pt-2">
                <h5 className="text-[11px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-zinc-100 dark:border-zinc-800 pb-1">{lang === 'es' ? '2. Titulaciones y Reactivos' : '2. Titrations & Reagents'}</h5>
                
                {/* 2.1 Cloruros */}
                <div className="space-y-4 bg-zinc-50/40 dark:bg-slate-900/20 p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800/40">
                  <h6 className="text-[11px] font-black text-halliburton-red uppercase tracking-wider">{t.retortTitrationClHeader}</h6>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">mL AgNO₃</label>
                      <input type="number" value={lgsRetort.mlAgNo3} onChange={e => setLgsRetort({ ...lgsRetort, mlAgNo3: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="12.0" />
                    </div>
                    <div>
                      <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{lang === 'es' ? 'mL Muestra Lodo' : 'mL Mud Sample'}</label>
                      <input type="number" value={lgsRetort.mlSample} onChange={e => setLgsRetort({ ...lgsRetort, mlSample: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="2.0" />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">Normalidad AgNO₃ (N)</label>
                    <div className="flex gap-2">
                      {['0.0282', '0.282'].map(norm => (
                        <button
                          key={norm}
                          type="button"
                          onClick={() => setLgsRetort({ ...lgsRetort, normality: norm })}
                          className={`flex-1 py-2.5 rounded-xl text-[10px] font-black transition-all border ${lgsRetort.normality === norm ? 'bg-zinc-900 text-white border-zinc-900 shadow-md ring-2 ring-halliburton-red/10' : 'bg-zinc-50 dark:bg-slate-900 text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-halliburton-red'}`}
                        >
                          {norm} N
                        </button>
                      ))}
                      <input
                        type="number"
                        value={['0.0282', '0.282'].includes(lgsRetort.normality) ? '' : lgsRetort.normality}
                        onChange={e => setLgsRetort({ ...lgsRetort, normality: e.target.value })}
                        placeholder="Otra..."
                        className="w-24 bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl px-2 text-center text-sm font-bold focus:border-halliburton-red outline-none transition-all"
                        step="0.0001"
                      />
                    </div>
                  </div>
                </div>

                {/* 2.2 Calcio */}
                <div className="space-y-4 bg-zinc-50/40 dark:bg-slate-900/20 p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800/40">
                  <h6 className="text-[11px] font-black text-halliburton-red uppercase tracking-wider">{t.retortTitrationCaHeader}</h6>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.retortEdtaVol}</label>
                      <input type="number" value={lgsRetort.mlEdta} onChange={e => setLgsRetort({ ...lgsRetort, mlEdta: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="2.5" />
                    </div>
                    <div>
                      <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.retortSampleCaVol}</label>
                      <input type="number" value={lgsRetort.mlSampleCa} onChange={e => setLgsRetort({ ...lgsRetort, mlSampleCa: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="2.0" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Sólidos */}
              <div className="space-y-4 pt-2">
                <h5 className="text-[11px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-zinc-100 dark:border-zinc-800 pb-1">{t.retortSolidProperties}</h5>
                <div className="flex items-center gap-3 py-1">
                  <input
                    type="checkbox"
                    id="hasBarite"
                    checked={lgsRetort.hasBarite}
                    onChange={e => setLgsRetort({ ...lgsRetort, hasBarite: e.target.checked })}
                    className="w-5 h-5 accent-halliburton-red rounded border-zinc-300 dark:border-zinc-700"
                  />
                  <label htmlFor="hasBarite" className="text-[12px] font-black text-zinc-700 dark:text-zinc-300 uppercase tracking-widest cursor-pointer select-none">
                    {t.retortContainsBarite}
                  </label>
                </div>
                <div className={`grid ${lgsRetort.hasBarite ? 'grid-cols-3' : 'grid-cols-2'} gap-4`}>
                  <div>
                    <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.retortSgLgs}</label>
                    <input type="number" value={lgsRetort.sgLgs} onChange={e => setLgsRetort({ ...lgsRetort, sgLgs: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="2.60" step="0.01" />
                  </div>
                  {lgsRetort.hasBarite && (
                    <div>
                      <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.retortSgBarite}</label>
                      <input type="number" value={lgsRetort.sgBarite} onChange={e => setLgsRetort({ ...lgsRetort, sgBarite: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="4.20" step="0.01" />
                    </div>
                  )}
                  <div>
                    <label className="text-[12px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.retortSgNaf}</label>
                    <input type="number" value={lgsRetort.sgOil} onChange={e => setLgsRetort({ ...lgsRetort, sgOil: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="0.84" step="0.01" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'rheology' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex justify-between items-center mb-4">
                <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest italic">{t.rheoFixedParams}</h4>
                <span className="text-[10px] text-zinc-400 font-black uppercase tracking-widest">{t.rheoApiUnits}</span>
              </div>

              {/* Conmutador de Modo de Entrada */}
              <div className="bg-zinc-50 dark:bg-slate-900/60 p-1 rounded-2xl border border-zinc-100 dark:border-zinc-800/50 flex mb-2">
                <button
                  type="button"
                  onClick={() => setRheoInputMode('params')}
                  className={`flex-1 py-2 text-[9px] font-black uppercase tracking-wider rounded-xl transition-all ${
                    rheoInputMode === 'params'
                      ? 'bg-halliburton-red text-white shadow-md'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {t.rheoInputModeParams}
                </button>
                <button
                  type="button"
                  onClick={() => setRheoInputMode('readings')}
                  className={`flex-1 py-2 text-[9px] font-black uppercase tracking-wider rounded-xl transition-all ${
                    rheoInputMode === 'readings'
                      ? 'bg-halliburton-red text-white shadow-md'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {t.rheoInputModeReadings}
                </button>
              </div>

              {rheoInputMode === 'params' ? (
                <div className="space-y-6">
                  {/* VP */}
                  <div className="bg-zinc-50 dark:bg-slate-900/40 p-4 rounded-3xl border border-zinc-100 dark:border-zinc-800/50">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                        {t.rheoPlasticVisc} <span className="text-halliburton-red">({lang === 'es' ? 'VP' : 'PV'})</span>
                      </label>
                      <span className="text-[10px] font-bold text-zinc-400">cP</span>
                    </div>
                    <div className="flex gap-3 items-center">
                      <button type="button" tabIndex={-1} onClick={() => setRheo(prev => ({ ...prev, vp: Math.max(1, (parseFloat(prev.vp) || 0) - 1).toString() }))} className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center">-</button>
                      <input type="range" min="1" max="100" value={parseFloat(rheo.vp) || 20} onChange={e => setRheo(prev => ({ ...prev, vp: e.target.value }))} className="flex-1 h-1.5 bg-zinc-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-halliburton-red" />
                      <button type="button" tabIndex={-1} onClick={() => setRheo(prev => ({ ...prev, vp: Math.min(100, (parseFloat(prev.vp) || 0) + 1).toString() }))} className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center">+</button>
                      <input type="number" min="1" max="100" value={rheo.vp} onChange={e => setRheo(prev => ({ ...prev, vp: e.target.value }))} className="w-18 bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl py-2 text-center font-bold text-zinc-800 dark:text-white focus:border-halliburton-red focus:outline-none" />
                    </div>
                  </div>

                  {/* YP */}
                  <div className="bg-zinc-50 dark:bg-slate-900/40 p-4 rounded-3xl border border-zinc-100 dark:border-zinc-800/50">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                        {t.rheoYieldPoint} <span className="text-halliburton-red">(YP)</span>
                      </label>
                      <span className="text-[10px] font-bold text-zinc-400">lb/100ft²</span>
                    </div>
                    <div className="flex gap-3 items-center">
                      <button type="button" tabIndex={-1} onClick={() => setRheo(prev => ({ ...prev, yp: Math.max(1, (parseFloat(prev.yp) || 0) - 1).toString() }))} className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center">-</button>
                      <input type="range" min="1" max="100" value={parseFloat(rheo.yp) || 15} onChange={e => setRheo(prev => ({ ...prev, yp: e.target.value }))} className="flex-1 h-1.5 bg-zinc-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-halliburton-red" />
                      <button type="button" tabIndex={-1} onClick={() => setRheo(prev => ({ ...prev, yp: Math.min(100, (parseFloat(prev.yp) || 0) + 1).toString() }))} className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center">+</button>
                      <input type="number" min="1" max="100" value={rheo.yp} onChange={e => setRheo(prev => ({ ...prev, yp: e.target.value }))} className="w-18 bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl py-2 text-center font-bold text-zinc-800 dark:text-white focus:border-halliburton-red focus:outline-none" />
                    </div>
                  </div>

                  {/* Tau0 */}
                  <div className="bg-zinc-50 dark:bg-slate-900/40 p-4 rounded-3xl border border-zinc-100 dark:border-zinc-800/50">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-[13px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                        {t.rheoTrueYield} <span className="text-halliburton-red">(τ₀)</span>
                      </label>
                      <span className="text-[10px] font-bold text-zinc-400">lb/100ft²</span>
                    </div>
                    <div className="flex gap-3 items-center">
                      <button type="button" tabIndex={-1} onClick={() => setRheo(prev => ({ ...prev, tau0: Math.max(0, (parseFloat(prev.tau0) || 0) - 1).toString() }))} className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center">-</button>
                      <input type="range" min="0" max="80" value={parseFloat(rheo.tau0) || 6} onChange={e => setRheo(prev => ({ ...prev, tau0: e.target.value }))} className="flex-1 h-1.5 bg-zinc-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-halliburton-red" />
                      <button type="button" tabIndex={-1} onClick={() => setRheo(prev => ({ ...prev, tau0: Math.min(80, (parseFloat(prev.tau0) || 0) + 1).toString() }))} className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center">+</button>
                      <input type="number" min="0" max="80" value={rheo.tau0} onChange={e => setRheo(prev => ({ ...prev, tau0: e.target.value }))} className="w-18 bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl py-2 text-center font-bold text-zinc-800 dark:text-white focus:border-halliburton-red focus:outline-none" />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 pt-2">
                  {[
                    { key: 'theta600', label: t.rheoFann600, limit: 150 },
                    { key: 'theta300', label: t.rheoFann300, limit: 150 },
                    { key: 'theta200', label: t.rheoFann200, limit: 150 },
                    { key: 'theta100', label: t.rheoFann100, limit: 150 },
                    { key: 'theta6', label: t.rheoFann6, limit: 100 },
                    { key: 'theta3', label: t.rheoFann3, limit: 100 }
                  ].map(field => (
                    <div key={field.key} className="bg-zinc-50 dark:bg-slate-900/40 p-3 rounded-2xl border border-zinc-100 dark:border-zinc-800/50">
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-wider truncate" title={field.label}>
                          {field.label}
                        </label>
                        <span className="text-[8px] font-bold text-zinc-400">° (dial)</span>
                      </div>
                      <div className="flex gap-2 items-center">
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => setRheoReadings(prev => ({
                            ...prev,
                            [field.key]: Math.max(0, (parseFloat(prev[field.key]) || 0) - 1).toString()
                          }))}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center text-xs"
                        >-</button>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max={field.limit}
                          value={rheoReadings[field.key]}
                          onChange={e => setRheoReadings(prev => ({ ...prev, [field.key]: e.target.value }))}
                          onBlur={e => {
                            const num = parseFloat(e.target.value);
                            if (Number.isFinite(num)) {
                              setRheoReadings(prev => ({ ...prev, [field.key]: String(Math.max(0, Math.round(num))) }));
                            }
                          }}
                          className="flex-1 min-w-0 bg-white dark:bg-slate-800 border-2 border-zinc-200 dark:border-zinc-700 rounded-lg py-1 text-center font-bold text-zinc-800 dark:text-white focus:border-halliburton-red focus:outline-none text-xs"
                        />
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => setRheoReadings(prev => ({
                            ...prev,
                            [field.key]: Math.min(field.limit, (parseFloat(prev[field.key]) || 0) + 1).toString()
                          }))}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold transition-all hover:bg-zinc-100 dark:hover:bg-slate-700 flex items-center justify-center text-xs"
                        >+</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Validaciones matemáticas alerta */}
              {getRheologyResult().hasAlert && (
                <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-[2rem] text-[10px] font-bold text-orange-400 uppercase tracking-widest leading-relaxed flex gap-2">
                  <Icon name="alert-triangle" size={14} className="shrink-0 mt-0.5" />
                  <span>{t.rheoAlert.replace('{limit}', (getRheologyResult().vp + getRheologyResult().yp).toString()).replace('{val}', getRheologyResult().adjustedTau0.toFixed(1))}</span>
                </div>
              )}

              {rheoInputMode === 'readings' && getRheologyResult().isReadingInverted && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-[2rem] text-[10px] font-bold text-red-400 uppercase tracking-widest leading-relaxed flex gap-2">
                  <Icon name="alert-circle" size={14} className="shrink-0 mt-0.5" />
                  <span>{t.rheoReadingError}</span>
                </div>
              )}

              {/* Validaciones matemáticas alerta */}
              {getRheologyResult().hasAlert && (
                <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-[2rem] text-[10px] font-bold text-orange-400 uppercase tracking-widest leading-relaxed flex gap-2">
                  <Icon name="alert-triangle" size={14} className="shrink-0 mt-0.5" />
                  <span>{t.rheoAlert.replace('{limit}', (getRheologyResult().vp + getRheologyResult().yp).toString()).replace('{val}', getRheologyResult().adjustedTau0.toFixed(1))}</span>
                </div>
              )}

              {/* H-B Constantes */}
              <div className="bg-zinc-50 dark:bg-slate-900/40 border border-zinc-100 dark:border-zinc-800/50 rounded-[2.5rem] p-6 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-xs font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                    <Icon name="trending-up" size={14} className="text-emerald-500" />
                    {t.rheoIndexHeader}
                  </h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider border ${
                    getRheologyResult().profileTypeKey === 'rheoProfileTypeHeavy'
                      ? 'bg-red-500/10 text-red-500 border-red-500/20 dark:bg-red-500/20'
                      : getRheologyResult().profileTypeKey === 'rheoProfileTypeHighYield'
                      ? 'bg-amber-500/10 text-amber-500 border-amber-500/20 dark:bg-amber-500/20'
                      : getRheologyResult().profileTypeKey === 'rheoProfileTypeLight'
                      ? 'bg-sky-500/10 text-sky-500 border-sky-500/20 dark:bg-sky-500/20'
                      : 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20 dark:bg-zinc-500/20'
                  }`}>
                    {t[getRheologyResult().profileTypeKey]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-950 p-4 rounded-3xl border border-zinc-100 dark:border-zinc-800/50 shadow-sm flex flex-col justify-between">
                    <div>
                      <span className="text-[9px] text-zinc-400 font-black uppercase tracking-wider">{t.rheoIndexN}</span>
                      <h5 className="text-2xl font-black italic text-zinc-800 dark:text-white mt-1">{getRheologyResult().n.toFixed(3)}</h5>
                    </div>
                    <span className={`text-[8px] font-black uppercase mt-2 ${getRheologyResult().n < 1 ? 'text-emerald-500' : getRheologyResult().n === 1 ? 'text-zinc-400' : 'text-amber-500'}`}>
                      {getRheologyResult().n < 1 ? t.rheoModelPseudoplastic : getRheologyResult().n === 1 ? t.rheoModelNewtonian : t.rheoModelDilatant}
                    </span>
                  </div>
                  <div className="bg-white dark:bg-slate-950 p-4 rounded-3xl border border-zinc-100 dark:border-zinc-800/50 shadow-sm">
                    <span className="text-[9px] text-zinc-400 font-black uppercase tracking-wider">{t.rheoIndexK}</span>
                    <h5 className="text-2xl font-black italic text-zinc-800 dark:text-white mt-1">{getRheologyResult().k.toFixed(4)}</h5>
                    <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-tight block mt-2">lb/100ft²·sⁿ</span>
                  </div>
                </div>

                {rheoInputMode === 'readings' && (() => {
                  const t600 = parseFloat(rheoReadings.theta600) || 0;
                  const t300 = parseFloat(rheoReadings.theta300) || 0;
                  const t6 = parseFloat(rheoReadings.theta6) || 0;
                  const t3 = parseFloat(rheoReadings.theta3) || 0;
                  const calcVp = Math.max(0, t600 - t300);
                  const calcYp = Math.max(0, t300 - calcVp);
                  const calcTau0 = Math.max(0, 2 * t3 - t6);
                  const formatVal = (v) => Number.isInteger(v) ? v : v.toFixed(1);

                  return (
                    <div className="pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60 space-y-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block">
                        {t.rheoCalcParamsHeader || (lang === 'es' ? 'Parámetros Calculados' : 'Calculated Parameters')}
                      </span>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="bg-white dark:bg-slate-950 p-3 rounded-2xl border border-zinc-100 dark:border-zinc-800/50 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex justify-between items-center mb-0.5">
                              <span className="text-[9px] text-zinc-400 font-black uppercase tracking-wider truncate" title={t.rheoPlasticVisc}>{t.rheoPlasticVisc}</span>
                              <span className="text-[9px] font-black text-halliburton-red shrink-0">({lang === 'es' ? 'VP' : 'PV'})</span>
                            </div>
                            <h5 className="text-xl font-black italic text-zinc-800 dark:text-white mt-1">{formatVal(calcVp)}</h5>
                          </div>
                          <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-tight block mt-1.5">cP</span>
                        </div>

                        <div className="bg-white dark:bg-slate-950 p-3 rounded-2xl border border-zinc-100 dark:border-zinc-800/50 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex justify-between items-center mb-0.5">
                              <span className="text-[9px] text-zinc-400 font-black uppercase tracking-wider truncate" title={t.rheoYieldPoint}>{t.rheoYieldPoint}</span>
                              <span className="text-[9px] font-black text-halliburton-red shrink-0">(YP)</span>
                            </div>
                            <h5 className="text-xl font-black italic text-zinc-800 dark:text-white mt-1">{formatVal(calcYp)}</h5>
                          </div>
                          <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-tight block mt-1.5">lb/100ft²</span>
                        </div>

                        <div className="bg-white dark:bg-slate-950 p-3 rounded-2xl border border-zinc-100 dark:border-zinc-800/50 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex justify-between items-center mb-0.5">
                              <span className="text-[9px] text-zinc-400 font-black uppercase tracking-wider truncate" title={t.rheoTrueYield}>{t.rheoTrueYield}</span>
                              <span className="text-[9px] font-black text-halliburton-red shrink-0">(τ₀)</span>
                            </div>
                            <h5 className="text-xl font-black italic text-zinc-800 dark:text-white mt-1">{formatVal(calcTau0)}</h5>
                          </div>
                          <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-tight block mt-1.5">lb/100ft²</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {activeSubTab === 'wps_adjust' && (
            <div className="space-y-6">
              <h4 className="text-[14px] font-black text-halliburton-red uppercase tracking-widest mb-4 italic">{t.wpsAdjustTitle}</h4>
              
              {/* Grupo 1: Geometría y Sistema */}
              <div className="space-y-4">
                <h5 className="text-[11px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-zinc-100 dark:border-zinc-800 pb-1">{lang === 'es' ? '1. Parámetros del Sistema' : '1. System Parameters'}</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustSysVol} ({unitMode === 'field' ? 'bbl' : 'm³'})</label>
                    <input type="number" value={wpsAdj.systemVol} onChange={e => setWpsAdj({ ...wpsAdj, systemVol: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="1000" />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustMudWeight} ({unitMode === 'field' ? 'ppg' : 'SG'})</label>
                    <input type="number" value={wpsAdj.mudWeight} onChange={e => setWpsAdj({ ...wpsAdj, mudWeight: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="12.0" />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustDieselDensity} ({unitMode === 'field' ? 'ppg' : 'SG'})</label>
                    <input type="number" value={wpsAdj.dieselDensity} onChange={e => setWpsAdj({ ...wpsAdj, dieselDensity: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="7.0" />
                  </div>
                </div>
              </div>

              {/* Grupo 2: Salinidad y Retorta */}
              <div className="space-y-4 pt-2">
                <h5 className="text-[11px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-zinc-100 dark:border-zinc-800 pb-1">{lang === 'es' ? '2. Salinidad y Retorta' : '2. Salinity & Retort'}</h5>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustCurrentWps} (ppm)</label>
                    <input type="number" value={wpsAdj.currentWps} onChange={e => setWpsAdj({ ...wpsAdj, currentWps: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="250000" />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustDesiredWps} (ppm)</label>
                    <input type="number" value={wpsAdj.desiredWps} onChange={e => setWpsAdj({ ...wpsAdj, desiredWps: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="200000" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustRetortWater} (%)</label>
                    <input type="number" value={wpsAdj.retortWater} onChange={e => setWpsAdj({ ...wpsAdj, retortWater: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="15" />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustRetortOil} (%)</label>
                    <input type="number" value={wpsAdj.retortOil} onChange={e => setWpsAdj({ ...wpsAdj, retortOil: e.target.value })} className="w-full input-style text-xl font-bold" placeholder="70" />
                  </div>
                </div>
              </div>

              {/* Grupo 3: Sal y Parámetros Químicos */}
              <div className="space-y-4 pt-2">
                <h5 className="text-[11px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-zinc-100 dark:border-zinc-800 pb-1">{lang === 'es' ? '3. Aditivos y Ajustes' : '3. Additives & Settings'}</h5>
                <div className={`grid grid-cols-1 ${unitMode === 'field' ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustSaltPurity} (%)</label>
                    <input type="number" value={wpsAdj.saltPurity} onChange={e => setWpsAdj({ ...wpsAdj, saltPurity: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="97" />
                  </div>
                  <div>
                    <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustSaltSack} ({unitMode === 'field' ? 'lb' : 'kg'})</label>
                    <input type="number" value={wpsAdj.sackWeightSalt} onChange={e => setWpsAdj({ ...wpsAdj, sackWeightSalt: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="80" />
                  </div>
                  {unitMode === 'field' && (
                    <div>
                      <label className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-2 block">{t.wpsAdjustBariteSack} (lb)</label>
                      <input type="number" value={wpsAdj.sackWeightBarite} onChange={e => setWpsAdj({ ...wpsAdj, sackWeightBarite: e.target.value })} className="w-full input-style text-lg font-bold" placeholder="100" />
                    </div>
                  )}
                </div>
                
                <div className="flex flex-col gap-4 bg-zinc-50 dark:bg-slate-900/60 p-5 rounded-3xl border border-zinc-100 dark:border-zinc-800/60 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">{t.wpsAdjustMaintainOwr}</span>
                    <input
                      type="checkbox"
                      checked={wpsAdj.maintainOwr}
                      onChange={e => setWpsAdj({ ...wpsAdj, maintainOwr: e.target.checked })}
                      className="w-5 h-5 rounded border-zinc-300 text-halliburton-red focus:ring-halliburton-red cursor-pointer"
                    />
                  </div>
                  {wpsAdj.maintainOwr && (
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <span className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
                        {t.wpsAdjustTargetOwr} ({lang === 'en' ? '% Oil' : '% Aceite'})
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          min="50"
                          max="99"
                          value={wpsAdj.targetOilRatio}
                          onChange={e => setWpsAdj({ ...wpsAdj, targetOilRatio: e.target.value })}
                          className="w-20 bg-white dark:bg-slate-950 border-2 border-zinc-200 dark:border-zinc-800 focus:border-halliburton-red focus:outline-none rounded-xl py-1 text-center font-black text-xs text-zinc-850 dark:text-white"
                          placeholder="80"
                        />
                        <span className="text-xs font-black text-zinc-450 dark:text-zinc-400">{wpsAdj.targetOilRatio}/{100 - (parseFloat(wpsAdj.targetOilRatio) || 0)}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Results Side */}
        <div className={`${activeSubTab === 'conv' ? 'lg:col-span-5' : 'lg:col-span-7'} space-y-6`}>
          {activeSubTab === 'eng' && (
            <>
              <div className="bg-gradient-to-br from-halliburton-red to-[#a30000] p-6 sm:p-7 rounded-3xl text-white shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="droplet" size={80} /></div>
                <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-60">{t.hydroPressure}</span>
                <div className="flex items-baseline gap-2 mt-2">
                  <h5 className="text-7xl font-black italic">
                    {unitMode === 'field' ? getHydrostatic() : psiToKgCm2(getHydrostatic()).toFixed(2)}
                  </h5>
                  <span className="text-xl font-bold opacity-60 italic uppercase tracking-tighter">
                    {unitMode === 'field' ? 'PSI' : 'kg/cm²'}
                  </span>
                </div>
                <div className="mt-4 pt-4 border-t border-white/10 text-[10px] font-bold uppercase tracking-widest opacity-80 italic">
                  Eq: {unitMode === 'field' ? psiToKgCm2(getHydrostatic()).toFixed(2) + ' kg/cm²' : getHydrostatic() + ' PSI'}
                </div>
              </div>
              <div className="bg-zinc-900 p-6 sm:p-7 rounded-3xl text-white shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="database" size={80} /></div>
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500">{t.hydroCapacity}</span>
                <div className="flex items-baseline gap-2 mt-2">
                  <h5 className="text-5xl font-black italic">{((eng.diam ** 2) / 1029.4 * (unitMode === 'field' ? 1 : 0.158987 / 0.3048)).toFixed(5)}</h5>
                  <span className="text-lg font-bold text-halliburton-red italic uppercase tracking-tighter">{unitMode === 'field' ? 'bbl/ft' : 'm³/m'}</span>
                </div>
              </div>
            </>
          )}

          {activeSubTab === 'barite' && (
            <div className="bg-zinc-900 p-6 sm:p-8 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute -right-10 -bottom-10 opacity-5 group-hover:scale-110 transition-transform"><Icon name="arrow-up-circle" size={300} /></div>
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 mb-6 block">{t.bariteRequired}</span>
              <div className="space-y-8">
                <div>
                  <div className="flex items-baseline gap-3">
                    <h5 className="text-7xl lg:text-8xl font-black text-halliburton-red italic">{getBariteTons()}</h5>
                    <span className="text-xl lg:text-2xl font-black opacity-40 uppercase italic">{t.bariteTons}</span>
                  </div>
                  <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mt-2">{t.bariteBasedOnSg} {barite.sg}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <span className="text-[10px] font-black text-zinc-400 uppercase block mb-1">{t.bariteUsTons || (lang === 'es' ? 'US Tons (Ton Cortas)' : 'US Tons')}</span>
                    <div className="flex items-baseline gap-2">
                      <h6 className="text-2xl font-black italic text-zinc-100">
                        {(parseFloat(getBariteTons()) * 1.10231131).toFixed(2)}
                      </h6>
                      <span className="text-xs font-bold opacity-40 uppercase">US Ton</span>
                    </div>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <span className="text-[10px] font-black text-halliburton-red uppercase block mb-1">{t.baritePounds || (lang === 'es' ? 'Libras (Lb)' : 'Pounds (Lb)')}</span>
                    <div className="flex items-baseline gap-2">
                      <h6 className="text-2xl font-black italic text-halliburton-red">
                        {(parseFloat(getBariteTons()) * 2204.6226).toLocaleString('en-US', { maximumFractionDigits: 1 })}
                      </h6>
                      <span className="text-xs font-bold opacity-40 uppercase">Lb</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 bg-white/5 rounded-3xl border border-white/10 inline-block">
                  <span className="text-[9px] font-black text-zinc-500 uppercase block mb-1">{t.bariteEstFinalVol}</span>
                  <p className="text-xl font-black italic">
                    {(parseFloat(barite.vol || 0) + (getBariteTons() / (parseFloat(barite.sg) || 4.2) * (bariteUnits.vol === 'bbl' ? 6.2898 : 1))).toFixed(2)} {bariteUnits.vol}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'slug' && (
            <div className="bg-zinc-900 p-6 sm:p-8 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="flask-conical" size={100} /></div>
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 mb-6 block">{lang === 'es' ? 'Especificación de Píldora' : 'Slug Specifications'}</span>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-10">
                <div className="space-y-6">
                  <div>
                    <span className="text-[11px] font-black text-zinc-500 uppercase block mb-1">{lang === 'es' ? 'Volumen Mínimo Requerido' : 'Minimum Required Volume'}</span>
                    <div className="flex items-baseline gap-2 mb-4">
                      <h5 className="text-3xl font-black italic text-zinc-400">{getSlugResult().volReq}</h5>
                      <span className="text-sm font-bold opacity-30 uppercase">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                    </div>
                    <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Volumen Total a Preparar' : 'Total Volume to Prepare'}</span>
                    <div className="flex items-baseline gap-2">
                      <h5 className="text-5xl font-black italic">{getSlugResult().volFinal}</h5>
                      <span className="text-xl font-bold opacity-40 uppercase">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                    </div>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <span className="text-[10px] font-black text-zinc-400 uppercase block mb-1">{lang === 'es' ? 'Mud del Sistema Activo' : 'Active System Mud'}</span>
                    <div className="flex items-baseline gap-2">
                      <h5 className="text-3xl font-black italic text-zinc-200">{getSlugResult().volInitial}</h5>
                      <span className="text-sm font-bold opacity-40 uppercase">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Barita Requerida' : 'Required Barite'}</span>
                  <div className="flex items-baseline gap-2">
                    <h5 className="text-6xl font-black italic">{getSlugResult().tons}</h5>
                    <span className="text-xl font-bold opacity-40 uppercase">{lang === 'es' ? 'Ton métricas' : 'Metric Tons'}</span>
                  </div>
                  <div className="flex items-center gap-3 mt-2 text-xs font-bold text-zinc-400">
                    <span className="text-zinc-200">{(parseFloat(getSlugResult().tons || 0) * 1.10231131).toFixed(2)} US Ton</span>
                    <span>•</span>
                    <span className="text-halliburton-red">{(parseFloat(getSlugResult().tons || 0) * 2204.6226).toLocaleString('en-US', { maximumFractionDigits: 1 })} Lb</span>
                  </div>
                  <p className="text-[10px] font-black text-zinc-500 mt-2 uppercase tracking-widest italic leading-tight">{lang === 'es' ? 'Mezclar v. inicial + barita para vencer la hidrostática del anular, válvulas y MPD.' : 'Blend initial volume + barite to overcome annular hydrostatics, float valves, and MPD.'}</p>
                </div>
              </div>

              {/* Visual Trend: U-Tube */}
              <div className="relative h-40 w-full bg-zinc-800 rounded-2xl border border-white/5 overflow-hidden p-4 flex gap-4">
                <div className="flex-1 flex flex-col justify-end">
                  <div className="w-12 mx-auto bg-zinc-700 h-full rounded-t-lg relative overflow-hidden flex flex-col justify-end border-x border-white/10">
                    <div className="w-full bg-zinc-500" style={{ height: '60%' }}></div>
                    <div className="w-full bg-halliburton-red" style={{ height: (getSlugResult().volFinal > 0 ? '20%' : '0%') }}></div>
                    <div className="absolute top-0 left-0 right-0 py-1 text-[8px] font-black text-center text-white/40 uppercase">PIPE</div>
                  </div>
                </div>
                <div className="flex-1 flex flex-col justify-end">
                  <div className="w-20 mx-auto bg-zinc-700 h-[80%] rounded-t-lg relative overflow-hidden flex flex-col justify-end border-x border-white/10">
                    <div className="w-full bg-zinc-500" style={{ height: '100%' }}></div>
                    <div className="absolute top-0 left-0 right-0 py-1 text-[8px] font-black text-center text-white/40 uppercase">ANNULUS</div>
                  </div>
                </div>
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 px-3 py-1 bg-black/50 backdrop-blur-md rounded-lg text-[8px] font-black text-white/80 uppercase tracking-widest border border-white/10">{lang === 'es' ? 'Equilibrio Hidrostático' : 'Hydrostatic Balance'}</div>
              </div>
            </div>
          )}

          {activeSubTab === 'owr' && (
            <div className="bg-zinc-900 p-6 sm:p-8 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="droplet-off" size={100} /></div>
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 mb-8 block">{lang === 'es' ? 'Estado de Emulsión Inversa' : 'Inverse Emulsion Status'}</span>

              {getOWRResult().invalid && (
                <div className="mb-6 p-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-xs font-bold text-red-400 uppercase tracking-widest text-center">
                  {lang === 'es' ? `⚠️ Error: La suma de Aceite y Agua (${parseFloat(owr.vOil || 0) + parseFloat(owr.vWater || 0)}%) no puede superar el 100%.` : `⚠️ Error: Sum of Oil and Water (${parseFloat(owr.vOil || 0) + parseFloat(owr.vWater || 0)}%) cannot exceed 100%.`}
                </div>
              )}

              <div className="flex items-center gap-10 mb-12">
                <div className="relative w-32 h-32 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="12" fill="transparent" className="text-zinc-800" />
                    <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="12" fill="transparent" className="text-halliburton-red" strokeDasharray={364.4} strokeDashoffset={364.4 - (364.4 * (getOWRResult().oilPct || 0)) / 100} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black italic">{getOWRResult().current}</span>
                    <span className="text-[8px] font-black uppercase text-zinc-500 tracking-widest">OWR</span>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
                  <div>
                    <span className="text-[10px] font-black text-zinc-500 uppercase block mb-2 tracking-widest">
                      {lang === 'es' ? (owr.volCondition ? `Tratamiento Sugerido (para ${owr.volCondition} ${unitMode === 'field' ? 'bbl' : 'm³'})` : `Tratamiento Sugerido (por unidad)`) : (owr.volCondition ? `Suggested Treatment (for ${owr.volCondition} ${unitMode === 'field' ? 'bbl' : 'm³'})` : `Suggested Treatment (per unit)`)}
                    </span>
                    {parseFloat(getOWRResult().addOil) > 0 ? (
                      <div className="space-y-4">
                        <div className="p-4 bg-halliburton-red/10 border border-halliburton-red/20 rounded-2xl flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-halliburton-red italic">{lang === 'es' ? 'Agregar Aceite' : 'Add Oil'}</span>
                          <span className="text-xl font-black text-white">{getOWRResult().addOil} <small className="text-[10px] opacity-40">{unitMode === 'field' ? 'BBL' : 'M³'}</small></span>
                        </div>
                        {parseFloat(owr.volCondition) > 0 && (
                          <div className="p-4 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-between">
                            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400 italic">{lang === 'es' ? 'Volumen Final Resultante' : 'Final Resulting Volume'}</span>
                            <span className="text-xl font-black text-white">{getOWRResult().finalVol} <small className="text-[10px] opacity-40">{unitMode === 'field' ? 'BBL' : 'M³'}</small></span>
                          </div>
                        )}
                      </div>
                    ) : parseFloat(getOWRResult().addWater) > 0 ? (
                      <div className="space-y-4">
                        <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-blue-400 italic">{lang === 'es' ? 'Agregar Agua' : 'Add Water'}</span>
                          <span className="text-xl font-black text-white">{getOWRResult().addWater} <small className="text-[10px] opacity-40">{unitMode === 'field' ? 'BBL' : 'M³'}</small></span>
                        </div>
                        {parseFloat(owr.volCondition) > 0 && (
                          <div className="p-4 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-between">
                            <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400 italic">{lang === 'es' ? 'Volumen Final Resultante' : 'Final Resulting Volume'}</span>
                            <span className="text-xl font-black text-white">{getOWRResult().finalVol} <small className="text-[10px] opacity-40">{unitMode === 'field' ? 'BBL' : 'M³'}</small></span>
                          </div>
                        )}
                      </div>
                    ) : <div className="text-[11px] font-bold text-zinc-400 italic">{lang === 'es' ? 'Relación balanceada u objetivo alcanzado.' : 'Balanced ratio or target achieved.'}</div>}
                  </div>
                </div>
              </div>
              <div className="flex gap-1 h-2 rounded-full overflow-hidden bg-zinc-800">
                <div className="bg-halliburton-red transition-all duration-1000" style={{ width: `${getOWRResult().oilPct}%` }}></div>
                <div className="bg-blue-400 transition-all duration-1000" style={{ width: `${getOWRResult().waterPct}%` }}></div>
              </div>
              <div className="flex justify-between mt-3 text-[9px] font-black uppercase tracking-widest text-zinc-600">
                <span>{lang === 'es' ? 'Aceite' : 'Oil'} ({getOWRResult().current.split('/')[0]}%)</span>
                <span>{lang === 'es' ? 'Agua' : 'Water'} ({getOWRResult().current.split('/')[1]}%)</span>
              </div>
            </div>
          )}

          {activeSubTab === 'wps_adjust' && (
            <div className="bg-zinc-900 p-6 sm:p-8 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
                <Icon name="flask-round" size={120} />
              </div>

              <div className="flex justify-between items-start mb-6">
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 block">
                  {t.wpsAdjustResultHeader}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const res = getWpsAdjustResult();
                    if (res.invalid) return;
                    const isEn = lang === 'en';
                    const vUnit = unitMode === 'field' ? 'bbl' : 'm³';
                    const mUnit = unitMode === 'field' ? 'lb' : 'kg';
                    let reportText = "";
                    if (res.treatmentType === 'increase') {
                      reportText = isEn
                        ? `WPS TREATMENT (SALINITY INCREASE):\n- System Volume: ${wpsAdj.systemVol} ${vUnit}\n- Salinity: ${wpsAdj.currentWps} -> ${wpsAdj.desiredWps} ppm\n- Commercial CaCl2 to Add: ${res.saltToAdd.toFixed(1)} ${mUnit} (${res.sacksSalt.toFixed(1)} sacks of ${wpsAdj.sackWeightSalt} ${mUnit})`
                        : `TRATAMIENTO WPS (AUMENTO):\n- Vol. Sistema: ${wpsAdj.systemVol} ${vUnit}\n- Salinidad: ${wpsAdj.currentWps} -> ${wpsAdj.desiredWps} ppm\n- Cloruro de Calcio comercial a agregar: ${res.saltToAdd.toFixed(1)} ${mUnit} (${res.sacksSalt.toFixed(1)} sacos de ${wpsAdj.sackWeightSalt} ${mUnit})`;
                    } else if (res.treatmentType === 'decrease') {
                      const bariteStr = unitMode === 'field'
                        ? `${res.bariteToAdd.toFixed(1)} lb (${res.sacksBarite.toFixed(1)} ${isEn ? 'sacks of' : 'sacos de'} ${wpsAdj.sackWeightBarite} lb)`
                        : `${res.bariteToAdd.toFixed(0)} kg (${(res.bariteToAdd / 1000).toFixed(2)} ${isEn ? 'MT' : 'Tons'})`;
                      reportText = isEn
                        ? `WPS TREATMENT (DILUTION):\n- System Volume: ${wpsAdj.systemVol} ${vUnit}\n- Salinity: ${wpsAdj.currentWps} -> ${wpsAdj.desiredWps} ppm\n- Fresh Water to Add: ${res.waterToAdd.toFixed(1)} ${vUnit}\n- Base Oil to Add: ${res.oilToAdd.toFixed(1)} ${vUnit}\n- Barite to Add: ${bariteStr}`
                        : `TRATAMIENTO WPS (DILUCIÓN):\n- Vol. Sistema: ${wpsAdj.systemVol} ${vUnit}\n- Salinidad: ${wpsAdj.currentWps} -> ${wpsAdj.desiredWps} ppm\n- Agua a agregar: ${res.waterToAdd.toFixed(1)} ${vUnit}\n- Gasoil a agregar: ${res.oilToAdd.toFixed(1)} ${vUnit}\n- Barita a agregar: ${bariteStr}`;
                    } else {
                      reportText = isEn
                        ? `WPS TREATMENT: No treatment required. Salinity is on target.`
                        : `TRATAMIENTO WPS: No se requiere tratamiento. La salinidad está en el objetivo.`;
                    }
                    copyToClipboard(reportText);
                  }}
                  className="p-3 bg-white/10 hover:bg-halliburton-red rounded-2xl transition-all shadow-lg flex items-center gap-2 text-[10px] font-black uppercase tracking-widest"
                >
                  <Icon name="share-2" size={14} /> {lang === 'es' ? 'Copiar Reporte' : 'Copy Report'}
                </button>
              </div>

              {getWpsAdjustResult().invalid ? (
                <div className="p-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-xs font-bold text-red-400 uppercase tracking-widest text-center">
                  ⚠️ {getWpsAdjustResult().msg}
                </div>
              ) : (
                <div className="space-y-8">
                  {/* Diagnóstico Breve */}
                  <div className="p-5 bg-white/5 border border-white/10 rounded-3xl">
                    <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest block mb-2">{lang === 'es' ? 'Diagnóstico Operativo' : 'Operational Diagnosis'}</span>
                    <p className="text-xs font-bold text-zinc-200 leading-relaxed uppercase">
                      {getWpsAdjustResult().treatmentType === 'increase' && t.wpsAdjustIncreaseMsg}
                      {getWpsAdjustResult().treatmentType === 'decrease' && t.wpsAdjustDecreaseMsg}
                      {getWpsAdjustResult().treatmentType === 'none' && t.wpsAdjustNoChangeMsg}
                    </p>
                  </div>

                  {getWpsAdjustResult().treatmentType === 'increase' && (
                    <div className="space-y-4">
                      <div className="p-6 bg-halliburton-red/10 border border-halliburton-red/20 rounded-[2.5rem] flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-black text-halliburton-red uppercase tracking-wider block mb-1 italic">{t.wpsAdjustSaltToAdd}</span>
                          <span className="text-3xl font-black text-white italic">
                            {getWpsAdjustResult().saltToAdd.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 1 })}
                            <span className="text-xs font-bold opacity-45 uppercase ml-1.5">{unitMode === 'field' ? 'lb' : 'kg'}</span>
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest block mb-1">{t.wpsAdjustSacks}</span>
                          <span className="text-3xl font-black text-white italic">
                            {getWpsAdjustResult().sacksSalt.toFixed(1)}
                            <span className="text-xs font-bold opacity-45 ml-1">SXS</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {getWpsAdjustResult().treatmentType === 'decrease' && (
                    <div className="space-y-4">
                      {/* Agua */}
                      <div className="p-5 bg-blue-500/10 border border-blue-500/20 rounded-3xl flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-black text-blue-400 uppercase tracking-wider block mb-1 italic">{t.wpsAdjustWaterToAdd}</span>
                          <span className="text-3xl font-black text-white italic">
                            {getWpsAdjustResult().waterToAdd.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 1 })}
                            <span className="text-xs font-bold opacity-45 uppercase ml-1.5">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                          </span>
                        </div>
                        <Icon name="droplet" size={24} className="text-blue-400" />
                      </div>

                      {/* Gasoil */}
                      {wpsAdj.maintainOwr && getWpsAdjustResult().oilToAdd > 0 && (
                        <div className="p-5 bg-yellow-500/10 border border-yellow-500/20 rounded-3xl flex items-center justify-between">
                          <div>
                            <span className="text-[10px] font-black text-yellow-500 uppercase tracking-wider block mb-1 italic">{t.wpsAdjustOilToAdd}</span>
                            <span className="text-3xl font-black text-white italic">
                              {getWpsAdjustResult().oilToAdd.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 1 })}
                              <span className="text-xs font-bold opacity-45 uppercase ml-1.5">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                            </span>
                          </div>
                          <Icon name="fuel" size={24} className="text-yellow-500" />
                        </div>
                      )}

                      {/* Barita */}
                      {getWpsAdjustResult().bariteToAdd > 0 && (
                        <div className="p-5 bg-emerald-500/10 border border-emerald-500/20 rounded-3xl flex items-center justify-between">
                          <div>
                            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider block mb-1 italic">{t.wpsAdjustBariteToAdd}</span>
                            <span className="text-3xl font-black text-white italic">
                              {getWpsAdjustResult().bariteToAdd.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 1 })}
                              <span className="text-xs font-bold opacity-45 uppercase ml-1.5">{unitMode === 'field' ? 'lb' : 'kg'}</span>
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest block mb-1">
                              {unitMode === 'field' ? t.wpsAdjustSacks : (lang === 'es' ? 'Toneladas' : 'Tons')}
                            </span>
                            <span className="text-2xl font-black text-white italic">
                              {unitMode === 'field' 
                                ? getWpsAdjustResult().sacksBarite.toFixed(1)
                                : (getWpsAdjustResult().bariteToAdd / 1000).toFixed(2)}
                              <span className="text-xs font-bold opacity-45 ml-1">
                                {unitMode === 'field' ? 'SXS' : 'TN'}
                              </span>
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Resumen del objetivo */}
                  <div className="flex gap-4 pt-4 border-t border-zinc-800 text-[10px] font-black text-zinc-500 uppercase tracking-wider justify-between">
                    <div>WPS: <span className="text-zinc-300 font-bold">{wpsAdj.currentWps} → {wpsAdj.desiredWps} ppm</span></div>
                    {wpsAdj.maintainOwr && getWpsAdjustResult().treatmentType === 'decrease' && (
                      <div>OWR: <span className="text-zinc-300 font-bold">{wpsAdj.targetOilRatio}/{100 - parseFloat(wpsAdj.targetOilRatio)}</span></div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeSubTab === 'fit' && (
            <div className="bg-zinc-900 p-6 sm:p-8 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="shield-check" size={120} /></div>

              <div className="flex justify-between items-start mb-8">
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 block">{lang === 'es' ? 'Reporte para Supervisión' : 'Supervision Report'}</span>
                <button
                  onClick={() => copyToClipboard(
                    lang === 'en'
                      ? `FIT TEST REPORT:\n- Target EMW: ${fit.targetEMW} ${unitMode === 'field' ? 'ppg' : 'g/L'}\n- Current MW: ${fit.currentMW} ${unitMode === 'field' ? 'ppg' : 'g/L'}\n- Casing Shoe TVD: ${fit.shoeTVD} ${unitMode === 'field' ? 'ft' : 'm'}\n- SURFACE PRESSURE: ${unitMode === 'field' ? getFITResult().surfacePSI + ' PSI' : getFITResult().surface + ' kg/cm² (' + getFITResult().surfacePSI + ' PSI)'}`
                      : `REPORTE PRUEBA FIT:\n- EMW Objetivo: ${fit.targetEMW} ${unitMode === 'field' ? 'ppg' : 'g/L'}\n- Dens. Actual: ${fit.currentMW} ${unitMode === 'field' ? 'ppg' : 'g/L'}\n- TVD Zapata: ${fit.shoeTVD} ${unitMode === 'field' ? 'ft' : 'm'}\n- PRESIÓN SUPERFICIE: ${unitMode === 'field' ? getFITResult().surfacePSI + ' PSI' : getFITResult().surface + ' kg/cm² (' + getFITResult().surfacePSI + ' PSI)'}`
                  )}
                  className="p-3 bg-white/10 hover:bg-halliburton-red rounded-2xl transition-all shadow-lg flex items-center gap-2 text-[10px] font-black uppercase tracking-widest"
                >
                  <Icon name="share-2" size={14} /> {lang === 'es' ? 'Copiar Reporte' : 'Copy Report'}
                </button>
              </div>

              <div className="space-y-10">
                <div className="relative inline-block">
                  <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1 tracking-widest italic">{lang === 'es' ? 'Presión a aplicar en manómetro' : 'Gauge Pressure to Apply'}</span>
                  <div className="flex items-baseline gap-3">
                    <h5 className="text-8xl font-black italic text-white drop-shadow-2xl">
                      {unitMode === 'field' ? getFITResult().surfacePSI : getFITResult().surface}
                    </h5>
                    <span className="text-2xl font-black text-halliburton-red uppercase italic tracking-tighter">
                      {unitMode === 'field' ? 'PSI' : 'kg/cm²'}
                    </span>
                  </div>
                  <div className="text-[10px] font-bold text-zinc-500 uppercase mt-2">
                    {lang === 'es' ? 'Equivalente:' : 'Equivalent:'} {unitMode === 'field' ? psiToKgCm2(getFITResult().surfacePSI).toFixed(1) + ' kg/cm²' : getFITResult().surfacePSI + ' PSI'}
                  </div>
                </div>

                <div className="bg-halliburton-red/10 border border-halliburton-red/20 p-5 rounded-3xl">
                  <p className="text-[10px] font-black text-white uppercase tracking-widest mb-1">{lang === 'es' ? 'Instrucción para Pozo:' : 'Wellbore Instruction:'}</p>
                  <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-[0.1em] italic leading-relaxed">
                    {lang === 'es'
                      ? `Cerrar pozo y bombear lentamente hasta alcanzar ${unitMode === 'field' ? getFITResult().surfacePSI + ' PSI' : getFITResult().surface + ' kg/cm² (' + getFITResult().surfacePSI + ' PSI)'} en superficie. Mantener estable por 5 minutos para verificar integridad.`
                      : `Shut in well and pump slowly until reaching ${unitMode === 'field' ? getFITResult().surfacePSI + ' PSI' : getFITResult().surface + ' kg/cm² (' + getFITResult().surfacePSI + ' PSI)'} surface pressure. Hold stable for 5 minutes to verify integrity.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'pfmf' && (
            <div className="bg-zinc-900 p-6 sm:p-7 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute bottom-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="beaker" size={120} /></div>
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 mb-6 block">{lang === 'es' ? 'Composición Iónica (mg/L)' : 'Ionic Composition (mg/L)'}</span>

              {getPfMfResult().invalid && (
                <div className="mb-6 p-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-xs font-bold text-red-400 uppercase tracking-widest text-center">
                  {lang === 'es' ? `⚠️ Error: La lectura Pf (${titration.pf} ml) no puede ser mayor que Mf (${titration.mf} ml).` : `⚠️ Error: Pf reading (${titration.pf} ml) cannot be greater than Mf (${titration.mf} ml).`}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
                {[
                  { label: lang === 'es' ? 'Hidroxilo (OH-)' : 'Hydroxyl (OH-)', val: getPfMfResult().oh, color: 'text-halliburton-red' },
                  { label: lang === 'es' ? 'Carbonato (CO3=)' : 'Carbonate (CO3=)', val: getPfMfResult().co3, color: 'text-zinc-200' },
                  { label: lang === 'es' ? 'Bicarb. (HCO3-)' : 'Bicarbonate (HCO3-)', val: getPfMfResult().hco3, color: 'text-zinc-400' }
                ].map(ion => (
                  <div key={ion.label} className="p-6 bg-white/5 rounded-[2rem] border border-white/10">
                    <span className="text-[9px] font-black text-zinc-500 uppercase block mb-1 tracking-widest">{ion.label}</span>
                    <h5 className={`text-3xl font-black italic ${ion.color}`}>{ion.val}</h5>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <h6 className="text-[11px] font-black text-halliburton-red uppercase italic tracking-widest">{lang === 'es' ? 'Tratamiento Recomendado' : 'Recommended Treatment'}</h6>
                    {isEditing && <span className="text-[8px] bg-zinc-800 px-2 py-0.5 rounded text-zinc-500 font-bold">{lang === 'es' ? 'Personalizar vista activada' : 'Custom view enabled'}</span>}
                  </div>
                  <button
                    onClick={() => copyToClipboard(`Pf/Mf Results:\nOH: ${getPfMfResult().oh} mg/L\nCO3: ${getPfMfResult().co3} mg/L\nHCO3: ${getPfMfResult().hco3} mg/L`)}
                    className="p-2 bg-white/10 hover:bg-white/20 rounded-lg transition-all"
                  >
                    <Icon name="share-2" size={14} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {treatmentConfig.map((treat) => (
                    <div
                      key={treat.id}
                      className={`p-5 bg-white/5 rounded-3xl border transition-all relative group/treat ${treat.visible ? 'border-white/5' : 'opacity-30 border-dashed border-zinc-700'} ${!treat.visible && !isEditing ? 'hidden' : ''}`}
                    >
                      {isEditing && (
                        <div className="absolute -top-2 -left-2 z-10">
                          <button onClick={() => toggleTreatment(treat.id)} className={`p-1.5 rounded-full ${treat.visible ? 'bg-green-500' : 'bg-zinc-600'} text-white shadow-lg`}><Icon name={treat.visible ? "eye" : "eye-off"} size={10} /></button>
                        </div>
                      )}
                      <span className="text-[10px] font-black text-zinc-500 uppercase block mb-1">{getTreatmentLabel(treat.id) || treat.label}</span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-black text-white italic">{getPfMfResult()[treat.id]}</span>
                        <span className="text-[10px] font-bold text-zinc-600 uppercase">{unitMode === 'field' ? 'lb/bbl' : 'kg/m³'}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {(!getPfMfResult().invalid && parseFloat(getPfMfResult().oh) > 500 && Math.abs(2 * parseFloat(titration.pf) - parseFloat(titration.mf)) < 0.2 * parseFloat(titration.mf)) && (
                  <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-[9px] font-bold text-orange-400 uppercase tracking-widest text-center">
                    {lang === 'es' ? '⚠️ ALERTA: Posible contaminación por Carbonatos. Verificar con Yeso.' : '⚠️ ALERT: Potential Carbonate contamination. Verify with Gypsum.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubTab === 'mixing' && (
            <div className="bg-zinc-900 p-6 sm:p-7 rounded-3xl text-white space-y-8 relative overflow-hidden h-full flex flex-col justify-center">
              <div className="absolute top-0 right-0 p-8 opacity-10"><Icon name="blend" size={100} /></div>
              <span className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-500 block">{lang === 'es' ? 'Resultado de Mezcla' : 'Mixing Results'}</span>
              <div className="grid grid-cols-1 gap-4">
                <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Densidad Final' : 'Final Density'}</span>
                    <div className="flex items-baseline gap-2">
                      <h5 className="text-4xl font-black italic">{getMixingResult().dens}</h5>
                      <span className="text-xs font-bold opacity-40 uppercase">{mixUnits.dens}</span>
                    </div>
                  </div>
                  <Icon name="droplet" size={32} className="text-white/10" />
                </div>
                <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Volumen Total' : 'Total Volume'}</span>
                    <div className="flex items-baseline gap-2">
                      <h5 className="text-4xl font-black italic">{getMixingResult().vol}</h5>
                      <span className="text-xs font-bold opacity-40 uppercase">{mixUnits.vol}</span>
                    </div>
                  </div>
                  <Icon name="database" size={32} className="text-white/10" />
                </div>

                {parseFloat(getMixDensificationTons()) > 0 && (
                  <div className="pt-6 border-t border-white/10 space-y-4 animate-fade-in">
                    <span className="text-[12px] font-black uppercase tracking-[0.3em] text-zinc-500 block">{lang === 'es' ? 'Ajuste con Densificante' : 'Weight-Up Adjustment'}</span>
                    <div className="grid grid-cols-1 gap-4">
                      <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Densificante Requerido' : 'Required Weight-Up Material'}</span>
                          <div className="flex items-baseline gap-2">
                            <h5 className="text-4xl font-black italic text-halliburton-red">{getMixDensificationTons()}</h5>
                            <span className="text-xs font-bold opacity-40 uppercase">{lang === 'es' ? 'Tons métricas' : 'Metric Tons'}</span>
                          </div>
                          <div className="flex items-center gap-4 mt-3 pt-3 border-t border-white/10 text-xs font-bold">
                            <div>
                              <span className="text-[9px] font-black text-zinc-500 block uppercase">US Tons</span>
                              <span className="text-sm font-black text-zinc-200">{(parseFloat(getMixDensificationTons()) * 1.10231131).toFixed(2)} US Ton</span>
                            </div>
                            <div className="h-6 w-px bg-white/10" />
                            <div>
                              <span className="text-[9px] font-black text-zinc-500 block uppercase">{lang === 'es' ? 'Libras' : 'Pounds'}</span>
                              <span className="text-sm font-black text-halliburton-red">{(parseFloat(getMixDensificationTons()) * 2204.6226).toLocaleString('en-US', { maximumFractionDigits: 1 })} Lb</span>
                            </div>
                          </div>
                        </div>
                        <Icon name="arrow-up-circle" size={32} className="text-white/10" />
                      </div>
                      <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Volumen Final Ajustado' : 'Adjusted Final Volume'}</span>
                          <div className="flex items-baseline gap-2">
                            <h5 className="text-4xl font-black italic">{getMixDensificationVolFinal()}</h5>
                            <span className="text-xs font-bold opacity-40 uppercase">{mixUnits.vol}</span>
                          </div>
                        </div>
                        <Icon name="database" size={32} className="text-white/10" />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubTab === 'conv' && (
            <div className="grid grid-cols-1 gap-6 h-full">
              <div className="bg-halliburton-red/10 p-6 rounded-3xl border border-halliburton-red/20 h-full flex flex-col justify-between">
                <div>
                  <span className="text-[12px] font-black text-halliburton-red uppercase block mb-4 tracking-widest">
                    {lang === 'es' ? 'Fórmulas y Referencias' : 'Formulas & Reference Values'}
                  </span>
                  
                  <div className="space-y-4">
                    <span className="text-[9px] text-zinc-400 dark:text-zinc-500 font-black uppercase tracking-widest block border-b border-halliburton-red/10 pb-1">
                      {lang === 'es' ? 'Densidades de Fluidos Típicos' : 'Typical Fluid Densities'}
                    </span>
                    <div className="space-y-2 text-[11px] text-zinc-600 dark:text-zinc-300 font-bold uppercase tracking-wider">
                      <div className="flex justify-between items-center py-1 border-b border-zinc-150 dark:border-zinc-800/40">
                        <span>{lang === 'es' ? 'Agua Dulce' : 'Fresh Water'}</span>
                        <span className="font-black text-zinc-800 dark:text-white">1.00 SG = 8.34 ppg = 62.4 lb/ft³</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-zinc-150 dark:border-zinc-800/40">
                        <span>{lang === 'es' ? 'Agua Salada' : 'Salt Water'}</span>
                        <span className="font-black text-zinc-800 dark:text-white">1.02 - 1.20 SG = 8.5 - 10.0 ppg</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-zinc-150 dark:border-zinc-800/40">
                        <span>{lang === 'es' ? 'Gasoil (Diésel)' : 'Diesel Oil'}</span>
                        <span className="font-black text-zinc-800 dark:text-white">0.84 SG = 7.00 ppg = 52.4 lb/ft³</span>
                      </div>
                      <div className="flex justify-between items-center py-1 border-b border-zinc-150 dark:border-zinc-800/40">
                        <span>{lang === 'es' ? 'Carbonato de Calcio' : 'Calcium Carbonate'}</span>
                        <span className="font-black text-zinc-800 dark:text-white">2.70 SG = 22.5 ppg</span>
                      </div>
                      <div className="flex justify-between items-center py-1">
                        <span>{lang === 'es' ? 'Barita' : 'Barite'}</span>
                        <span className="font-black text-zinc-800 dark:text-white">4.20 - 4.25 SG = 35.0 - 35.4 ppg</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-6 border-t border-halliburton-red/10 mt-6 space-y-4">
                  <span className="text-[9px] text-zinc-400 dark:text-zinc-500 font-black uppercase tracking-widest block pb-1">
                    {lang === 'es' ? 'Fórmulas Hidráulicas Clave' : 'Key Hydraulic Formulas'}
                  </span>
                  <div className="space-y-3 text-[11px] text-zinc-600 dark:text-zinc-300 font-bold uppercase tracking-wider leading-relaxed">
                    <div className="p-3 bg-white/50 dark:bg-slate-900/50 rounded-2xl border border-zinc-150 dark:border-zinc-800/40">
                      <span className="text-[8px] text-zinc-400 block mb-1">{lang === 'es' ? 'Gradiente de Presión' : 'Pressure Gradient'}</span>
                      <code className="text-xs font-black text-halliburton-red lowercase">g (psi/ft) = MW (ppg) × 0.052</code>
                    </div>
                    <div className="p-3 bg-white/50 dark:bg-slate-900/50 rounded-2xl border border-zinc-150 dark:border-zinc-800/40">
                      <span className="text-[8px] text-zinc-400 block mb-1">{lang === 'es' ? 'Presión Hidrostática' : 'Hydrostatic Pressure'}</span>
                      <code className="text-xs font-black text-halliburton-red lowercase">Ph (psi) = MW (ppg) × 0.052 × TVD (ft)</code>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'lgs' && (
            <div className="bg-zinc-900 p-6 sm:p-8 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform"><Icon name="percent" size={100} /></div>
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 mb-8 block">{lang === 'es' ? 'Resultado de Dilución de Sólidos' : 'Solid Dilution Results'}</span>

              {getLGSResult().invalid && (
                <div className="mb-6 p-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-xs font-bold text-red-400 uppercase tracking-widest text-center">
                  ⚠️ {getLGSResult().msg}
                </div>
              )}

              <div className="space-y-8">
                <div>
                  <span className="text-[11px] font-black text-halliburton-red uppercase block mb-1">{lang === 'es' ? 'Volumen de Diluyente a Agregar (V2)' : 'Diluent Volume to Add (V2)'}</span>
                  <div className="flex items-baseline gap-2">
                    <h5 className="text-6xl font-black italic">{getLGSResult().v2}</h5>
                    <span className="text-xl font-bold opacity-40 uppercase">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <span className="text-[9px] font-black text-zinc-400 uppercase block mb-1">{lang === 'es' ? 'Volumen Final (Vf)' : 'Final Volume (Vf)'}</span>
                    <div className="flex items-baseline gap-1">
                      <h6 className="text-2xl font-black italic text-zinc-200">{getLGSResult().vf}</h6>
                      <span className="text-[10px] font-bold opacity-40 uppercase">{unitMode === 'field' ? 'bbl' : 'm³'}</span>
                    </div>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                    <span className="text-[9px] font-black text-zinc-400 uppercase block mb-1">{lang === 'es' ? 'Factor (V2 / V1)' : 'Ratio (V2 / V1)'}</span>
                    <h6 className="text-2xl font-black italic text-zinc-200">{getLGSResult().factor}</h6>
                  </div>
                </div>

                {!getLGSResult().invalid && parseFloat(getLGSResult().factor) > 4 && (
                  <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-2xl text-[9px] font-bold text-yellow-400 uppercase tracking-wider leading-relaxed">
                    {(() => {
                      const c2Val = parseFloat(lgs.c2) || 0;
                      if (lang === 'es') {
                        const reason = c2Val > 0 
                          ? `Esto se debe a que el diluyente contiene sólidos (C2 = ${lgs.c2}%).`
                          : `Esto se debe al alto nivel de conversión de sólidos requerido (de ${lgs.c1}% a ${lgs.cf}%).`;
                        return `💡 Diagnóstico Operativo: El volumen de dilución es alto (${getLGSResult().factor}x). ${reason} Se recomienda revisar las telas de las zarandas (screens), verificar la eficiencia de los equipos de control de sólidos y evaluar el uso de centrífugas.`;
                      } else {
                        const reason = c2Val > 0
                          ? `This is because the diluent contains solids (C2 = ${lgs.c2}%).`
                          : `This is due to the high solids conversion required (from ${lgs.c1}% to ${lgs.cf}%).`;
                        return `💡 Operational Diagnosis: Dilution volume is high (${getLGSResult().factor}x). ${reason} It is recommended to check shaker screens, verify solids control equipment efficiency, and evaluate centrifuge run time.`;
                      }
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubTab === 'lgs_retort' && (
            <div className="bg-zinc-900 p-6 sm:p-7 rounded-3xl text-white flex flex-col justify-center h-full relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
                <Icon name="percent" size={120} />
              </div>

              <div className="flex justify-between items-start mb-6">
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 block">{lang === 'es' ? 'Análisis Sólidos & Salinidad' : 'Solids & Salinity Analysis'}</span>
                <button
                  onClick={() => {
                    const res = getLgsRetortResult();
                    if (res.invalid) return;
                    const isEn = lang === 'en';
                    copyToClipboard(
                      isEn
                        ? `LGS & WPS ANALYSIS (BAROID STANDARD):\n` +
                          `- O/W Ratio: ${res.owr}\n` +
                          `- WPS (Salinity): ${res.wps.toFixed(0)} ppm\n` +
                          `- Mud Chlorides: ${res.cl_mgL.toFixed(0)} mg/L\n` +
                          `- Mud Calcium: ${res.c_Ca_df.toFixed(0)} mg/L\n` +
                          `- Brine NaCl: ${res.w_NaCl.toFixed(2)} wt%\n` +
                          `- Brine CaCl2: ${res.w_CaCl2.toFixed(2)} wt%\n` +
                          `- Mud NaCl: ${res.c_NaCl_df.toFixed(0)} mg/L\n` +
                          `- Mud CaCl2: ${res.c_CaCl2_df.toFixed(0)} mg/L\n` +
                          `- Brine Density: ${res.rho_brine.toFixed(5)} SG\n` +
                          `- Dry Solids (Vds): ${res.v_ss.toFixed(2)}%\n` +
                          `- ASG: ${res.asg.toFixed(3)}\n` +
                          `- LGS: ${res.pctLgs.toFixed(2)}% (${res.lgs_mass.toFixed(2)} ${unitMode === 'field' ? 'ppb' : 'kg/m³'})\n` +
                          `- Barite (HGS): ${res.pctBarite.toFixed(2)}% (${res.barite_mass.toFixed(2)} ${unitMode === 'field' ? 'ppb' : 'kg/m³'})`
                        : `ANÁLISIS LGS & WPS (ESTÁNDAR BAROID):\n` +
                          `- Relación O/W: ${res.owr}\n` +
                          `- WPS (Salinidad): ${res.wps.toFixed(0)} ppm\n` +
                          `- Cloruros Fluido: ${res.cl_mgL.toFixed(0)} mg/L\n` +
                          `- Calcio Fluido: ${res.c_Ca_df.toFixed(0)} mg/L\n` +
                          `- NaCl Salmuera: ${res.w_NaCl.toFixed(2)} %p\n` +
                          `- CaCl2 Salmuera: ${res.w_CaCl2.toFixed(2)} %p\n` +
                          `- NaCl Fluido: ${res.c_NaCl_df.toFixed(0)} mg/L\n` +
                          `- CaCl2 Fluido: ${res.c_CaCl2_df.toFixed(0)} mg/L\n` +
                          `- Dens. Salmuera: ${res.rho_brine.toFixed(5)} SG\n` +
                          `- Sólidos Secos (Vds): ${res.v_ss.toFixed(2)}%\n` +
                          `- ASG: ${res.asg.toFixed(3)}\n` +
                          `- LGS: ${res.pctLgs.toFixed(2)}% (${res.lgs_mass.toFixed(2)} ${unitMode === 'field' ? 'ppb' : 'kg/m³'})\n` +
                          `- Barita (HGS): ${res.pctBarite.toFixed(2)}% (${res.barite_mass.toFixed(2)} ${unitMode === 'field' ? 'ppb' : 'kg/m³'})`
                    );
                  }}
                  className="p-3 bg-white/10 hover:bg-halliburton-red rounded-2xl transition-all shadow-lg flex items-center gap-2 text-[10px] font-black uppercase tracking-widest"
                >
                  <Icon name="share-2" size={14} /> {lang === 'es' ? 'Copiar Reporte' : 'Copy Report'}
                </button>
              </div>

              {getLgsRetortResult().invalid ? (
                <div className="p-5 bg-red-500/10 border border-red-500/20 rounded-2xl text-xs font-bold text-red-400 uppercase tracking-widest text-center">
                  ⚠️ {getLgsRetortResult().msg}
                </div>
              ) : (
                <div className="space-y-8">
                  {/* Main metric: Salinity & OWR */}
                  <div className="bg-gradient-to-br from-halliburton-red to-[#a30000] p-6 rounded-[2.5rem] shadow-xl relative overflow-hidden">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <span className="text-[9px] font-black uppercase tracking-[0.3em] opacity-60">{lang === 'es' ? 'Salinidad Fase Acuosa (WPS)' : 'Water Phase Salinity (WPS)'}</span>
                        <div className="flex items-baseline gap-2 mt-1">
                          <h5 className="text-5xl font-black italic">{getLgsRetortResult().wps.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 0 })}</h5>
                          <span className="text-lg font-black opacity-60 italic uppercase">PPM</span>
                        </div>
                      </div>
                      <div className="text-right bg-black/25 px-5 py-3 rounded-2xl border border-white/10 shrink-0">
                        <span className="text-[9px] font-black uppercase tracking-widest text-white/70 block">{lang === 'es' ? 'Relación O/W' : 'O/W Ratio'}</span>
                        <span className="text-2xl font-black italic text-white tracking-wide">{getLgsRetortResult().owr}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-white/10 text-[9px] font-black uppercase tracking-wider text-white/80">
                      <div>{lang === 'es' ? 'NaCl Salmuera' : 'NaCl Brine'}: <span className="text-white font-bold">{getLgsRetortResult().w_NaCl.toFixed(2)} {lang === 'es' ? '%p' : 'wt%'}</span></div>
                      <div>{lang === 'es' ? 'CaCl₂ Salmuera' : 'CaCl₂ Brine'}: <span className="text-white font-bold">{getLgsRetortResult().w_CaCl2.toFixed(2)} {lang === 'es' ? '%p' : 'wt%'}</span></div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/10 text-[8px] font-black uppercase tracking-wider text-white/60">
                      <div>{lang === 'es' ? 'Cloruros' : 'Chlorides'}: <span className="text-white font-bold">{getLgsRetortResult().c_Cl_df.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 0 })} mg/L</span></div>
                      <div>{lang === 'es' ? 'NaCl Fluido' : 'Mud NaCl'}: <span className="text-white font-bold">{getLgsRetortResult().c_NaCl_df.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 0 })} mg/L</span></div>
                      <div>{lang === 'es' ? 'CaCl₂ Fluido' : 'Mud CaCl₂'}: <span className="text-white font-bold">{getLgsRetortResult().c_CaCl2_df.toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: 0 })} mg/L</span></div>
                    </div>
                  </div>

                  {/* Solids breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* LGS Card */}
                    <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex flex-col justify-between">
                      <div>
                        <span className="text-[10px] font-black text-halliburton-red uppercase block mb-1 tracking-widest">
                          {lang === 'es' ? 'Sólidos Baja Gravedad (LGS)' : 'Low Gravity Solids (LGS)'}
                        </span>
                        <div className="flex items-baseline gap-2">
                          <h5 className="text-4xl font-black italic text-white">{getLgsRetortResult().pctLgs.toFixed(2)}%</h5>
                          <span className="text-xs font-bold opacity-40 uppercase">Vol</span>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/5 flex items-baseline justify-between text-[11px] font-bold text-zinc-400">
                        <span>{lang === 'es' ? 'Masa:' : 'Mass:'}</span>
                        <span className="text-white font-black">{getLgsRetortResult().lgs_mass.toFixed(2)} {unitMode === 'field' ? 'ppb' : 'kg/m³'}</span>
                      </div>
                    </div>

                    {/* Barite/High Gravity Solids Card */}
                    <div className="p-6 bg-white/5 rounded-[2rem] border border-white/10 flex flex-col justify-between">
                      <div>
                        <span className="text-[10px] font-black text-zinc-400 uppercase block mb-1 tracking-widest">
                          {lang === 'es' ? 'Sólidos Densificantes (Barita)' : 'Weighting Material (Barite / HGS)'}
                        </span>
                        <div className="flex items-baseline gap-2">
                          <h5 className="text-4xl font-black italic text-zinc-300">{lgsRetort.hasBarite ? getLgsRetortResult().pctBarite.toFixed(2) + '%' : '0.00%'}</h5>
                          <span className="text-xs font-bold opacity-40 uppercase">Vol</span>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/5 flex items-baseline justify-between text-[11px] font-bold text-zinc-400">
                        <span>{lang === 'es' ? 'Masa:' : 'Mass:'}</span>
                        <span className="text-white font-black">{lgsRetort.hasBarite ? getLgsRetortResult().barite_mass.toFixed(2) : '0.00'} {unitMode === 'field' ? 'ppb' : 'kg/m³'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Detailed physics metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {[
                      { label: lang === 'es' ? 'Relación O/W' : 'O/W Ratio', val: getLgsRetortResult().owr, color: 'text-white' },
                      { label: 'ASG (Solids SG)', val: getLgsRetortResult().asg.toFixed(3), color: getLgsRetortResult().asg > 4.2 || getLgsRetortResult().asg < 2.5 ? 'text-yellow-400' : 'text-zinc-200' },
                      { label: lang === 'es' ? 'Dens. Salmuera' : 'Brine Density', val: getLgsRetortResult().rho_brine.toFixed(5) + ' SG', color: 'text-zinc-300' },
                      { label: lang === 'es' ? 'Vol. Sal Disuelta' : 'Dissolved Salt Vol', val: getLgsRetortResult().v_sal.toFixed(2) + '%', color: 'text-zinc-400' },
                      { label: lang === 'es' ? 'Sólidos Secos (Vds)' : 'Dry Solids (Vds)', val: getLgsRetortResult().v_ss.toFixed(2) + '%', color: 'text-zinc-200' }
                    ].map(m => (
                      <div key={m.label} className="p-4 bg-white/5 rounded-2xl border border-white/5 text-center">
                        <span className="text-[8px] font-black text-zinc-500 uppercase block mb-1 tracking-widest leading-tight">{m.label}</span>
                        <span className={`text-base font-black italic ${m.color}`}>{m.val}</span>
                      </div>
                    ))}
                  </div>

                  {/* Auto-sync notification */}
                  <div className="p-4 bg-white/5 border border-white/10 rounded-2xl flex gap-3 items-center">
                    <div className="p-2 bg-green-500/10 text-green-400 rounded-lg shrink-0">
                      <Icon name="check" size={16} />
                    </div>
                    <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider leading-relaxed">
                      {lang === 'es' 
                        ? `Sincronización Activa: El valor calculado de LGS (${getLgsRetortResult().pctLgs.toFixed(1)}%) se ha pre-cargado en la pestaña "Dilución LGS" (campo C1).`
                        : `Sync Active: Calculated LGS (${getLgsRetortResult().pctLgs.toFixed(1)}%) pre-loaded in the "LGS Dilution" tab (C1 field).`}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeSubTab === 'rheology' && (
            <div className="bg-zinc-900 p-6 sm:p-7 rounded-3xl text-white space-y-8 relative overflow-hidden h-full flex flex-col justify-center animate-fade-in">
              {/* Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/5 pb-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 block">{lang === 'es' ? 'Reograma Dinámico' : 'Dynamic Rheogram'}</span>
                  <h5 className="text-xl font-black text-white italic mt-1 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-halliburton-red animate-pulse"></span>
                    Herschel-Bulkley vs Bingham
                  </h5>
                </div>
              </div>

              {/* Dynamic SVG Plot */}
              {(() => {
                const rheoRes = getRheologyResult();
                const maxX = 600;
                
                // Calculate max Y for scaling
                const maxValHB = rheoRes.adjustedTau0 + rheoRes.k * Math.pow(600 * 1.7023, rheoRes.n);
                const maxValBingham = rheoRes.yp + rheoRes.vp * (600 / 300);
                
                // If in readings mode, include max user reading in maxY calculations
                let maxUserReading = 0;
                if (rheoInputMode === 'readings') {
                  maxUserReading = Math.max(
                    parseFloat(rheoReadings.theta600) || 0,
                    parseFloat(rheoReadings.theta300) || 0,
                    parseFloat(rheoReadings.theta200) || 0,
                    parseFloat(rheoReadings.theta100) || 0,
                    parseFloat(rheoReadings.theta6) || 0,
                    parseFloat(rheoReadings.theta3) || 0
                  );
                }
                const maxY = Math.max(maxValHB, maxValBingham, maxUserReading) * 1.15; // 15% padding
                
                // Generate path points for HB curve (RPM from 0 to 600)
                const pointsHB = [];
                const steps = 60;
                for (let i = 0; i <= steps; i++) {
                  const rpm = (i / steps) * 600;
                  const gamma = rpm * 1.7023;
                  const yHB = rheoRes.adjustedTau0 + rheoRes.k * Math.pow(gamma, rheoRes.n);
                  
                  // Map to pixels (width 520, height 290; padding left 50, top 20)
                  const px = 50 + (rpm / maxX) * 520;
                  const py = 310 - (yHB / maxY) * 290;
                  pointsHB.push({ px, py, rpm, yVal: yHB });
                }

                // HB path d attribute
                const pathHB = pointsHB.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.px.toFixed(1)} ${pt.py.toFixed(1)}`).join(' ');
                
                // Area path for gradient fill
                const areaHB = `${pathHB} L 570 310 L 50 310 Z`;

                // Bingham line coordinates
                const pxB1 = 50;
                const pyB1 = 310 - (rheoRes.yp / maxY) * 290;
                const pxB2 = 570;
                const pyB2 = 310 - (maxValBingham / maxY) * 290;

                // Ticks for Y-axis (regular intervals)
                const yTicks = [0.25, 0.5, 0.75, 1.0].map(p => ({
                  val: (p * maxY).toFixed(0),
                  py: 310 - p * 290
                }));

                // Ticks for X-axis (Only rotor speeds: 3, 6, 100, 200, 300, 600)
                const xTicks = [
                  { val: '3', px: 50 + (3 / 600) * 520, dy: 10 },
                  { val: '6', px: 50 + (6 / 600) * 520, dy: 0 },
                  { val: '100', px: 50 + (100 / 600) * 520, dy: 0 },
                  { val: '200', px: 50 + (200 / 600) * 520, dy: 0 },
                  { val: '300', px: 50 + (300 / 600) * 520, dy: 0 },
                  { val: '600', px: 50 + (600 / 600) * 520, dy: 0 }
                ];

                // Coordinates for points (cálculo exacto con decimales, visualización redondeada al entero más próximo)
                const rotorPoints = rheoRes.data.map(d => {
                  const px = 50 + (d.rpm / 600) * 520;
                  const pyHB = 310 - (d.thetaHB / maxY) * 290;
                  const pyActual = d.actualReading !== null ? (310 - (d.actualReading / maxY) * 290) : pyHB;
                  return {
                    rpm: d.rpm,
                    px,
                    pyHB,
                    pyActual,
                    rawHB: d.thetaHB,
                    rawActual: d.actualReading,
                    valHB: String(Math.round(d.thetaHB)),
                    valActual: d.actualReading !== null ? String(Math.round(d.actualReading)) : null
                  };
                });

                // Count inconsistencies (análisis completo con decimales internos)
                const inconsistentPoints = rotorPoints.filter(p => p.rawActual !== null && Math.abs(p.rawActual - p.rawHB) > 1.5);
                const hasInconsistentProfile = inconsistentPoints.length > 0;

                return (
                  <div className="space-y-6">
                    {/* SVG Container */}
                    <div className="relative bg-zinc-950 rounded-[2rem] border border-white/5 p-4 select-none">
                      <svg viewBox="0 0 600 350" className="w-full h-auto overflow-visible">
                        <defs>
                          <linearGradient id="rheoGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#CC0000" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="#CC0000" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>

                        {/* Grid lines (Y-axis) */}
                        {yTicks.map(t => (
                          <line key={t.val} x1="50" y1={t.py} x2="570" y2={t.py} stroke="#ffffff" strokeOpacity="0.05" strokeWidth="1" />
                        ))}
                        {/* Vertical grid lines (X-axis ticks at exact speeds) */}
                        {xTicks.map(t => (
                          <line key={t.val} x1={t.px} y1="20" x2={t.px} y2="310" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="1" />
                        ))}

                        {/* Y-axis Ticks and labels */}
                        <line x1="50" y1="20" x2="50" y2="310" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.5" />
                        <text x="40" y="313" fill="#8E979D" fontSize="10" textAnchor="end" fontWeight="bold">0</text>
                        {yTicks.map(t => (
                          <g key={t.val}>
                            <line x1="46" y1={t.py} x2="50" y2={t.py} stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.5" />
                            <text x="40" y={t.py + 4} fill="#8E979D" fontSize="9" textAnchor="end" fontWeight="bold" fontFamily="monospace">{t.val}</text>
                          </g>
                        ))}
                        <text x="15" y="165" fill="#ffffff" fillOpacity="0.4" fontSize="9" fontWeight="bold" transform="rotate(-90 15 165)" textAnchor="middle" className="uppercase tracking-widest">{lang === 'es' ? 'Esfuerzo Dial (lb/100ft²)' : 'Dial Reading (lb/100ft²)'}</text>

                        {/* X-axis Ticks and labels (Only exact speeds, staggered 3/6) */}
                        <line x1="50" y1="310" x2="570" y2="310" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.5" />
                        {xTicks.map(t => (
                          <g key={t.val}>
                            <line x1={t.px} y1="310" x2={t.px} y2={t.dy > 0 ? "322" : "314"} stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.5" />
                            <text x={t.px} y={326 + t.dy} fill="#8E979D" fontSize="9" textAnchor="middle" fontWeight="bold" fontFamily="monospace">{t.val}</text>
                          </g>
                        ))}
                        <text x="310" y="344" fill="#ffffff" fillOpacity="0.4" fontSize="9" fontWeight="bold" textAnchor="middle" className="uppercase tracking-widest">{lang === 'es' ? 'Velocidad de Rotación [RPM]' : 'Rotor Speed [RPM]'}</text>

                        {/* Gap lines showing error/shift between Fann Readings and H-B Fit */}
                        {rheoInputMode === 'readings' && rotorPoints.map(p => (
                          Math.abs(p.pyHB - p.pyActual) > 1 && (
                            <line
                              key={`gap-${p.rpm}`}
                              x1={p.px}
                              y1={p.pyHB}
                              x2={p.px}
                              y2={p.pyActual}
                              stroke="#f97316"
                              strokeWidth="1.5"
                              strokeDasharray="3 3"
                            />
                          )
                        ))}

                        {/* Area under HB */}
                        <path d={areaHB} fill="url(#rheoGradient)" />

                        {/* Bingham Line */}
                        <line x1={pxB1} y1={pyB1} x2={pxB2} y2={pyB2} stroke="#f59e0b" strokeOpacity="0.6" strokeWidth="1.5" strokeDasharray="6 4" />

                        {/* HB Curve */}
                        <path d={pathHB} fill="none" stroke="#CC0000" strokeWidth="2.5" />

                        {/* Theoretical HB Dots */}
                        {rotorPoints.map(p => (
                          <g key={`hb-dot-${p.rpm}`} className="group/dot-hb">
                            <circle cx={p.px} cy={p.pyHB} r="4" fill="#CC0000" stroke="#ffffff" strokeWidth="1" />
                            <title>Teórica {p.rpm} RPM: {p.valHB} lb/100ft²</title>
                          </g>
                        ))}

                        {/* Actual user readings (Fann) */}
                        {rheoInputMode === 'readings' && rotorPoints.map(p => (
                          <g key={`act-dot-${p.rpm}`} className="group/dot-act cursor-pointer" onClick={() => setRheoSelectedRpm(p.rpm)}>
                            <circle
                              cx={p.px}
                              cy={p.pyActual}
                              r="6.5"
                              fill="#ffffff"
                              stroke={Math.abs(p.valActual - p.valHB) > 1.5 ? "#f97316" : "#3b82f6"}
                              strokeWidth="2.5"
                              className="transition-all duration-300 hover:r-8"
                            />
                            <title>Real {p.rpm} RPM: {p.valActual} lb/100ft²</title>
                          </g>
                        ))}
                      </svg>

                      {/* Legend overlay */}
                      <div className="flex flex-wrap gap-4 justify-center text-[9px] font-black uppercase tracking-wider text-zinc-500 mt-3">
                        <span className="flex items-center gap-1.5 text-halliburton-red">
                          <span className="w-3 h-1 bg-halliburton-red rounded-full"></span>
                          Herschel-Bulkley
                        </span>
                        <span className="flex items-center gap-1.5 text-amber-500">
                          <span className="w-3 h-0.5 border-t border-dashed border-amber-500"></span>
                          Bingham Plastic
                        </span>
                        {rheoInputMode === 'readings' ? (
                          <>
                            <span className="flex items-center gap-1.5 text-blue-400">
                              <span className="w-2.5 h-2.5 bg-white border-[2.5px] border-blue-500 rounded-full"></span>
                              {lang === 'es' ? 'Lecturas Fann (Real)' : 'Fann Readings (Actual)'}
                            </span>
                            <span className="flex items-center gap-1.5 text-orange-400">
                              <span className="w-3 h-0.5 border-t border-dotted border-orange-500"></span>
                              {lang === 'es' ? 'Desviación / Error' : 'Deviation / Error'}
                            </span>
                          </>
                        ) : (
                          <span className="flex items-center gap-1.5 text-red-400">
                            <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                            {lang === 'es' ? 'Puntos del Modelo' : 'Model Points'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Status Alert for Readings Mode */}
                    {rheoInputMode === 'readings' && (
                      <div className={`p-4 rounded-[2rem] border text-[10px] font-bold uppercase tracking-widest flex items-center gap-3 transition-colors ${
                        hasInconsistentProfile
                          ? 'bg-orange-500/10 border-orange-500/20 text-orange-400'
                          : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                      }`}>
                        <Icon name={hasInconsistentProfile ? 'alert-triangle' : 'check-circle-2'} size={18} className="shrink-0" />
                        <div>
                          <p>{hasInconsistentProfile ? t.rheoProfileInconsistent : t.rheoProfileConsistent}</p>
                          {hasInconsistentProfile && (
                            <p className="text-[8px] opacity-75 font-normal tracking-wide mt-1 normal-case">{t.rheoStatusWarningDesc}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Table container */}
                    <div className="space-y-3 pt-2 w-full">
                      <h3 className="text-xs font-black text-zinc-400 uppercase tracking-widest">
                        {rheoInputMode === 'readings' ? (lang === 'es' ? 'Comparación de Lecturas' : 'Readings Comparison') : (lang === 'es' ? 'Lecturas Dial Estimadas' : 'Estimated Dial Readings')}
                      </h3>
                      <div className="overflow-x-auto rounded-3xl border border-white/10 bg-zinc-950 p-4 sm:p-5">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-white/10 text-zinc-400 text-xs font-black uppercase tracking-wider">
                              <th className="pb-3 px-2 text-left">{lang === 'es' ? 'Rotor (RPM)' : 'Rotor Speed (RPM)'}</th>
                              {rheoInputMode === 'readings' && (
                                <th className="pb-3 px-2 text-right">{t.rheoTableColActual}</th>
                              )}
                              <th className="pb-3 px-2 text-right text-red-400">{t.rheoTableColCalc}</th>
                              {rheoInputMode === 'readings' ? (
                                <>
                                  <th className="pb-3 px-2 text-right">{t.rheoTableColDiff}</th>
                                  <th className="pb-3 px-2 text-right">{t.rheoTableColStatus}</th>
                                </>
                              ) : (
                                <th className="pb-3 px-2 text-right">Bingham (θ-B)</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10 text-zinc-200 font-mono">
                            {rheoRes.data.map(item => {
                              const isSelected = item.rpm === rheoSelectedRpm;
                              const diff = item.actualReading !== null ? (item.actualReading - item.thetaHB) : 0;
                              const isDiffWarning = Math.abs(diff) > 1.5;
                              const roundedDiff = Math.round(diff);

                              return (
                                <tr
                                  key={item.rpm}
                                  onClick={() => setRheoSelectedRpm(item.rpm)}
                                  className={`transition-colors cursor-pointer hover:bg-white/5 ${isSelected ? 'bg-white/5 border-l-4 border-halliburton-red text-white' : ''}`}
                                >
                                  <td className="py-3 px-2 text-left text-sm sm:text-base font-black whitespace-nowrap">
                                    <span className="inline-flex items-center gap-2">
                                      {isSelected && <span className="w-2 h-2 rounded-full bg-halliburton-red shrink-0"></span>}
                                      <span>{item.rpm} RPM</span>
                                    </span>
                                  </td>

                                  {rheoInputMode === 'readings' && (
                                    <td className="py-3 px-2 text-right text-lg sm:text-xl font-black text-white tabular-nums">
                                      {item.actualReading !== null ? Math.round(item.actualReading) : '-'}
                                    </td>
                                  )}

                                  <td className="py-3 px-2 text-right text-xl sm:text-2xl font-black text-red-400 tabular-nums">
                                    {Math.round(item.thetaHB)}
                                  </td>

                                  {rheoInputMode === 'readings' ? (
                                    <>
                                      <td className={`py-3 px-2 text-right text-base sm:text-lg font-black tabular-nums ${roundedDiff === 0 ? 'text-zinc-500' : roundedDiff > 0 ? 'text-red-400' : 'text-blue-400'}`}>
                                        {roundedDiff === 0 ? '0' : `${roundedDiff > 0 ? '+' : ''}${roundedDiff}`}
                                      </td>
                                      <td className="py-3 px-2 text-right">
                                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-black uppercase ${
                                          isDiffWarning
                                            ? 'bg-orange-500/15 text-orange-300 border border-orange-500/30'
                                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                        }`}>
                                          <Icon name={isDiffWarning ? 'alert-triangle' : 'check'} size={12} />
                                          {isDiffWarning ? t.rheoStatusWarning : t.rheoStatusOk}
                                        </span>
                                      </td>
                                    </>
                                  ) : (
                                    <td className="py-3 px-2 text-right text-base sm:text-lg font-bold text-zinc-400 tabular-nums">
                                      {Math.round(item.thetaBingham)}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-zinc-500 pt-1">
                        <span>{lang === 'en' ? 'H-B Model: τ = τ₀ + K·γⁿ' : 'Fórmula H-B: τ = τ₀ + K·γⁿ'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const isEn = lang === 'en';
                            let csv = "data:text/csv;charset=utf-8,\uFEFF";
                            csv += isEn
                              ? `COMPLETE HERSCHEL-BULKLEY RHEOGRAM\r\n`
                              : `REOGRAMA COMPLETO HERSCHEL-BULKLEY\r\n`;
                            csv += isEn
                              ? `Input Mode: ${rheoInputMode === 'readings' ? 'Actual Fann Readings' : 'Fluid Parameters'}\r\n`
                              : `Modo de Entrada: ${rheoInputMode === 'readings' ? 'Lecturas Fann Reales' : 'Parametros de Fluido'}\r\n`;
                            csv += `${isEn ? 'PV' : 'VP'}=${Math.round(rheoRes.vp)} cP, YP=${Math.round(rheoRes.yp)} lb/100ft2, Tau0=${Math.round(rheoRes.tau0)} lb/100ft2\r\n\r\n`;
                            if (rheoInputMode === 'readings') {
                              csv += isEn
                                ? `RPM,Shear Rate (s-1),Actual Reading,Calculated H-B,Deviation,Status\r\n`
                                : `RPM,Tasa de Corte (s-1),Lectura Real,Calculada H-B,Diferencia,Estado\r\n`;
                              rheoRes.data.forEach(d => {
                                const diff = d.actualReading - d.thetaHB;
                                const status = Math.abs(diff) > 1.5 ? (isEn ? "CHECK" : "REVISAR") : "OK";
                                csv += `${d.rpm},${d.gamma.toFixed(3)},${Math.round(d.actualReading)},${Math.round(d.thetaHB)},${Math.round(diff)},${status}\r\n`;
                              });
                            } else {
                              csv += isEn
                                ? `RPM,Shear Rate (s-1),Dial Reading (theta-HB),Bingham Reading (theta-B)\r\n`
                                : `RPM,Tasa de Corte (s-1),Lectura de Dial (theta-HB),Lectura Bingham (theta-B)\r\n`;
                              rheoRes.data.forEach(d => {
                                csv += `${d.rpm},${d.gamma.toFixed(3)},${Math.round(d.thetaHB)},${Math.round(d.thetaBingham)}\r\n`;
                              });
                            }
                            const uri = encodeURI(csv);
                            const a = document.createElement("a");
                            a.setAttribute("href", uri);
                            a.setAttribute("download", isEn ? `fann_rheology_profile_pv${Math.round(rheoRes.vp)}_yp${Math.round(rheoRes.yp)}.csv` : `perfil_reologia_fann_vp${Math.round(rheoRes.vp)}_yp${Math.round(rheoRes.yp)}.csv`);
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                          }}
                          className="text-halliburton-red hover:scale-105 transition-transform font-bold flex items-center gap-1"
                        >
                          {lang === 'es' ? 'Descargar Datos CSV' : 'Download CSV Data'} <Icon name="download" size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};

export default FluidCalculator;
