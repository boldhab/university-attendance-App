"use client";

import { useId, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "./page";
import { SearchInput } from "./search-input";
import { Pagination } from "./pagination";

export type TableColumn<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  sortValue?: (row: Row) => string | number;
};

type TableProps<Row> = {
  caption: string;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  searchText?: (row: Row) => string;
  filter?: {
    label: string;
    options: readonly { value: string; label: string }[];
    value: (row: Row) => string;
  };
  actions?: (row: Row) => ReactNode;
  pageSize?: number;
  status?: "ready" | "loading" | "error";
  onRetry?: () => void;
};

export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  searchText,
  filter,
  actions,
  pageSize = 10,
  status = "ready",
  onRetry,
}: TableProps<Row>) {
  const filterId = useId();
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState("");
  const [sort, setSort] = useState<{ id: string; descending: boolean }>();
  const [requestedPage, setPage] = useState(1);

  const query = search.trim().toLocaleLowerCase();
  const matching = rows.filter(
    (row) =>
      (!query || searchText?.(row).toLocaleLowerCase().includes(query)) &&
      (!selection || filter?.value(row) === selection),
  );
  const getSortValue = columns.find(
    (column) => column.id === sort?.id,
  )?.sortValue;
  if (getSortValue) {
    matching.sort((left, right) => {
      const a = getSortValue(left);
      const b = getSortValue(right);
      const result =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(a).localeCompare(String(b), undefined, {
              numeric: true,
              sensitivity: "base",
            });
      return sort?.descending ? -result : result;
    });
  }
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const pages = Math.max(1, Math.ceil(matching.length / size));
  const page = Math.min(requestedPage, pages);
  const visible = matching.slice((page - 1) * size, page * size);

  if (status === "loading")
    return <LoadingState label={`Loading ${caption}`} />;
  if (status === "error")
    return (
      <Card>
        <ErrorState
          title="Unable to load results"
          description="Try again to reload the table."
          action={
            onRetry && (
              <Button variant="outline" onClick={onRetry}>
                Try again
              </Button>
            )
          }
        />
      </Card>
    );

  return (
    <Card>
      {(searchText || filter) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          {searchText && (
            <SearchInput
              className="w-full sm:w-64"
              label={`Search ${caption}`}
              placeholder="Search records"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          )}
          {filter && (
            <div className="flex items-center gap-2">
              <label htmlFor={filterId} className="text-sm font-medium">
                {filter.label}
              </label>
              <Select
                id={filterId}
                value={selection}
                onChange={(event) => {
                  setSelection(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      )}
      {visible.length ? (
        <>
          <div
            className="overflow-x-auto"
            role="region"
            aria-label={caption}
            tabIndex={0}
          >
            <table className="w-full min-w-max text-left text-sm">
              <caption className="sr-only">{caption}</caption>
              <thead className="border-b border-border bg-muted/65 text-muted-foreground">
                <tr>
                  {columns.map((column) => {
                    const selected = sort?.id === column.id;
                    const Icon = selected
                      ? sort.descending
                        ? ArrowDown
                        : ArrowUp
                      : ArrowUpDown;
                    return (
                      <th
                        key={column.id}
                        scope="col"
                        className="px-4 py-3 font-semibold"
                        aria-sort={
                          selected
                            ? sort.descending
                              ? "descending"
                              : "ascending"
                            : undefined
                        }
                      >
                        {column.sortValue ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="-my-2 -ml-3"
                            onClick={() => {
                              setSort({
                                id: column.id,
                                descending: Boolean(
                                  selected && sort.descending === false,
                                ),
                              });
                              setPage(1);
                            }}
                          >
                            {column.header}
                            <Icon aria-hidden="true" />
                          </Button>
                        ) : (
                          column.header
                        )}
                      </th>
                    );
                  })}
                  {actions && (
                    <th scope="col" className="px-4 py-3">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className="border-b border-border last:border-none"
                  >
                    {columns.map((column) => (
                      <td key={column.id} className="px-4 py-3">
                        {column.cell(row)}
                      </td>
                    ))}
                    {actions && <td className="px-4 py-3">{actions(row)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
            <span className="text-sm text-muted-foreground">
              {matching.length} {matching.length === 1 ? "result" : "results"}
            </span>
            <Pagination page={page} pageCount={pages} onPageChange={setPage} />
          </div>
        </>
      ) : (
        <EmptyState
          title="No results"
          description={
            rows.length
              ? "Change the search or filters to see more results."
              : "There are no records to display."
          }
        />
      )}
    </Card>
  );
}
