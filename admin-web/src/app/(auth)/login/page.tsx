import { LoginPanel } from "@/features/auth/login-panel";

export const metadata = { title: "Administrator sign-in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const notice =
    reason === "expired"
      ? "Your session has ended. Sign in again to continue."
      : reason === "denied"
        ? "An active administrator account is required."
        : reason === "password-changed"
          ? "Password updated. Sign in with your new password."
          : undefined;
  return <LoginPanel notice={notice} />;
}
