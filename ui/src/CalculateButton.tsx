import type { ReactNode } from "react";
import "./CalculateButton.css";

export interface CalculateButtonProps {
  onClick(): void;
  children?: ReactNode;
}

/** Always-enabled action control; it never sets disabled or aria-disabled (Req 9.5). */
export function CalculateButton({
  onClick,
  children = "Calculate",
}: CalculateButtonProps) {
  return (
    <button
      type="button"
      className="meltdown-calculate-button"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
