import { create } from 'zustand';
import { softDeleteById, restoreById } from '../utils/softDelete';
import { withPersist, PERSIST_VERSIONS } from './persistence';
import { INITIAL_EMPLOYEES, INITIAL_LOANS, INITIAL_PAYROLL } from '../data/initialData';

// ── guard: يضمن إن القيمة دايماً array ─────────────────────────────
const asArr = (v) => Array.isArray(v) ? v : [];

export const useHRStore = create(
  withPersist(
    'ocash-hr',
    (set, get) => ({
      employees: INITIAL_EMPLOYEES,
      loans:     INITIAL_LOANS,
      payroll:   INITIAL_PAYROLL,

      // ── Employees ────────────────────────────────────────────────
      // يقبل array مباشر أو updater function (prev => newArr)
      setEmployees: (v) =>
        typeof v === 'function'
          ? set(s => ({ employees: asArr(v(asArr(s.employees))) }))
          : set({ employees: asArr(v) }),
      addEmployee:    (e)     => set(s => ({ employees: [...asArr(s.employees), e] })),
      updateEmployee: (id, u) => set(s => ({ employees: asArr(s.employees).map(e => e.id === id ? { ...e, ...u } : e) })),
      softDeleteEmployee: (id, userId, note) => set(s => ({
        employees: softDeleteById(asArr(s.employees), id, userId, note),
      })),
      restoreEmployee: (id, userId) => set(s => ({
        employees: restoreById(asArr(s.employees), id, userId),
      })),
      deleteEmployee: (id)    => set(s => ({ employees: asArr(s.employees).filter(e => e.id !== id) })),

      // ── Loans ─────────────────────────────────────────────────────
      // يقبل array مباشر أو updater function (prev => newArr)
      setLoans: (v) =>
        typeof v === 'function'
          ? set(s => ({ loans: asArr(v(asArr(s.loans))) }))
          : set({ loans: asArr(v) }),
      addLoan:    (l)     => set(s => ({ loans: [...asArr(s.loans), l] })),
      updateLoan: (id, u) => set(s => ({ loans: asArr(s.loans).map(l => l.id === id ? { ...l, ...u } : l) })),
      softDeleteLoan: (id, userId, note) => set(s => ({
        loans: softDeleteById(asArr(s.loans), id, userId, note),
      })),
      restoreLoan: (id, userId) => set(s => ({
        loans: restoreById(asArr(s.loans), id, userId),
      })),
      deleteLoan: (id)    => set(s => ({ loans: asArr(s.loans).filter(l => l.id !== id) })),

      // ── Payroll ───────────────────────────────────────────────────
      // يقبل array مباشر أو updater function (prev => newArr)
      setPayroll: (v) =>
        typeof v === 'function'
          ? set(s => ({ payroll: asArr(v(asArr(s.payroll))) }))
          : set({ payroll: asArr(v) }),
      addPayrollEntry:    (e)     => set(s => ({ payroll: [...asArr(s.payroll), e] })),
      updatePayrollEntry: (id, u) => set(s => ({ payroll: asArr(s.payroll).map(p => p.id === id ? { ...p, ...u } : p) })),
      softDeletePayrollEntry: (id, userId, note) => set(s => ({
        payroll: softDeleteById(asArr(s.payroll), id, userId, note),
      })),
      deletePayrollEntry: (id)    => set(s => ({ payroll: asArr(s.payroll).filter(p => p.id !== id) })),

      // ── Selectors ─────────────────────────────────────────────────
      getEmployeeById:      (id)       => asArr(get().employees).find(e => e.id === id),
      getEmployeesByBranch: (branchId) => asArr(get().employees).filter(e => e.branchId === branchId),
      getPendingLoans:      (empId)    => asArr(get().loans).filter(l => l.employeeId === empId && !l.fullyPaid),
    }),
    (state) => ({
      employees: asArr(state.employees),
      loans:     asArr(state.loans),
      payroll:   asArr(state.payroll),
    }),
    PERSIST_VERSIONS.hr
  )
);
