import type { ErrorCode } from "@/types/contracts";

/**
 * Jerarquía de errores de la capa de servidor.
 * Se mapean a un envelope `ActionResult` (no se lanzan al cliente).
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly cause?: unknown;

  constructor(code: ErrorCode, message: string, status: number, cause?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.cause = cause;
  }
}

export class AuthError extends AppError {
  constructor(message = "No hay sesión activa o expiró") {
    super("UNAUTHENTICATED", message, 401);
    this.name = "AuthError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Requiere rol de administrador") {
    super("FORBIDDEN", message, 403);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Recurso no encontrado") {
    super("NOT_FOUND", message, 404);
    this.name = "NotFoundError";
  }
}

export class ValidationError extends AppError {
  constructor(message = "Entrada inválida") {
    super("VALIDATION", message, 400);
    this.name = "ValidationError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflicto con el estado actual") {
    super("CONFLICT", message, 409);
    this.name = "ConflictError";
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Demasiadas peticiones. Inténtalo más tarde.") {
    super("RATE_LIMITED", message, 429);
    this.name = "RateLimitError";
  }
}

export class ExternalServiceError extends AppError {
  constructor(message = "Servicio externo no disponible") {
    super("EXTERNAL", message, 502);
    this.name = "ExternalServiceError";
  }
}
