"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { KeyRound, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import {
  enrollMfa,
  unEnrollMfa,
  verifyMfaEnrollment,
} from "@/actions/seguridad";
import { toast } from "@/components/ui/use-toast";
import { ConfirmAction } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/shared/status-badge";
import type { MfaEnrollment, MfaFactor } from "@/types/contracts";

export function MfaManager({
  initialFactors,
}: {
  initialFactors: MfaFactor[];
}) {
  const router = useRouter();
  const [enrollment, setEnrollment] = React.useState<MfaEnrollment | null>(null);
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const hasVerified = initialFactors.some((f) => f.status === "verified");

  const startEnroll = async () => {
    setPending(true);
    setError(null);
    const res = await enrollMfa();
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      toast({
        title: "Error",
        description: res.error.message,
        variant: "destructive",
      });
      return;
    }
    setEnrollment(res.data);
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    setPending(true);
    setError(null);
    const res = await verifyMfaEnrollment({ factorId: enrollment.id, code });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      toast({
        title: "Código inválido",
        description: res.error.message,
        variant: "destructive",
      });
      return;
    }
    toast({ title: "MFA activado", description: "Tu cuenta está protegida con TOTP." });
    setEnrollment(null);
    setCode("");
    router.refresh();
  };

  const remove = async (factorId: string) => {
    setPending(true);
    setError(null);
    const res = await unEnrollMfa({ factorId });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      toast({
        title: "Error",
        description: res.error.message,
        variant: "destructive",
      });
      return;
    }
    toast({ title: "Factor MFA eliminado" });
    router.refresh();
  };

  return (
    <div className="space-y-4">
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {enrollment ? (
        <div className="space-y-4 rounded-lg border p-4">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div className="rounded-lg bg-white p-3">
              <QRCodeSVG value={enrollment.totpUri} size={160} />
            </div>
            <div className="space-y-2 text-sm">
              <p>
                Escanea el código QR con tu aplicación de autenticación
                (Google Authenticator, Authy, 1Password…).
              </p>
              <p className="text-muted-foreground">
                Clave secreta (solo se muestra una vez):
              </p>
              <code className="block break-all rounded-md bg-muted px-2 py-1 text-xs">
                {enrollment.secret}
              </code>
            </div>
          </div>
          <form onSubmit={verify} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mfa-code">Código de 6 dígitos</Label>
              <Input
                id="mfa-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                className="w-40 text-center text-lg tracking-[0.5em] tabular-nums"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                autoFocus
              />
            </div>
            <Button type="submit" disabled={pending || code.length !== 6}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Verificar y activar
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setEnrollment(null);
                setCode("");
              }}
            >
              Cancelar
            </Button>
          </form>
        </div>
      ) : (
        <div className="space-y-3">
          {hasVerified ? (
            <div className="flex items-center gap-2">
              <StatusBadge tone="success">MFA activo</StatusBadge>
              <span className="text-xs text-muted-foreground">
                Tu cuenta pide un código TOTP al iniciar sesión.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <StatusBadge tone="warning">MFA inactivo</StatusBadge>
              <span className="text-xs text-muted-foreground">
                Activa la verificación en dos pasos para proteger tu cuenta.
              </span>
            </div>
          )}

          {initialFactors.length > 0 ? (
            <ul className="space-y-2">
              {initialFactors.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2"
                >
                  <div className="flex items-center gap-2 text-sm">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <span>{f.friendlyName ?? "Aplicación de autenticación"}</span>
                    <StatusBadge
                      tone={f.status === "verified" ? "success" : "warning"}
                      dot={false}
                    >
                      {f.status === "verified" ? "Verificado" : "Pendiente"}
                    </StatusBadge>
                  </div>
                  <ConfirmAction
                    trigger={
                      <Button variant="ghost" size="sm" className="text-destructive">
                        <Trash2 className="h-4 w-4" />
                        Quitar
                      </Button>
                    }
                    title="Quitar factor MFA"
                    description="Perderás el segundo factor de autenticación para este método."
                    confirmLabel="Quitar"
                    destructive
                    onConfirm={async () => {
                      await remove(f.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : null}

          <Button onClick={startEnroll} disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Activar MFA (TOTP)
          </Button>
        </div>
      )}
    </div>
  );
}
