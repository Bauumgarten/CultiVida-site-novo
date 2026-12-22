import type { AppUserRole } from "@/lib/security/jwt";

export type DomainOrderStatus =
  | "PENDING_PAYMENT"
  | "PAYMENT_UNDER_REVIEW"
  | "PAID"
  | "PREPARING_SHIPMENT"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED";

export type TransitionActorKind = AppUserRole | "WEBHOOK_GATEWAY";

export class OrderStateViolationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "OrderStateViolationError";
    this.statusCode = statusCode;
  }
}

const VALID_GRAPH: Record<DomainOrderStatus, readonly DomainOrderStatus[]> = {
  PENDING_PAYMENT: ["PAYMENT_UNDER_REVIEW", "PAID", "CANCELLED"],
  PAYMENT_UNDER_REVIEW: ["PENDING_PAYMENT", "PAID", "CANCELLED"],
  PAID: ["PREPARING_SHIPMENT", "SHIPPED", "REFUNDED", "CANCELLED"],
  PREPARING_SHIPMENT: ["SHIPPED", "CANCELLED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

/**
 * Máquina de estados estrita de pedidos com enforcement de RBAC.
 * REGRA INEGOCIÁVEL: `CUSTOMER` e `B2B_RESELLER` jamais podem transicionar um pedido
 * para `PAID`, `PREPARING_SHIPMENT` ou `SHIPPED`.
 */
export function assertOrderStateTransition(params: {
  actor: TransitionActorKind;
  fromStatus: DomainOrderStatus;
  toStatus: DomainOrderStatus;
  isOrderOwner: boolean;
  viaProofSubmission?: boolean;
}): void {
  const { actor, fromStatus, toStatus, isOrderOwner, viaProofSubmission = false } = params;

  if (fromStatus === toStatus) {
    return;
  }

  const allowedTargets = VALID_GRAPH[fromStatus] ?? [];
  if (!allowedTargets.includes(toStatus)) {
    throw new OrderStateViolationError(
      `Transição de estado inválida na máquina de pedidos: ${fromStatus} -> ${toStatus}.`,
      400
    );
  }

  // Regras para Cliente B2C e Revendedor B2B
  if (actor === "CUSTOMER" || actor === "B2B_RESELLER") {
    if (!isOrderOwner) {
      throw new OrderStateViolationError(
        "Você não possui permissão sobre pedidos de outro titular.",
        403
      );
    }

    if (
      toStatus === "PAID" ||
      toStatus === "PREPARING_SHIPMENT" ||
      toStatus === "SHIPPED" ||
      toStatus === "REFUNDED"
    ) {
      throw new OrderStateViolationError(
        `Violação RBAC bloqueada: o papel ${actor} jamais pode alterar um pedido para ${toStatus}.`,
        403
      );
    }

    if (toStatus === "PAYMENT_UNDER_REVIEW") {
      if (!viaProofSubmission || fromStatus !== "PENDING_PAYMENT") {
        throw new OrderStateViolationError(
          "A transição para análise exige envio formal de comprovante em pedido pendente.",
          403
        );
      }
      return;
    }

    if (toStatus === "DELIVERED" && fromStatus === "SHIPPED") {
      return;
    }

    throw new OrderStateViolationError(
      `Operação de mudança de status (${toStatus}) não permitida para o cliente.`,
      403
    );
  }

  // Regras para Operador de Expedição / Financeiro
  if (actor === "OPERATOR") {
    if (toStatus === "REFUNDED") {
      throw new OrderStateViolationError(
        "Estornos financeiros exigem aprovação de um usuário ADMIN.",
        403
      );
    }
    return;
  }

  // ADMIN e WEBHOOK_GATEWAY (autenticado por HMAC-SHA256) seguem o grafo válido
  if (actor === "ADMIN" || actor === "WEBHOOK_GATEWAY") {
    if (
      actor === "WEBHOOK_GATEWAY" &&
      (toStatus === "PREPARING_SHIPMENT" || toStatus === "SHIPPED" || toStatus === "DELIVERED")
    ) {
      throw new OrderStateViolationError(
        "Webhooks de pagamento não podem alterar etapas físicas de expedição.",
        400
      );
    }
    return;
  }

  throw new OrderStateViolationError("Ator desconhecido na máquina de estados.", 403);
}

/**
 * Verifica se o cliente ainda pode confirmar ou solicitar ajuste de endereço antes do despacho.
 */
export function canModifyAddressBeforeShipment(status: DomainOrderStatus): boolean {
  return (
    status === "PENDING_PAYMENT" ||
    status === "PAYMENT_UNDER_REVIEW" ||
    status === "PAID" ||
    status === "PREPARING_SHIPMENT"
  );
}
