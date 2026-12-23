import { type NextRequest } from "next/server";
import { handlePaymentWebhookRequest } from "@/server/services/payment-webhook-handler";

export async function POST(request: NextRequest) {
  return handlePaymentWebhookRequest(request);
}
