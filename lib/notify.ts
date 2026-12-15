import "server-only";
import type { Order } from "@/lib/payments";

/** Transactional emails after payments (filled in with part 5). */
export async function notifyPaid(order: Order) {
  void order;
}

export async function notifyRefunded(order: Order) {
  void order;
}
