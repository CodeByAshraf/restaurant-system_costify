import { getCatColor } from '../utils/helpers';

// Badge ملون للفئة — يُستخدم في الجداول
export default function CatBadge({ cat }) {
  if (!cat) return <span style={{ color: "var(--text3)" }}>—</span>;
  const color = getCatColor(cat);
  return (
    <span style={{
      background: color + "22",
      color,
      padding: "2px 9px",
      borderRadius: 5,
      fontSize: 11,
      fontWeight: 700,
      whiteSpace: "nowrap",
      display: "inline-block",
    }}>
      {cat}
    </span>
  );
}
