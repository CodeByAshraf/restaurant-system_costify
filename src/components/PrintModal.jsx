import { today } from '../utils/helpers';

function PrintModal({ title, subtitle, branch, children, onClose }) {
  return (
    <div className="print-modal-overlay">
      <div className="print-modal">
        <div className="print-modal-header">
          <div>
            <div className="print-modal-title">💰 Costify POS — Control Your Costs. Grow Your Profit.</div>
            <div className="print-modal-sub">{title} {branch ? `— ${branch}` : ""}</div>
            <div className="print-date">تاريخ الطباعة: {today()}</div>
          </div>
          <div style={{ textAlign: "left" }}>
            <div className="print-company" style={{ fontWeight: 900, fontSize: 16 }}>سلسلة مطاعمنا</div>
            <div className="print-date">{subtitle}</div>
          </div>
        </div>
        {children}
        <div className="print-actions">
          <button className="print-btn print-btn-do" onClick={() => window.print()}>📄 حفظ PDF</button>
          <button className="print-btn print-btn-close" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}

export default PrintModal;
