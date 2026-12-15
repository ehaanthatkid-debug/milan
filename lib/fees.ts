/** Milan's service fee, paid by the buyer on top of the price and kept by Milan. */
export const SERVICE_FEE_RATE = 0.06;

export function serviceFeeCents(subtotalCents: number) {
  return Math.round(subtotalCents * SERVICE_FEE_RATE);
}
