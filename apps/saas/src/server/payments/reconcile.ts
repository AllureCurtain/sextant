import { getStore } from "../data";
import type { NormalizedPaymentEvent } from "./types";
export const reconcilePaymentEvent = (event: NormalizedPaymentEvent, requestId: string) =>
  getStore().billing.applyEvent(event, requestId);
