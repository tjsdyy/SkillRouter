import { useState, type ReactNode } from "react";
import {
  ACCENT_COLORS,
  type CompactStat,
  type MarketplacePanelData,
  type RecCard,
} from "../../data/mock";

const STAT_COLOR: Record<string, string> = {
  accent: "var(--accent)",
  green: "var(--green)",
  cyan: "var(--cyan)",
  amber: "var(--amber)",
  rose: "var(--rose)",
};

function CompactStatCell({ s }: { s: CompactStat }) {
  return (
    <div className="compact-stat">
      <span
        className="compact-stat-val"
        style={s.valueColor ? { color: STAT_COLOR[s.valueColor] } : undefined}
      >
        {s.value}
      </span>
      <span className="compact-stat-lbl">{s.label}</span>
    </div>
  );
}

function Card({ card }: { card: RecCard }) {
  const c = ACCENT_COLORS[card.iconAccent];
  return (
    <div className="rec-card">
      <div className="rec-card-icon" style={{ background: c.dim, color: c.color }}>
        {card.icon}
      </div>
      <div className="rec-card-row">
        <div className="rec-card-title">{card.title}</div>
        <span className={`rec-card-badge ${card.badgeColor}`}>{card.badge}</span>
      </div>
      <div className="rec-card-desc">{card.desc}</div>
      <div className="rec-tags">
        {card.tags.map((t) => (
          <span
            key={t.label}
            className="rec-tag"
            style={t.highlight ? { background: "var(--accent-dim)", color: "var(--accent)" } : undefined}
          >
            {t.label}
          </span>
        ))}
      </div>
      <div className="rec-footer">
        <span className="rec-stat">{card.stat}</span>
        <button type="button" className={`rec-btn ${card.action.variant}`}>
          {card.action.label}
        </button>
      </div>
    </div>
  );
}

interface MarketplacePanelProps {
  id: string;
  data: MarketplacePanelData;
  /** 右上角扫描按钮等额外控件。 */
  scanSlot?: ReactNode;
}

export function MarketplacePanel({ id, data, scanSlot }: MarketplacePanelProps) {
  const [filter, setFilter] = useState(data.filters[0]?.id ?? "all");

  const visibleCards =
    filter === "all" ? data.cards : data.cards.filter((c) => c.category === filter);

  return (
    <div className="panel active" id={id}>
      <div className="compact-stats">
        {data.stats.map((s) => (
          <CompactStatCell key={s.id} s={s} />
        ))}
      </div>

      <div className="pills" style={{ alignItems: "center" }}>
        {data.filters.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`pill${p.id === filter ? " active" : ""}`}
            onClick={() => setFilter(p.id)}
          >
            {p.label}
          </button>
        ))}
        {scanSlot && <span style={{ marginLeft: "auto" }}>{scanSlot}</span>}
      </div>

      <div className="card-grid">
        {visibleCards.map((card) => (
          <Card key={card.id} card={card} />
        ))}
      </div>
    </div>
  );
}
