import { Link, Navigate, useSearchParams } from "react-router";
import { useSession } from "../../app/providers/session";
import { SettingsPage } from "./Settings";

import RateRegister from "../registers/RateRegister";
import Customers from "../registers/CustomerRegister";
import Suppliers from "../registers/SupplierRegister";
import { DepartmentRegister } from "../registers/DepartmentRegister";
import { Records } from "./Records";
import "../registers/registers.css";

const tabs = [
  ["company", "Company"],
  ["departments", "Departments"],
  ["suppliers", "Suppliers"],
  ["customers", "Customers", "customers.manage"],
  ["financial", "Financial Settings"],
  ["users", "Users & Permissions", "users.read"],
  ["documents", "Documents"],
  ["audit", "Audit Log", "audit.read"],
] as const;

export default function Administration() {
  const [params] = useSearchParams();
  const { user } = useSession();
  const visible = tabs.filter(
    ([, , permission]) => !permission || user.permissions.includes(permission),
  );
  const view = params.get("view") ?? "company";
  const centres = view === "cost-centres";
  const active = centres ? "departments" : view;
  if (!visible.some(([key]) => key === active))
    return <Navigate replace to="/administration" />;
  return (
    <>
      <nav
        aria-label="Administration"
        className="flex flex-wrap bg-toolbar border border-b-0 border-strong"
      >
        {visible.map(([key, label]) => (
          <Link
            key={key}
            to={key === "company" ? "/administration" : "?view=" + key}
            aria-current={key === active ? "page" : undefined}
            className={
              "px-3 py-2 border-b-2 " +
              (key === active
                ? "font-semibold border-focus bg-surface"
                : "border-transparent hover:bg-hover")
            }
          >
            {label}
          </Link>
        ))}
      </nav>
      {active === "departments" ? (
        <DepartmentRegister
          key={view + params.get("department")}
          centres={centres}
        />
      ) : active === "financial" ? (
        <RateRegister />
      ) : active === "suppliers" ? (
        <Suppliers />
      ) : active === "customers" ? (
        <Customers />
      ) : active === "users" || active === "audit" ? (
        <Records key={active} audit={active === "audit"} />
      ) : (
        <SettingsPage
          section={active === "documents" ? "documents" : "company"}
        />
      )}
    </>
  );
}
