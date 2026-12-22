import { type NextRequest } from "next/server";
import { handlePaymentWebhookRequest } from "../mercadopago/route";

export async function POST(request: NextRequest) {
  return handlePaymentWebhookRequest(request);
}
