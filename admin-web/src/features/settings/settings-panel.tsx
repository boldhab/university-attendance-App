"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/common/page";
import { FormField, ValidatedForm } from "@/components/common/validated-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  passwordSchema,
  profileSchema,
  settingsSchema,
  type InstitutionSettings,
} from "@/lib/admin/validation";
import { submitAdmin } from "@/lib/admin/web-client";

export function SettingsPanel({
  name,
  email,
  institution,
}: {
  name: string;
  email: string;
  institution: InstitutionSettings | null;
}) {
  const router = useRouter();
  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your administrator profile and institution preferences."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-5">
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold">Administrator profile</h2>
            </CardHeader>
            <CardContent className="grid gap-4">
              <dl className="grid gap-3 text-sm">
                <div>
                  <dt className="font-semibold">Email address</dt>
                  <dd className="break-all text-muted-foreground">
                    {email || "Unavailable"}
                  </dd>
                </div>
                <div className="flex items-center gap-2">
                  <dt className="font-semibold">Role</dt>
                  <dd>
                    <Badge>Administrator</Badge>
                  </dd>
                </div>
                <div className="flex items-center gap-2">
                  <dt className="font-semibold">Account status</dt>
                  <dd>
                    <Badge variant="success">Active</Badge>
                  </dd>
                </div>
              </dl>
              <ValidatedForm
                schema={profileSchema}
                successMessage="Profile saved."
                onSubmit={async (value) => {
                  await submitAdmin("profile", value);
                  router.refresh();
                }}
              >
                {({ errors, submitting }) => (
                  <>
                    <FormField
                      id="profile-name"
                      label="Display name"
                      error={errors.name}
                      required
                    >
                      <Input
                        id="profile-name"
                        name="name"
                        defaultValue={name}
                        autoComplete="name"
                        required
                        disabled={submitting}
                        aria-invalid={!!errors.name}
                        aria-describedby={
                          errors.name ? "profile-name-error" : undefined
                        }
                      />
                    </FormField>
                    <Button
                      type="submit"
                      disabled={submitting}
                      className="w-fit"
                    >
                      {submitting ? "Saving…" : "Save profile"}
                    </Button>
                  </>
                )}
              </ValidatedForm>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold">Change password</h2>
              <p className="text-sm text-muted-foreground">
                Your current password is required. After the change, sign in
                again on your other devices.
              </p>
            </CardHeader>
            <CardContent>
              <ValidatedForm
                schema={passwordSchema}
                successMessage="Password updated."
                onSubmit={async (value) => {
                  await submitAdmin("password", value);
                  window.location.replace("/login?reason=password-changed");
                }}
              >
                {({ errors, submitting }) => (
                  <>
                    <FormField
                      id="currentPassword"
                      label="Current password"
                      error={errors.currentPassword}
                      required
                    >
                      <Input
                        id="currentPassword"
                        name="currentPassword"
                        type="password"
                        autoComplete="current-password"
                        required
                        disabled={submitting}
                        aria-invalid={!!errors.currentPassword}
                        aria-describedby={
                          errors.currentPassword
                            ? "currentPassword-error"
                            : undefined
                        }
                      />
                    </FormField>
                    <FormField
                      id="newPassword"
                      label="New password"
                      error={errors.newPassword}
                      required
                    >
                      <Input
                        id="newPassword"
                        name="newPassword"
                        type="password"
                        autoComplete="new-password"
                        required
                        disabled={submitting}
                        aria-invalid={!!errors.newPassword}
                        aria-describedby={
                          errors.newPassword
                            ? "newPassword-error"
                            : "newPassword-hint"
                        }
                      />
                    </FormField>
                    <p
                      id="newPassword-hint"
                      className="text-sm text-muted-foreground"
                    >
                      Use at least 12 characters.
                    </p>
                    <Button
                      type="submit"
                      disabled={submitting}
                      className="w-fit"
                    >
                      {submitting ? "Updating…" : "Update password"}
                    </Button>
                  </>
                )}
              </ValidatedForm>
            </CardContent>
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader>
            <h2 className="text-lg font-semibold">Institution</h2>
            <p className="text-sm text-muted-foreground">
              These settings describe your institution. The time zone does not
              change session deadlines or reporting periods.
            </p>
          </CardHeader>
          <CardContent>
            <ValidatedForm
              schema={settingsSchema}
              successMessage="Institution settings saved."
              onSubmit={async (value) => {
                await submitAdmin("settings", value);
                router.refresh();
              }}
            >
              {({ errors, submitting }) => (
                <>
                  <FormField
                    id="institution-name"
                    label="Institution name"
                    error={errors.name}
                    required
                  >
                    <Input
                      id="institution-name"
                      name="name"
                      defaultValue={institution?.name}
                      required
                      disabled={submitting}
                      aria-invalid={!!errors.name}
                      aria-describedby={
                        errors.name ? "institution-name-error" : undefined
                      }
                    />
                  </FormField>
                  <FormField
                    id="contactEmail"
                    label="Contact email"
                    error={errors.contactEmail}
                    required
                  >
                    <Input
                      id="contactEmail"
                      name="contactEmail"
                      type="email"
                      defaultValue={institution?.contactEmail}
                      required
                      disabled={submitting}
                      aria-invalid={!!errors.contactEmail}
                      aria-describedby={
                        errors.contactEmail ? "contactEmail-error" : undefined
                      }
                    />
                  </FormField>
                  <FormField
                    id="timezone"
                    label="Time zone"
                    error={errors.timezone}
                    required
                  >
                    <Input
                      id="timezone"
                      name="timezone"
                      placeholder="Africa/Addis_Ababa"
                      defaultValue={institution?.timezone}
                      required
                      disabled={submitting}
                      aria-invalid={!!errors.timezone}
                      aria-describedby={
                        errors.timezone ? "timezone-error" : undefined
                      }
                    />
                  </FormField>
                  <Button type="submit" disabled={submitting} className="w-fit">
                    {submitting ? "Saving…" : "Save institution settings"}
                  </Button>
                </>
              )}
            </ValidatedForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
