import { useSession } from "../../app/providers/session";
import { Layers, CircleHelp } from "lucide-react";
import { Link, Outlet, matchPath, useLocation } from "react-router";
import { navigation } from "../../app/config/navigation";

export function AppShell() {
  const { user, signOut, busy } = useSession();
  const { pathname } = useLocation();
  const current = navigation.find(({ path }) => matchPath(path, pathname));
  const showModules =
    current?.group === "module" || current?.path === "/administration";
  const links = navigation.filter(({ path, group }) => {
    if (path === "/help" && current?.path === "/purchase-orders") return false;
    return group === "shared" || showModules;
  });
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-6 border-b border-strong bg-navigation px-4">
        <span className="flex items-center gap-2 h-12 text-title font-semibold">
          <Layers size={21} aria-hidden />
          Procura
        </span>
        <nav
          aria-label="Main"
          className="flex flex-wrap items-center flex-1 basis-auto"
        >
          {links.map(({ title, path }) => {
            const style =
              "flex h-10 items-center gap-2 border-b-2 px-3" +
              (path === "/help" ? " ms-auto" : "");
            const label = (
              <>
                {path === "/help" && <CircleHelp size={16} aria-hidden />}
                {title}
              </>
            );
            return path === current?.path ? (
              <span
                key={path}
                aria-current="page"
                className={style + " border-focus font-semibold"}
              >
                {label}
              </span>
            ) : (
              <Link
                key={path}
                to={path}
                className={style + " border-transparent hover:bg-hover"}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {current?.path !== "/" && (
          <div className="flex items-center gap-3 text-support">
            <span>
              {user.displayName} · {user.department.name}
            </span>
            <button
              className="h-button px-2 hover:bg-hover"
              disabled={busy}
              onClick={signOut}
            >
              Sign Out
            </button>
          </div>
        )}
      </header>
      <main className="flex flex-1 flex-col p-4">
        <Outlet />
      </main>
    </div>
  );
}
