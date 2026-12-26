import { useCallback, useReducer } from "react";

export type ReferenceMonth = { month: number; year: number };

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
  reference: ReferenceMonth | null;
  extraPrincipalPennies: number | null;
  lumpSumPennies: number | null;
}

export const initialState: MortgageInputs = {
  loanName: "",
  balancePennies: null,
  totalPaymentPennies: null,
  escrowPennies: null,
  pmiPennies: null,
  ratePercentScaled: null,
  originalHomeValuePennies: null,
  loanTermMonths: null,
  reference: null,
  extraPrincipalPennies: null,
  lumpSumPennies: null,
};

export type MortgageInputsAction =
  | {
      type: "set";
      field: keyof MortgageInputs;
      value: MortgageInputs[keyof MortgageInputs];
    }
  | { type: "reset" };

export function mortgageInputsReducer(
  state: MortgageInputs,
  action: MortgageInputsAction,
): MortgageInputs {
  switch (action.type) {
    case "set":
      return { ...state, [action.field]: action.value };
    case "reset":
      return initialState;
  }
}

export type SetField = <K extends keyof MortgageInputs>(
  field: K,
  value: MortgageInputs[K],
) => void;

/** Plain state hook owned by `App`; persistence is layered on in task 4.2. */
export function useMortgageInputs(initial: MortgageInputs = initialState) {
  const [inputs, dispatch] = useReducer(mortgageInputsReducer, initial);
  const setField = useCallback<SetField>(
    (field, value) => dispatch({ type: "set", field, value }),
    [],
  );
  const reset = useCallback(() => dispatch({ type: "reset" }), []);
  return { inputs, setField, reset };
}
