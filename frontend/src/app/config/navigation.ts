export const navigation = [
  { path: "/", title: "Home", group: "shared" },
  { path: "/purchase-orders", title: "Purchase Orders", group: "module" },
  { path: "/quotations", title: "Quotations", group: "module" },
  { path: "/shipments", title: "Shipments", group: "module" },
  { path: "/administration", title: "Administration", group: "shared" },
  { path: "/help", title: "Help", group: "shared" },
] as const;

export function accessMessage(path: string, permissions: string[]) {
  if (path === "/quotations" && !permissions.includes("quotations.manage"))
    return "Sales access required";
  if (path === "/shipments" && !permissions.includes("shipments.manage"))
    return "Logistics access required";
  return "";
}
