import { useId, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import "./TabbedToolSwitcher.css";

export interface TabDefinition<T extends string = string> {
  id: T;
  label: string;
}

/**
 * Children API: `children` is a render function receiving the active tab id.
 * Only the active tab's content is ever rendered (Req 2.4), so inactive tool
 * components are never mounted. Follows the WAI-ARIA tabs pattern with
 * automatic activation (Req 2.3, 3.7).
 */
export interface TabbedToolSwitcherProps<T extends string = string> {
  tabs: TabDefinition<T>[];
  activeId: T;
  onSelect(id: T): void;
  children: (activeId: T) => ReactNode;
}

export function TabbedToolSwitcher<T extends string>({
  tabs,
  activeId,
  onSelect,
  children,
}: TabbedToolSwitcherProps<T>) {
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const tabDomId = (id: T) => `${baseId}-tab-${id}`;
  const panelDomId = (id: T) => `${baseId}-panel-${id}`;

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let target: number;
    switch (event.key) {
      case "ArrowRight":
        target = (index + 1) % tabs.length;
        break;
      case "ArrowLeft":
        target = (index - 1 + tabs.length) % tabs.length;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const next = tabs[target];
    onSelect(next.id);
    tabRefs.current[next.id]?.focus();
  }

  return (
    <div className="meltdown-tabs">
      <div role="tablist" className="meltdown-tabs__list">
        {tabs.map((tab, index) => {
          const selected = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={tabDomId(tab.id)}
              aria-selected={selected}
              aria-controls={selected ? panelDomId(tab.id) : undefined}
              tabIndex={selected ? 0 : -1}
              className="meltdown-tabs__tab"
              onClick={() => onSelect(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={panelDomId(activeId)}
        aria-labelledby={tabDomId(activeId)}
        className="meltdown-tabs__panel"
      >
        {children(activeId)}
      </div>
    </div>
  );
}
