"use client";

import { useState } from "react";
import { Info, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type TableColumn } from "@/components/common/data-table";
import { FormField, ValidatedForm } from "@/components/common/validated-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ConfirmationDialog,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownContent,
  DropdownItem,
  DropdownRoot,
  DropdownTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { previewFormSchema } from "@/lib/validation/preview-form";

type Sample = { id: string; label: string; category: "Draft" | "Review" };
const samples: Sample[] = [
  { id: "sample-a", label: "Orientation checklist", category: "Draft" },
  { id: "sample-b", label: "Room setup", category: "Review" },
  { id: "sample-c", label: "Workshop outline", category: "Draft" },
];

const columns: TableColumn<Sample>[] = [
  {
    id: "label",
    header: "Label",
    sortValue: (row) => row.label,
    cell: (row) => row.label,
  },
  {
    id: "category",
    header: "Category",
    sortValue: (row) => row.category,
    cell: (row) => (
      <Badge variant={row.category === "Draft" ? "neutral" : "warning"}>
        {row.category}
      </Badge>
    ),
  },
];

export function Showcase() {
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  const [empty, setEmpty] = useState(false);
  const [failSubmission, setFailSubmission] = useState(false);
  return (
    <TabsRoot defaultValue="table">
      <TabsList aria-label="Component examples">
        <TabsTrigger value="table">Data table</TabsTrigger>
        <TabsTrigger value="form">Form controls</TabsTrigger>
        <TabsTrigger value="overlays">Dialogs and feedback</TabsTrigger>
      </TabsList>
      <TabsContent value="table" className="mt-4">
        <div
          className="mb-3 flex flex-wrap items-center gap-2"
          aria-label="Table fixture states"
          role="group"
        >
          <Button
            variant="outline"
            size="sm"
            aria-pressed={status === "ready" && !empty}
            onClick={() => {
              setStatus("ready");
              setEmpty(false);
            }}
          >
            Default table
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={status === "loading"}
            onClick={() => setStatus("loading")}
          >
            Loading table
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={status === "ready" && empty}
            onClick={() => {
              setStatus("ready");
              setEmpty(true);
            }}
          >
            Empty table
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={status === "error"}
            onClick={() => setStatus("error")}
          >
            Table error
          </Button>
        </div>
        <DataTable
          caption="preview entries"
          columns={columns}
          rows={empty ? [] : samples}
          rowKey={(row) => row.id}
          pageSize={2}
          status={status}
          onRetry={() => {
            setStatus("ready");
            setEmpty(false);
          }}
          searchText={(row) => row.label}
          filter={{
            label: "Category",
            options: [
              { label: "Draft", value: "Draft" },
              { label: "Review", value: "Review" },
            ],
            value: (row) => row.category,
          }}
          actions={(row) => (
            <DropdownRoot>
              <DropdownTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Actions for ${row.label}`}
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownTrigger>
              <DropdownContent align="end">
                <DropdownItem onSelect={() => toast.info(row.label)}>
                  Show sample label
                </DropdownItem>
              </DropdownContent>
            </DropdownRoot>
          )}
        />
      </TabsContent>
      <TabsContent value="form" className="mt-4">
        <Card className="max-w-xl">
          <CardHeader>
            <h2 className="text-lg font-semibold">Sample entry</h2>
            <p className="text-sm text-muted-foreground">
              Submissions are simulated in this tab.
            </p>
          </CardHeader>
          <CardContent>
            <label
              htmlFor="simulate-error"
              className="mb-5 flex items-center gap-2 text-sm"
            >
              <Checkbox
                id="simulate-error"
                checked={failSubmission}
                onCheckedChange={(value) => setFailSubmission(value === true)}
              />
              Simulate a submission error
            </label>
            <ValidatedForm
              schema={previewFormSchema}
              successMessage="Preview entry validated."
              onSubmit={async () => {
                await new Promise<void>((resolve) => setTimeout(resolve, 400));
                if (failSubmission) throw new Error("Simulated failure");
              }}
            >
              {({ errors, submitting }) => (
                <>
                  <FormField
                    id="preview-label"
                    label="Label"
                    required
                    error={errors.label}
                  >
                    <Input
                      id="preview-label"
                      name="label"
                      required
                      disabled={submitting}
                      aria-invalid={Boolean(errors.label)}
                      aria-describedby={
                        errors.label ? "preview-label-error" : undefined
                      }
                    />
                  </FormField>
                  <FormField
                    id="preview-category"
                    label="Category"
                    required
                    error={errors.category}
                  >
                    <Select
                      id="preview-category"
                      name="category"
                      defaultValue=""
                      required
                      disabled={submitting}
                      aria-invalid={Boolean(errors.category)}
                      aria-describedby={
                        errors.category ? "preview-category-error" : undefined
                      }
                    >
                      <option value="">Choose a category</option>
                      <option value="draft">Draft</option>
                      <option value="review">Review</option>
                    </Select>
                  </FormField>
                  <div className="grid gap-2">
                    <label
                      htmlFor="preview-confirmed"
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id="preview-confirmed"
                        name="confirmed"
                        data-form-field="confirmed"
                        required
                        disabled={submitting}
                        aria-invalid={Boolean(errors.confirmed)}
                        aria-describedby={
                          errors.confirmed
                            ? "preview-confirmed-error"
                            : undefined
                        }
                      />
                      Confirm this is a preview entry
                    </label>
                    {errors.confirmed && (
                      <p
                        id="preview-confirmed-error"
                        className="text-sm text-destructive"
                      >
                        {errors.confirmed}
                      </p>
                    )}
                  </div>
                  <Button type="submit" disabled={submitting} className="w-fit">
                    {submitting ? "Submitting…" : "Validate entry"}
                  </Button>
                </>
              )}
            </ValidatedForm>
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="overlays" className="mt-4">
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Dialogs and feedback</h2>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <DialogRoot>
              <DialogTrigger asChild>
                <Button variant="outline">Open dialog</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle className="text-xl font-semibold">
                  Preview dialog
                </DialogTitle>
                <DialogDescription className="mt-2 text-sm text-muted-foreground">
                  This dialog uses keyboard focus management.
                </DialogDescription>
              </DialogContent>
            </DialogRoot>
            <ConfirmationDialog
              title="Discard sample changes?"
              description="This action only affects the preview."
              confirmLabel="Discard sample"
              trigger={<Button variant="outline">Open confirmation</Button>}
              onConfirm={() => toast.success("Sample discarded")}
            />
            <Button
              variant="outline"
              onClick={() => toast.success("Preview notification")}
            >
              Show toast
            </Button>
            <Tooltip label="Examples use synthetic data">
              <Button
                variant="ghost"
                size="icon"
                aria-label="About preview data"
              >
                <Info aria-hidden="true" />
              </Button>
            </Tooltip>
            <Badge variant="success">Success</Badge>
            <Badge variant="warning">Warning</Badge>
            <Badge variant="error">Error</Badge>
          </CardContent>
        </Card>
      </TabsContent>
    </TabsRoot>
  );
}
