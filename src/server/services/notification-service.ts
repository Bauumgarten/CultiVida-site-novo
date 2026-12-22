import type { NotificationEventType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/server/infra/logger";
import { enqueueBackgroundJob } from "@/server/infra/redis";

export interface EmitNotificationParams {
  userId: string;
  userEmail?: string | null;
  userPhone?: string | null;
  orderId?: string | null;
  type: NotificationEventType;
  title: string;
  body: string;
  actionUrl?: string | null;
  idempotencyKey: string;
  metadata?: Prisma.InputJsonObject;
}

/**
 * Emite notificação In-App na tabela `Notification` de forma idempotente
 * e registra itens no `NotificationOutbox` + fila Redis para E-mail e WhatsApp Business API.
 */
export async function emitPlatformNotification(
  params: EmitNotificationParams,
  txClient?: Prisma.TransactionClient
): Promise<void> {
  const db = txClient ?? prisma;

  try {
    const existing = await db.notification.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      select: { id: true },
    });

    if (existing) {
      return;
    }

    const channels: Array<"IN_APP" | "EMAIL" | "WHATSAPP"> = ["IN_APP"];
    if (params.userEmail) channels.push("EMAIL");
    if (params.userPhone && process.env.WHATSAPP_CLOUD_API_TOKEN) {
      channels.push("WHATSAPP");
    }

    const created = await db.notification.create({
      data: {
        userId: params.userId,
        orderId: params.orderId ?? null,
        type: params.type,
        title: params.title,
        body: params.body,
        actionUrl: params.actionUrl ?? "/conta",
        idempotencyKey: params.idempotencyKey,
        channelsDispatched: channels,
        metadata: params.metadata,
        outboxItems: {
          create: [
            ...(params.userEmail
              ? [
                  {
                    channel: "EMAIL" as const,
                    recipientAddress: params.userEmail,
                    status: "QUEUED" as const,
                  },
                ]
              : []),
            ...(params.userPhone
              ? [
                  {
                    channel: "WHATSAPP" as const,
                    recipientAddress: params.userPhone,
                    status: "QUEUED" as const,
                  },
                ]
              : []),
          ],
        },
      },
    });

    // Enfileira processamento assíncrono no Redis Worker (não bloqueia a transação principal)
    void enqueueBackgroundJob("notifications:outbox", {
      notificationId: created.id,
      type: params.type,
      orderId: params.orderId ?? null,
    });
  } catch (err) {
    logger.warn(
      {
        notificationType: params.type,
        idempotencyKey: params.idempotencyKey,
        reason: err instanceof Error ? err.message : "unknown",
      },
      "Aviso ao emitir notificação idempotente"
    );
  }
}
