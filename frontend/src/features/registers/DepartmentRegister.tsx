import { Spinner } from "../../components/ui/Spinner";
import { confirmAction } from "../../components/ui/confirmAction";
import { Approvers } from "./Approvers";
import { Link, useSearchParams } from "react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, RefreshCw, ArrowDown, ArrowUp } from "lucide-react";
import { api, client } from "../../services/http";
import { useSession } from "../../app/providers/session";

type RecordInfo = {
  id: number;
  name: string;
  version: number;
  active: boolean;
  updatedAt: string;
};
type Centre = RecordInfo & { code: string; departmentId: number };
type Department = RecordInfo & {
  costCentres: Centre[];
  _count: { users: number };
};
type Row = RecordInfo & {
  code?: string;
  departmentId?: number;
  department?: string;
  users?: number;
  centres?: number;
};
type Column = [keyof Row, string];
const date = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});
async function write(path: string, data: object) {
  const result = await api<{ data: RecordInfo }>(path, data);
  await Promise.all(
    ["departments", "orders", "session"].map((key) =>
      client.invalidateQueries({ queryKey: [key] }),
    ),
  );
  return result.data;
}

function Editor({
  record,
  departments,
  centres,
  departmentId,
  close,
}: {
  record?: Row;
  departments: Department[];
  centres: boolean;
  departmentId: string;
  close: (saved?: RecordInfo) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [dirty, setDirty] = useState(false);
  const title =
    (record ? "Edit " : "New ") + (centres ? "Cost Centre" : "Department");
  const save = useMutation({
    mutationFn: (form: FormData) =>
      write(
        (centres ? "/cost-centres" : "/departments") +
          (record ? "/" + record.id : ""),
        {
          name: form.get("name"),
          ...(record ? { version: record.version } : {}),
          ...(centres
            ? {
                code: form.get("code"),
                departmentId: Number(form.get("departmentId")),
              }
            : {}),
        },
      ),
    onSuccess: (s) => close(s),
  });
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function dismiss() {
    if (
      !save.isPending &&
      (!dirty ||
        (await confirmAction("Confirm changes", "Discard unsaved changes?")))
    )
      close();
  }
  return (
    <dialog
      ref={ref}
      className="supplier-dialog register max-w-lg"
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <form
        onChange={() => setDirty(true)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!save.isPending) save.mutate(new FormData(e.currentTarget));
        }}
      >
        <header className="bar">
          <h1 id="editor-title">{title}</h1>
        </header>
        <fieldset disabled={save.isPending} className="grid gap-3 p-3">
          {centres && (
            <>
              <label>
                Department
                <select
                  name="departmentId"
                  required
                  defaultValue={record?.departmentId ?? departmentId}
                >
                  <option value="">Select department</option>
                  {departments
                    .filter((d) => d.active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Cost Centre Code
                <input
                  required
                  maxLength={200}
                  name="code"
                  defaultValue={record?.code}
                />
              </label>
            </>
          )}
          <label>
            {centres ? "Cost Centre Name" : "Department Name"}
            <input
              required
              name="name"
              maxLength={centres ? 150 : 100}
              defaultValue={record?.name}
            />
          </label>
          {save.error && <p role="alert">{save.error.message}</p>}
        </fieldset>
        <footer className="bar justify-end">
          <button disabled={save.isPending}>Save</button>
          <button type="button" disabled={save.isPending} onClick={dismiss}>
            Close
          </button>
        </footer>
      </form>
    </dialog>
  );
}

export function DepartmentRegister({ centres }: { centres: boolean }) {
  const { user } = useSession();
  const manage = user.permissions.includes("departments.manage");
  const title = centres ? "Cost Centres" : "Departments";
  const query = useQuery({
    queryKey: ["departments", user.id],
    queryFn: async ({ signal }) =>
      (await api<{ data: Department[] }>("/departments", undefined, signal))
        .data,
  });
  const departments = query.data ?? [];
  const [editor, open] = useState<Row | "new">();
  const [search, setSearch] = useState("");
  const [params, setParams] = useSearchParams();
  const department = centres ? (params.get("department") ?? "") : "";
  function setDepartment(value: string) {
    setParams({
      view: "cost-centres",
      ...(value ? { department: value } : {}),
    });
  }
  const [status, setStatus] = useState("Active");
  const [notice, setNotice] = useState("");
  const [sort, setSort] = useState<{ key: keyof Row; desc: boolean }>({
    key: centres ? "code" : "name",
    desc: false,
  });
  const toggle = useMutation({
    mutationFn: (row: Row) =>
      write(
        (centres ? "/cost-centres/" : "/departments/") + row.id + "/status",
        { version: row.version, active: !row.active },
      ),
    onSuccess: (s) =>
      setNotice(s.name + (s.active ? " reactivated" : " deactivated")),
  });
  const columns: Column[] = centres
    ? [
        ["code", "Code"],
        ["name", "Cost Centre"],
        ["department", "Department"],
      ]
    : [
        ["name", "Department"],
        ["users", "Active Users"],
        ["centres", "Active Cost Centres"],
      ];
  columns.push(["active", "Status"], ["updatedAt", "Last Updated"]);
  const records: Row[] = centres
    ? departments.flatMap((d) =>
        d.costCentres.map((c) => ({ ...c, department: d.name })),
      )
    : departments.map((d) => ({
        ...d,
        centres: d.costCentres.filter((c) => c.active).length,
        users: d._count.users,
      }));
  const rows = records
    .filter(
      (r) =>
        (!department || String(r.departmentId) === department) &&
        (status === "All" || r.active === (status === "Active")) &&
        [r.name, r.code, r.department]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        String(a[sort.key]).localeCompare(String(b[sort.key]), "en", {
          numeric: true,
        }) * (sort.desc ? -1 : 1),
    );
  return (
    <section className="register min-w-0">
      <title>{title + " · Procura"}</title>
      <header className="bar">
        <h1>{title}</h1>
        <Link
          className="underline"
          to={centres ? "?view=departments" : "?view=cost-centres"}
        >
          {centres ? "Back to Departments" : "All Cost Centres"}
        </Link>
        {manage && (
          <button
            onClick={() => {
              toggle.reset();
              open("new");
            }}
          >
            <Plus size={16} />
            New {centres ? "Cost Centre" : "Department"}
          </button>
        )}
        <button
          onClick={() => {
            toggle.reset();
            void query.refetch();
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
        <input
          type="search"
          aria-label={"Search " + title}
          className="sm:ml-auto max-w-full w-56"
          placeholder={"Search " + title.toLowerCase()}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {centres && (
          <select
            aria-label="Filter department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="max-w-full"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Filter status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {["Active", "Inactive", "All"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </header>
      {manage && !centres && <Approvers />}
      {(query.error || toggle.error) && (
        <p role="alert" className="p-2">
          {(query.error ?? toggle.error)?.message}
        </p>
      )}
      <div className="max-h-[calc(100dvh-15rem)] min-h-44 overflow-auto">
        <table className="w-full">
          <thead>
            <tr>
              {columns.map(([key, label]) => (
                <th
                  key={key}
                  aria-sort={
                    sort.key !== key
                      ? "none"
                      : sort.desc
                        ? "descending"
                        : "ascending"
                  }
                >
                  <button
                    onClick={() =>
                      setSort({ key, desc: sort.key === key && !sort.desc })
                    }
                  >
                    {label}
                    {sort.key === key &&
                      (sort.desc ? (
                        <ArrowDown size={14} />
                      ) : (
                        <ArrowUp size={14} />
                      ))}
                  </button>
                </th>
              ))}
              {manage && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {columns.map(([key]) => (
                  <td key={key}>
                    {key === "name" && manage ? (
                      <button
                        className="underline"
                        onClick={() => {
                          toggle.reset();
                          open(r);
                        }}
                      >
                        {r.name}
                      </button>
                    ) : key === "centres" ? (
                      <Link
                        className="underline"
                        to={"?view=cost-centres&department=" + r.id}
                        aria-label={"Cost centres for " + r.name}
                      >
                        {r.centres}
                      </Link>
                    ) : key === "active" ? (
                      r.active ? (
                        "Active"
                      ) : (
                        "Inactive"
                      )
                    ) : key === "updatedAt" ? (
                      date.format(new Date(r.updatedAt))
                    ) : (
                      r[key]
                    )}
                  </td>
                ))}
                {manage && (
                  <td>
                    <button
                      disabled={toggle.isPending}
                      onClick={async () => {
                        if (
                          await confirmAction(
                            "Confirm changes",
                            (r.active ? "Deactivate " : "Reactivate ") +
                              r.name +
                              "?",
                          )
                        ) {
                          setNotice("");
                          toggle.mutate(r);
                        }
                      }}
                    >
                      {r.active ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && !query.isFetching && !query.error && (
          <p className="p-3">No matching records.</p>
        )}
      </div>
      <footer className="bar" role="status">
        {query.isFetching ? (
          <Spinner label="Loading" />
        ) : (
          rows.length + (rows.length === 1 ? " record" : " records")
        )}{" "}
        · {manage ? "Select a name to edit" : "Read only"}{" "}
        {notice && <span className="ml-auto">{notice}</span>}
      </footer>
      {editor && (
        <Editor
          record={editor === "new" ? undefined : editor}
          departments={departments}
          centres={centres}
          departmentId={department}
          close={(saved) => {
            open(undefined);
            if (saved) {
              setNotice(saved.name + " saved");
              setStatus(saved.active ? "Active" : "Inactive");

              setSearch("");
            }
          }}
        />
      )}
    </section>
  );
}
