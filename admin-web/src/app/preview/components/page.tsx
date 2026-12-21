import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page";
import { Showcase } from "./showcase";

export const metadata = { title: "Component library" };

export default function ComponentLibrary() {
  return (
    <AppShell>
      <PageHeader
        title="Component library"
        description="Interactive examples using synthetic data."
      />
      <Showcase />
    </AppShell>
  );
}
