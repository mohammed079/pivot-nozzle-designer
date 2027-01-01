'use strict';
/* ملف جهاز واحد مشترك بين الفواني والسرعة والمساحة.
   الحقائق هنا مرة واحدة؛ تصميم الفواني سيناريو مرتبط بجهاز، لا نسخة منه.
   القيم القانونية: أطوال م، تصرف م³/ساعة، ضغط psi، مساحة اسمية فدان. */
const SAYL_DEVICES_KEY = 'sayl-devices-v1';
const SAYL_DEVICES_BACKUP_KEY = 'sayl-devices-backup-v1';
const SAYL_DEVICE_SCHEMA_VERSION = 1;
const SAYL_DEVICE_LIMIT = 50;
const SAYL_GPM_TO_M3H = 0.22712470752;
const SAYL_PSI_TO_BAR = 0.0689476;
const SAYL_FEDDAN_M2 = 4200;
const SAYL_DEVICE_LABELS = {
  name: 'اسم الجهاز', spans: 'أطوال البحور/الأبراج', outlets: 'عدد المخارج',
  plugs: 'السدادات', pipeIdMm: 'القطر الداخلي', pipeC: 'معامل C',
  lineStartPsi: 'الضغط عند أول الخط', wellFlowM3h: 'تصرف البير',
  revH100: 'زمن لفة 100% المشتق', revKnown: 'نقطة زمن اللفة المعروفة', sprinklerFamily: 'نوع الرشاش',
  nominalAreaFeddan: 'المساحة الاسمية', regulator: 'المنظمات', dropM: 'طول الدروب', ridgeWidthM: 'عرض الجرّة', elevation: 'منسوب الأبراج'
};
function saylNum(v, opts = {}) {
  if (v === '' || v == null) return null;
  let x = v;
  if (typeof x === 'string') {
    x = x.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/٫/g, '.').replace(/(\d)[،,](\d)/g, '$1.$2').replace(/\s+/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(x)) return null;
    x = Number(x);
  }
  if (typeof x !== 'number' || !isFinite(x)) return null;
  if (opts.integer && !Number.isInteger(x)) return null;
  if (opts.min != null && x < opts.min) return null;
  if (opts.max != null && x > opts.max) return null;
  if (opts.positive && !(x > 0)) return null;
  return x;
}
function saylText(v, max = 120) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}
function saylPlugList(v, outlets) {
  const out = new Set();
  const add = n => { if (Number.isInteger(n) && n >= 1 && (outlets == null || n <= outlets)) out.add(n); };
  if (Array.isArray(v)) v.forEach(x => add(saylNum(x, { integer: true })));
  else if (typeof v === 'string') {
    v.split(/[,،+\s]+/).filter(Boolean).forEach(part => {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part);
      if (!m) return;
      const a = +m[1], b = m[2] ? +m[2] : a;
      for (let n = Math.min(a, b); n <= Math.max(a, b) && n <= 1000; n++) add(n);
    });
  }
  return [...out].sort((a, b) => a - b).slice(0, 1000);
}
function saylMarksPlugs(marks, outlets) {
  const plugs = [];
  if (typeof marks !== 'string') return plugs;
  marks.split(',').forEach(part => {
    const m = /^\s*(\d+)(?:-(\d+))?\s*:\s*plug\s*$/i.exec(part);
    if (!m) return;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++)
      if (outlets == null || n <= outlets) plugs.push(n);
  });
  return plugs;
}
function sanitizeDeviceSpan(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const lengthM = saylNum(raw.lengthM ?? raw.len ?? raw.length ?? raw.towerLength,
    { positive: true, max: 10000 });
  const outlets = saylNum(raw.outlets ?? raw.cnt ?? raw.outletCount ?? raw.sprinklers,
    { integer: true, min: 0, max: 1000 });
  const marks = typeof raw.marks === 'string' ? raw.marks.slice(0, 2000) : '';
  const plugs = [...new Set([...saylPlugList(raw.plugs ?? raw.plugList ?? raw.plugged, outlets),
    ...saylMarksPlugs(marks, outlets)])].sort((a, b) => a - b);
  return { lengthM, outlets, plugs, marks,
    pipeIdMm: saylNum(raw.pipeIdMm ?? raw.pipeId ?? raw.IDmm, { positive: true, max: 10000 }),
    pipeC: saylNum(raw.pipeC ?? raw.C, { min: 80, max: 160 }),
    offsetM: saylNum(raw.offsetM ?? raw.offset, { min: 0, max: 10000 }),
    elevM: saylNum(raw.elevM ?? raw.elev ?? raw.elevation, { min: -100, max: 100 }),
    unequal: !!raw.unequal,
    distances: Array.isArray(raw.distances)
      ? raw.distances.slice(0, 1000).map(x => saylNum(x, { min: 0, max: 10000 }))
          .filter(x => x != null) : null,
    distAuto: raw.distAuto == null ? true : !!raw.distAuto };
}
function saylStableDeviceId(name) {
  let h = 2166136261;
  for (const ch of String(name || 'device')) {
    h ^= ch.codePointAt(0); h = Math.imul(h, 16777619);
  }
  return 'device-' + (h >>> 0).toString(36);
}
function sanitizeDeviceProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = saylText(raw.name ?? raw.deviceName ?? raw.title, 80);
  if (!name) return null;
  let id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(raw.id)
    ? raw.id : saylStableDeviceId(name);
  const reg = raw.regulator && typeof raw.regulator === 'object' ? raw.regulator : {};
  const regulator = {
    model: ['auto','psr2','allflo','kprx','custom','none'].includes(reg.model ?? raw.regulatorModel)
      ? (reg.model ?? raw.regulatorModel) : null,
    setPsi: saylNum(reg.setPsi ?? raw.regulatorSetPsi ?? raw.regSetPsi, { positive: true, max: 500 }),
    minGpm: saylNum(reg.minGpm ?? raw.regulatorMinGpm ?? raw.regFlowMin, { min: 0, max: 10000 }),
    maxGpm: saylNum(reg.maxGpm ?? raw.regulatorMaxGpm ?? raw.regFlowMax, { min: 0, max: 10000 })
  };
  const legacyLengths = raw.towerLengths ?? raw.spanLengths ?? raw.lengths;
  const legacySpans = Array.isArray(raw.spans) ? raw.spans
    : Array.isArray(legacyLengths) ? legacyLengths.map((lengthM, i) => ({
        lengthM,
        outlets: Array.isArray(raw.outletsPerSpan) ? raw.outletsPerSpan[i]
          : Array.isArray(raw.outletCounts) ? raw.outletCounts[i] : null,
        plugs: Array.isArray(raw.plugsPerSpan) ? raw.plugsPerSpan[i] : [],
        elevM: Array.isArray(raw.towerElevations) ? raw.towerElevations[i]
          : Array.isArray(raw.elevations) ? raw.elevations[i] : null
      })) : [];
  const knownPct = raw.revKnownPct ?? raw.knownPct;
  const knownHours = raw.revKnownHours ?? raw.knownHours;
  const rev100 = raw.revH100 ?? raw.revHours100;
  const flowM3h = raw.wellFlowM3h ?? (saylNum(raw.wellFlowGpm ?? raw.flowGpm, { positive: true }) != null
    ? saylNum(raw.wellFlowGpm ?? raw.flowGpm) * SAYL_GPM_TO_M3H
    : raw.flowUnit === 'gpm' && saylNum(raw.flow, { positive: true }) != null
      ? saylNum(raw.flow) * SAYL_GPM_TO_M3H : raw.wellFlow ?? raw.flow);
  const nominalFeddan = raw.nominalAreaFeddan ?? raw.nominalFeddan ??
    (saylNum(raw.nominalAreaHa ?? raw.areaHa, { positive: true }) != null
      ? saylNum(raw.nominalAreaHa ?? raw.areaHa) * 10000 / SAYL_FEDDAN_M2 : null);
  if (regulator.minGpm != null && regulator.maxGpm != null &&
      regulator.maxGpm < regulator.minGpm) { regulator.minGpm = null; regulator.maxGpm = null; }
  return { id, name,
    spans: legacySpans.slice(0, 30).map(sanitizeDeviceSpan).filter(Boolean),
    pipeIdMm: saylNum(raw.pipeIdMm ?? raw.pipeId ?? raw.IDmm ?? raw.diameterMm,
      { positive: true, max: 10000 }),
    pipeC: saylNum(raw.pipeC ?? raw.C ?? raw.cFactor, { min: 80, max: 160 }),
    lineStartPsi: saylNum(raw.lineStartPsi ?? raw.basePsi ?? raw.linePressurePsi,
      { positive: true, max: 1000 }),
    wellFlowM3h: saylNum(flowM3h, { positive: true, max: 100000 }),
    revKnownPct: saylNum(knownPct, { positive: true, max: 100 }) ??
      (saylNum(rev100, { positive: true }) ? 100 : null),
    revKnownHours: saylNum(knownHours, { positive: true, max: 10000 }) ??
      saylNum(rev100, { positive: true, max: 10000 }),
    revH100: (() => { const pct = saylNum(knownPct, { positive: true, max: 100 });
      const hrs = saylNum(knownHours, { positive: true, max: 10000 });
      if (pct && hrs) return hrs * pct / 100;
      return saylNum(rev100, { positive: true, max: 10000 }); })(),
    revSource: (() => { const pct = saylNum(knownPct, { positive: true, max: 100 });
      const hrs = saylNum(knownHours, { positive: true, max: 10000 });
      return pct && hrs ? 'مشتق من نقطة معروفة ' + pct + '% = ' + hrs + ' ساعة'
        : saylNum(rev100, { positive: true }) ? 'مشتق من نقطة معروفة 100% = ' + rev100 + ' ساعة' : null; })(),
    sprinklerFamily: typeof (raw.sprinklerFamily ?? raw.familyId ?? raw.family) === 'string' &&
      /^[a-z0-9_.-]+$/i.test(raw.sprinklerFamily ?? raw.familyId ?? raw.family)
      ? (raw.sprinklerFamily ?? raw.familyId ?? raw.family) : null,
    sprinklerSystem: typeof (raw.sprinklerSystem ?? raw.systemId ?? raw.system) === 'string' &&
      /^[a-z0-9_.-]+$/i.test(raw.sprinklerSystem ?? raw.systemId ?? raw.system)
      ? (raw.sprinklerSystem ?? raw.systemId ?? raw.system) : null,
    nominalAreaFeddan: saylNum(nominalFeddan, { positive: true, max: 1000000 }),
    dropM: saylNum(raw.dropM ?? raw.drop, { min: 0, max: 100 }),
    ridgeWidthM: saylNum(raw.ridgeWidthM ?? raw.ridgeWidth, { positive: true, max: 100 }),
    regulator,
    source: saylText(raw.source, 80) || null,
    extra: raw.extra && typeof raw.extra === 'object' && !Array.isArray(raw.extra)
      ? JSON.parse(JSON.stringify(raw.extra).slice(0, 10000)) : {},
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : null };
}
function sanitizeDeviceRegistry(raw) {
  const list = Array.isArray(raw) ? raw
    : raw && Array.isArray(raw.devices) ? raw.devices
    : raw && Array.isArray(raw.profiles) ? raw.profiles
    : raw && Array.isArray(raw.items) ? raw.items
    : raw && raw.registry ? sanitizeDeviceRegistry(raw.registry).devices : [];
  const devices = [], ids = new Set(), names = new Set();
  for (const item of list.slice(0, SAYL_DEVICE_LIMIT)) {
    const d = sanitizeDeviceProfile(item); if (!d) continue;
    let suffix = 2;
    while (ids.has(d.id)) d.id = d.id.slice(0, 72) + '-' + (suffix++);
    if (names.has(d.name.toLocaleLowerCase('ar'))) continue;
    ids.add(d.id); names.add(d.name.toLocaleLowerCase('ar')); devices.push(d);
  }
  const selectedRaw = raw && (raw.selectedId ?? raw.selectedDeviceId ?? raw.currentDeviceId);
  const selectedId = devices.some(d => d.id === selectedRaw) ? selectedRaw
    : raw && devices.some(d => d.name === raw.selectedName) ? devices.find(d => d.name === raw.selectedName).id : null;
  return { schemaVersion: SAYL_DEVICE_SCHEMA_VERSION, version: SAYL_DEVICE_SCHEMA_VERSION, selectedId, devices };
}
function deviceComputedArea(profile) {
  const lengths = (profile && profile.spans || []).map(s => s.lengthM).filter(x => x > 0);
  if (!lengths.length || lengths.length !== (profile.spans || []).length) return null;
  const radiusM = lengths.reduce((a, b) => a + b, 0);
  const fullM2 = Math.PI * radiusM * radiusM;
  return { radiusM, fullM2, halfM2: fullM2 / 2,
    fullHa: fullM2 / 10000, halfHa: fullM2 / 20000,
    fullFeddan: fullM2 / SAYL_FEDDAN_M2, halfFeddan: fullM2 / 2 / SAYL_FEDDAN_M2 };
}
function deviceAreaHa(profile) {
  const computed = deviceComputedArea(profile);
  if (computed) return computed.fullHa;
  return profile && profile.nominalAreaFeddan
    ? profile.nominalAreaFeddan * SAYL_FEDDAN_M2 / 10000 : null;
}
function deviceMissing(profile, tool) {
  if (!profile) return ['اختيار جهاز من «أجهزتي»'];
  const missing = [], spans = profile.spans || [];
  const needSpans = tool === 'sheet' || tool === 'area';
  if (needSpans && (!spans.length || spans.some(s => !(s.lengthM > 0))))
    missing.push(SAYL_DEVICE_LABELS.spans);
  if (tool === 'sheet') {
    if (!spans.length || spans.some(s => s.outlets == null)) missing.push(SAYL_DEVICE_LABELS.outlets);
    if (profile.pipeIdMm == null) missing.push(SAYL_DEVICE_LABELS.pipeIdMm);
    if (profile.pipeC == null) missing.push(SAYL_DEVICE_LABELS.pipeC);
    if (profile.lineStartPsi == null) missing.push(SAYL_DEVICE_LABELS.lineStartPsi);
    if (profile.wellFlowM3h == null) missing.push(SAYL_DEVICE_LABELS.wellFlowM3h);
    if (!profile.sprinklerFamily) missing.push(SAYL_DEVICE_LABELS.sprinklerFamily);
    if (profile.dropM == null) missing.push(SAYL_DEVICE_LABELS.dropM);
  }
  if (tool === 'speed') {
    if (profile.revH100 == null) missing.push(SAYL_DEVICE_LABELS.revH100);
    if (profile.wellFlowM3h == null) missing.push(SAYL_DEVICE_LABELS.wellFlowM3h);
    if (deviceAreaHa(profile) == null) missing.push('المساحة المحسوبة أو الاسمية');
  }
  if (tool === 'area' && profile.nominalAreaFeddan == null)
    missing.push(SAYL_DEVICE_LABELS.nominalAreaFeddan + ' (اختيارية)');
  return missing;
}
function sameDeviceValue(a, b) {
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' && typeof b === 'number')
    return Math.abs(a - b) <= Math.max(1e-9, Math.abs(a) * 1e-9);
  return JSON.stringify(a) === JSON.stringify(b);
}
function deviceDiff(profile, facts) {
  if (!profile || !facts) return [];
  const out = [];
  const check = (key, label, a, b) => { if (!sameDeviceValue(a, b)) out.push({ key, label }); };
  if ('spans' in facts) check('spans', SAYL_DEVICE_LABELS.spans,
    (profile.spans || []).map(s => [s.lengthM, s.outlets, s.plugs, s.marks, s.pipeIdMm, s.pipeC, s.elevM]),
    (facts.spans || []).map(s => [s.lengthM, s.outlets, s.plugs, s.marks, s.pipeIdMm, s.pipeC, s.elevM]));
  ['pipeIdMm','pipeC','lineStartPsi','wellFlowM3h','revH100','sprinklerFamily',
   'nominalAreaFeddan','dropM','ridgeWidthM'].forEach(k => {
    if (k in facts) check(k, SAYL_DEVICE_LABELS[k], profile[k], facts[k]);
  });
  if ('areaHa' in facts) check('areaHa', 'مساحة الجهاز', deviceAreaHa(profile), facts.areaHa);
  if ('regulator' in facts) check('regulator', SAYL_DEVICE_LABELS.regulator,
    profile.regulator, facts.regulator);
  return out;
}
function mergeDeviceFacts(profile, facts) {
  const merged = { ...(profile || {}), ...(facts || {}) };
  if (facts && facts.areaHa != null && facts.nominalAreaFeddan == null &&
      !deviceComputedArea(merged))
    merged.nominalAreaFeddan = facts.areaHa * 10000 / SAYL_FEDDAN_M2;
  delete merged.areaHa;
  if (facts && facts.revH100 != null && facts.revKnownPct == null) {
    merged.revKnownPct = 100; merged.revKnownHours = facts.revH100;
  }
  return sanitizeDeviceProfile(merged);
}
function fillEmptyDeviceFields(existing, incoming) {
  const out = { ...(existing || {}) };
  Object.entries(incoming || {}).forEach(([k, v]) => {
    const cur = out[k];
    const empty = cur == null || cur === '' || (Array.isArray(cur) && !cur.length) ||
      (cur && typeof cur === 'object' && !Array.isArray(cur) &&
       Object.values(cur).every(x => x == null || x === ''));
    if (empty && v != null && v !== '') out[k] = v;
    else if (cur && v && typeof cur === 'object' && typeof v === 'object' &&
             !Array.isArray(cur) && !Array.isArray(v))
      out[k] = fillEmptyDeviceFields(cur, v);
  });
  return sanitizeDeviceProfile(out) || out;
}
function mergeDeviceRegistryImport(existingRaw, incomingRaw) {
  const existing = sanitizeDeviceRegistry(existingRaw);
  const incoming = sanitizeDeviceRegistry(incomingRaw && incomingRaw.devices
    ? incomingRaw : incomingRaw && incomingRaw.registry);
  incoming.devices.forEach(d => {
    const idx = existing.devices.findIndex(x => x.id === d.id ||
      x.name.toLocaleLowerCase('ar') === d.name.toLocaleLowerCase('ar'));
    if (idx >= 0) existing.devices[idx] = fillEmptyDeviceFields(existing.devices[idx], d);
    else existing.devices.push(d);
  });
  if (!existing.selectedId && incoming.selectedId) existing.selectedId = incoming.selectedId;
  return existing;
}
/* تصدير واحد يرجع كل حالة محفوظة، واستيراد يدمج ولا يستبدل.
   القيم الحالية غير الفارغة تكسب؛ التعارض في قوائم مسماة يبقى نسخة
   إضافية باسم مميز، فلا جهاز أو تصميم يضيع ولا قيمة مستخدم تتكتب فوقها. */
const SAYL_EXPORT_SCHEMA_VERSION = 1;
const SAYL_STORAGE_KEYS = {
  registry: SAYL_DEVICES_KEY,
  savedDesigns: 'sayl-saved-designs-v1',
  speedDevices: 'sayl-speed-devices-v1',
  areaSettings: 'sayl-area-settings-v1',
  sheetState: 'pivot-nozzle-design-v2',
  deviceRecord: 'sayl-device-record-v1',
  sheetViews: 'sayl-sheet-views-v1',
  sheetResults: 'sayl-sheet-results-v1',
  sheetSumAreaOptOut: 'sayl-sheet-sum-area-optout-v1',
  sheetFilterLossOptOut: 'sayl-sheet-filter-loss-optout-v1',
  sheetSpanNozzlesOptOut: 'sayl-sheet-span-nozzles-optout-v1',
  speedResults: 'sayl-speed-results-v1',
  areaResults: 'sayl-area-results-v1',
  areaResultsVersion: 'sayl-area-results-version',
  theme: 'sayl-theme'
};
function saylClone(v) {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}
function saylStorageRead(storage, key) {
  try {
    const raw = storage.getItem(key);
    if (raw == null) return null;
    try { return JSON.parse(raw); } catch (e) { return raw; }
  } catch (e) { return null; }
}
function saylStorageWrite(storage, key, value) {
  if (value == null) return;
  storage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
}
function buildSaylFullExport(storage, exportedAt) {
  const values = {};
  Object.entries(SAYL_STORAGE_KEYS).forEach(([field, key]) => {
    values[field] = saylStorageRead(storage, key);
  });
  const registry = sanitizeDeviceRegistry(values.registry);
  const areaSettings = values.areaSettings && typeof values.areaSettings === 'object'
    ? values.areaSettings : null;
  const storageSnapshot = {};
  Object.entries(SAYL_STORAGE_KEYS).forEach(([field, key]) => {
    storageSnapshot[key] = saylClone(values[field]);
  });
  return {
    kind: 'sayl-full-export',
    exportSchemaVersion: SAYL_EXPORT_SCHEMA_VERSION,
    schemaVersion: SAYL_DEVICE_SCHEMA_VERSION,
    exportedAt: exportedAt || new Date().toISOString(),
    registry,
    devices: registry,
    savedDesigns: Array.isArray(values.savedDesigns) ? values.savedDesigns : [],
    speedDevices: Array.isArray(values.speedDevices) ? values.speedDevices : [],
    areaSettings,
    areaSeason: areaSettings ? {
      planted: Array.isArray(areaSettings.planted) ? areaSettings.planted
        : Array.isArray(areaSettings.plantedRidges) ? areaSettings.plantedRidges : [],
      plantedSide: areaSettings.plantedSide || null
    } : null,
    sheetState: values.sheetState,
    state: values.sheetState,
    deviceRecord: values.deviceRecord,
    record: values.deviceRecord,
    sheetViews: values.sheetViews,
    sheetResults: values.sheetResults,
    sheetOptOuts: {
      sumArea: values.sheetSumAreaOptOut,
      filterLoss: values.sheetFilterLossOptOut,
      spanNozzles: values.sheetSpanNozzlesOptOut
    },
    speedResults: values.speedResults,
    areaResults: values.areaResults,
    areaResultsVersion: values.areaResultsVersion,
    theme: values.theme,
    storage: storageSnapshot
  };
}
function writeSaylBackup(storage, reason, data) {
  try {
    const prior = saylStorageRead(storage, SAYL_DEVICES_BACKUP_KEY);
    const snapshots = prior && Array.isArray(prior.snapshots) ? prior.snapshots.slice(-4)
      : prior ? [{ backedUpAt: prior.backedUpAt || null, reason: prior.reason || 'prior',
          data: prior.data }] : [];
    const entry = { backedUpAt: new Date().toISOString(), reason, data: saylClone(data) };
    snapshots.push(entry);
    storage.setItem(SAYL_DEVICES_BACKUP_KEY, JSON.stringify({
      ...entry, snapshots }));
    return true;
  } catch (e) { return false; }
}
function saylIsEmpty(v) {
  return v == null || v === '' || (Array.isArray(v) && !v.length) ||
    (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
}
function mergeSaylValue(existing, incoming, key) {
  if (saylIsEmpty(existing)) return saylClone(incoming);
  if (saylIsEmpty(incoming)) return saylClone(existing);
  if (Array.isArray(existing) && Array.isArray(incoming)) {
    const primitive = [...existing, ...incoming].every(x => x == null ||
      ['string','number','boolean'].includes(typeof x));
    if (!primitive) return saylClone(existing);
    if (['results','selectedResults','selectedViews'].includes(key))
      return [...new Set([...existing, ...incoming])];
    const out = [];
    for (let i = 0; i < Math.max(existing.length, incoming.length); i++)
      out[i] = saylIsEmpty(existing[i]) ? saylClone(incoming[i]) : saylClone(existing[i]);
    return out;
  }
  if (existing && incoming && typeof existing === 'object' && typeof incoming === 'object' &&
      !Array.isArray(existing) && !Array.isArray(incoming)) {
    const out = { ...saylClone(existing) };
    Object.entries(incoming).forEach(([k, v]) => {
      out[k] = k in out ? mergeSaylValue(out[k], v, k) : saylClone(v);
    });
    return out;
  }
  return saylClone(existing);
}
function mergeSaylNamedList(existingRaw, incomingRaw, suffix) {
  const out = Array.isArray(existingRaw) ? saylClone(existingRaw).filter(x => x && typeof x === 'object') : [];
  const incoming = Array.isArray(incomingRaw) ? incomingRaw : [];
  incoming.forEach(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const name = saylText(item.name, 80);
    if (!name) return;
    const same = out.find(x => (item.id && x.id === item.id) ||
      saylText(x.name, 80).toLocaleLowerCase('ar') === name.toLocaleLowerCase('ar'));
    if (!same) { out.push(saylClone(item)); return; }
    if (JSON.stringify(same) === JSON.stringify(item)) return;
    let copyName = (name + suffix).slice(0, 80), n = 2;
    while (out.some(x => saylText(x.name, 80).toLocaleLowerCase('ar') ===
        copyName.toLocaleLowerCase('ar')))
      copyName = (name + suffix + ' ' + (n++)).slice(0, 80);
    let copyId = typeof item.id === 'string' && item.id ? (item.id + '-import').slice(0, 80) : null;
    n = 2;
    while (copyId && out.some(x => x.id === copyId))
      copyId = (item.id + '-import-' + (n++)).slice(0, 80);
    out.push({ ...saylClone(item), ...(copyId ? { id: copyId } : {}), name: copyName });
  });
  return out;
}
function normalizeSaylImportPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    throw new Error('ملف JSON مش صالح للاستيراد');
  const fromStorage = {};
  const snapshot = payload.storage && typeof payload.storage === 'object' ? payload.storage
    : payload.data && payload.data.storage && typeof payload.data.storage === 'object'
      ? payload.data.storage : null;
  if (snapshot) Object.entries(SAYL_STORAGE_KEYS).forEach(([field, key]) => {
    if (key in snapshot) fromStorage[field] = snapshot[key];
  });
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const pick = (...vals) => vals.find(v => v !== undefined);
  const areaSettings = pick(payload.areaSettings, data.areaSettings, fromStorage.areaSettings,
    payload.areaSeason && (payload.areaSeason.lengths || payload.areaSeason.towerCount != null)
      ? payload.areaSeason : undefined);
  const season = payload.areaSeason && typeof payload.areaSeason === 'object'
    ? payload.areaSeason : data.areaSeason;
  return {
    registry: pick(payload.registry, payload.devices, data.registry, data.devices,
      fromStorage.registry),
    savedDesigns: pick(payload.savedDesigns, data.savedDesigns, data.designs,
      fromStorage.savedDesigns, payload.designs),
    speedDevices: pick(payload.speedDevices, data.speedDevices, fromStorage.speedDevices),
    areaSettings: season && areaSettings && typeof areaSettings === 'object'
      ? mergeSaylValue(areaSettings, {
          planted: season.planted ?? season.plantedRidges,
          plantedSide: season.plantedSide }, 'areaSettings')
      : season && !areaSettings
        ? { planted: season.planted ?? season.plantedRidges ?? [],
            plantedSide: season.plantedSide || 'center' }
        : areaSettings,
    sheetState: pick(payload.sheetState, payload.state, data.sheetState, data.state,
      fromStorage.sheetState),
    deviceRecord: pick(payload.deviceRecord, payload.record, data.deviceRecord, data.record,
      fromStorage.deviceRecord),
    sheetViews: pick(payload.sheetViews, data.sheetViews, fromStorage.sheetViews),
    sheetResults: pick(payload.sheetResults, data.sheetResults, fromStorage.sheetResults),
    sheetSumAreaOptOut: pick(payload.sheetOptOuts && payload.sheetOptOuts.sumArea,
      fromStorage.sheetSumAreaOptOut),
    sheetFilterLossOptOut: pick(payload.sheetOptOuts && payload.sheetOptOuts.filterLoss,
      fromStorage.sheetFilterLossOptOut),
    sheetSpanNozzlesOptOut: pick(payload.sheetOptOuts && payload.sheetOptOuts.spanNozzles,
      fromStorage.sheetSpanNozzlesOptOut),
    speedResults: pick(payload.speedResults, data.speedResults, fromStorage.speedResults),
    areaResults: pick(payload.areaResults, data.areaResults, fromStorage.areaResults),
    areaResultsVersion: pick(payload.areaResultsVersion, data.areaResultsVersion,
      fromStorage.areaResultsVersion),
    theme: pick(payload.theme, data.theme, fromStorage.theme)
  };
}
function mergeSaylFullImport(storage, payload) {
  const incoming = normalizeSaylImportPayload(payload);
  writeSaylBackup(storage, 'before-import', buildSaylFullExport(storage));
  const current = buildSaylFullExport(storage);
  const merged = {};
  merged.registry = mergeDeviceRegistryImport(current.registry, incoming);
  merged.savedDesigns = mergeSaylNamedList(current.savedDesigns, incoming.savedDesigns,
    ' (من استيراد)');
  merged.speedDevices = mergeSaylNamedList(current.speedDevices, incoming.speedDevices,
    ' (من استيراد)');
  ['areaSettings','sheetState','deviceRecord','sheetViews','sheetResults',
   'sheetSumAreaOptOut','sheetFilterLossOptOut','sheetSpanNozzlesOptOut',
   'speedResults','areaResults','areaResultsVersion','theme'].forEach(field => {
    merged[field] = mergeSaylValue(current[field], incoming[field], field);
  });
  Object.entries(SAYL_STORAGE_KEYS).forEach(([field, key]) => {
    if (merged[field] !== undefined) saylStorageWrite(storage, key, merged[field]);
  });
  /* البيانات القديمة المستوردة تتحول لملفات جهاز أيضًا، من غير ما
     تتخطى عشان فيه سجل موجود أصلًا. */
  merged.registry = migrateLegacyDevices(storage);
  return merged;
}
function profileFromSheetState(name, state, source) {
  const st = state || {}, metric = st.units !== 'imperial';
  const q = saylNum(st.Q, { positive: true });
  const base = saylNum(st.baseP, { positive: true });
  const regSet = saylNum(st.regSet, { positive: true });
  return sanitizeDeviceProfile({ name, source: source || 'تصميم فواني محفوظ',
    spans: Array.isArray(st.spanBoxes) ? st.spanBoxes : [],
    pipeIdMm: st.IDmm, pipeC: st.C,
    lineStartPsi: base == null ? null : metric ? base / SAYL_PSI_TO_BAR : base,
    wellFlowM3h: q == null ? null : metric ? q : q * SAYL_GPM_TO_M3H,
    revH100: st.revH100, sprinklerFamily: st.family, sprinklerSystem: st.system, dropM: st.dropM,
    regulator: st.regulatorPosition === 'outlet' || regSet != null ? {
      model: st.regulatorModel || 'auto',
      setPsi: regSet == null ? null : metric ? regSet / SAYL_PSI_TO_BAR : regSet,
      minGpm: st.regFlowMin, maxGpm: st.regFlowMax } : { model: null } });
}
function profileFromSpeedDevice(d) {
  if (!d || typeof d !== 'object') return null;
  const knownPct = saylNum(d.knownPct), knownHours = saylNum(d.knownHours);
  const revH100 = saylNum(d.revHours100) ??
    (knownPct > 0 && knownPct <= 100 && knownHours > 0 ? knownHours * knownPct / 100 : null);
  const flow = saylNum(d.flow, { positive: true });
  const areaHa = saylNum(d.areaHa, { positive: true });
  return sanitizeDeviceProfile({ id: d.id, name: d.name, source: 'جهاز سرعة محفوظ',
    revKnownPct: knownPct, revKnownHours: knownHours, revH100, wellFlowM3h: flow == null ? null : d.flowUnit === 'gpm' ? flow * SAYL_GPM_TO_M3H : flow,
    nominalAreaFeddan: areaHa == null ? null : areaHa * 10000 / SAYL_FEDDAN_M2 });
}
function profileFromAreaState(state) {
  const st = state || {};
  const rawLengths = st.lengths ?? st.towerLengths ?? st.spanLengths;
  const lengths = Array.isArray(rawLengths)
    ? rawLengths.map(x => saylNum(x, { positive: true })).filter(x => x != null) : [];
  const nominal = st.nominalFeddan ?? st.nominalAreaFeddan ?? st.nominal;
  if (!lengths.length && saylNum(nominal) == null) return null;
  return sanitizeDeviceProfile({ id: st.deviceId || 'device-area-saved',
    name: st.deviceName || 'جهاز المساحة المحفوظ',
    source: 'حاسبة المساحة',
    spans: lengths.map(lengthM => ({ lengthM, outlets: null, plugs: [] })),
    nominalAreaFeddan: nominal, ridgeWidthM: st.ridgeWidth ?? st.ridgeWidthM });
}
function addMigratedProfile(registry, profile) {
  if (!profile) return null;
  let candidate = profile, n = 2;
  while (registry.devices.some(d => d.name.toLocaleLowerCase('ar') ===
      candidate.name.toLocaleLowerCase('ar'))) {
    const same = registry.devices.find(d => d.name.toLocaleLowerCase('ar') ===
      candidate.name.toLocaleLowerCase('ar'));
    if (same && !deviceDiff(same, candidate).length) return same;
    candidate = { ...candidate, id: candidate.id + '-' + n,
      name: (profile.name + ' — ' + (profile.source || 'مصدر آخر')).slice(0, 80) };
    if (n++ > 20) break;
  }
  registry.devices.push(candidate);
  return candidate;
}
function stripSheetDeviceFacts(state, profile) {
  const st = { ...(state || {}) };
  if (!profile) return st;
  const facts = profileFromSheetState(profile.name, st);
  const diff = new Set(deviceDiff(profile, facts).map(x => x.key));
  if (!diff.has('spans')) delete st.spanBoxes;
  if (!diff.has('pipeIdMm')) delete st.IDmm;
  if (!diff.has('pipeC')) delete st.C;
  if (!diff.has('lineStartPsi')) delete st.baseP;
  if (!diff.has('wellFlowM3h')) delete st.Q;
  if (!diff.has('revH100')) delete st.revH100;
  if (!diff.has('sprinklerFamily')) { delete st.family; delete st.system; }
  if (!diff.has('dropM')) delete st.dropM;
  if (!diff.has('regulator')) {
    delete st.regSet; delete st.regulatorPosition; delete st.regulatorModel;
    delete st.regFlowMin; delete st.regFlowMax;
  }
  return st;
}
function migrateLegacyDevices(storage) {
  const read = key => { try { return JSON.parse(storage.getItem(key) || 'null'); } catch (e) { return null; } };
  const rawRegistry = read(SAYL_DEVICES_KEY);
  const registry = sanitizeDeviceRegistry(rawRegistry);
  let changed = false;
  const designs = read('sayl-saved-designs-v1');
  const speedLegacy = read('sayl-speed-devices-v1');
  const areaLegacy = read('sayl-area-settings-v1');
  const registryNeedsConversion = !!rawRegistry &&
    JSON.stringify(rawRegistry) !== JSON.stringify(registry);
  const legacyNeedsMigration =
    (Array.isArray(designs) && designs.some(d => d && typeof d === 'object' &&
      !registry.devices.some(p => p.id === d.deviceId))) ||
    (Array.isArray(speedLegacy) && speedLegacy.some(d => d && d.name &&
      !registry.devices.some(p => p.name.toLocaleLowerCase('ar') ===
        String(d.name).toLocaleLowerCase('ar')))) ||
    (!!profileFromAreaState(areaLegacy) &&
      !registry.devices.some(p => p.name === 'جهاز المساحة المحفوظ'));
  if (registryNeedsConversion || legacyNeedsMigration) {
    writeSaylBackup(storage, registryNeedsConversion ? 'schema-migration' : 'legacy-migration',
      buildSaylFullExport(storage));
    changed = true;
  }
  if (Array.isArray(designs)) {
    let designsChanged = false;
    const next = designs.map(design => {
      if (!design || typeof design !== 'object') return design;
      let profile = registry.devices.find(d => d.id === design.deviceId);
      if (!profile) {
        const migrated = profileFromSheetState(design.name, design.state);
        if (migrated) migrated.id = design.deviceId ||
          ('device-' + String(design.id || saylStableDeviceId(design.name)).replace(/[^A-Za-z0-9_-]/g, '-')).slice(0, 80);
        profile = addMigratedProfile(registry, migrated);
        if (profile) changed = true;
      }
      if (!profile) return design;
      const state = stripSheetDeviceFacts(design.state, profile);
      if (design.deviceId !== profile.id || JSON.stringify(state) !== JSON.stringify(design.state))
        designsChanged = true;
      return { ...design, deviceId: profile.id, state };
    });
    if (designsChanged) {
      try { storage.setItem('sayl-saved-designs-v1', JSON.stringify(next)); } catch (e) {}
    }
  }
  if (Array.isArray(speedLegacy)) speedLegacy.forEach(d => {
    if (addMigratedProfile(registry, profileFromSpeedDevice(d))) changed = true;
  });
  const areaProfile = profileFromAreaState(areaLegacy);
  if (areaProfile && addMigratedProfile(registry, areaProfile)) changed = true;
  if (changed) {
    try { storage.setItem(SAYL_DEVICES_KEY, JSON.stringify(registry)); } catch (e) {}
  }
  return registry;
}
function parseDeviceSpansText(text) {
  const lines = String(text || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  return lines.map((line, i) => {
    const m = /^([0-9٠-٩۰-۹]+(?:[.,٫][0-9٠-٩۰-۹]+)?)\s*[x×]\s*([0-9٠-٩۰-۹]*)(.*)$/i.exec(line);
    if (!m) throw new Error('بحر ' + (i + 1) + ': اكتب الطول×عدد المخارج');
    const rest = m[3] || '';
    const plugMatch = /plug\s*:\s*([0-9,\-+،\s]+)/i.exec(rest);
    const marksMatch = /marks\s*:\s*([^\s]+(?:\s*,\s*[^\s]+)*)/i.exec(rest);
    const outlets = m[2] === '' ? null : saylNum(m[2], { integer: true, min: 0 });
    return sanitizeDeviceSpan({ lengthM: m[1], outlets,
      plugs: plugMatch ? saylPlugList(plugMatch[1], outlets) : [],
      marks: marksMatch ? marksMatch[1] : '' });
  });
}
function deviceSpansText(profile) {
  return (profile && profile.spans || []).map(s =>
    (s.lengthM == null ? '' : s.lengthM) + '×' + (s.outlets == null ? '' : s.outlets) +
    (s.plugs && s.plugs.length ? ' plug:' + s.plugs.join(',') : '') +
    (s.marks ? ' marks:' + s.marks : '')).join('\n');
}

if (typeof document !== 'undefined' && typeof localStorage !== 'undefined') {
  migrateLegacyDevices(localStorage);
  window.SaylDevices = { key: SAYL_DEVICES_KEY, sanitizeDeviceRegistry, mergeDeviceRegistryImport, backupKey: SAYL_DEVICES_BACKUP_KEY,
    sanitizeDeviceProfile, deviceMissing, deviceDiff, deviceComputedArea, deviceAreaHa, parseDeviceSpansText, deviceSpansText,
    stripSheetDeviceFacts, buildFullExport: () => buildSaylFullExport(localStorage),
    mergeFullImport: payload => mergeSaylFullImport(localStorage, payload),
    load() { try { return sanitizeDeviceRegistry(JSON.parse(localStorage.getItem(SAYL_DEVICES_KEY) || 'null')); }
      catch (e) { return sanitizeDeviceRegistry(null); } },
    save(registry) { localStorage.setItem(SAYL_DEVICES_KEY,
      JSON.stringify(sanitizeDeviceRegistry(registry))); },
    selected() { const r = this.load(); return r.devices.find(d => d.id === r.selectedId) || null; },
    select(id) { const r = this.load(); r.selectedId = r.devices.some(d => d.id === id) ? id : null;
      this.save(r); return this.selected(); }
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, d = 3) => v == null || !isFinite(v) ? '—'
    : String(Math.round(v * 10 ** d) / 10 ** d);
  function toolName() {
    if (document.getElementById('inputsPanel')) return 'sheet';
    if (document.getElementById('speedCalc')) return 'speed';
    if (document.getElementById('areaCalc')) return 'area';
    return null;
  }
  function mountDevices() {
    const tool = toolName(); if (!tool || document.getElementById('saylDevices')) return;
    const adapter = window.SaylDeviceAdapters && window.SaylDeviceAdapters[tool];
    const host = tool === 'sheet' ? document.getElementById('inputsPanel')
      : tool === 'speed' ? document.getElementById('speedCalc')
      : document.getElementById('areaCalc');
    if (!host) return;
    const section = document.createElement('section');
    section.className = 'sayl-devices'; section.id = 'saylDevices';
    section.innerHTML = `
      <div class="sayl-devices-head"><h2>أجهزتي</h2><span>ملف الجهاز مشترك بين الفواني والسرعة والمساحة</span></div>
      <div class="sayl-devices-row">
        <div class="field"><label for="saylDeviceSelect">اختر الجهاز</label>
          <select id="saylDeviceSelect"><option value="">بلا جهاز محفوظ</option></select></div>
        <button type="button" id="saylDeviceApply" class="ghost">طبّق الجهاز</button>
        <button type="button" id="saylDeviceNew" class="ghost">جهاز جديد</button>
        <button type="button" id="saylDeviceEdit" class="ghost">عدّل ملف الجهاز</button>
        <button type="button" id="saylDevicesExport" class="ghost">تصدير JSON شامل</button>
        <label class="ghost file-label" for="saylDevicesImport">استيراد JSON شامل</label>
        <input id="saylDevicesImport" type="file" accept="application/json,.json" hidden>
      </div>
      <p class="note" id="saylDeviceStatus" aria-live="polite"></p>
      <p class="note sayl-device-missing" id="saylDeviceMissing" aria-live="polite"></p>
      <div class="sayl-device-diff" id="saylDeviceDiff" hidden>
        <span id="saylDeviceDiffText"></span>
        <button type="button" id="saylDeviceUpdate">حدّث ملف الجهاز من الأداة</button>
      </div>
      <details class="sayl-device-editor" id="saylDeviceEditor">
        <summary>ملف الجهاز — إدخال وتعديل في مكان واحد</summary>
        <div class="grid">
          <div class="field"><label for="saylDevName">اسم الجهاز</label><input id="saylDevName" type="text" autocomplete="off"></div>
          <div class="field field-wide"><label for="saylDevSpans">البحور/الأبراج: سطر لكل بحر «الطول×عدد المخارج» والسدادات كما في الشيت</label>
            <textarea id="saylDevSpans" rows="5" dir="ltr" placeholder="الطول×العدد plug:1-3"></textarea>
            <small>طول البرج = طول البحر، حقل واحد. العدد والسدادات كما تدخلها، بلا اشتقاق.</small></div>
          <div class="field"><label for="saylDevPipeId">القطر الداخلي (مم)</label><input id="saylDevPipeId" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevPipeC">معامل C</label><input id="saylDevPipeC" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevLineP">الضغط عند أول الخط (psi)</label><input id="saylDevLineP" type="text" inputmode="decimal" dir="ltr" data-number="decimal"><small>ضغط الطرف إدخال تصميم، ليس حقيقة ملف.</small></div>
          <div class="field"><label for="saylDevFlow">تصرف البير (م³/ساعة)</label><input id="saylDevFlow" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevRevPct">نقطة زمن معروفة: النسبة (%)</label><input id="saylDevRevPct" type="text" inputmode="decimal" dir="ltr" data-number="decimal"><small>لكل جهاز، بلا افتراضي.</small></div>
          <div class="field"><label for="saylDevRevHours">نقطة زمن معروفة: ساعات اللفة</label><input id="saylDevRevHours" type="text" inputmode="decimal" dir="ltr" data-number="decimal"><small id="saylDevRevSource">زمن 100% يشتق من النقطة ويعرض مصدره.</small></div>
          <div class="field"><label for="saylDevFamily">نوع الرشاش</label><input id="saylDevFamily" type="text" dir="ltr" list="saylFamilyList" placeholder="senninger.super_spray"><datalist id="saylFamilyList"></datalist></div>
          <div class="field"><label for="saylDevNominalArea">المساحة الاسمية (فدان، اختيارية)</label><input id="saylDevNominalArea" type="text" inputmode="decimal" dir="ltr" data-number="decimal"><small id="saylDevComputedArea">المساحة المحسوبة من الأطوال تظهر هنا، والاسمية منفصلة.</small></div>
          <div class="field"><label for="saylDevDrop">طول الدروب (م)</label><input id="saylDevDrop" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevRidge">عرض الجرّة (م)</label><input id="saylDevRidge" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevRegModel">موديل المنظم (اختياري)</label>
            <select id="saylDevRegModel"><option value="">بلا منظم</option><option value="auto">تلقائي حسب الماركة</option><option value="psr2">Senninger PSR2</option><option value="allflo">Nelson All-Flo</option><option value="kprx">Komet KPR-X</option><option value="custom">مدى مخصص</option><option value="none">غير مفحوص</option></select></div>
          <div class="field"><label for="saylDevRegSet">ضبط المنظم (psi)</label><input id="saylDevRegSet" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevRegMin">أدنى مدى منظم (gpm)</label><input id="saylDevRegMin" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
          <div class="field"><label for="saylDevRegMax">أقصى مدى منظم (gpm)</label><input id="saylDevRegMax" type="text" inputmode="decimal" dir="ltr" data-number="decimal"></div>
        </div>
        <div class="sayl-devices-row">
          <button type="button" id="saylDeviceSave">احفظ ملف الجهاز</button>
          <button type="button" id="saylDeviceDelete" class="ghost">احذف الجهاز</button>
        </div>
      </details>`;
    if (tool === 'sheet') host.insertBefore(section, host.firstChild);
    else if (tool === 'speed') {
      const grid = host.querySelector('.grid');
      host.insertBefore(section, grid || null);
    } else {
      const more = document.getElementById('areaMoreToggle');
      host.insertBefore(section, more || host.children[1] || null);
    }
    const $ = id => document.getElementById(id);
    if (window.FAMILIES && $('saylFamilyList'))
      $('saylFamilyList').innerHTML = window.FAMILIES.map(f =>
        '<option value="' + esc(f.id) + '">' + esc((f.brand || '') + ' — ' + (f.name || f.id)) + '</option>').join('');
    let editingId = null;
    const selectedProfile = () => window.SaylDevices.selected();
    function fillEditor(profile) {
      const p = profile || {};
      editingId = p.id || null;
      $('saylDevName').value = p.name || '';
      $('saylDevSpans').value = deviceSpansText(p);
      $('saylDevPipeId').value = p.pipeIdMm ?? '';
      $('saylDevPipeC').value = p.pipeC ?? '';
      $('saylDevLineP').value = p.lineStartPsi ?? '';
      $('saylDevFlow').value = p.wellFlowM3h ?? '';
      $('saylDevRevPct').value = p.revKnownPct ?? '';
      $('saylDevRevHours').value = p.revKnownHours ?? '';
      $('saylDevRevSource').textContent = p.revH100 ? 'زمن 100% المشتق ' + fmt(p.revH100) + ' ساعة — ' + (p.revSource || '') : 'زمن 100% يشتق من النقطة ويعرض مصدره.';
      $('saylDevFamily').value = p.sprinklerFamily || '';
      $('saylDevNominalArea').value = p.nominalAreaFeddan ?? '';
      $('saylDevDrop').value = p.dropM ?? '';
      $('saylDevRidge').value = p.ridgeWidthM ?? '';
      const reg = p.regulator || {};
      $('saylDevRegModel').value = reg.model || '';
      $('saylDevRegSet').value = reg.setPsi ?? '';
      $('saylDevRegMin').value = reg.minGpm ?? '';
      $('saylDevRegMax').value = reg.maxGpm ?? '';
      updateComputed();
    }
    function updateComputed() {
      let spans = [];
      try { spans = parseDeviceSpansText($('saylDevSpans').value); } catch (e) {}
      const area = deviceComputedArea({ spans });
      $('saylDevComputedArea').textContent = area
        ? 'محسوبة من الأطوال: عجلة ' + fmt(area.fullFeddan) + ' فدان (' + fmt(area.fullHa) +
          ' هكتار)، نصف ' + fmt(area.halfFeddan) + ' فدان. الاسمية منفصلة موسومة.'
        : 'المساحة المحسوبة من الأطوال تظهر هنا، والاسمية منفصلة.';
    }
    function refresh(message) {
      const registry = window.SaylDevices.load();
      const select = $('saylDeviceSelect');
      select.innerHTML = '<option value="">بلا جهاز محفوظ</option>' + registry.devices.map(d =>
        '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>').join('');
      select.value = registry.selectedId || '';
      const profile = selectedProfile();
      const missing = deviceMissing(profile, tool);
      $('saylDeviceMissing').textContent = profile
        ? (missing.length ? 'ناقص في ملف «' + profile.name + '» لهذه الأداة: ' + missing.join('، ') + '.'
          : 'ملف «' + profile.name + '» مكتمل لهذه الأداة.' +
            (profile.revSource ? ' زمن 100% ' + fmt(profile.revH100) + ' ساعة — ' + profile.revSource + '.' : ''))
        : 'اختر جهازًا أو اعمل ملف جهاز جديد؛ الناقص هيتسمى هنا.';
      if (message) $('saylDeviceStatus').textContent = message;
      checkDiff();
    }
    function checkDiff() {
      const profile = selectedProfile(), box = $('saylDeviceDiff');
      if (!profile || !adapter || !adapter.collect) { box.hidden = true; return; }
      let diff = [];
      try { diff = deviceDiff(profile, adapter.collect()); } catch (e) {}
      box.hidden = !diff.length;
      if (diff.length) $('saylDeviceDiffText').textContent =
        'الأداة مختلفة عن ملف الجهاز في: ' + diff.map(x => x.label).join('، ') +
        '. الملف ما اتغيرش صامتًا.';
    }
    function applySelected(message) {
      const profile = selectedProfile();
      if (profile && adapter && adapter.apply) adapter.apply(profile);
      fillEditor(profile);
      refresh(message || (profile ? 'اتعبّى ملف «' + profile.name + '» في الأداة.' : ''));
    }
    $('saylDevicesExport').addEventListener('click', () => {
      const payload = buildSaylFullExport(localStorage);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'sayl-full-export.json'; a.click(); URL.revokeObjectURL(a.href);
    });
    $('saylDevicesImport').addEventListener('change', async e => {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      try {
        const payload = JSON.parse(await file.text());
        mergeSaylFullImport(localStorage, payload);
        applySelected('اتدمج JSON الشامل بلا حذف وبلا استبدال؛ القيم الموجودة فضلت، والتعارض بقى نسخة إضافية.');
      } catch (err) { $('saylDeviceStatus').textContent = 'تعذر الاستيراد: ' + err.message; }
      e.target.value = '';
    });
    $('saylDeviceSelect').addEventListener('change' , e => {
      window.SaylDevices.select(e.target.value || null);
      applySelected();
    });
    $('saylDeviceApply').addEventListener('click', () => applySelected());
    $('saylDeviceNew').addEventListener('click', () => {
      editingId = null; fillEditor(null);
      $('saylDeviceEditor').open = true; $('saylDevName').focus();
    });
    $('saylDeviceEdit').addEventListener('click', () => {
      fillEditor(selectedProfile()); $('saylDeviceEditor').open = true;
    });
    $('saylDevSpans').addEventListener('input', updateComputed);
    $('saylDeviceSave').addEventListener('click', () => {
      try {
        const old = editingId ? window.SaylDevices.load().devices.find(d => d.id === editingId) : null;
        const profile = sanitizeDeviceProfile({ ...(old || {}), id: editingId || undefined,
          name: $('saylDevName').value,
          spans: parseDeviceSpansText($('saylDevSpans').value).map((span, i) =>
            ({ ...(old && old.spans[i] || {}), ...span })),
          pipeIdMm: $('saylDevPipeId').value, pipeC: $('saylDevPipeC').value,
          lineStartPsi: $('saylDevLineP').value, wellFlowM3h: $('saylDevFlow').value,
          revKnownPct: $('saylDevRevPct').value, revKnownHours: $('saylDevRevHours').value, sprinklerFamily: $('saylDevFamily').value.trim() || null,
          nominalAreaFeddan: $('saylDevNominalArea').value, dropM: $('saylDevDrop').value,
          ridgeWidthM: $('saylDevRidge').value,
          regulator: { model: $('saylDevRegModel').value || null,
            setPsi: $('saylDevRegSet').value, minGpm: $('saylDevRegMin').value,
            maxGpm: $('saylDevRegMax').value },
          updatedAt: new Date().toISOString() });
        if (!profile) throw new Error('اكتب اسم الجهاز أولًا.');
        const registry = window.SaylDevices.load();
        const dup = registry.devices.find(d => d.id !== profile.id &&
          d.name.toLocaleLowerCase('ar') === profile.name.toLocaleLowerCase('ar'));
        if (dup) throw new Error('اسم الجهاز مستخدم لملف تاني.');
        const idx = registry.devices.findIndex(d => d.id === profile.id);
        if (idx >= 0) registry.devices[idx] = profile; else registry.devices.unshift(profile);
        registry.selectedId = profile.id;
        window.SaylDevices.save(registry);
        applySelected('اتحفظ ملف «' + profile.name + '» مرة واحدة، وهيظهر في التلات أدوات.');
      } catch (e) { $('saylDeviceStatus').textContent = e.message; }
    });
    $('saylDeviceDelete').addEventListener('click', () => {
      const profile = selectedProfile(); if (!profile) return;
      if (!confirm('احذف ملف جهاز «' + profile.name + '»؟')) return;
      const registry = window.SaylDevices.load();
      registry.devices = registry.devices.filter(d => d.id !== profile.id);
      registry.selectedId = null; window.SaylDevices.save(registry);
      fillEditor(null); refresh('اتحذف ملف «' + profile.name + '».');
    });
    $('saylDeviceUpdate').addEventListener('click', () => {
      const profile = selectedProfile();
      if (!profile || !adapter || !adapter.collect) return;
      const updated = mergeDeviceFacts(profile, adapter.collect());
      const registry = window.SaylDevices.load();
      registry.devices = registry.devices.map(d => d.id === profile.id ? updated : d);
      window.SaylDevices.save(registry);
      fillEditor(updated); refresh('اتحدّث ملف «' + updated.name + '» من الأداة.');
    });
    document.addEventListener('sayl:apply-device', e => {
      if (e.detail && e.detail.id) window.SaylDevices.select(e.detail.id);
      if (e.detail && e.detail.skipApply) {
        fillEditor(selectedProfile()); refresh(); return;
      }
      applySelected();
    });
    let diffTimer = null;
    document.addEventListener('input', e => {
      if (section.contains(e.target)) return;
      clearTimeout(diffTimer); diffTimer = setTimeout(checkDiff, 250);
    }, true);
    document.addEventListener('change', e => {
      if (!section.contains(e.target)) setTimeout(checkDiff, 0);
    }, true);
    fillEditor(selectedProfile());
    refresh();
    if (selectedProfile() && adapter && adapter.apply) applySelected();
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', () => setTimeout(mountDevices, 0));
  else setTimeout(mountDevices, 0);
}
if (typeof module !== 'undefined') module.exports = {
  SAYL_DEVICES_KEY, saylStableDeviceId, sanitizeDeviceProfile, sanitizeDeviceRegistry, mergeDeviceRegistryImport, backupKey: SAYL_DEVICES_BACKUP_KEY, sanitizeDeviceSpan,
  deviceComputedArea, deviceAreaHa, deviceMissing, deviceDiff, mergeDeviceFacts,
  profileFromSheetState, profileFromSpeedDevice, profileFromAreaState,
  stripSheetDeviceFacts, migrateLegacyDevices, fillEmptyDeviceFields, mergeDeviceRegistryImport, parseDeviceSpansText, deviceSpansText,
  SAYL_STORAGE_KEYS, buildSaylFullExport, normalizeSaylImportPayload, mergeSaylFullImport,
  mergeSaylValue, mergeSaylNamedList, writeSaylBackup };
