import { listCache } from "../../services/http";
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
  functionalUpdate,
} from "@tanstack/react-table";
import { useState } from "react";
import { fields, type Order, type Status } from "./orders";
import { useQuery } from "@tanstack/react-query";
import { orderColumns } from "./columns";
import { page } from "./api";
const empty: Order[] = [];
const names: Record<string, string> = {
  reference: "orderNumber",
  created: "createdAt",
  creator: "createdBy",
  after: "createdAfter",
  before: "createdBefore",
};
const defaultSort = [{ id: "reference", desc: false }];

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
  params: URLSearchParams,
  status: Status,
  userId: number,
  personalDrafts: boolean,
) {
  const [sorting, setSorting] = useState<SortingState>(defaultSort);
  const [paging, setPaging] = useState({ pageIndex: 0, pageSize: 10 });
  const [focusId, focus] = useState<number>();
  const { id, desc } = sorting[0] ?? { id: "reference", desc: false };
  // JSON details and derived flags cannot be sorted by Prisma.
  const local = [
    "supplierRef",
    "commented",
    "rechargeable",
    "beforeApproval",
    "investment",
    "recurring",
  ].includes(id);
  const query = new URLSearchParams({
    status,
    page: String(local ? 1 : paging.pageIndex + 1),
    pageSize: String(local ? 100 : paging.pageSize),
    sort: local ? "orderNumber" : id === "creator" ? id : (names[id] ?? id),
    direction: desc ? "desc" : "asc",
  });
  for (const [key] of fields) {
    const value = params.get(key)?.trim();
    if (value) query.set(names[key] ?? key, value);
  }
  if (personalDrafts || params.has("mine")) query.set("mine", "true");
  if (focusId && id === "reference") query.set("focusId", String(focusId));
  const key = query.toString();
  const listing = useQuery({
    ...listCache,
    refetchInterval: local ? false : listCache.refetchInterval,
    queryKey: ["orders", userId, "list", local, key],
    queryFn: async ({ signal }) => {
      const result = await page(key, signal);
      if (local) {
        const next = new URLSearchParams(key);
        for (let i = 2; i <= Math.ceil(result.total / 100); i++) {
          next.set("page", String(i));
          result.rows.push(...(await page(next.toString(), signal)).rows);
        }
      }
      return result;
    },
  });
  const data = listing.data?.rows ?? empty;
  const pagination =
    !local && listing.data
      ? { ...paging, pageIndex: listing.data.page - 1 }
      : paging;
  const [columnVisibility, onColumnVisibilityChange] = usePreference<
    Record<string, boolean>
  >("columns", {});
  const [columnSizing, onColumnSizingChange] = usePreference<
    Record<string, number>
  >("widths", {});
  const table = useReactTable({
    data,
    columns: orderColumns,
    initialState: { sorting: defaultSort },
    manualPagination: !local,
    manualSorting: !local,
    enableMultiSort: false,
    rowCount: listing.data?.total ?? 0,
    onPaginationChange: (update) => {
      focus(undefined);
      setPaging(functionalUpdate(update, pagination));
    },
    onSortingChange: (update) => {
      focus(undefined);
      setPaging({ ...paging, pageIndex: 0 });
      setSorting(update);
    },
    enableSortingRemoval: false,
    state: { pagination, sorting, columnVisibility, columnSizing },
    onColumnVisibilityChange,
    onColumnSizingChange,
    getRowId: (o) => o.reference,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    columnResizeMode: "onChange",
    autoResetPageIndex: false,
  });
  return { table, listing, focus };
}
