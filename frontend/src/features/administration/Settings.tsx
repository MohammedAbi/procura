import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { useEffect, useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { useSession } from "../../app/providers/session";
import { api, client } from "../../services/http";
import {
  useSettings,
  type Settings,
  type Saved,
  type Company,
  type Documents,
} from "../../app/config/company";
import { CompanyForm } from "./CompanyForm";
import { DocumentsForm } from "./DocumentsForm";

type Data = Company | Documents;
const time = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});
export function SettingsPage({
  section,
}: {
  section: Exclude<keyof Settings, "vat">;
}) {
  const query = useSettings(section);
  if (!query.data)
    return query.error ? (
      <p role="alert">{query.error.message}</p>
    ) : (
      <Spinner placement="center" label="Loading settings" />
    );
  return <Editor key={section} section={section} record={query.data} />;
}
function Editor({
  section,
  record,
}: {
  section: Exclude<keyof Settings, "vat">;
  record: Saved<Data>;
}) {
  const manage = useSession().user.permissions.includes("settings.manage");
  const [draft, set] = useState<Saved<Data>>();
  const [reading, busy] = useState(false);
  const title =
    section === "company" ? "Company Information" : "Purchase Order Documents";
  const value = (draft ?? record).value;
  const save = useMutation({
    mutationFn: async (input: Saved<Data>) =>
      (
        await api<{ data: Saved<Data> }>("/settings/" + section, {
          version: input.version,
          value: input.value,
        })
      ).data,
    onSuccess: (result) => {
      client.setQueryData(["administration", "settings", section], result);
      set(undefined);
    },
  });
  function change(next: Data) {
    save.reset();
    set((current) => ({ ...(current ?? record), value: next }));
  }
  useEffect(() => {
    if (!draft) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    async function leave(e: MouseEvent) {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (a && !e.ctrlKey && !e.metaKey && a.href !== location.href) {
        e.preventDefault();
        e.stopPropagation();
        if (
          await confirmAction(
            "Discard unsaved settings?",
            "Leave this page and lose your edits?",
            "Discard Changes",
            "Keep Editing",
          )
        ) {
          window.removeEventListener("beforeunload", warn);
          location.assign(a.href);
        }
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", leave, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", leave, true);
    };
  }, [draft]);
  const pending = reading || save.isPending;
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!manage) return;
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (draft && !pending) form.current?.requestSubmit();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [draft, manage, pending]);
  return (
    <section className="register min-w-0">
      <title>{title + " · Procura"}</title>
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (manage && draft && !pending) save.mutate(draft);
        }}
      >
        <header className="bar">
          <h1>{title}</h1>
          <span className="ml-auto text-support" role="status">
            {!manage ? (
              "Read only"
            ) : save.isPending ? (
              <Spinner label="Saving" />
            ) : draft ? (
              "Unsaved changes"
            ) : save.isSuccess ? (
              "Settings saved"
            ) : (
              ""
            )}
          </span>
          {manage && (
            <>
              <button
                type="button"
                disabled={!draft || pending}
                onClick={() => {
                  set(undefined);
                  save.reset();
                }}
              >
                Discard changes
              </button>
              <button disabled={!draft || pending}>Save settings</button>
            </>
          )}
        </header>
        {save.error && (
          <p role="alert" className="px-3 py-2 font-semibold">
            {save.error.message}
          </p>
        )}
        <div className="p-3">
          {"locations" in value ? (
            <CompanyForm
              value={value}
              change={change}
              disabled={!manage || pending}
              busy={busy}
            />
          ) : (
            <DocumentsForm
              value={value}
              change={change}
              disabled={!manage || pending}
            />
          )}
        </div>
        <footer className="bar text-support">
          {record.updatedAt
            ? "Last updated by " +
              record.updatedBy?.username +
              " · " +
              time.format(new Date(record.updatedAt)) +
              " (Oslo)"
            : "Initial configuration"}{" "}
          · Version {record.version}
        </footer>
      </form>
    </section>
  );
}
