export function DocumentLanguage({
  value,
  change,
}: {
  value: "en" | "nb";
  change: (language: "en" | "nb") => void;
}) {
  return (
    <label>
      Document Language
      <select
        value={value}
        onChange={(e) => change(e.target.value === "nb" ? "nb" : "en")}
      >
        <option value="en">English</option>
        <option value="nb">Norwegian Bokmål</option>
      </select>
    </label>
  );
}
