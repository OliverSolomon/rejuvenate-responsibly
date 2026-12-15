import "server-only";

import { requirePayment } from "./settings";
import type { Assessment } from "./store-types";

/**
 * Starting an assessment is free; the report is what is paid for. Returns why a
 * report cannot be written yet, or null when it can: payment is switched off,
 * or this assessment has been paid for (or waived by an admin).
 */
export async function paymentHold(assessment: Assessment): Promise<string | null> {
  if (!(await requirePayment()).value) return null;
  const status = assessment.payment.status;
  if (status === "paid" || status === "waived") return null;
  return status === "pending"
    ? "Your payment has not been confirmed yet. Your report can be written as soon as it is."
    : "Choose a plan to get your report. Your answers and your stakeholders carry on in the meantime.";
}
