import type { EngineInput } from "@meltdown/engine";
import type { MortgageInputs } from "../state/mortgageInputs";

export type ActiveTool = "extra" | "lump";

export type BuildEngineInputResult =
  { ok: true; input: EngineInput } | { ok: false; problems: string[] };

/**
 * Validates shared inputs and builds the engine input (Req 8.2, 9.4, 2.9).
 * Pure: the current date arrives through `now`, so the engine stays clock-free
 * (Req 8.16). Only the active tool's amount is passed (Req 9.1, 10.1).
 */
export function buildEngineInput(
  inputs: MortgageInputs,
  tool: ActiveTool,
  now: Date,
): BuildEngineInputResult {
  const problems: string[] = [];
  const {
    balancePennies,
    totalPaymentPennies,
    ratePercentScaled,
    escrowPennies,
    pmiPennies,
  } = inputs;

  if (balancePennies == null || balancePennies <= 0) {
    problems.push("Enter your current loan balance.");
  }
  if (totalPaymentPennies == null || totalPaymentPennies <= 0) {
    problems.push("Enter your total monthly payment.");
  }
  if (ratePercentScaled == null) {
    problems.push("Enter your annual interest rate.");
  }

  const toolAmount =
    (tool === "extra" ? inputs.extraPrincipalPennies : inputs.lumpSumPennies) ??
    0;
  if (toolAmount < 0) {
    problems.push("The extra amount can't be negative.");
  }

  const piPaymentPennies =
    totalPaymentPennies == null
      ? null
      : totalPaymentPennies - (escrowPennies ?? 0) - (pmiPennies ?? 0);
  if (
    totalPaymentPennies != null &&
    totalPaymentPennies > 0 &&
    piPaymentPennies !== null &&
    piPaymentPennies <= 0
  ) {
    problems.push(
      "Escrow plus PMI can't equal or exceed your total monthly payment.",
    );
  }

  if (
    problems.length > 0 ||
    balancePennies == null ||
    ratePercentScaled == null ||
    piPaymentPennies === null
  ) {
    return { ok: false, problems };
  }

  const input: EngineInput = {
    balancePennies,
    piPaymentPennies,
    rateTenThousandths: ratePercentScaled,
    referenceMonth: inputs.startMonth?.month ?? now.getMonth() + 1,
    referenceYear: inputs.startMonth?.year ?? now.getFullYear(),
  };
  if (escrowPennies != null) input.escrowPennies = escrowPennies;
  if (pmiPennies != null) input.pmiPennies = pmiPennies;
  if (inputs.originalHomeValuePennies != null) {
    input.originalHomeValuePennies = inputs.originalHomeValuePennies;
  }
  if (inputs.loanTermMonths != null)
    input.loanTermMonths = inputs.loanTermMonths;
  if (tool === "extra") input.extraPrincipalPennies = toolAmount;
  else input.lumpSumPennies = toolAmount;
  return { ok: true, input };
}
