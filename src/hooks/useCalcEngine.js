/**
 * useCalcEngine.js — React hook wrapper
 *
 * Thin wrapper around calcEngineCore — adds React.useMemo
 * so the expensive calculation only reruns when inputs change.
 *
 * The pure logic lives in calcEngineCore.mjs (no React dependency)
 * which can be imported directly by unit tests.
 */
import { useMemo } from 'react';
import { calcEngineCore } from './calcEngineCore.mjs';

export { calcEngineCore } from './calcEngineCore.mjs';

function useCalcEngine(
  items, recipes, purchases, sales, waste, transfers,
  balances, costingMethod, branchFilter, deptTransfers = []
) {
  return useMemo(
    () => calcEngineCore(
      items, recipes, purchases, sales, waste, transfers,
      balances, costingMethod, branchFilter, deptTransfers
    ),
    [items, recipes, purchases, sales, waste, transfers, balances, costingMethod, branchFilter]
  );
}

export default useCalcEngine;
