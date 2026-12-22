import { Prisma } from "@prisma/client";
import { CheckoutBusinessError } from "@/lib/checkout/pricing";

export interface StockLineRequest {
  variantId: string;
  productName: string;
  variantLabel: string;
  quantity: number;
}

/**
 * Reserva e baixa atômica de estoque dentro de uma transação PostgreSQL usando
 * lock pessimista de linha `SELECT ... FOR UPDATE` ordenado por ID (zero deadlocks, zero overselling).
 */
export async function reserveStockWithRowLock(params: {
  tx: Prisma.TransactionClient;
  lines: StockLineRequest[];
  orderId?: string | null;
  requestId?: string | null;
}): Promise<void> {
  const { tx, lines, orderId, requestId } = params;
  if (lines.length === 0) return;

  // Ordenação determinística por variantId previne deadlocks em compras concorrentes
  const sortedLines = [...lines].sort((a, b) => a.variantId.localeCompare(b.variantId));
  const sortedIds = sortedLines.map((l) => l.variantId);

  const lockedRows = await tx.$queryRaw<
    Array<{ id: string; stockQuantity: number; version: number }>
  >(
    Prisma.sql`
      SELECT id, "stockQuantity", version
      FROM "product_variants"
      WHERE id IN (${Prisma.join(sortedIds)})
      ORDER BY id ASC
      FOR UPDATE
    `
  );

  const rowMap = new Map(lockedRows.map((r) => [r.id, r]));

  for (const line of sortedLines) {
    const locked = rowMap.get(line.variantId);
    if (!locked) {
      throw new CheckoutBusinessError(
        "VARIANT_NOT_FOUND",
        `Produto indisponível no estoque: ${line.productName}.`
      );
    }

    if (locked.stockQuantity < line.quantity) {
      throw new CheckoutBusinessError(
        "OUT_OF_STOCK",
        `Saldo insuficiente para "${line.productName} (${line.variantLabel})". Disponível: ${locked.stockQuantity}.`
      );
    }

    const nextStock = locked.stockQuantity - line.quantity;

    const updated = await tx.productVariant.updateMany({
      where: {
        id: line.variantId,
        version: locked.version,
        stockQuantity: { gte: line.quantity },
      },
      data: {
        stockQuantity: nextStock,
        version: { increment: 1 },
      },
    });

    if (updated.count !== 1) {
      throw new CheckoutBusinessError(
        "CONCURRENT_STOCK_CONFLICT",
        `Conflito concorrente de estoque ao reservar "${line.productName}". Tente novamente.`
      );
    }

    await tx.stockMovement.create({
      data: {
        variantId: line.variantId,
        orderId: orderId ?? null,
        type: "ORDER_RESERVE",
        deltaQuantity: -line.quantity,
        previousStock: locked.stockQuantity,
        newStock: nextStock,
        reason: `Reserva atômica checkout`,
        requestId: requestId ?? null,
      },
    });
  }
}

/**
 * Estorno atômico e idempotente de estoque quando um pedido é cancelado, rejeitado ou estornado.
 */
export async function releaseOrderStockIdempotent(params: {
  tx: Prisma.TransactionClient;
  orderId: string;
  reason: string;
  requestId?: string | null;
}): Promise<boolean> {
  const { tx, orderId, reason, requestId } = params;

  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!order || order.stockRestored) {
    return false;
  }

  const sortedItems = [...order.items].sort((a, b) =>
    a.variantId.localeCompare(b.variantId)
  );

  for (const item of sortedItems) {
    const locked = await tx.$queryRaw<Array<{ id: string; stockQuantity: number }>>(
      Prisma.sql`
        SELECT id, "stockQuantity"
        FROM "product_variants"
        WHERE id = ${item.variantId}
        FOR UPDATE
      `
    );

    const currentStock = locked[0]?.stockQuantity ?? 0;
    const nextStock = currentStock + item.quantity;

    await tx.productVariant.update({
      where: { id: item.variantId },
      data: {
        stockQuantity: nextStock,
        version: { increment: 1 },
      },
    });

    await tx.stockMovement.create({
      data: {
        variantId: item.variantId,
        orderId: order.id,
        type: "ORDER_RELEASE",
        deltaQuantity: item.quantity,
        previousStock: currentStock,
        newStock: nextStock,
        reason: reason.slice(0, 200),
        requestId: requestId ?? null,
      },
    });
  }

  await tx.order.update({
    where: { id: order.id },
    data: { stockRestored: true },
  });

  return true;
}
