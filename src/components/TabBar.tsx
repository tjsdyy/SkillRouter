import { tabs, type TabId } from "../data/mock";

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export function TabBar({ active, onChange }: TabBarProps) {
  return (
    <div className="tabbar-wrap">
      <div className="tabbar-left">
        <div className="tabbar-brand">SkillRouter</div>
        <div className="tabbar" role="tablist" aria-label="主模式">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={tab.id === active}
              className={`tab${tab.id === active ? " active" : ""}`}
              onClick={() => onChange(tab.id)}
            >
              {tab.label}
              {tab.badge > 0 && <span className="tab-badge">{tab.badge}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
