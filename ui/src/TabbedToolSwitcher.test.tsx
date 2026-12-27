import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TabbedToolSwitcher } from "./TabbedToolSwitcher";

const tabs = [
  { id: "extra", label: "Extra Principal" },
  { id: "lump", label: "Lump Sum" },
];

function setup(activeId = "extra") {
  const onSelect = vi.fn();
  render(
    <TabbedToolSwitcher tabs={tabs} activeId={activeId} onSelect={onSelect}>
      {(id) => <p>{id === "extra" ? "Extra tool body" : "Lump tool body"}</p>}
    </TabbedToolSwitcher>,
  );
  return { onSelect, user: userEvent.setup() };
}

describe("TabbedToolSwitcher renders exactly two tabs (Req 2.3)", () => {
  it("shows Extra Principal and Lump Sum tabs in a tablist", () => {
    setup();
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    const rendered = screen.getAllByRole("tab");
    expect(rendered.map((t) => t.textContent)).toEqual([
      "Extra Principal",
      "Lump Sum",
    ]);
  });

  it("marks only the active tab selected and wires aria-controls", () => {
    setup("lump");
    const [extra, lump] = screen.getAllByRole("tab");
    expect(extra).toHaveAttribute("aria-selected", "false");
    expect(lump).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("tabpanel");
    expect(lump).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAttribute("aria-labelledby", lump.id);
  });

  it("uses roving tabindex", () => {
    setup();
    const [extra, lump] = screen.getAllByRole("tab");
    expect(extra).toHaveAttribute("tabindex", "0");
    expect(lump).toHaveAttribute("tabindex", "-1");
  });
});

describe("TabbedToolSwitcher displays only the active tab content (Req 2.4)", () => {
  it("renders the active child and not the inactive one", () => {
    setup("extra");
    expect(screen.getByText("Extra tool body")).toBeInTheDocument();
    expect(screen.queryByText("Lump tool body")).not.toBeInTheDocument();
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it("renders the other child when the other tab is active", () => {
    setup("lump");
    expect(screen.getByText("Lump tool body")).toBeInTheDocument();
    expect(screen.queryByText("Extra tool body")).not.toBeInTheDocument();
  });

  it("calls onSelect when a tab is clicked", async () => {
    const { onSelect, user } = setup();
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    expect(onSelect).toHaveBeenCalledWith("lump");
  });
});

describe("TabbedToolSwitcher aria-controls only references a rendered panel (Req 2.4, 3.7)", () => {
  function Harness() {
    const [activeId, setActiveId] = useState("extra");
    return (
      <TabbedToolSwitcher
        tabs={tabs}
        activeId={activeId}
        onSelect={setActiveId}
      >
        {(id) => <p>{id === "extra" ? "Extra tool body" : "Lump tool body"}</p>}
      </TabbedToolSwitcher>
    );
  }

  function expectControlsOnlyOnSelected(selectedName: string) {
    const panel = screen.getByRole("tabpanel");
    for (const tab of screen.getAllByRole("tab")) {
      if (tab.textContent === selectedName) {
        expect(tab).toHaveAttribute("aria-controls", panel.id);
        expect(document.getElementById(panel.id)).toBe(panel);
      } else {
        expect(tab).not.toHaveAttribute("aria-controls");
      }
    }
  }

  it("sets aria-controls on the selected tab only, and it moves on switch", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expectControlsOnlyOnSelected("Extra Principal");
    await user.click(screen.getByRole("tab", { name: "Lump Sum" }));
    expectControlsOnlyOnSelected("Lump Sum");
    await user.click(screen.getByRole("tab", { name: "Extra Principal" }));
    expectControlsOnlyOnSelected("Extra Principal");
  });
});

describe("TabbedToolSwitcher keyboard support (Req 3.7, 2.4)", () => {
  it("ArrowRight/ArrowLeft move selection with wraparound", async () => {
    const { onSelect, user } = setup("extra");
    screen.getByRole("tab", { name: "Extra Principal" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onSelect).toHaveBeenLastCalledWith("lump");
    // Focus followed to the second tab, so ArrowLeft returns to the first.
    await user.keyboard("{ArrowLeft}");
    expect(onSelect).toHaveBeenLastCalledWith("extra");
    // From the first tab, ArrowLeft wraps to the last.
    await user.keyboard("{ArrowLeft}");
    expect(onSelect).toHaveBeenLastCalledWith("lump");
  });

  it("Home and End select first and last tabs", async () => {
    const { onSelect, user } = setup("extra");
    screen.getByRole("tab", { name: "Extra Principal" }).focus();
    await user.keyboard("{End}");
    expect(onSelect).toHaveBeenLastCalledWith("lump");
    await user.keyboard("{Home}");
    expect(onSelect).toHaveBeenLastCalledWith("extra");
  });
});

type ToolId = "extra" | "lump";
const typedTabs: { id: ToolId; label: string }[] = [
  { id: "extra", label: "Extra Principal" },
  { id: "lump", label: "Lump Sum" },
];

describe("TabbedToolSwitcher is generic over its tab id type (Req 2.3)", () => {
  it("passes the id union to onSelect and children, and rejects ids outside it", () => {
    const seen: ToolId[] = [];
    render(
      <TabbedToolSwitcher
        tabs={typedTabs}
        activeId="extra"
        onSelect={(id) => seen.push(id)}
      >
        {(id) => <p>{id}</p>}
      </TabbedToolSwitcher>,
    );
    expect(screen.getByRole("tabpanel")).toHaveTextContent("extra");

    render(
      <TabbedToolSwitcher<ToolId>
        tabs={typedTabs}
        // @ts-expect-error "other" is not in the ToolId union
        activeId="other"
        onSelect={() => undefined}
      >
        {() => null}
      </TabbedToolSwitcher>,
    );
  });
});
