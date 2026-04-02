/**
 * useUIStore
 *
 * WHY SEPARATE:
 * UI preferences (theme, costingMethod) don't belong with business data.
 * They should persist across sessions — the old App.jsx lost them on refresh.
 *
 * ZUSTAND PERSIST MIDDLEWARE:
 * We use Zustand's built-in `persist` middleware to save/load from
 * localStorage automatically. No manual useEffect needed.
 *
 * This also fixes the bug where theme reset to 'teal' on every page refresh.
 *
 * WHY NOT PERSIST EVERYTHING:
 * Business data (items, sales, etc.) is already backed up separately via
 * the SettingsModule backup/restore system. Persisting it via Zustand
 * would create two competing sources of truth.
 *
 * STEP 5 ADDITION:
 * sidebarOpen — controls mobile sidebar visibility.
 * NOT persisted: always starts closed on mobile (better UX than
 * restoring to an open state that obscures content).
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useUIStore = create(
  persist(
    (set, get) => ({
      // ── Persisted preferences ─────────────────────────────
      theme:         'teal',
      costingMethod: 'WAC',  // Weighted Average Cost — only supported method

      // ── Session-only UI state ──────────────────────────────
      printType:   null,
      sidebarOpen: false,   // mobile sidebar toggle — NOT persisted

      // ── Theme actions ─────────────────────────────────────
      setTheme: (theme) => {
        document.documentElement.setAttribute('data-theme', theme);
        document.body.style.background = '';
        set({ theme });
      },

      // Apply persisted theme on startup (called from AppPage useEffect)
      applyTheme: () => {
        const { theme } = get();
        document.documentElement.setAttribute('data-theme', theme);
        document.body.style.background = '';
      },

      // ── Costing method ────────────────────────────────────
      setCostingMethod: (costingMethod) => set({ costingMethod }),

      // ── Print ─────────────────────────────────────────────
      setPrintType: (printType) => set({ printType }),
      clearPrint:   ()           => set({ printType: null }),

      // ── Sidebar (mobile) ──────────────────────────────────
      /**
       * toggleSidebar / openSidebar / closeSidebar
       *
       * WHY three actions instead of one toggle:
       * - Hamburger button → toggleSidebar()
       * - Overlay click    → closeSidebar()  (explicit close only)
       * - Nav item click   → closeSidebar()  (explicit close only)
       * This avoids the race condition where clicking a nav item
       * could accidentally re-open the sidebar.
       */
      toggleSidebar: () => set(s => ({ sidebarOpen: !s.sidebarOpen })),
      openSidebar:   () => set({ sidebarOpen: true  }),
      closeSidebar:  () => set({ sidebarOpen: false }),
    }),
    {
      name: 'ocash-ui-preferences',
      partialize: (state) => ({
        theme:         state.theme,
        costingMethod: state.costingMethod,
        // sidebarOpen intentionally NOT persisted
        // printType   intentionally NOT persisted
      }),
    }
  )
);
