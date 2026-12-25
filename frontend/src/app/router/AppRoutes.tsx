import { Spinner } from "../../components/ui/Spinner";
import { lazy, Suspense } from "react";
import { HomePage } from "../../features/home/HomePage";
import { Route, Routes, Link, Navigate, useSearchParams } from "react-router";
import { navigation } from "../config/navigation";
import { AppShell } from "../../components/layout/AppShell";
import { UserManual } from "../../features/help/UserManual";

const Shipments = lazy(() => import("../../features/shipments/Shipments"));
const Quotations = lazy(() => import("../../features/quotations/Quotations"));
const Administration = lazy(
  () => import("../../features/administration/Administration"),
);
function LegacyRegisters() {
  const [params] = useSearchParams();
  const view = params.get("view") ?? "suppliers";
  const target = new URLSearchParams();
  if (view === "exchange-rates") {
    target.set("view", "financial");
    if (params.has("month")) target.set("month", params.get("month")!);
  } else if (
    ["departments", "cost-centres", "suppliers", "customers"].includes(view)
  )
    target.set("view", view);
  return (
    <Navigate
      replace
      to={{ pathname: "/administration", search: target.toString() }}
    />
  );
}
const PurchaseOrdersWorkspace = lazy(async () => ({
  default: (
    await import("../../features/purchase-orders/PurchaseOrdersWorkspace")
  ).PurchaseOrdersWorkspace,
}));
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/registers" element={<LegacyRegisters />} />
        {navigation.map(({ path }) => (
          <Route
            key={path}
            path={path}
            element={
              path === "/" ? (
                <HomePage />
              ) : path === "/administration" ? (
                <Suspense
                  fallback={
                    <Spinner
                      placement="center"
                      label="Loading administration"
                    />
                  }
                >
                  <Administration />
                </Suspense>
              ) : path === "/shipments" ? (
                <Suspense
                  fallback={
                    <Spinner placement="center" label="Loading shipments" />
                  }
                >
                  <Shipments />
                </Suspense>
              ) : path === "/quotations" ? (
                <Suspense
                  fallback={
                    <Spinner placement="center" label="Loading quotations" />
                  }
                >
                  <Quotations />
                </Suspense>
              ) : path === "/purchase-orders" ? (
                <Suspense
                  fallback={
                    <Spinner
                      placement="center"
                      label="Loading purchase orders"
                    />
                  }
                >
                  <PurchaseOrdersWorkspace />
                </Suspense>
              ) : (
                <UserManual />
              )
            }
          />
        ))}
        <Route
          path="*"
          element={
            <>
              <title>Page not found · Procura</title>
              <h1>Page not found</h1>
              <Link className="underline" to="/">
                Return home
              </Link>
            </>
          }
        />
      </Route>
    </Routes>
  );
}
