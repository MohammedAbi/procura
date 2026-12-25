const osloDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
});

export function pdfName(number: string, company: string, date: Date) {
  const day = osloDate.format(date).replaceAll("/", "");
  const clean = company
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\p{M}-]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  // Leave room for the number, date and extension in the 100-character PO column.
  const party = Array.from(clean)
    .slice(0, Math.min(70, 88 - number.length))
    .join("")
    .replace(/_+$/, "");
  return number + "_" + (party || "Company") + "_" + day + ".pdf";
}

export function quotationName(q: {
  number: string;
  revision: number;
  customerName: string;
  issued: Date;
}) {
  return pdfName(q.number + "_R" + q.revision, q.customerName, q.issued);
}

export function pdfDisposition(name: string, download: boolean) {
  const fallback = name.replace(/[^A-Za-z0-9_.-]/g, "_");
  const mode = download ? "attachment" : "inline";
  return (
    mode +
    '; filename="' +
    fallback +
    '"' +
    (fallback === name
      ? ""
      : "; filename*=UTF-8''" +
        encodeURIComponent(name).replace(
          /['()*]/g,
          (c) => "%" + c.charCodeAt(0).toString(16),
        ))
  );
}
