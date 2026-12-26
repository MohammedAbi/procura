import { PasswordAction } from "../../components/PasswordAction";
import { Spinner } from "../../components/ui/Spinner";
import { accessMessage } from "../../app/config/navigation";
import { useSession } from "../../app/providers/session";
import {
  LockKeyhole,
  ArrowRight,
  UserRound,
  BookOpen,
  FileText,
  FlaskConical,
  Info,
  LogOut,
  Package,
  ShoppingCart,
} from "lucide-react";
import { Link } from "react-router";
import { useSettings } from "../../app/config/company";
import { version } from "../../../package.json";

const modules = [
  {
    path: "/purchase-orders",
    title: "Purchase Orders",
    icon: ShoppingCart,
    description: "Create and manage internal purchase orders.",
  },
  {
    path: "/quotations",
    title: "Quotations",
    icon: FileText,
    description: "Create and manage customer quotations.",
  },
  {
    path: "/shipments",
    title: "Shipments",
    icon: Package,
    description: "Register and manage outgoing shipments.",
  },
];

const action =
  "flex h-button items-center gap-2 rounded-panel px-3 enabled:hover:bg-navigation disabled:text-secondary disabled:cursor-not-allowed disabled:opacity-70";
const panel =
  "m-auto w-80 max-w-[90vw] rounded-panel border border-strong bg-surface p-4 text-ink";

export function HomePage() {
  const query = useSettings("company");
  const company = query.data?.value;
  const { user, signOut, busy } = useSession();
  return (
    <div className="flex flex-1 flex-col gap-4">
      <section className="my-auto rounded-panel border border-strong bg-surface">
        <title>Home · Procura</title>
        <h1 className="sr-only">Home</h1>
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
          <div className="flex min-w-0 items-center gap-3">
            {company ? (
              <>
                {company.logo ? (
                  <img
                    src={company.logo}
                    alt=""
                    className="max-h-16 max-w-28 object-contain"
                  />
                ) : (
                  <FlaskConical size={36} className="shrink-0" aria-hidden />
                )}
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-title font-semibold">{company.name}</p>
                  <p className="text-label text-secondary">
                    {company.address}
                    <br />
                    {company.postalCode} {company.city}, {company.country}
                  </p>
                </div>
              </>
            ) : (
              <span role="status">
                {query.error?.message ?? <Spinner label="Loading company" />}
              </span>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-label">
            <UserRound
              size={18}
              aria-hidden
              className="shrink-0 text-secondary"
            />
            <div className="wrap-anywhere">
              <p className="font-semibold">{user.displayName}</p>
              <p className="text-secondary">{user.department.name}</p>
            </div>
          </div>
        </div>
        <nav
          aria-label="Modules"
          className="grid auto-rows-fr gap-3 p-4 sm:p-6 md:grid-cols-3"
        >
          {modules.map(({ path, title, description, icon: Icon }) => {
            const reason = accessMessage(path, user.permissions);
            const content = (
              <>
                <span className="flex items-center justify-between pb-1 text-secondary">
                  <Icon size={26} strokeWidth={1.75} aria-hidden />
                  {reason ? (
                    <LockKeyhole size={16} aria-hidden />
                  ) : (
                    <ArrowRight size={18} aria-hidden />
                  )}
                </span>
                <span className="text-title font-semibold">{title}</span>
                <span className="text-label text-secondary">
                  {reason || description}
                </span>
              </>
            );
            const style =
              "flex flex-col justify-center gap-2 rounded-panel border border-strong bg-toolbar p-4 md:min-h-40 lg:p-6";
            return reason ? (
              <span
                key={path}
                role="link"
                aria-disabled="true"
                className={style + " cursor-not-allowed text-secondary"}
              >
                {content}
              </span>
            ) : (
              <Link
                key={path}
                to={path}
                className={style + " hover:border-focus hover:bg-navigation"}
              >
                {content}
              </Link>
            );
          })}
        </nav>
      </section>
      <footer className="flex flex-wrap items-center gap-1 rounded-panel border border-strong bg-toolbar px-2 py-2 text-label sm:px-3">
        <button type="button" className={action} popoverTarget="about">
          <Info size={16} aria-hidden />
          About
        </button>
        <aside popover="auto" id="about" className={panel}>
          <h2 className="mb-2 font-semibold">Procura {version}</h2>
          Internal purchasing, customer quotations and shipment management for{" "}
          {company?.name ?? "your company"}.
        </aside>
        <Link className={action + " hover:bg-navigation"} to="/help">
          <BookOpen size={16} aria-hidden /> User Manual
        </Link>
        <PasswordAction mode="change" className={action} />
        <button
          type="button"
          className={action + " sm:ms-auto"}
          disabled={busy}
          onClick={signOut}
          title={user.displayName}
        >
          <LogOut size={16} aria-hidden />
          Sign Out · {user.username}
        </button>
      </footer>
    </div>
  );
}
