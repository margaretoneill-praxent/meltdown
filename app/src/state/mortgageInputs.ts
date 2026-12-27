import { useCallback, useReducer } from "react";

/** The Start Month: month of the first payment that includes the new amount. */
export type StartMonth = { month: number; year: number };

/**
 * Shared mortgage inputs plus each tab's own amount. Held by `App` above the
 * Tabbed Tool Switcher so both tools read one source of truth (Req 2.5, 2.7).
 * Money is integer pennies; the rate is scaled by ten thousand. `null` means
 * "empty or invalid".
 */
export interface MortgageInputs {
  loanName: string;
  balancePennies: number | null;
  totalPaymentPennies: number | null;
  escrowPennies: number | null;
  pmiPennies: number | null;
  ratePercentScaled: number | null;
  originalHomeValuePennies: number | null;
  loanTermMonths: number | null;
  startMonth: StartMonth | null;
  extraPrincipalPennies: number | null;
  lumpSumPennies: number | null;
}

/** Every field empty, including the Start Month. Also lists the field keys. */
export const initialState: MortgageInputs = {
  loanName: "",
  balancePennies: null,
  totalPaymentPennies: null,
  escrowPennies: null,
  pmiPennies: null,
  ratePercentScaled: null,
  originalHomeValuePennies: null,
  loanTermMonths: null,
  startMonth: null,
  extraPrincipalPennies: null,
  lumpSumPennies: null,
};

/** The untouched state: empty, with the Start Month prefilled to `now` (Req 2.9). */
export function createInitialState(now: Date): MortgageInputs {
  return {
    ...initialState,
    startMonth: { month: now.getMonth() + 1, year: now.getFullYear() },
  };
}

export type MortgageInputsAction =
  | {
      type: "set";
      field: keyof MortgageInputs;
      value: MortgageInputs[keyof MortgageInputs];
    }
  | { type: "reset"; state: MortgageInputs };

export function mortgageInputsReducer(
  state: MortgageInputs,
  action: MortgageInputsAction,
): MortgageInputs {
  switch (action.type) {
    case "set":
      return { ...state, [action.field]: action.value };
    case "reset":
      return action.state;
  }
}

export type SetField = <K extends keyof MortgageInputs>(
  field: K,
  value: MortgageInputs[K],
) => void;

/** Plain state hook owned by `App`; persistence is layered on by `App`. */
export function useMortgageInputs(initial: MortgageInputs = initialState) {
  const [inputs, dispatch] = useReducer(mortgageInputsReducer, initial);
  const setField = useCallback<SetField>(
    (field, value) => dispatch({ type: "set", field, value }),
    [],
  );
  const reset = useCallback(
    () => dispatch({ type: "reset", state: initial }),
    [initial],
  );
  // Restores a specific state, such as the freshly prefilled one (Req 2.6, 2.9).
  const resetTo = useCallback(
    (state: MortgageInputs) => dispatch({ type: "reset", state }),
    [],
  );
  return { inputs, setField, reset, resetTo };
}
