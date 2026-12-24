import {
  date,
  money,
  statusName,
  type Status,
  type Order,
  type Line,
} from "./orders";
import type { ColumnDef } from "@tanstack/react-table";

function columns<T extends Order | Line>(
  spec: [keyof T & string, string, number?][],
): ColumnDef<T>[] {
  return spec.map(([key, header, size = 130]) => ({
    accessorKey: key,
    ...(key === "reference" ? { sortingFn: "alphanumeric" as const } : {}),
    header,
    size,
    minSize: 70,
    cell: ({ getValue, row }) => {
      if (
        key === "description" &&
        "cancelled" in row.original &&
        row.original.cancelled
      )
        return "Cancelled · " + String(getValue());
      const v = getValue();
      if (typeof v === "boolean") return v ? "Yes" : "No";
      if (key === "status") return statusName(v as Status);
      if (typeof v === "number")
        return (
          <span className="block text-right">
            {key === "total" || key === "price" ? money.format(v) : v}
          </span>
        );
      if (["date", "delivery", "created"].includes(key)) return date(String(v));
      return String(v);
    },
  }));
}
export const orderColumns = columns<Order>([
  ["id", "ID", 76],
  ["reference", "Our Reference", 134],
  ["supplier", "Supplier", 180],
  ["supplierRef", "Supplier Reference", 165],
  ["category", "Product Category", 206],
  ["description", "Short Description", 252],
  ["department", "Department", 150],
  ["creator", "Created By"],
  ["created", "Created Date"],
  ["delivery", "Expected Delivery", 165],
  ["total", "Total Price"],
  ["currency", "Currency", 104],
  ["commented", "Commented"],
  ["rechargeable", "Rechargeable", 144],
  ["previous", "Previously Ordered", 165],
  ["investment", "Investment"],
  ["recurring", "Recurring"],
  ["status", "Status", 150],
]);
export const lineColumns = columns<Line>([
  ["number", "Line Number", 120],
  ["internal", "Internal Number", 150],
  ["code", "Product Code"],
  ["description", "Description", 214],
  ["quantity", "Ordered Quantity", 160],
  ["received", "Received Quantity", 164],
  ["remaining", "Remaining Quantity", 176],
  ["unit", "Unit", 90],
  ["price", "Unit Price"],
  ["currency", "Currency"],
  ["total", "Total Price"],
  ["complete", "Received"],
  ["date", "Received Date", 144],
  ["receiver", "Received By"],
  ["comment", "Comment", 180],
  ["package", "Package Number", 165],
]);
