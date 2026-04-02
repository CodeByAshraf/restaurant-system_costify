import { create } from 'zustand';
import { withPersist, PERSIST_VERSIONS } from './persistence';
import { INITIAL_BRANCHES } from '../data/initialData';

const asArr = (v) => Array.isArray(v) ? v : [];

export const useBranchStore = create(
  withPersist(
    'ocash-branches',
    (set, get) => ({
      branches:     INITIAL_BRANCHES,
      branchFilter: 'ALL',

      setBranches: (v) =>
        typeof v === 'function'
          ? set(s => ({ branches: asArr(v(asArr(s.branches))) }))
          : set({ branches: asArr(v) }),
      addBranch:     (branch) => set(s => ({ branches: [...asArr(s.branches), branch] })),
      updateBranch:  (id, upd)=> set(s => ({ branches: asArr(s.branches).map(b => b.id === id ? { ...b, ...upd } : b) })),
      deleteBranch:  (id)     => set(s => ({ branches: asArr(s.branches).filter(b => b.id !== id) })),
      setBranchFilter: (f)    => set({ branchFilter: f }),
      getBranchById: (id)     => asArr(get().branches).find(b => b.id === id),
    }),
    (state) => ({ branches: asArr(state.branches) }),
    PERSIST_VERSIONS.branches
  )
);
