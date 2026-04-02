/**
 * SearchableSelect — Universal searchable dropdown
 *
 * Replaces native <select> everywhere in Costify POS.
 * - Opens automatically on click/focus
 * - Inline search filter as you type
 * - Keyboard: ↑↓ to navigate, Enter to select, Escape to close
 * - Closes on outside click
 * - Supports clearable, disabled, error state, placeholder
 *
 * Props:
 *   value        {string}           — selected option id/value
 *   onChange     {(value) => void}  — called with option.value on select
 *   options      {Array}            — [{ value, label, sub?, icon?, disabled? }]
 *   placeholder  {string}           — shown when nothing selected
 *   label        {string}           — optional inline label prefix
 *   error        {string}           — red border + message
 *   clearable    {boolean}          — show ✕ to clear
 *   disabled     {boolean}
 *   icon         {string}           — emoji shown next to selected value
 *   allLabel     {string}           — if set, adds an "All" option at top
 *   allValue     {string}           — value for the "All" option (default '')
 *   style        {object}           — container style overrides
 *   maxHeight    {number}           — dropdown max height px (default 220)
 *   size         {string}           — 'sm' | 'md' (default 'md')
 */

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';

export default function SearchableSelect({
  value        = '',
  onChange,
  options      = [],
  placeholder  = 'اختر...',
  error        = '',
  clearable    = false,
  disabled     = false,
  icon         = '',
  allLabel     = '',
  allValue     = '',
  style        = {},
  maxHeight    = 220,
  size         = 'md',
}) {
  const [open,          setOpen]         = useState(false);
  const [search,        setSearch]        = useState('');
  const [cursor,        setCursor]        = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState({});

  const containerRef = useRef(null);
  const inputRef     = useRef(null);
  const listRef      = useRef(null);

  // ── Selected option lookup ────────────────────────────────────
  const selected = useMemo(
    () => options.find(o => o.value === value) || null,
    [options, value]
  );

  // ── Filtered options ──────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = allLabel
      ? [{ value: allValue, label: allLabel, _isAll: true }, ...options]
      : options;
    if (!q) return base;
    return base.filter(o =>
      o.label?.toLowerCase().includes(q) ||
      o.sub?.toLowerCase().includes(q)
    );
  }, [options, search, allLabel, allValue]);

  // ── Outside click to close ────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setSearch('');
        setCursor(-1);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // ── Scroll cursor into view ───────────────────────────────────
  useEffect(() => {
    if (cursor < 0 || !listRef.current) return;
    const item = listRef.current.children[cursor];
    item?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  // ── Open ──────────────────────────────────────────────────────
  const handleOpen = useCallback(() => {
    if (disabled) return;
    // Use fixed positioning to escape table/modal overflow clipping
    if (containerRef.current) {
      const rect       = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp     = spaceBelow < 280 && rect.top > 280;
      setDropdownStyle({
        position: 'fixed',
        zIndex:   99999,
        width:    Math.max(rect.width, 260) + 'px',
        left:     rect.left + 'px',
        right:    'auto',
        ...(openUp
          ? { bottom: (window.innerHeight - rect.top + 4) + 'px', top: 'auto' }
          : { top: (rect.bottom + 4) + 'px', bottom: 'auto' }
        ),
      });
    }
    setOpen(true);
    setSearch('');
    setCursor(-1);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [disabled]);

  // ── Select an option ─────────────────────────────────────────
  const handleSelect = useCallback((opt) => {
    if (opt.disabled) return;
    onChange?.(opt.value);
    setOpen(false);
    setSearch('');
    setCursor(-1);
  }, [onChange]);

  // ── Clear ─────────────────────────────────────────────────────
  const handleClear = useCallback((e) => {
    e.stopPropagation();
    onChange?.('');
    setOpen(false);
    setSearch('');
  }, [onChange]);

  // ── Keyboard navigation ───────────────────────────────────────
  const handleKeyDown = useCallback((e) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleOpen();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setCursor(c => Math.min(c + 1, filtered.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setCursor(c => Math.max(c - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (cursor >= 0 && filtered[cursor]) {
          handleSelect(filtered[cursor]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        setSearch('');
        setCursor(-1);
        break;
      case 'Tab':
        setOpen(false);
        setSearch('');
        break;
      default:
        break;
    }
  }, [open, cursor, filtered, handleOpen, handleSelect]);

  // ── Sizes ─────────────────────────────────────────────────────
  const pad = size === 'sm' ? '5px 10px' : '8px 12px';
  const fs  = size === 'sm' ? 12 : 13;

  // ── Display value in trigger ──────────────────────────────────
  const displayLabel = selected
    ? (icon || selected.icon ? `${icon || selected.icon} ` : '') + selected.label
    : '';

  // ── Border color ──────────────────────────────────────────────
  const borderColor = error
    ? 'var(--red)'
    : open
    ? 'var(--accent)'
    : 'var(--border)';

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', width: '100%', ...style }}
    >
      {/* ── Trigger ────────────────────────────────────────────── */}
      <div
        onClick={handleOpen}
        onKeyDown={handleKeyDown}
        tabIndex={disabled ? -1 : 0}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        style={{
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'space-between',
          padding:        pad,
          borderRadius:   8,
          border:         `1.5px solid ${borderColor}`,
          background:     disabled ? 'var(--surface2)' : 'var(--surface)',
          cursor:         disabled ? 'not-allowed' : 'pointer',
          opacity:        disabled ? 0.6 : 1,
          fontSize:       fs,
          fontFamily:     "'Cairo', sans-serif",
          color:          selected ? 'var(--text)' : 'var(--text3)',
          minHeight:      size === 'sm' ? 30 : 38,
          userSelect:     'none',
          outline:        'none',
          transition:     'border-color 0.15s',
          gap:            6,
          boxShadow:      open ? '0 0 0 3px rgba(124,58,237,0.12)' : 'none',
        }}
      >
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {displayLabel || placeholder}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {clearable && value && (
            <span
              onMouseDown={handleClear}
              style={{ fontSize: 11, color: 'var(--text3)', padding: '0 2px',
                cursor: 'pointer', lineHeight: 1 }}
              aria-label="مسح"
            >
              ✕
            </span>
          )}
          <span style={{
            fontSize: 10, color: 'var(--text3)',
            transform: open ? 'rotate(180deg)' : 'rotate(0)',
            transition: 'transform 0.2s',
            lineHeight: 1,
          }}>▼</span>
        </div>
      </div>

      {/* ── Error message ──────────────────────────────────────── */}
      {error && (
        <div style={{ fontSize: 11, color: 'var(--red)', marginTop: 3, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* ── Dropdown ───────────────────────────────────────────── */}
      {open && (
        <div
          style={{
            ...dropdownStyle,
            background:   'var(--surface)',
            border:       '1.5px solid var(--accent)',
            borderRadius: 10,
            boxShadow:    '0 12px 40px rgba(0,0,0,0.28)',
            overflow:     'hidden',
            minWidth:     240,
          }}
        >
          {/* Search input */}
          <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)' }}>
            <input
              ref={inputRef}
              value={search}
              onChange={e => { setSearch(e.target.value); setCursor(0); }}
              onKeyDown={handleKeyDown}
              placeholder="🔍 ابحث..."
              autoComplete="off"
              style={{
                width:      '100%',
                padding:    '5px 10px',
                borderRadius: 7,
                border:     '1px solid var(--border)',
                background: 'var(--surface2)',
                color:      'var(--text)',
                fontSize:   12,
                fontFamily: "'Cairo', sans-serif",
                outline:    'none',
              }}
            />
          </div>

          {/* Options list */}
          <div
            ref={listRef}
            role="listbox"
            style={{ maxHeight, overflowY: 'auto' }}
          >
            {filtered.length === 0 ? (
              <div style={{
                padding: '14px 16px', textAlign: 'center',
                fontSize: 12, color: 'var(--text3)',
              }}>
                لا توجد نتائج مطابقة
              </div>
            ) : filtered.map((opt, idx) => {
              const isSelected  = opt.value === value;
              const isCursor    = idx === cursor;
              const isAll       = opt._isAll;

              return (
                <div
                  key={opt.value ?? idx}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault(); // prevent blur
                    if (!opt.disabled) handleSelect(opt);
                  }}
                  onMouseEnter={() => setCursor(idx)}
                  style={{
                    padding:     '9px 14px',
                    cursor:      opt.disabled ? 'not-allowed' : 'pointer',
                    opacity:     opt.disabled ? 0.4 : 1,
                    display:     'flex',
                    alignItems:  'center',
                    gap:         8,
                    fontSize:    fs,
                    fontWeight:  isSelected ? 800 : isAll ? 700 : 500,
                    color:       isSelected
                      ? 'var(--accent)'
                      : isAll
                      ? 'var(--text2)'
                      : 'var(--text)',
                    background:  isCursor
                      ? 'var(--surface2)'
                      : isSelected
                      ? 'rgba(124,58,237,0.07)'
                      : 'transparent',
                    borderBottom: '1px solid var(--border)',
                    borderRight: isSelected ? '3px solid var(--accent)' : '3px solid transparent',
                    transition:  'background 0.1s',
                  }}
                >
                  {(opt.icon || isAll) && (
                    <span style={{ fontSize: 15, flexShrink: 0 }}>
                      {opt.icon || '🔍'}
                    </span>
                  )}
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {opt.label}
                    </div>
                    {opt.sub && (
                      <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 1 }}>
                        {opt.sub}
                      </div>
                    )}
                  </div>
                  {isSelected && (
                    <span style={{ fontSize: 14, color: 'var(--accent)', flexShrink: 0 }}>✓</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
