import { FlaskConical } from "lucide-react";
import { useState } from "react";
import {
  useSettings,
  mainAddress,
  type Documents,
  type Language,
  type Template,
} from "../../app/config/company";
export function DocumentsForm({
  value,
  change,
  disabled,
}: {
  value: Documents;
  change: (v: Documents) => void;
  disabled: boolean;
}) {
  const [lang, select] = useState<Language>(value.language);
  const company = useSettings("company");
  const c = company.data?.value;
  const t = value[lang];
  function field(
    key: keyof Template,
    label: string,
    max: number,
    rows?: number,
  ) {
    const target = lang;
    const props = {
      value: value[target][key],
      required: key !== "footer",
      maxLength: max,
      onChange: (e: { target: { value: string } }) =>
        change({
          ...value,
          [target]: { ...value[target], [key]: e.target.value },
        }),
    };
    return (
      <label>
        {label}
        {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
      </label>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-end gap-3 mb-3">
        <label>
          Default language for new orders
          <select
            disabled={disabled}
            value={value.language}
            onChange={(e) =>
              change({
                ...value,
                language: e.target.value === "en" ? "en" : "nb",
              })
            }
          >
            <option value="nb">Norwegian Bokmål</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          Template language
          <select
            value={lang}
            onChange={(e) => select(e.target.value === "en" ? "en" : "nb")}
          >
            <option value="nb">Norwegian Bokmål</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <fieldset disabled={disabled} className="grid min-w-0 gap-2">
          <h2>Supplier-facing text</h2>
          {field("title", "Purchase order title", 100)}
          {field("message", "Message to supplier", 4000, 3)}
          {field("footer", "Document footer (optional)", 1000, 2)}
          {field("subject", "Email subject", 200)}
          {field("body", "Email body", 4000, 3)}
        </fieldset>
        <div className="min-w-0">
          <h2>Text preview</h2>
          <div
            className="border border-line p-3 grid gap-3 whitespace-pre-wrap wrap-anywhere max-h-96 overflow-auto"
            lang={lang}
          >
            {c ? (
              <div>
                {c.logo ? (
                  <img
                    src={c.logo}
                    alt=""
                    className="max-h-12 max-w-full mb-1"
                  />
                ) : (
                  <FlaskConical
                    size={36}
                    className="mb-1"
                    aria-label="Default logo"
                  />
                )}
                <strong>{c.name}</strong>
                <p>{mainAddress(c)}</p>
                <p>
                  {[
                    c.organization,
                    c.vatNumber,
                    c.email,
                    c.telephone,
                    c.website,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            ) : (
              company.error?.message
            )}
            <strong className="text-title">{t.title}</strong>
            <p>{t.message}</p>
            <p className="border-t border-line pt-2">{t.footer}</p>
            <h3 className="font-semibold border-t border-line pt-2">
              {t.subject}
            </h3>
            <p>{t.body}</p>
          </div>
          <p className="text-support mt-2">
            The order number is appended to the email subject. Check manually
            entered messages separately. No email is sent.
          </p>
        </div>
      </div>
    </>
  );
}
