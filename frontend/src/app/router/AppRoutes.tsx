import { PurchaseOrdersWorkspace } from "../../features/purchase-orders/PurchaseOrdersWorkspace";
import { HomePage } from "../../features/home/HomePage";
import { Route, Routes, Link } from "react-router";
import { navigation } from "../config/navigation";
import { AppShell } from "../../components/layout/AppShell";
import { PlaceholderPage } from "../../components/ui/PlaceholderPage";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        {navigation.map(({ path, title }) => (
          <Route
            key={path}
            path={path}
            element={
              path === "/" ? (
                <HomePage />
              ) : path === "/purchase-orders" ? (
                <PurchaseOrdersWorkspace />
              ) : (
                <PlaceholderPage title={title} />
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
