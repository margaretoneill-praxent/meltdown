import "./Button.css";

export interface ButtonProps {
  /** Required visible text; there is no default (Req 4.2). */
  label: string;
  onClick(): void;
}

/**
 * The one general-purpose button: a single visual style, a solid border and
 * one offset focus ring. It never sets disabled or aria-disabled (Req 9.5).
 */
export function Button({ label, onClick }: ButtonProps) {
  if (typeof label !== "string" || label.trim() === "") {
    throw new Error("Button requires a non-empty label.");
  }
  return (
    <button type="button" className="meltdown-button" onClick={onClick}>
      {label}
    </button>
  );
}
