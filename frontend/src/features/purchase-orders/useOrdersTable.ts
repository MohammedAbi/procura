import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useState } from "react";
import type { Order } from "./orders";
export function usePreference<T>(key: string, fallback: T) {
  const [value, set] = useState<T>(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("procura." + key) ?? "null") ?? fallback
      );
    } catch {
      return fallback;
    }
  });
  function update(next: T | ((old: T) => T)) {
    const result = next instanceof Function ? next(value) : next;
    set(result);
    try {
      localStorage.setItem("procura." + key, JSON.stringify(result));
    } catch {
      /* Storage may be disabled. */
    }
  }
  return [value, update] as const;
}
export function useOrdersTable(
  data: Order[],
  orderColumns: ColumnDef<Order>[],
) {
  const [columnVisibility, onColumnVisibilityChange] = usePreference<
    Record<string, boolean>
  >("columns", {});
  const [columnSizing, onColumnSizingChange] = usePreference<
    Record<string, number>
  >("widths", {});
  return useReactTable({
    data,
    columns: orderColumns,
    initialState: { sorting: [{ id: "reference", desc: false }] },
    enableSortingRemoval: false,
    state: { columnVisibility, columnSizing },
    onColumnVisibilityChange,
    onColumnSizingChange,
    getRowId: (o) => o.reference,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    columnResizeMode: "onChange",
    autoResetPageIndex: false,
  });
}
