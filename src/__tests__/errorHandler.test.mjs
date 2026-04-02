/**
 * errorHandler.test.mjs — Costify POS
 * Tests for normalizeError — pure function, zero React dependency.
 * Run: node --test src/__tests__/errorHandler.test.mjs
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeError, ERROR_TYPES, SEVERITY } from '../errors/errorTypes.js';

// ── Helpers ───────────────────────────────────────────────────────
const assertAppError = (err) => {
  assert.ok('type'       in err, 'has type');
  assert.ok('message'    in err, 'has message');
  assert.ok('severity'   in err, 'has severity');
  assert.ok('uiStrategy' in err, 'has uiStrategy');
  assert.ok('fields'     in err, 'has fields');
  assert.ok('all'        in err, 'has all');
  assert.ok(Array.isArray(err.all), 'all is array');
  assert.ok(typeof err.message === 'string', 'message is string');
  assert.ok(Object.values(ERROR_TYPES).includes(err.type), `type '${err.type}' is valid`);
  assert.ok(Object.values(SEVERITY).includes(err.severity), `severity '${err.severity}' is valid`);
};

// ════════════════════════════════════════════════════════════════
describe('1. normalizeError — Zod validation errors', () => {
  test('err.validationError → VALIDATION_ERROR', () => {
    const err = Object.assign(new Error('الكمية يجب أن تكون أكبر من صفر'), {
      validationError: {
        ok:      false,
        code:    'VALIDATION_ERROR',
        first:   'الكمية يجب أن تكون أكبر من صفر',
        summary: 'فاتورة الاستلام — خطأ',
        fields:  { 'newRecords.0.qty': 'الكمية: الكمية يجب أن تكون أكبر من صفر' },
        all:     ['الكمية: الكمية يجب أن تكون أكبر من صفر'],
      },
    });
    const r = normalizeError(err);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.VALIDATION_ERROR);
    assert.equal(r.severity, SEVERITY.ERROR);
    assert.equal(r.uiStrategy, 'field_error');
    assert.ok(r.message.length > 0);
    assert.ok('newRecords.0.qty' in r.fields);
  });

  test('BUSINESS_RULE_ERROR inside validationError is detected', () => {
    const err = Object.assign(new Error('فاتورة مكررة'), {
      validationError: {
        ok: false, code: 'BUSINESS_RULE_ERROR',
        first: 'رقم الفاتورة مسجّل مسبقاً',
        summary: 'رقم الفاتورة مسجّل مسبقاً',
        fields: {}, all: ['رقم الفاتورة مسجّل مسبقاً'],
      },
    });
    const r = normalizeError(err);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.BUSINESS_RULE_ERROR);
    assert.equal(r.severity, SEVERITY.WARNING);
    assert.equal(r.uiStrategy, 'warning_toast');
  });

  test('INSUFFICIENT_STOCK inside validationError', () => {
    const err = Object.assign(new Error('رصيد غير كافٍ'), {
      validationError: {
        ok: false, code: 'INSUFFICIENT_STOCK',
        first: 'الرصيد غير كافٍ — المتاح: 5',
        summary: 'الرصيد غير كافٍ — المتاح: 5',
        fields: { qty: 'الكمية تتجاوز الرصيد' }, all: ['الرصيد غير كافٍ'],
      },
    });
    const r = normalizeError(err);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.INSUFFICIENT_STOCK);
    assert.equal(r.severity, SEVERITY.WARNING);
  });
});

// ════════════════════════════════════════════════════════════════
describe('2. normalizeError — raw validation results (ok: false)', () => {
  test('{ ok: false, code: VALIDATION_ERROR } → correct type', () => {
    const result = {
      ok: false, code: 'VALIDATION_ERROR',
      first: 'الحقل مطلوب', summary: 'خطأ', fields: {}, all: ['الحقل مطلوب'],
    };
    const r = normalizeError(result);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.VALIDATION_ERROR);
  });

  test('{ ok: false, reason: string } → BUSINESS_RULE_ERROR', () => {
    const result = {
      ok: false,
      reason: 'الترحيل النهائي يتطلب شهراً كاملاً',
    };
    const r = normalizeError(result);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.BUSINESS_RULE_ERROR);
    assert.ok(r.message.includes('شهراً'));
  });

  test('{ ok: false, code: INSUFFICIENT_STOCK }', () => {
    const result = {
      ok: false, code: 'INSUFFICIENT_STOCK',
      first: 'الرصيد 10 أقل من المطلوب 50',
      summary: 'الرصيد غير كافٍ', fields: { qty: '...' }, all: ['الرصيد 10 أقل من المطلوب 50'],
    };
    const r = normalizeError(result);
    assert.equal(r.type, ERROR_TYPES.INSUFFICIENT_STOCK);
    assert.equal(r.uiStrategy, 'warning_toast');
  });
});

// ════════════════════════════════════════════════════════════════
describe('3. normalizeError — WAL errors', () => {
  test('message contains "WAL" → WAL_ERROR', () => {
    const err = new Error('commitGRN: WAL write failed — storage full');
    const r = normalizeError(err);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.WAL_ERROR);
    assert.equal(r.severity, SEVERITY.CRITICAL);
    assert.equal(r.uiStrategy, 'critical_modal');
  });

  test('message contains "مساحة التخزين" → WAL_ERROR', () => {
    const err = new Error('commitGRN: فشل حفظ سجل العملية (مساحة التخزين ممتلئة)');
    const r = normalizeError(err);
    assert.equal(r.type, ERROR_TYPES.WAL_ERROR);
    assert.equal(r.severity, SEVERITY.CRITICAL);
  });

  test('message contains "localStorage" → WAL_ERROR', () => {
    const err = new Error('localStorage quota exceeded');
    const r = normalizeError(err);
    assert.equal(r.type, ERROR_TYPES.WAL_ERROR);
  });
});

// ════════════════════════════════════════════════════════════════
describe('4. normalizeError — plain errors', () => {
  test('plain Error → UNKNOWN_ERROR', () => {
    const err = new Error('Something went wrong');
    const r = normalizeError(err);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.UNKNOWN_ERROR);
    assert.equal(r.uiStrategy, 'error_modal');
    assert.equal(r.message, 'Something went wrong');
  });

  test('string throw → UNKNOWN_ERROR with message', () => {
    const r = normalizeError('يجب إدخال اسم المورد');
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.UNKNOWN_ERROR);
    assert.equal(r.message, 'يجب إدخال اسم المورد');
  });

  test('null → UNKNOWN_ERROR with fallback message', () => {
    const r = normalizeError(null);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.UNKNOWN_ERROR);
    assert.ok(r.message.length > 0, 'has fallback message');
  });

  test('undefined → UNKNOWN_ERROR with fallback message', () => {
    const r = normalizeError(undefined);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.UNKNOWN_ERROR);
  });

  test('number throw → UNKNOWN_ERROR', () => {
    const r = normalizeError(42);
    assertAppError(r);
    assert.equal(r.type, ERROR_TYPES.UNKNOWN_ERROR);
  });
});

// ════════════════════════════════════════════════════════════════
describe('5. AppError shape guarantees', () => {
  const inputs = [
    null, undefined, 'string', 42, new Error('test'),
    { ok: false, code: 'VALIDATION_ERROR', first: 'err', summary: 'err', fields: {}, all: [] },
    Object.assign(new Error('x'), { validationError: { ok:false, code:'VALIDATION_ERROR', first:'x', summary:'x', fields:{}, all:['x'] } }),
  ];

  test('normalizeError always returns AppError regardless of input', () => {
    for (const input of inputs) {
      const r = normalizeError(input);
      assertAppError(r);
    }
  });

  test('normalizeError never throws', () => {
    for (const input of inputs) {
      assert.doesNotThrow(() => normalizeError(input));
    }
  });

  test('fields is always an object (not null/undefined)', () => {
    for (const input of inputs) {
      const r = normalizeError(input);
      assert.ok(r.fields !== null && r.fields !== undefined, 'fields not null');
      assert.ok(typeof r.fields === 'object', 'fields is object');
    }
  });

  test('all is always an array', () => {
    for (const input of inputs) {
      const r = normalizeError(input);
      assert.ok(Array.isArray(r.all), 'all is array');
    }
  });

  test('original is preserved', () => {
    const err = new Error('original');
    const r = normalizeError(err);
    assert.equal(r.original, err, 'original error preserved for logging');
  });
});

// ════════════════════════════════════════════════════════════════
describe('6. Error type routing', () => {
  test('VALIDATION_ERROR → field_error strategy', () => {
    const r = normalizeError({ ok:false, code:'VALIDATION_ERROR', first:'err', summary:'err', fields:{f:'e'}, all:['err'] });
    assert.equal(r.uiStrategy, 'field_error');
  });

  test('BUSINESS_RULE_ERROR → warning_toast strategy', () => {
    const r = normalizeError({ ok:false, code:'BUSINESS_RULE_ERROR', first:'rule', summary:'rule', fields:{}, all:['rule'] });
    assert.equal(r.uiStrategy, 'warning_toast');
  });

  test('INSUFFICIENT_STOCK → warning_toast strategy', () => {
    const r = normalizeError({ ok:false, code:'INSUFFICIENT_STOCK', first:'stock', summary:'stock', fields:{}, all:['stock'] });
    assert.equal(r.uiStrategy, 'warning_toast');
  });

  test('WAL_ERROR → critical_modal strategy', () => {
    const r = normalizeError(new Error('WAL write failed'));
    assert.equal(r.uiStrategy, 'critical_modal');
  });

  test('UNKNOWN_ERROR → error_modal strategy', () => {
    const r = normalizeError(new Error('generic error'));
    assert.equal(r.uiStrategy, 'error_modal');
  });
});
