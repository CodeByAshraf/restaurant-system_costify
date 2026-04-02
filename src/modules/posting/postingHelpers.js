// src/modules/posting/postingHelpers.js
// ══════════════════════════════════════════════════════════════════════════
//  Posting Helpers — منطق مشترك بين Waste و Adjustments
//  قابل للتوسع: أضف type جديد هنا وينتشر في كل الـ components
// ══════════════════════════════════════════════════════════════════════════

// ── أنواع الترحيلات المدعومة ──────────────────────────────────────────────
export const POSTING_TYPES = {
  waste: {
    key:        'waste',
    label:      'هدر',
    labelFull:  'ترحيل هدر',
    icon:       '🗑️',
    color:      '#E24B4A',
    colorBg:    'rgba(226,75,74,0.10)',
    badgeStyle: { background:'rgba(226,75,74,0.10)', color:'#A32D2D' },
  },
  adjustment: {
    key:        'adjustment',
    label:      'تسوية',
    labelFull:  'ترحيل تسوية',
    icon:       '⚖️',
    color:      '#378ADD',
    colorBg:    'rgba(55,138,221,0.10)',
    badgeStyle: { background:'rgba(55,138,221,0.10)', color:'#185FA5' },
  },
  transfer: {
    key:        'transfer',
    label:      'تحويل',
    labelFull:  'ترحيل تحويل',
    icon:       '↔️',
    color:      '#8B5CF6',
    colorBg:    'rgba(139,92,246,0.10)',
    badgeStyle: { background:'rgba(139,92,246,0.10)', color:'#5B21B6' },
  },
};

// ── حالات الترحيل ─────────────────────────────────────────────────────────
export const POSTING_STATUS = {
  completed: { label:'مكتمل',         icon:'✅', color:'var(--green)',  bg:'rgba(31,212,160,0.10)' },
  cancelled:  { label:'ملغي',          icon:'❌', color:'var(--red)',    bg:'rgba(240,82,82,0.08)'  },
  reviewing:  { label:'تحت المراجعة', icon:'🔍', color:'#BA7517',      bg:'rgba(239,159,39,0.10)' },
};

// ── بناء مجموعات الترحيل من سجلات الهدر ──────────────────────────────────
export function buildWasteGroups(wasteRecords, branches, items) {
  const getStatus = (w) => {
    if (w.status) return w.status;
    return w.transferred ? 'temp_posted' : 'draft';
  };

  // نأخذ فقط المرحّلة (temp أو final)
  const posted = wasteRecords.filter(w => {
    const st = getStatus(w);
    return st === 'temp_posted' || st === 'final_posted';
  });

  const groups = {};
  posted.forEach(w => {
    const postedDate = w.postedAt
      ? w.postedAt.split('T')[0]
      : w.date;
    const key = `waste__${postedDate}__${w.branchId}`;

    if (!groups[key]) {
      const branch = branches.find(b => b.id === w.branchId);
      const st     = getStatus(w);
      groups[key] = {
        id:         key,
        type:       'waste',
        date:       postedDate,
        branchId:   w.branchId,
        branchName: branch?.name || w.branchId,
        label:      `ترحيل هدر يوم ${formatDateAr(postedDate)}`,
        status:     st === 'final_posted' ? 'completed' : 'reviewing',
        entries:    [],
        totalQty:   0,
        totalValue: 0,
      };
    }

    const item = items.find(i => i.id === w.itemId);
    const qty  = +w.qty || 0;
    const cost = item?.cost || w.unitCost || 0;

    groups[key].entries.push({
      id:       w.id,
      itemId:   w.itemId,
      itemName: item?.name || w.itemId,
      category: item?.category || '—',
      uom:      item?.uom || '',
      qty,
      unitCost: cost,
      value:    qty * cost,
      reason:   w.reason || '—',
      date:     w.date,
      status:   getStatus(w),
    });

    groups[key].totalQty   += qty;
    groups[key].totalValue += qty * cost;
  });

  return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
}

// ── بناء مجموعات الترحيل من سجلات التسويات ───────────────────────────────
export function buildAdjustmentGroups(inboundRecords, outboundRecords, branches, items) {
  // التسويات هي records بـ isAdjustment: true
  const adjInbound  = inboundRecords.filter(r => r.isAdjustment);
  const adjOutbound = outboundRecords.filter(r => r.isAdjustment);

  const groups = {};

  const processRecord = (r, direction) => {
    const key = `adjustment__${r.date}__${r.branchId}`;
    if (!groups[key]) {
      const branch = branches.find(b => b.id === r.branchId);
      groups[key] = {
        id:         key,
        type:       'adjustment',
        date:       r.date,
        branchId:   r.branchId,
        branchName: branch?.name || r.branchId,
        label:      `ترحيل تسوية يوم ${formatDateAr(r.date)}`,
        status:     'completed',
        entries:    [],
        totalQty:   0,
        totalValue: 0,
      };
    }

    const item = items.find(i => i.id === r.itemId);
    const qty  = +r.qty || 0;
    const cost = r.unitCost || item?.cost || 0;

    groups[key].entries.push({
      id:          r.id,
      itemId:      r.itemId,
      itemName:    item?.name || r.itemId,
      category:    item?.category || '—',
      uom:         item?.uom || '',
      direction,          // 'in' | 'out'
      qty,
      qtyBefore:   null,  // لا نعرفه — نعرض الحركة فقط
      qtyAfter:    null,
      unitCost:    cost,
      value:       qty * cost,
      reason:      r.notes || r.reason || '—',
      adjustedBy:  r.adjustedBy || '—',
      date:        r.date,
    });

    groups[key].totalQty   += qty;
    groups[key].totalValue += qty * cost;
  };

  adjInbound.forEach(r  => processRecord(r, 'in'));
  adjOutbound.forEach(r => processRecord(r, 'out'));

  return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
}

// ── بناء مجموعات الترحيل من سجلات التحويلات ──────────────────────────────
export function buildTransferGroups(transferRecords, branches, items) {
  const getStatus = (t) => {
    if (t.status === 'final_posted') return 'final_posted';
    if (t.status === 'temp_posted')  return 'temp_posted';
    if (t.status === 'confirmed')    return 'temp_posted';
    if (t.confirmed || t.transferred) return 'final_posted';
    return 'draft';
  };

  // نأخذ المرحّلة فقط (temp أو final)
  const posted = transferRecords.filter(t => {
    const st = getStatus(t);
    return st === 'temp_posted' || st === 'final_posted';
  });

  const groups = {};
  posted.forEach(t => {
    const postedDate = (t.postedAt || t.finalizedAt || t.date || '').split('T')[0] || t.date;
    const fromBrId   = t.fromBranch || t.fromBranchId || '';
    const key        = `transfer__${postedDate}__${fromBrId}`;

    if (!groups[key]) {
      const fromBr = branches.find(b => b.id === fromBrId);
      const st     = getStatus(t);
      groups[key] = {
        id:         key,
        type:       'transfer',
        date:       postedDate,
        branchId:   fromBrId,
        branchName: fromBr?.name || fromBrId,
        label:      `ترحيل تحويل يوم ${formatDateAr(postedDate)}`,
        status:     st === 'final_posted' ? 'completed' : 'reviewing',
        entries:    [],
        totalQty:   0,
        totalValue: 0,
      };
    }

    const item    = items.find(i => i.id === t.itemId);
    const toBr    = branches.find(b => b.id === (t.toBranch || t.toBranchId));
    const qty     = +t.qty || 0;
    const cost    = t.unitCost || item?.cost || 0;

    groups[key].entries.push({
      id:           t.id,
      itemId:       t.itemId,
      itemName:     item?.name || t.itemId,
      category:     item?.category || '—',
      uom:          item?.uom || '',
      qty,
      unitCost:     cost,
      value:        qty * cost,
      fromBranchId: fromBrId,
      fromBranch:   branches.find(b => b.id === fromBrId)?.name || fromBrId,
      toBranchId:   t.toBranch || t.toBranchId || '',
      toBranch:     toBr?.name || t.toBranch || '—',
      notes:        t.notes || '—',
      date:         t.date,
      status:       getStatus(t),
      postedBy:     t.postedBy || '—',
      finalizedBy:  t.finalizedBy || '—',
    });

    groups[key].totalQty   += qty;
    groups[key].totalValue += qty * cost;
  });

  return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
}

// ── Helpers ────────────────────────────────────────────────────────────────
export function formatDateAr(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      year:'numeric', month:'long', day:'numeric',
    });
  } catch { return isoDate; }
}

export function formatDateFull(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      weekday:'long', year:'numeric', month:'long', day:'numeric',
    });
  } catch { return isoDate; }
}
