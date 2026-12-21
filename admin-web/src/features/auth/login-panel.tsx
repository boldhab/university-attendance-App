"use client";

import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField, ValidatedForm } from "@/components/common/validated-form";
import { loginSchema, recoverSchema } from "@/lib/admin/validation";
import { submitAdmin } from "@/lib/admin/web-client";

export function LoginPanel({
  recovery = false,
  notice,
}: {
  recovery?: boolean;
  notice?: string;
}) {
  return (
    <main className="login-page">
      <Card className="login-card">
        <Brand />
        <span className="feature-icon mt-8">
          <LockKeyhole aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">
          {recovery ? "Reset your password" : "Administrator sign-in"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {recovery
            ? "Enter your account email to request a password reset link."
            : "Use your university administrator account."}
        </p>
        {notice && (
          <p role="status" className="mt-4 rounded-lg bg-muted p-3 text-sm">
            {notice}
          </p>
        )}
        <div className="mt-6">
          <ValidatedForm
            schema={recovery ? recoverSchema : loginSchema}
            successMessage={
              recovery
                ? "If an eligible account exists, a password reset link has been requested."
                : "Opening the dashboard…"
            }
            onSubmit={async (value) => {
              await submitAdmin(recovery ? "recover" : "login", value);
              if (!recovery) window.location.replace("/dashboard");
            }}
          >
            {({ errors, submitting }) => (
              <>
                <FormField
                  id="email"
                  label="Email address"
                  required
                  error={errors.email}
                >
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    disabled={submitting}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "email-error" : undefined}
                  />
                </FormField>
                {!recovery && (
                  <FormField
                    id="password"
                    label="Password"
                    required
                    error={errors.password}
                  >
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      disabled={submitting}
                      aria-invalid={!!errors.password}
                      aria-describedby={
                        errors.password ? "password-error" : undefined
                      }
                    />
                  </FormField>
                )}
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? recovery
                      ? "Requesting link…"
                      : "Signing in…"
                    : recovery
                      ? "Request reset link"
                      : "Sign in"}
                </Button>
              </>
            )}
          </ValidatedForm>
        </div>
        <Link
          className="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
          href={recovery ? "/login" : "/recover"}
        >
          {recovery ? "Return to sign-in" : "Forgot your password?"}
        </Link>
      </Card>
    </main>
  );
}
