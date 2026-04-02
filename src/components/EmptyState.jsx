/**
 * EmptyState — consistent empty content placeholder
 *
 * WHY:
 * Modules had ad-hoc empty states:
 *   - Some used inline JSX with hardcoded styles
 *   - Some showed nothing (user sees a blank white card)
 *   - Some showed "لا توجد بيانات" with no icon or action
 *
 * A reusable component ensures:
 * 1. Visual consistency — same spacing, icon size, typography
 * 2. Actionable empties — can include a CTA button
 * 3. Context-appropriate messaging — different messages for different states
 *
 * VARIANTS:
 *   default    — generic "no data" state
 *   search     — "no results for your search"
 *   filtered   — "nothing matches this filter"
 *   error      — "something went wrong loading this"
 *
 * USAGE:
 *   <EmptyState icon="📦" title="لا توجد أصناف" sub="أضف صنفاً للبدء" />
 *
 *   <EmptyState
 *     variant="search"
 *     title="لا توجد نتائج"
 *     sub={`لا يوجد نتائج لـ "${searchTerm}"`}
 *     action={{ label: 'مسح البحث', onClick: () => setSearch('') }}
 *   />
 */

export default function EmptyState({
  icon,
  title,
  sub,
  action,       // { label, onClick } — optional CTA
  variant = 'default',
  compact = false,  // smaller padding for cards with limited height
}) {
  // Defaults per variant
  const defaults = {
    default:  { icon: '📋', title: 'لا توجد بيانات',       sub: 'لم يتم إضافة أي بيانات بعد' },
    search:   { icon: '🔍', title: 'لا توجد نتائج',        sub: 'جرّب تغيير كلمة البحث'       },
    filtered: { icon: '🔽', title: 'لا توجد نتائج',        sub: 'جرّب تغيير الفلاتر المختارة' },
    error:    { icon: '⚠️', title: 'فشل تحميل البيانات',   sub: 'يرجى تحديث الصفحة'          },
  };

  const d = defaults[variant] || defaults.default;
  const finalIcon  = icon  || d.icon;
  const finalTitle = title || d.title;
  const finalSub   = sub   || d.sub;

  return (
    <div style={{
      textAlign: 'center',
      padding: compact ? '28px 16px' : '52px 24px',
      color: 'var(--text3)',
      direction: 'rtl',
      fontFamily: 'Cairo, sans-serif',
    }}>
      {/* Icon */}
      <div style={{
        fontSize: compact ? 28 : 38,
        marginBottom: compact ? 10 : 14,
        opacity: 0.45,
        lineHeight: 1,
      }}>
        {finalIcon}
      </div>

      {/* Title */}
      <div style={{
        fontSize: compact ? 13 : 15,
        fontWeight: 800,
        color: 'var(--text2)',
        marginBottom: compact ? 4 : 6,
      }}>
        {finalTitle}
      </div>

      {/* Subtitle */}
      {finalSub && (
        <div style={{
          fontSize: compact ? 11 : 12,
          color: 'var(--text3)',
          marginBottom: action ? (compact ? 12 : 18) : 0,
          lineHeight: 1.6,
          maxWidth: 280,
          margin: '0 auto',
          marginBottom: action ? (compact ? 12 : 18) : 0,
        }}>
          {finalSub}
        </div>
      )}

      {/* Optional action button */}
      {action && (
        <button
          onClick={action.onClick}
          style={{
            marginTop: compact ? 12 : 18,
            padding: compact ? '6px 16px' : '8px 20px',
            borderRadius: 9,
            border: '1px solid var(--border2)',
            background: 'var(--surface2)',
            color: 'var(--accent)',
            fontFamily: 'Cairo, sans-serif',
            fontWeight: 700,
            fontSize: compact ? 12 : 13,
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'var(--surface3)';
            e.currentTarget.style.borderColor = 'var(--accent)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'var(--surface2)';
            e.currentTarget.style.borderColor = 'var(--border2)';
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

/**
 * EmptyTableRow — drop-in for <tbody> when table has no rows
 *
 * USAGE:
 *   <tbody>
 *     {rows.length === 0
 *       ? <EmptyTableRow cols={6} message="لا توجد مبيعات مسجلة" />
 *       : rows.map(r => <tr>...</tr>)
 *     }
 *   </tbody>
 */
export function EmptyTableRow({
  cols = 5,
  message = 'لا توجد بيانات',
  icon = '📋',
  sub,
}) {
  return (
    <tr>
      <td
        colSpan={cols}
        style={{ padding: 0, border: 'none' }}
      >
        <EmptyState
          icon={icon}
          title={message}
          sub={sub}
          compact
        />
      </td>
    </tr>
  );
}
