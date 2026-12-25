import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { mainAddress, type Company } from "../../app/config/company";
export function CompanyForm({
  value: c,
  change,
  disabled,
  busy,
}: {
  value: Company;
  change: (c: Company) => void;
  disabled: boolean;
  busy: (v: boolean) => void;
}) {
  const [error, report] = useState("");
  function upload(file: File) {
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      !file.size ||
      file.size > 1048576
    ) {
      report("Choose a PNG or JPEG up to 1 MiB.");
      return;
    }
    report("");
    busy(true);
    const reader = new FileReader();
    reader.onload = () => change({ ...c, logo: String(reader.result) });
    reader.onerror = () => report("Could not read the logo.");
    reader.onloadend = () => busy(false);
    reader.readAsDataURL(file);
  }
  function field(
    key: Exclude<keyof Company, "locations" | "logo">,
    label: string,
    max: number,
    required = false,
    type = "text",
  ) {
    return (
      <label>
        {label}
        {required ? " *" : ""}
        <input
          type={type}
          required={required}
          maxLength={max}
          value={c[key]}
          onChange={(e) => change({ ...c, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4">
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div>
          <h2>Company details</h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {field("name", "Company name", 150, true)}
            {field("organization", "Organization number", 50)}
            {field("vatNumber", "VAT registration number", 50)}
            {field("address", "Street address", 200, true)}
            {field("postalCode", "Postal code", 24, true)}
            {field("city", "City", 100, true)}
            {field("country", "Country", 100, true)}
            {field("telephone", "Telephone", 50, false, "tel")}
            {field("email", "Contact email", 200, false, "email")}
            {field("website", "Website", 200, false, "url")}
          </div>
          <p className="mt-2 text-support">* Required fields</p>
        </div>
        <div className="min-w-0">
          <h2>Company logo</h2>
          <div className="flex h-24 items-center justify-center border border-line mb-2">
            {c.logo ? (
              <img
                alt="Company logo"
                className="max-w-full max-h-full object-contain"
                src={c.logo}
              />
            ) : (
              <FlaskConical size={36} aria-label="Default logo" />
            )}
          </div>
          <label>
            PNG or JPEG · up to 1 MiB
            <input
              className="w-full"
              aria-label="Upload logo"
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload(file);
                e.target.value = "";
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          {c.logo && (
            <button
              type="button"
              className="mt-2"
              onClick={() => {
                report("");
                change({ ...c, logo: null });
              }}
            >
              Use default logo
            </button>
          )}
        </div>
      </div>
      <div>
        <h2>Purchase order delivery locations</h2>
        <p className="mb-2 wrap-anywhere">
          <strong>Main laboratory</strong> · {mainAddress(c)}
        </p>
        {c.locations.map((row, i) => (
          <div
            className="grid gap-2 items-end mb-2 sm:grid-cols-[1fr_2fr_auto]"
            key={i}
          >
            {(["label", "address"] as const).map((k) => (
              <label key={k}>
                {k === "label" ? "Location name" : "Delivery address"}
                <input
                  value={row[k]}
                  required
                  maxLength={k === "label" ? 100 : 500}
                  onChange={(e) =>
                    change({
                      ...c,
                      locations: c.locations.map((r, j) =>
                        i === j ? { ...r, [k]: e.target.value } : r,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() =>
                change({
                  ...c,
                  locations: c.locations.filter((_, j) => j !== i),
                })
              }
            >
              Remove
            </button>
          </div>
        ))}
        <button
          disabled={c.locations.length >= 20}
          type="button"
          onClick={() =>
            change({
              ...c,
              locations: [...c.locations, { label: "", address: "" }],
            })
          }
        >
          Add location
        </button>
        <p className="mt-2 text-support">
          Use a unique name for each location. Saved order addresses stay
          unchanged.
        </p>
      </div>
    </fieldset>
  );
}
