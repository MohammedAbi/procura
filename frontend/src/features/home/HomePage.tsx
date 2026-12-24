import {
  BookOpen,
  FileText,
  Info,
  List,
  LogOut,
  Package,
  ShoppingCart,
} from "lucide-react";
import { Link } from "react-router";
import { company } from "../../app/config/company";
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
  return (
    <div className="flex flex-1 flex-col gap-6">
      <title>Home · Procura</title>
      <h1 className="sr-only">Home</h1>
      <div className="flex items-start gap-3 sm:p-2">
        <company.logo size={36} className="shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">{company.name}</p>
          <p className="text-label text-secondary">
            {company.address}
            <br />
            {company.postalCode} {company.city}, {company.country}
          </p>
        </div>
      </div>
      <nav
        aria-label="Modules"
        className="m-auto grid w-full max-w-5xl auto-rows-fr gap-4 md:grid-cols-3"
      >
        {modules.map(({ path, title, description, icon: Icon }) => (
          <Link
            key={path}
            to={path}
            className="flex flex-col items-center justify-center gap-2 rounded-panel border border-strong bg-toolbar p-4 text-center hover:border-focus hover:bg-navigation md:p-6"
          >
            <Icon size={28} strokeWidth={1.75} aria-hidden />
            <span className="font-semibold">{title}</span>
            <span className="text-label text-secondary">{description}</span>
          </Link>
        ))}
      </nav>
      <footer className="flex flex-wrap items-center gap-1 border-t border-line pt-2 text-label">
        <button type="button" className={action} popoverTarget="about">
          <Info size={16} aria-hidden />
          About
        </button>
        <aside popover="auto" id="about" className={panel}>
          <h2 className="mb-2 font-semibold">Procura {version}</h2>
          Internal purchasing, customer quotations and shipment management for{" "}
          {company.name}.
        </aside>
        <button
          type="button"
          className={action}
          disabled
          title="The product register is not available yet."
        >
          <List size={16} aria-hidden />
          Product List
        </button>
        <button type="button" className={action} popoverTarget="manual">
          <BookOpen size={16} aria-hidden />
          User Manual
        </button>
        <aside popover="auto" id="manual" className={panel}>
          <h2 className="mb-2 font-semibold">User Manual</h2>
          Choose a module to open its section. Select Home to return to the
          launcher. Use Tab to move between controls and Enter to activate one.
          Press Escape to close this guide.
        </aside>
        <button
          type="button"
          className={action + " sm:ms-auto"}
          disabled
          title="No signed-in session."
        >
          <LogOut size={16} aria-hidden />
          Sign Out
        </button>
      </footer>
    </div>
  );
}
