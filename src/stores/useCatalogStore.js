import { create } from 'zustand';
import { softDeleteById, restoreById } from '../utils/softDelete';
import { withPersist, PERSIST_VERSIONS } from './persistence';
import {
  INITIAL_ITEMS, INITIAL_RECIPES,
  INITIAL_SUPPLIERS, INITIAL_ITEM_CATEGORIES,
} from '../data/initialData';

const asArr = (v) => Array.isArray(v) ? v : [];

export const useCatalogStore = create(
  withPersist(
    'ocash-catalog',
    (set, get) => ({
      items:          INITIAL_ITEMS,
      recipes:        INITIAL_RECIPES,
      suppliers:      INITIAL_SUPPLIERS,
      itemCategories:    INITIAL_ITEM_CATEGORIES,
      salesDepartments: [],   // أقسام البيع (بار، شيشة، شرقي...)

      // ── Items ────────────────────────────────────────────
      setItems: (v) =>
        typeof v === 'function'
          ? set(s => ({ items: asArr(v(asArr(s.items))) }))
          : set({ items: asArr(v) }),
      addItem:    (item)    => set(s => ({ items: [...asArr(s.items), item] })),
      updateItem: (id, upd) => set(s => ({ items: asArr(s.items).map(i => i.id === id ? { ...i, ...upd } : i) })),
      softDeleteItem: (id, userId, note) => set(s => ({
        items: softDeleteById(asArr(s.items), id, userId, note),
      })),
      restoreItem: (id, userId) => set(s => ({
        items: restoreById(asArr(s.items), id, userId),
      })),
      deleteItem: (id)      => set(s => ({ items: asArr(s.items).filter(i => i.id !== id) })),

      updateItemCost: (itemId, newCost) => {
        const oldCost = get().items.find(i => i.id === itemId)?.cost;
        if (!newCost || newCost === oldCost) return;
        set(s => ({
          items: asArr(s.items).map(i => i.id === itemId ? { ...i, cost: newCost } : i),
          recipes: asArr(s.recipes).map(recipe => {
            if (!recipe.ingredients?.some(ing => ing.itemId === itemId)) return recipe;
            return { ...recipe, ingredients: recipe.ingredients.map(ing =>
              ing.itemId === itemId ? { ...ing, cost: newCost } : ing) };
          }),
        }));
      },

      // ── Recipes ──────────────────────────────────────────
      setRecipes: (v) =>
        typeof v === 'function'
          ? set(s => ({ recipes: asArr(v(asArr(s.recipes))) }))
          : set({ recipes: asArr(v) }),
      addRecipe:    (r)        => set(s => ({ recipes: [...asArr(s.recipes), r] })),
      updateRecipe: (id, upd)  => set(s => ({ recipes: asArr(s.recipes).map(r => r.id === id ? { ...r, ...upd } : r) })),
      softDeleteRecipe: (id, userId, note) => set(s => ({
        recipes: softDeleteById(asArr(s.recipes), id, userId, note),
      })),
      restoreRecipe: (id, userId) => set(s => ({
        recipes: restoreById(asArr(s.recipes), id, userId),
      })),
      deleteRecipe: (id)       => set(s => ({ recipes: asArr(s.recipes).filter(r => r.id !== id) })),

      // ── Suppliers ────────────────────────────────────────
      setSuppliers: (v) =>
        typeof v === 'function'
          ? set(s => ({ suppliers: asArr(v(asArr(s.suppliers))) }))
          : set({ suppliers: asArr(v) }),
      addSupplier:    (s2)      => set(s => ({ suppliers: [...asArr(s.suppliers), s2] })),
      updateSupplier: (id, upd) => set(s => ({ suppliers: asArr(s.suppliers).map(s2 => s2.id === id ? { ...s2, ...upd } : s2) })),
      softDeleteSupplier: (id, userId, note) => set(s => ({
        suppliers: softDeleteById(asArr(s.suppliers), id, userId, note),
      })),
      restoreSupplier: (id, userId) => set(s => ({
        suppliers: restoreById(asArr(s.suppliers), id, userId),
      })),
      deleteSupplier: (id)      => set(s => ({ suppliers: asArr(s.suppliers).filter(s2 => s2.id !== id) })),

      // ── Categories ───────────────────────────────────────
      setItemCategories: (v) =>
        typeof v === 'function'
          ? set(s => ({ itemCategories: asArr(v(asArr(s.itemCategories))) }))
          : set({ itemCategories: asArr(v) }),

      // ── أقسام البيع ──────────────────────────────────────────────
      addSalesDept:    (d) => set(s => ({ salesDepartments: [...asArr(s.salesDepartments), d] })),
      updateSalesDept: (id, u) => set(s => ({
        salesDepartments: asArr(s.salesDepartments).map(d => d.id === id ? { ...d, ...u } : d),
      })),
      removeSalesDept: (id) => set(s => ({
        salesDepartments: asArr(s.salesDepartments).filter(d => d.id !== id),
      })),
      addItemCategory:   (name) => set(s => ({
        itemCategories: asArr(s.itemCategories).includes(name)
          ? asArr(s.itemCategories)
          : [...asArr(s.itemCategories), name],
      })),
      deleteItemCategory: (name) => set(s => ({
        itemCategories: asArr(s.itemCategories).filter(c => c !== name),
      })),

      // ── Selectors ────────────────────────────────────────
      getItemById:     (id) => asArr(get().items).find(i => i.id === id),
      getRecipeById:   (id) => asArr(get().recipes).find(r => r.id === id),
      getSupplierById: (id) => asArr(get().suppliers).find(s => s.id === id),
    }),
    (state) => ({
      items:          asArr(state.items),
      recipes:        asArr(state.recipes),
      suppliers:      asArr(state.suppliers),
      itemCategories:    asArr(state.itemCategories),
      salesDepartments: asArr(state.salesDepartments),
    }),
    PERSIST_VERSIONS.catalog
  )
);
