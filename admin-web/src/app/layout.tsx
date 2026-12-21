import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/sonner";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { default: "Attendify Administration", template: "%s · Attendify" },
  description: "Attendify university administration workspace preview.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <ToastProvider />
      </body>
    </html>
  );
}
