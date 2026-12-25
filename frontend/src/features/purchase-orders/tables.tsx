import { Spinner } from "../../components/ui/Spinner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type Table,
  type RowData,
} from "@tanstack/react-table";

import { lineColumns } from "./columns";
import type { Order, Line } from "./orders";
export function Lines({
  data,
  canSelect,
  checked,
  onChange,
}: {
  data: Line[];
  canSelect: (line: Line) => boolean;
  checked: Record<string, boolean>;
  onChange: (rows: Record<string, boolean>) => void;
}) {
  const table = useReactTable({
    data,
    columns: lineColumns,
    initialState: { sorting: [{ id: "number", desc: false }] },
    enableSortingRemoval: false,
    sortDescFirst: false,
    getRowId: (line) => line.internal,
    enableRowSelection: (row) => canSelect(row.original),
    state: { rowSelection: checked },
    onRowSelectionChange: (update) =>
      onChange(typeof update === "function" ? update(checked) : update),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    columnResizeMode: "onChange",
  });
  return (
    <DataTable
      table={table}
      label="Order lines"
      selectionLabel={(line) =>
        "Select line " + line.number + " · " + line.description
      }
    />
  );
}
export function DataTable<T extends RowData>({
  loading,
  table,
  label,
  selectionLabel,
  selected,
  select,
  open,
}: {
  table: Table<T>;
  loading?: boolean;
  label: string;
  selectionLabel?: (line: T) => string;
  selected?: string;
  select?: (id: string) => void;
  open?: (id: string) => void;
}) {
  const rows = table.getRowModel().rows;
  const eligible = selectionLabel
    ? rows.filter((row) => row.getCanSelect())
    : [];
  const all =
    eligible.length > 0 && eligible.every((row) => row.getIsSelected());
  return (
    <div
      className="min-h-0 flex-1 overflow-auto scroll-pt-9"
      tabIndex={0}
      aria-label={label + " scroll area"}
    >
      <table
        aria-label={label}
        style={{ width: table.getTotalSize() + (selectionLabel ? 40 : 0) }}
      >
        <thead>
          <tr>
            {selectionLabel && (
              <th className="line-check">
                <input
                  type="checkbox"
                  aria-label="Select all eligible lines"
                  disabled={!eligible.length}
                  checked={all}
                  ref={(el) => {
                    if (el)
                      el.indeterminate =
                        !all && eligible.some((row) => row.getIsSelected());
                  }}
                  onChange={(e) =>
                    table.toggleAllRowsSelected(e.target.checked)
                  }
                />
              </th>
            )}
            {table.getFlatHeaders().map((h) => {
              const sort = h.column.getIsSorted();
              return (
                <th
                  key={h.id}
                  style={{ width: h.getSize() }}
                  aria-sort={
                    sort === "asc"
                      ? "ascending"
                      : sort === "desc"
                        ? "descending"
                        : "none"
                  }
                >
                  <button
                    title="Sort column. Use Alt + Left or Right to resize."
                    onKeyDown={(e) => {
                      if (
                        e.altKey &&
                        (e.key === "ArrowLeft" || e.key === "ArrowRight")
                      ) {
                        e.preventDefault();
                        table.setColumnSizing((old) => ({
                          ...old,
                          [h.id]: Math.max(
                            70,
                            h.getSize() + (e.key === "ArrowLeft" ? -12 : 12),
                          ),
                        }));
                      }
                    }}
                    onClick={h.column.getToggleSortingHandler()}
                  >
                    {String(h.column.columnDef.header)}
                    {sort === "asc" ? " ↑" : sort === "desc" ? " ↓" : ""}
                  </button>
                  <span
                    className="resize-handle"
                    onMouseDown={h.getResizeHandler()}
                    onTouchStart={h.getResizeHandler()}
                    onDoubleClick={() => h.column.resetSize()}
                  />
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={row.id}
              aria-selected={
                select
                  ? selected === row.id
                  : selectionLabel && row.getCanSelect()
                    ? row.getIsSelected()
                    : undefined
              }
              tabIndex={select && selected === row.id ? 0 : undefined}
              onClick={() => {
                if (selectionLabel && row.getCanSelect()) row.toggleSelected();
                else select?.(row.id);
              }}
              onDoubleClick={() => open?.(row.id)}
              onKeyDown={(e) => {
                if (!select) return;
                if (e.key === "Enter") open?.(row.id);
                const delta =
                  e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                const next = rows[i + delta];
                if (delta && next) {
                  e.preventDefault();
                  select(next.id);
                  e.currentTarget.parentElement?.children[
                    i + delta
                  ]?.scrollIntoView({ block: "nearest" });
                  (
                    e.currentTarget.parentElement?.children[
                      i + delta
                    ] as HTMLElement
                  )?.focus();
                }
              }}
            >
              {selectionLabel && (
                <td className="line-check">
                  <input
                    type="checkbox"
                    aria-label={selectionLabel(row.original)}
                    checked={row.getIsSelected()}
                    disabled={!row.getCanSelect()}
                    onClick={(e) => e.stopPropagation()}
                    onChange={row.getToggleSelectedHandler()}
                  />
                </td>
              )}
              {row.getVisibleCells().map((c) => (
                <td
                  key={c.id}
                  title={String(c.getValue())}
                  onDoubleClick={(e) => {
                    if (!open)
                      window.getSelection()?.selectAllChildren(e.currentTarget);
                  }}
                >
                  {c.column.id === "reference" ? (
                    <button
                      className="underline"
                      onClick={() => open?.(row.id)}
                    >
                      {row.id}
                    </button>
                  ) : (
                    flexRender(c.column.columnDef.cell, c.getContext())
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {loading ? (
        <Spinner placement="table" label="Loading purchase orders" />
      ) : (
        !rows.length && (
          <p className="p-3 text-secondary" role="status">
            {select ? "No matching purchase orders." : "No order lines."}
          </p>
        )
      )}
    </div>
  );
}
export function Pagination({ table }: { table: Table<Order> }) {
  const { pageSize, pageIndex } = table.getState().pagination;
  return (
    <div className="flex items-center gap-2 border-t border-line bg-toolbar px-2 text-support">
      <span className="mr-auto">{table.getRowCount()} orders</span>
      <select
        aria-label="Orders per page"
        value={pageSize}
        onChange={(e) => table.setPageSize(Number(e.target.value))}
      >
        {[5, 10, 20, 50].map((n) => (
          <option key={n} value={n}>
            {n} per page
          </option>
        ))}
      </select>
      <button
        aria-label="Previous page"
        disabled={!table.getCanPreviousPage()}
        onClick={() => table.previousPage()}
      >
        <ChevronLeft />
      </button>
      {pageIndex + 1} / {Math.max(1, table.getPageCount())}
      <button
        aria-label="Next page"
        disabled={!table.getCanNextPage()}
        onClick={() => table.nextPage()}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
