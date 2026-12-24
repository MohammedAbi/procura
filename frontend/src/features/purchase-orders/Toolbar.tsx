import { roles, type Actor } from "./workflow";
import {
  X,
  Plus,
  Copy,
  RefreshCw,
  Send,
  Check,
  Ban,
  RotateCcw,
  PanelRightOpen,
  PanelRightClose,
  Printer,
  Mail,
} from "lucide-react";
import { receiving } from "./orders";
const menus = {
  Order: ["New Order", "Open Order", "Copy to New", "Save", "Close"],
  Actions: [
    "Submit for Approval",
    "Approve",
    "Return for Correction",
    "Cancel Order",
    "Reactivate",
    ...receiving,
  ],
  Print: [
    "Print Purchase Order",
    "Preview PDF",
    "Print Shipping Label",
    "Print Packing List",
  ],
  Options: [
    "Show Details",
    "Hide Details",
    "Select Columns",
    "Reset Table Layout",
    "Preferences",
  ],
  Help: ["User Manual", "Keyboard Shortcuts", "About"],
};
const tools = {
  Close: X,
  "New Order": Plus,
  "Copy to New": Copy,
  Refresh: RefreshCw,
  "Submit for Approval": Send,
  Approve: Check,
  Cancel: Ban,
  Reactivate: RotateCcw,
  "Show Details": PanelRightOpen,
  "Hide Details": PanelRightClose,
  Print: Printer,
  "Send Email": Mail,
};
export function Toolbar({
  actions,
  actor,
  switchUser,
}: {
  actor: Actor;
  switchUser: (actor: Actor) => void;
  actions: Record<string, (() => void) | undefined>;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center border-b border-line">
        {Object.entries(menus).map(([menu, items]) => (
          <details
            key={menu}
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                e.currentTarget.open = false;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary>{menu}</summary>
            <div
              className={
                "absolute z-20 border border-strong bg-surface p-1 " +
                (menu === "Help" ? "max-sm:right-0" : "")
              }
            >
              {items.map((item) => (
                <button
                  key={item}
                  disabled={!actions[item]}
                  title={
                    actions[item]
                      ? item
                      : "Unavailable for this user or order status"
                  }
                  onClick={(e) => {
                    e.currentTarget.closest("details")!.open = false;
                    actions[item]?.();
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          </details>
        ))}
        <span className="ml-auto px-2 text-support text-secondary">
          Demo user{" "}
          <select
            aria-label="Demo user"
            className="h-button"
            value={actor}
            onChange={(e) => switchUser(e.target.value as Actor)}
          >
            {Object.entries(roles).map(([id, role]) => (
              <option key={id} value={id}>
                {id} · {role}
              </option>
            ))}
          </select>
        </span>
      </div>
      <div className="tools min-h-toolbar">
        {Object.entries(tools).map(([label, Icon]) => (
          <button
            key={label}
            disabled={!actions[label]}
            title={
              actions[label]
                ? label
                : "Unavailable for this user or order status"
            }
            onClick={actions[label]}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
