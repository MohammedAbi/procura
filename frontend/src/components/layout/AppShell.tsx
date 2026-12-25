import { useSession } from "../../app/providers/session";
import { Layers, CircleHelp } from "lucide-react";
import { Link, Outlet, matchPath, useLocation } from "react-router";
import { accessMessage, navigation } from "../../app/config/navigation";

export function AppShell() {
  const { user, signOut, busy } = useSession();
  const { pathname } = useLocation();
  const home = pathname === "/";
  const current = navigation.find(({ path }) => matchPath(path, pathname));
  const showModules =
    current?.group === "module" || current?.path === "/administration";
  const links = navigation.filter(({ path, group }) => {
    if (path === "/help" && current?.path === "/purchase-orders") return false;
    return group === "shared" || showModules;
  });
  return (
    <div
      className={
        home
          ? "mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-4 px-2 py-2 sm:px-6 sm:py-4"
          : "flex min-h-dvh flex-col"
      }
    >
      <header
        className={
          "flex flex-wrap items-center border-strong bg-navigation px-4 " +
          (home
            ? "gap-x-3 rounded-panel border sm:gap-x-6"
            : "gap-x-6 border-b")
        }
      >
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
            const reason = accessMessage(path, user.permissions);
            if (reason)
              return (
                <span
                  key={path}
                  role="link"
                  title={reason}
                  aria-label={title + " · " + reason}
                  aria-disabled="true"
                  className={style + " text-secondary cursor-not-allowed"}
                >
                  {label}
                </span>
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
                to={
                  path === "/help" && current && current.path !== "/"
                    ? "/help?topic=" + current.path.slice(1)
                    : path
                }
                className={style + " border-transparent hover:bg-hover"}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {!home && (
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
      <main
        className={home ? "flex flex-1 flex-col" : "flex flex-1 flex-col p-4"}
      >
        <Outlet />
      </main>
    </div>
  );
}
