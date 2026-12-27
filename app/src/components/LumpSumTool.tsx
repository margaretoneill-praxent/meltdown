import { ErrorList, MoneyInput } from "@meltdown/ui";
import type { ToolProps } from "./ExtraPrincipalTool";

/** App-only component: one-time lump sum applied at the next payment (Req 10.1). */
export function LumpSumTool({ value, onChange, warnings }: ToolProps) {
  return (
    <div className="meltdown-tool">
      <MoneyInput
        label="Lump sum amount (one time)"
        value={value}
        onChange={onChange}
      />
      <div
        role="alert"
        aria-live="off"
        tabIndex={-1}
        className="meltdown-focusable"
        data-warning-region
      >
        <ErrorList messages={warnings} />
      </div>
    </div>
  );
}
