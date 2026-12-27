import { ErrorList, MoneyInput } from "@meltdown/ui";

export interface ToolProps {
  /** Amount in pennies; `null` means empty (treated as 0). */
  value: number | null;
  onChange(pennies: number | null): void;
  /** Summary lines shown when Calculate was pressed with bad inputs; never focused (Req 9.4). */
  warnings: string[];
}

/** App-only component: recurring extra principal amount (Req 9.1). */
export function ExtraPrincipalTool({ value, onChange, warnings }: ToolProps) {
  return (
    <div className="meltdown-tool">
      <MoneyInput
        label="Extra principal per month"
        value={value}
        onChange={onChange}
      />
      <div role="alert" aria-live="off">
        <ErrorList messages={warnings} />
      </div>
    </div>
  );
}
