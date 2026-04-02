function BranchSelector({ branches, selected, onChange }) {
  return (
    <div className="branch-selector">
      <button className={`branch-btn all ${selected === "ALL" ? "active" : ""}`} onClick={() => onChange("ALL")}>⬡ جميع الفروع</button>
      {branches.map(b => (
        <button key={b.id} className={`branch-btn ${selected === b.id ? "active" : ""}`} onClick={() => onChange(b.id)}>
          🏢 {b.name}
        </button>
      ))}
    </div>
  );
}

export default BranchSelector;
