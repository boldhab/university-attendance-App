import { LoginPanel } from "@/features/auth/login-panel";

export const metadata = { title: "Reset your password" };

export default function RecoveryPage() {
  return <LoginPanel recovery />;
}
