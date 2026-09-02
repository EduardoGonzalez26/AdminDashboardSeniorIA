"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { loginWithPassword, verifyMfaOtp } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

function safeNext(next?: string): string {
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return "/resumen";
}

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const destination = safeNext(next);

  const [step, setStep] = React.useState<"password" | "mfa">("password");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [factorId, setFactorId] = React.useState("");
  const [code, setCode] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await loginWithPassword({ email, password });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      if (res.data.status === "mfa_required") {
        setFactorId(res.data.factorId);
        setStep("mfa");
        return;
      }
      router.replace(destination);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function handleMfa(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await verifyMfaOtp({ factorId, code });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      router.replace(destination);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Senior-IA</h1>
            <p className="text-sm text-muted-foreground">
              Panel de administración
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {step === "password" ? "Iniciar sesión" : "Verificación en dos pasos"}
            </CardTitle>
            <CardDescription>
              {step === "password"
                ? "Acceso restringido a administradores autorizados."
                : "Introduce el código de tu aplicación de autenticación."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            {step === "password" ? (
              <form onSubmit={handlePassword} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Correo electrónico</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="admin@senioria.mx"
                      className="pl-9"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Contraseña</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      placeholder="••••••••••••"
                      className="pl-9"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={pending}>
                  {pending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Continuar
                </Button>
              </form>
            ) : (
              <form onSubmit={handleMfa} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="code">Código de 6 dígitos</Label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      placeholder="000000"
                      className="pl-9 text-center text-lg tracking-[0.5em] tabular-nums"
                      value={code}
                      onChange={(e) =>
                        setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      autoFocus
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={pending || code.length !== 6}
                >
                  {pending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  Verificar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  disabled={pending}
                  onClick={() => {
                    setStep("password");
                    setCode("");
                    setError(null);
                  }}
                >
                  Volver
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Senior-IA · Asistente de acompañamiento para adultos mayores en México
        </p>
      </div>
    </div>
  );
}
