"use client";

import type { ComponentProps } from "react";
import { AlertDialog, Dialog } from "radix-ui";
import { X } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

const overlay = "fixed inset-0 z-40 bg-slate-950/45";
const panel =
  "fixed z-50 border border-border bg-background text-foreground shadow-xl";
const centered =
  "top-1/2 left-1/2 w-[min(30rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl p-6";

export const DialogRoot = Dialog.Root;
export const DialogTrigger = Dialog.Trigger;
export const DialogTitle = Dialog.Title;
export const DialogDescription = Dialog.Description;
export const DialogClose = Dialog.Close;

export function DialogContent({
  className,
  children,
  placement = "center",
  ...props
}: ComponentProps<typeof Dialog.Content> & {
  placement?: "center" | "drawer";
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className={overlay} />
      <Dialog.Content
        className={cn(
          panel,
          placement === "center"
            ? centered
            : "inset-y-0 left-0 flex w-[min(19rem,calc(100%-2rem))] flex-col",
          className,
        )}
        {...props}
      >
        {children}
        <Dialog.Close asChild>
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-3 right-3"
            aria-label="Close dialog"
          >
            <X aria-hidden="true" />
          </Button>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function ConfirmationDialog({
  title,
  description,
  confirmLabel,
  trigger,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  trigger: React.ReactNode;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className={cn(panel, centered)}>
          <AlertDialog.Title className="text-xl font-semibold">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">
            {description}
          </AlertDialog.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="outline">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="destructive" onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
