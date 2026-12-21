"use client";

import type { ComponentProps } from "react";
import { Tabs } from "radix-ui";
import { cn } from "@/lib/utils";

export const TabsRoot = Tabs.Root;
export const TabsContent = Tabs.Content;

export function TabsList({
  className,
  ...props
}: ComponentProps<typeof Tabs.List>) {
  return (
    <Tabs.List
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentProps<typeof Tabs.Trigger>) {
  return (
    <Tabs.Trigger
      className={cn(
        "min-h-9 rounded-md px-3 text-sm font-semibold text-muted-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm",
        className,
      )}
      {...props}
    />
  );
}
