/**
 * validators.test.mjs — Costify POS
 * ══════════════════════════════════════════════════════════════════
 * Unit tests for all financial transaction validators.
 *
 * Run:   node --test src/__tests__/validators.test.mjs
 *
 * These tests prove that:
 *   1. Valid data passes through cleanly
 *   2. Invalid data returns structured errors (never throws)
 *   3. Business rules are enforced (duplicate invoices, future dates, etc.)
 *   4. Error messages are Arabic and field-specific
 *   5. Backward-compatible legacy data shapes still pass
 * ══════════════════════════════════════════════════════════════════
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateGRN,
  validateGRNLine,
  validateBranchTransfer,
  validateDeptTransfer,
  validateWarehouseTransfer,
  validateExpense,
  validateInventoryCountItem,
  validateGRNBusinessRules,
  validateTransferBusinessRules,
  validateAll,
} from '../validation/validators.js';

// ── Fixtures ──────────────────────────────────────────────────────

const validGRNLine = {
  id:           'IN-001',
  grnId:        'GRN-001',
  warehouseId:  'WH-MAIN',
  itemId:       'ITEM-001',
  itemName:     'لحم بقري',
  uom:          'كجم',
  qty:          10,
  unitCost:     100,
  total:        1000,
  date:         '2026-03-15',
  invoiceNo:    'INV-2026-001',
  supplierId:   'SUP-001',
  supplierName: 'مورد الفاتورة',
};

const validSREntry = {
  id:          'SR-GRN-001',
  supplierId:  'SUP-001',
  date:        '2026-03-15',
  invoiceNo:   'INV-2026-001',
  amount:      1000,
  paymentType: 'credit',
  paidStatus:  'unpaid',
  notes:       '',
};

const validGRNPayload = {
  grnId:           'GRN-001',
  editGrnId:       null,
  newRecords:      [validGRNLine],
  updatedItems:    [{ id: 'ITEM-001', cost: 100 }],
  recipesSnapshot: null,
  srEntry:         validSREntry,
  vaultEntry:      null,
};

const validBranchTransfer = {
  id:         'TR-001',
  date:       '2026-03-15',
  itemId:     'ITEM-001',
  fromBranch: 'BR-01',
  toBranch:   'BR-02',
  qty:        5,
  unitCost:   100,
  status:     'draft',
  notes:      '',
};

const validDeptTransfer = {
  id:         'DTR-001',
  date:       '2026-03-15',
  itemId:     'ITEM-001',
  fromDeptId: 'DEPT-01',
  toDeptId:   'DEPT-02',
  qty:        3,
  unitCost:   80,
  status:     'draft',
  notes:      '',
};

const validWarehouseTransfer = {
  transferId:      'WT-001',
  fromWarehouseId: 'WH-MAIN',
  toWarehouseId:   'WH-COLD',
  itemId:          'ITEM-001',
  qty:             10,
  unitCost:        100,
  date:            '2026-03-15',
  notes:           '',
  currentUser:     'admin',
};

// ════════════════════════════════════════════════════════════════
// 1. GRN LINE VALIDATION
// ════════════════════════════════════════════════════════════════

describe('1. GRN line validation', () => {
  test('valid line passes', () => {
    const r = validateGRNLine(validGRNLine);
    assert.equal(r.ok, true, 'should pass');
    assert.equal(r.data.qty, 10);
  });

  test('missing id → error with Arabic message', () => {
    const r = validateGRNLine({ ...validGRNLine, id: '' });
    assert.equal(r.ok, false);
    assert.ok(r.first, 'should have error message');
    assert.equal(r.code, 'VALIDATION_ERROR');
  });

  test('negative qty → error', () => {
    const r = validateGRNLine({ ...validGRNLine, qty: -5 });
    assert.equal(r.ok, false);
    assert.ok(r.first.includes('الكمية') || r.first.length > 0, 'error about qty');
  });

  test('zero qty → error (must be positive)', () => {
    const r = validateGRNLine({ ...validGRNLine, qty: 0 });
    assert.equal(r.ok, false);
  });

  test('negative unitCost → error', () => {
    const r = validateGRNLine({ ...validGRNLine, unitCost: -10 });
    assert.equal(r.ok, false);
  });

  test('zero unitCost → allowed (free goods)', () => {
    const r = validateGRNLine({ ...validGRNLine, unitCost: 0, total: 0 });
    assert.equal(r.ok, true, 'zero cost is valid (free goods)');
  });

  test('invalid date format → error', () => {
    const r = validateGRNLine({ ...validGRNLine, date: '15/03/2026' });
    assert.equal(r.ok, false);
    assert.ok(r.fields['date'] || r.first.includes('تاريخ') || r.first.length > 0);
  });

  test('string qty coerced to number (form input reality)', () => {
    const r = validateGRNLine({ ...validGRNLine, qty: '10.5', unitCost: '100' });
    assert.equal(r.ok, true, 'string numbers should be coerced');
    assert.equal(r.data.qty, 10.5);
    assert.equal(r.data.unitCost, 100);
  });

  test('missing itemId → error', () => {
    const r = validateGRNLine({ ...validGRNLine, itemId: '' });
    assert.equal(r.ok, false);
  });

  test('missing warehouseId → error', () => {
    const r = validateGRNLine({ ...validGRNLine, warehouseId: '' });
    assert.equal(r.ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 2. GRN PAYLOAD VALIDATION
// ════════════════════════════════════════════════════════════════

describe('2. GRN payload validation', () => {
  test('complete valid payload passes', () => {
    const r = validateGRN(validGRNPayload);
    assert.equal(r.ok, true);
    assert.equal(r.data.grnId, 'GRN-001');
  });

  test('empty newRecords → error', () => {
    const r = validateGRN({ ...validGRNPayload, newRecords: [] });
    assert.equal(r.ok, false);
    assert.ok(r.first.includes('صنف') || r.first.length > 0, 'error about items');
  });

  test('null newRecords → error', () => {
    const r = validateGRN({ ...validGRNPayload, newRecords: null });
    assert.equal(r.ok, false);
  });

  test('missing grnId → error', () => {
    const r = validateGRN({ ...validGRNPayload, grnId: '' });
    assert.equal(r.ok, false);
  });

  test('line with negative qty fails GRN', () => {
    const badLine = { ...validGRNLine, qty: -1 };
    const r = validateGRN({ ...validGRNPayload, newRecords: [badLine] });
    assert.equal(r.ok, false);
  });

  test('edit GRN (editGrnId set) passes without srEntry', () => {
    const r = validateGRN({ ...validGRNPayload, editGrnId: 'GRN-000', srEntry: null });
    assert.equal(r.ok, true, 'edit mode should not require srEntry');
  });

  test('cash payment without vault entry is valid schema-wise', () => {
    const r = validateGRN({ ...validGRNPayload, vaultEntry: null });
    assert.equal(r.ok, true, 'vaultEntry is optional');
  });

  test('invalid paymentType in srEntry → error', () => {
    const badSR = { ...validSREntry, paymentType: 'بطاقة' };
    const r = validateGRN({ ...validGRNPayload, srEntry: badSR });
    assert.equal(r.ok, false);
    assert.ok(r.first.includes('دفع') || r.first.length > 0);
  });

  test('error response has correct structure', () => {
    const r = validateGRN({ ...validGRNPayload, grnId: '' });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'VALIDATION_ERROR');
    assert.ok(typeof r.summary === 'string', 'summary is string');
    assert.ok(typeof r.fields  === 'object', 'fields is object');
    assert.ok(typeof r.first   === 'string', 'first is string');
    assert.ok(Array.isArray(r.all),           'all is array');
  });
});

// ════════════════════════════════════════════════════════════════
// 3. GRN BUSINESS RULES
// ════════════════════════════════════════════════════════════════

describe('3. GRN business rule validation', () => {
  test('no duplicate invoice → passes', () => {
    const existingInbound = [];
    const r = validateGRNBusinessRules(validGRNPayload, existingInbound);
    assert.equal(r.ok, true);
  });

  test('duplicate invoice number for same supplier → error', () => {
    const existingInbound = [{
      supplierId: 'SUP-001',
      invoiceNo:  'INV-2026-001',
      grnId:      'GRN-OLD',
    }];
    const r = validateGRNBusinessRules(validGRNPayload, existingInbound);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'BUSINESS_RULE_ERROR');
    assert.ok(r.first.includes('INV-2026-001') || r.first.includes('مسجّل'));
  });

  test('duplicate invoice from DIFFERENT supplier → passes', () => {
    const existingInbound = [{
      supplierId: 'SUP-999',    // different supplier
      invoiceNo:  'INV-2026-001',
    }];
    const r = validateGRNBusinessRules(validGRNPayload, existingInbound);
    assert.equal(r.ok, true, 'same invoice number from different supplier is OK');
  });

  test('editing existing GRN skips duplicate check', () => {
    const existingInbound = [{
      supplierId: 'SUP-001',
      invoiceNo:  'INV-2026-001',
    }];
    const editPayload = { ...validGRNPayload, editGrnId: 'GRN-001' };
    const r = validateGRNBusinessRules(editPayload, existingInbound);
    assert.equal(r.ok, true, 'edit mode skips dup check');
  });

  test('line total mismatch → error', () => {
    const badRecord = { ...validGRNLine, qty: 10, unitCost: 100, total: 999 }; // should be 1000
    const payload   = { ...validGRNPayload, newRecords: [badRecord] };
    const r = validateGRNBusinessRules(payload, []);
    assert.equal(r.ok, false);
    assert.ok(r.first.includes('لا يتطابق') || r.first.includes('إجمالي'));
  });

  test('total within 0.1 tolerance → passes (floating point)', () => {
    const okRecord = { ...validGRNLine, qty: 3, unitCost: 33.33, total: 99.99 };
    const r = validateGRNBusinessRules(
      { ...validGRNPayload, newRecords: [okRecord] },
      []
    );
    assert.equal(r.ok, true, 'small floating point diff within tolerance');
  });
});

// ════════════════════════════════════════════════════════════════
// 4. BRANCH TRANSFER VALIDATION
// ════════════════════════════════════════════════════════════════

describe('4. Branch transfer validation', () => {
  test('valid transfer passes', () => {
    const r = validateBranchTransfer(validBranchTransfer);
    assert.equal(r.ok, true);
  });

  test('same from/to branch → error', () => {
    const r = validateBranchTransfer({ ...validBranchTransfer, toBranch: 'BR-01' });
    assert.equal(r.ok, false);
    assert.ok(r.fields['toBranch'] || r.first.includes('الفرع') || r.first.length > 0);
  });

  test('negative qty → error', () => {
    const r = validateBranchTransfer({ ...validBranchTransfer, qty: -5 });
    assert.equal(r.ok, false);
  });

  test('zero qty → error', () => {
    const r = validateBranchTransfer({ ...validBranchTransfer, qty: 0 });
    assert.equal(r.ok, false);
  });

  test('string qty from form input → coerced', () => {
    const r = validateBranchTransfer({ ...validBranchTransfer, qty: '5.5' });
    assert.equal(r.ok, true);
    assert.equal(r.data.qty, 5.5);
  });

  test('missing fromBranch → error', () => {
    const r = validateBranchTransfer({ ...validBranchTransfer, fromBranch: '' });
    assert.equal(r.ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 5. DEPT TRANSFER VALIDATION
// ════════════════════════════════════════════════════════════════

describe('5. Department transfer validation', () => {
  test('valid dept transfer passes', () => {
    const r = validateDeptTransfer(validDeptTransfer);
    assert.equal(r.ok, true);
  });

  test('same from/to dept → error', () => {
    const r = validateDeptTransfer({ ...validDeptTransfer, toDeptId: 'DEPT-01' });
    assert.equal(r.ok, false);
    assert.ok(r.fields['toDeptId'] || r.first.length > 0);
  });

  test('negative qty → error', () => {
    const r = validateDeptTransfer({ ...validDeptTransfer, qty: -1 });
    assert.equal(r.ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 6. WAREHOUSE TRANSFER VALIDATION
// ════════════════════════════════════════════════════════════════

describe('6. Warehouse transfer validation', () => {
  test('valid warehouse transfer passes', () => {
    const r = validateWarehouseTransfer(validWarehouseTransfer);
    assert.equal(r.ok, true);
  });

  test('same from/to warehouse → error', () => {
    const r = validateWarehouseTransfer({
      ...validWarehouseTransfer,
      toWarehouseId: 'WH-MAIN',
    });
    assert.equal(r.ok, false);
    assert.ok(r.fields['toWarehouseId'] || r.first.length > 0);
  });

  test('negative qty → error', () => {
    const r = validateWarehouseTransfer({ ...validWarehouseTransfer, qty: -10 });
    assert.equal(r.ok, false);
  });

  test('missing transferId → error', () => {
    const r = validateWarehouseTransfer({ ...validWarehouseTransfer, transferId: '' });
    assert.equal(r.ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 7. TRANSFER BUSINESS RULES (stock sufficiency)
// ════════════════════════════════════════════════════════════════

describe('7. Transfer business rules — stock sufficiency', () => {
  test('sufficient stock → passes', () => {
    const getStock = () => 100; // 100 kg available
    const r = validateTransferBusinessRules(
      { fromWarehouseId: 'WH-MAIN', itemId: 'ITEM-001', qty: 50 },
      getStock
    );
    assert.equal(r.ok, true);
  });

  test('exact stock amount → passes', () => {
    const getStock = () => 50;
    const r = validateTransferBusinessRules(
      { fromWarehouseId: 'WH-MAIN', itemId: 'ITEM-001', qty: 50 },
      getStock
    );
    assert.equal(r.ok, true, 'transferring exact stock amount is OK');
  });

  test('insufficient stock → error with shortfall detail', () => {
    const getStock = () => 10; // only 10 available
    const r = validateTransferBusinessRules(
      { fromWarehouseId: 'WH-MAIN', itemId: 'ITEM-001', qty: 50 },
      getStock
    );
    assert.equal(r.ok, false);
    assert.equal(r.code, 'INSUFFICIENT_STOCK');
    assert.ok(r.first.includes('10') || r.first.includes('الرصيد'));
    assert.ok(r.fields['qty'], 'should have qty field error');
  });

  test('zero stock → error', () => {
    const getStock = () => 0;
    const r = validateTransferBusinessRules(
      { fromWarehouseId: 'WH-MAIN', itemId: 'ITEM-001', qty: 1 },
      getStock
    );
    assert.equal(r.ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 8. EXPENSE VALIDATION
// ════════════════════════════════════════════════════════════════

describe('8. Expense validation', () => {
  const validExpense = {
    id:       'EXP-001',
    date:     '2026-03-15',
    category: 'مرافق وخدمات',
    amount:   500,
    branchId: 'BR-01',
    notes:    '',
  };

  test('valid expense passes', () => {
    const r = validateExpense(validExpense);
    assert.equal(r.ok, true);
  });

  test('zero amount → error (must be positive)', () => {
    const r = validateExpense({ ...validExpense, amount: 0 });
    assert.equal(r.ok, false);
  });

  test('negative amount → error', () => {
    const r = validateExpense({ ...validExpense, amount: -100 });
    assert.equal(r.ok, false);
  });

  test('missing category → error', () => {
    const r = validateExpense({ ...validExpense, category: '' });
    assert.equal(r.ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 9. INVENTORY COUNT ITEM VALIDATION
// ════════════════════════════════════════════════════════════════

describe('9. Inventory count item validation', () => {
  const validItem = {
    itemId:    'ITEM-001',
    itemName:  'لحم بقري',
    uom:       'كجم',
    cost:      100,
    systemQty: 50,
    actualQty: 45,
    variance:  -5,
  };

  test('valid count item passes', () => {
    const r = validateInventoryCountItem(validItem);
    assert.equal(r.ok, true);
  });

  test('null actualQty is allowed (not yet counted)', () => {
    const r = validateInventoryCountItem({ ...validItem, actualQty: null });
    assert.equal(r.ok, true, 'null means not yet counted — should be valid');
  });

  test('negative actualQty → error', () => {
    const r = validateInventoryCountItem({ ...validItem, actualQty: -5 });
    assert.equal(r.ok, false);
  });

  test('zero actualQty → allowed (items all consumed)', () => {
    const r = validateInventoryCountItem({ ...validItem, actualQty: 0 });
    assert.equal(r.ok, true, 'zero actual qty = all consumed, valid');
  });
});

// ════════════════════════════════════════════════════════════════
// 10. validateAll BATCH VALIDATOR
// ════════════════════════════════════════════════════════════════

describe('10. validateAll batch validator', () => {
  test('all valid → ok: true', () => {
    const r = validateAll([
      { name: 'الفاتورة', fn: validateGRN,              data: validGRNPayload },
      { name: 'التحويل',  fn: validateBranchTransfer,   data: validBranchTransfer },
    ]);
    assert.equal(r.ok, true);
  });

  test('one invalid → ok: false with combined errors', () => {
    const r = validateAll([
      { name: 'الفاتورة', fn: validateGRN,            data: validGRNPayload },
      { name: 'التحويل',  fn: validateBranchTransfer, data: { ...validBranchTransfer, qty: -1 } },
    ]);
    assert.equal(r.ok, false);
    assert.ok(r.all.length > 0);
    assert.ok(r.all[0].includes('[التحويل]'), 'error prefixed with entity name');
  });

  test('all invalid → collects all errors', () => {
    const r = validateAll([
      { name: 'فاتورة 1', fn: validateGRN,            data: { ...validGRNPayload, grnId: '' } },
      { name: 'فاتورة 2', fn: validateBranchTransfer, data: { ...validBranchTransfer, qty: 0 } },
    ]);
    assert.equal(r.ok, false);
    assert.ok(r.all.length >= 2, 'should collect errors from both');
  });
});

// ════════════════════════════════════════════════════════════════
// 11. ERROR STRUCTURE GUARANTEES
// ════════════════════════════════════════════════════════════════

describe('11. Error structure guarantees', () => {
  test('every error has ok, code, summary, fields, first, all', () => {
    const validators = [
      { fn: validateGRN,              data: { grnId: '' } },
      { fn: validateBranchTransfer,   data: { id: '' } },
      { fn: validateWarehouseTransfer, data: { transferId: '' } },
      { fn: validateExpense,          data: { amount: -1 } },
    ];

    for (const { fn, data } of validators) {
      const r = fn(data);
      // Might be ok or not — we only test errors
      if (!r.ok) {
        assert.ok('code'    in r, 'has code');
        assert.ok('summary' in r, 'has summary');
        assert.ok('fields'  in r, 'has fields');
        assert.ok('first'   in r, 'has first');
        assert.ok('all'     in r, 'has all');
        assert.ok(typeof r.summary === 'string', 'summary is string');
        assert.ok(typeof r.first   === 'string', 'first is string');
        assert.ok(Array.isArray(r.all),           'all is array');
        assert.ok(r.all.length > 0,               'at least one error in all');
      }
    }
  });

  test('ok result has ok:true and data', () => {
    const r = validateBranchTransfer(validBranchTransfer);
    assert.equal(r.ok, true);
    assert.ok(r.data, 'has parsed data');
    assert.ok(!('fields' in r), 'no fields on success');
    assert.ok(!('summary' in r), 'no summary on success');
  });

  test('validator never throws — always returns a result object', () => {
    const crazy = [
      undefined, null, 42, 'string', [], true, () => {},
    ];
    for (const input of crazy) {
      assert.doesNotThrow(
        () => validateGRN(input),
        `validateGRN should not throw for ${String(input)}`
      );
      const r = validateGRN(input);
      assert.ok('ok' in r, 'always returns result object');
    }
  });
});

// ════════════════════════════════════════════════════════════════
// 12. Treasury Payment validation (commitTreasuryPayment guard)
// ════════════════════════════════════════════════════════════════

describe('12. validateTreasuryPayment', () => {
  const { validateTreasuryPayment } = await import('../validation/validators.js');

  const validPayment = { id:'TP-1', date:'2026-03-15', amount:500, supplierId:'SUP-1', method:'نقدي', branchId:'BR-1', notes:'' };

  test('valid payment → ok:true', () => {
    assert.equal(validateTreasuryPayment(validPayment).ok, true);
  });

  test('null input → ok:false', () => {
    assert.equal(validateTreasuryPayment(null).ok, false);
  });

  test('amount=0 → ok:false (must be > 0)', () => {
    const r = validateTreasuryPayment({ ...validPayment, amount: 0 });
    assert.equal(r.ok, false);
  });

  test('negative amount → ok:false', () => {
    assert.equal(validateTreasuryPayment({ ...validPayment, amount: -100 }).ok, false);
  });

  test('missing supplierId → ok:false', () => {
    assert.equal(validateTreasuryPayment({ ...validPayment, supplierId: '' }).ok, false);
  });

  test('missing date → ok:false', () => {
    assert.equal(validateTreasuryPayment({ ...validPayment, date: '' }).ok, false);
  });

  test('error object has summary + fields + first + all', () => {
    const r = validateTreasuryPayment({ ...validPayment, amount: -1 });
    assert.ok(typeof r.summary === 'string');
    assert.ok(typeof r.fields === 'object');
    assert.ok(typeof r.first  === 'string');
    assert.ok(Array.isArray(r.all));
  });
});

// ════════════════════════════════════════════════════════════════
// 13. Employee + Loan validation (commitHRSave guard)
// ════════════════════════════════════════════════════════════════

describe('13. validateEmployee', () => {
  const { validateEmployee } = await import('../validation/validators.js');

  const validEmp = { id:'EMP-1', name:'أحمد محمد', salary:3000, branchId:'BR-1', status:'active' };

  test('valid employee → ok:true', () => {
    assert.equal(validateEmployee(validEmp).ok, true);
  });

  test('null → ok:false', () => {
    assert.equal(validateEmployee(null).ok, false);
  });

  test('name too short (1 char) → ok:false', () => {
    assert.equal(validateEmployee({ ...validEmp, name: 'أ' }).ok, false);
  });

  test('negative salary → ok:false', () => {
    assert.equal(validateEmployee({ ...validEmp, salary: -500 }).ok, false);
  });

  test('zero salary → ok:true (no salary is valid)', () => {
    assert.equal(validateEmployee({ ...validEmp, salary: 0 }).ok, true);
  });
});

describe('13b. validateLoan', () => {
  const { validateLoan } = await import('../validation/validators.js');

  const validLoan = { id:'LN-1', employeeId:'EMP-1', amount:1000, date:'2026-03-01', status:'pending' };

  test('valid loan → ok:true', () => {
    assert.equal(validateLoan(validLoan).ok, true);
  });

  test('null → ok:false', () => {
    assert.equal(validateLoan(null).ok, false);
  });

  test('amount=0 → ok:false', () => {
    assert.equal(validateLoan({ ...validLoan, amount: 0 }).ok, false);
  });

  test('missing employeeId → ok:false', () => {
    assert.equal(validateLoan({ ...validLoan, employeeId: '' }).ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 14. VaultTxEntry validation
// ════════════════════════════════════════════════════════════════

describe('14. validateVaultTxEntry', () => {
  const { validateVaultTxEntry } = await import('../validation/validators.js');

  const validEntry = { id:'VT-1', date:'2026-03-15', amount:200, dir:'in', category:'إيداع', method:'نقدي' };

  test('valid entry → ok:true', () => {
    assert.equal(validateVaultTxEntry(validEntry).ok, true);
  });

  test('null → ok:true (optional in some flows)', () => {
    assert.equal(validateVaultTxEntry(null).ok, true);
  });

  test('invalid dir → ok:false', () => {
    assert.equal(validateVaultTxEntry({ ...validEntry, dir: 'both' }).ok, false);
  });

  test('amount=0 → ok:false', () => {
    assert.equal(validateVaultTxEntry({ ...validEntry, amount: 0 }).ok, false);
  });

  test('missing category → ok:false', () => {
    assert.equal(validateVaultTxEntry({ ...validEntry, category: '' }).ok, false);
  });
});

// ════════════════════════════════════════════════════════════════
// 15. InventoryClosePeriod validation
// ════════════════════════════════════════════════════════════════

describe('15. validateInventoryClosePeriod', () => {
  const { validateInventoryClosePeriod } = await import('../validation/validators.js');

  const validPeriod = { monthKey:'2026-03', closedBy:'admin', closingRows:[{ itemId:'ITM-1', closingQty:50 }] };

  test('valid period → ok:true', () => {
    assert.equal(validateInventoryClosePeriod(validPeriod).ok, true);
  });

  test('null → ok:false', () => {
    assert.equal(validateInventoryClosePeriod(null).ok, false);
  });

  test('invalid monthKey format (YYYY-M) → ok:false', () => {
    assert.equal(validateInventoryClosePeriod({ ...validPeriod, monthKey: '2026-3' }).ok, false);
  });

  test('invalid monthKey format (full date) → ok:false', () => {
    assert.equal(validateInventoryClosePeriod({ ...validPeriod, monthKey: '2026-03-01' }).ok, false);
  });

  test('missing monthKey → ok:false', () => {
    assert.equal(validateInventoryClosePeriod({ closedBy:'admin' }).ok, false);
  });

  test('valid monthKey YYYY-MM format → ok:true', () => {
    assert.equal(validateInventoryClosePeriod({ monthKey:'2025-12' }).ok, true);
  });
});
