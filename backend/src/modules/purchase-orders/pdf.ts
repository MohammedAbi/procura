import { pdfName } from "../../lib/pdfName.js";
import { D } from "./model.js";
import PDFDocument from "pdfkit";
import { fileURLToPath } from "node:url";
import type { ExternalOrder } from "./documents.js";

const fonts = ["DejaVuSans", "DejaVuSans-Bold"].map((name) =>
  fileURLToPath(import.meta.resolve("dejavu-fonts-ttf/ttf/" + name + ".ttf")),
);
export function englishCountry(country: string) {
  const names: Record<string, string> = {
    sverige: "Sweden",
    norge: "Norway",
    danmark: "Denmark",
    tyskland: "Germany",
    storbritannia: "United Kingdom",
    frankrike: "France",
    spania: "Spain",
    nederland: "Netherlands",
  };
  const key = country.trim().toLowerCase();
  return Object.hasOwn(names, key) ? names[key] : country;
}
const labels = {
  supplier: "Supplier",
  delivery: "Delivery Address",
  date: "Document date",
  due: "Expected delivery",
  shipping: "Shipping",
  ref: "Supplier reference",
  description: "Order description",
  subtotal: "Subtotal",
  discount: "Discount",
  total: "Order total",
  page: "Page",
  of: "of",
  org: "Org. no.",
  vat: "VAT",
  columns: [
    "No.",
    "Item / Description",
    "Qty",
    "Unit",
    "Unit price",
    "Disc.",
    "VAT",
    "Net amount",
  ],
};
const date = (v: Date) =>
  new Intl.DateTimeFormat("nb-NO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Oslo",
  }).format(v);
function money(value: ExternalOrder["total"]) {
  const [whole, cents] = value.toFixed(2).split(".");
  return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + cents;
}
const join = (
  values: (string | undefined | null | false)[],
  separator = " · ",
) => values.filter(Boolean).join(separator);
export async function renderOrder(
  o: ExternalOrder,
  revision: number,
  stamp: Date,
) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    bufferPages: true,
    autoFirstPage: false,
    info: {
      Title: pdfName(o.number, o.supplier.name, stamp).slice(0, -4),
      Author: o.buyer.name,
    },
  });
  const output = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("regular", fonts[0]!).registerFont("bold", fonts[1]!);
  const nb = o.language === "nb";
  const l = nb
      ? {
          supplier: "Leverandør",
          delivery: "Leveringsadresse",
          date: "Dokumentdato",
          due: "Forventet levering",
          shipping: "Frakt",
          ref: "Leverandørens referanse",
          description: "Ordrebeskrivelse",
          subtotal: "Delsum",
          discount: "Rabatt",
          total: "Ordresum",
          page: "Side",
          of: "av",
          org: "Org.nr.",
          vat: "MVA",
          columns: [
            "Nr.",
            "Artikkel / Beskrivelse",
            "Antall",
            "Enhet",
            "Enhetspris",
            "Rab.",
            "MVA",
            "Nettobeløp",
          ],
        }
      : labels,
    left = 36,
    rightColumn = 304,
    right = 559,
    width = right - left,
    bottom = 780;
  const ink = "#212529",
    slate = "#495057",
    silver = "#e2e5e9";
  let y = 0;
  function font(size: number, bold = false) {
    return doc.font(bold ? "bold" : "regular").fontSize(size);
  }
  function text(
    value: string,
    x: number,
    top: number,
    size = 9,
    bold = false,
    color = ink,
    end = false,
  ) {
    font(size, bold).fillColor(color);
    doc.text(value, end ? x - doc.widthOfString(value) : x, top, {
      lineBreak: false,
    });
  }
  function rule(at: number) {
    doc
      .moveTo(left, at)
      .lineTo(right, at)
      .lineWidth(0.6)
      .strokeColor("#adb5bd")
      .stroke();
  }
  function wrap(value: string, w: number, size = 9, bold = false) {
    font(size, bold);
    const result: string[] = [];
    for (const paragraph of value
      .replace(/(?:\r?\n){3,}/g, "\n\n")
      .split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (doc.widthOfString(next) <= w) {
          line = next;
          continue;
        }
        if (line) result.push(line);
        line = "";
        for (const char of word) {
          if (doc.widthOfString(line + char) > w) {
            result.push(line);
            line = "";
          }
          line += char;
        }
      }
      result.push(line);
    }
    return result;
  }
  function page() {
    doc.addPage();
    text(o.number + "   /   v" + revision, left, 27, 10, true);
    text(l.date + "   " + date(stamp), right, 27, 9, false, slate, true);
    y = 48;
    rule(y);
    y += 13;
  }
  function room(height: number) {
    if (y + height > bottom) page();
  }
  function paragraph(value: string | undefined, label?: string) {
    if (!value?.trim()) return;
    const rows = wrap(value, width);
    room(15 * Math.min(rows.length, 2) + (label ? 17 : 0));
    if (label) {
      text(label, left, y, 9, true, slate);
      y += 16;
    }
    for (const line of rows) {
      room(14);
      text(line, left, y);
      y += 14;
    }
    y += 9;
  }
  page();
  const c = o.buyer,
    s = o.supplier;
  if (c.logo) {
    doc.image(Buffer.from(c.logo.split(",")[1]!, "base64"), left, y, {
      fit: [98, 42],
    });
  } else {
    // Match the default laboratory flask in Company Information.
    doc
      .save()
      .translate(left, y)
      .scale(1.25)
      .lineWidth(2)
      .lineCap("round")
      .lineJoin("round")
      .path(
        "M9 3 H15 M10 3 V10 L4 19 Q3 21 5 21 H19 Q21 21 20 19 L14 10 V3 M7 15 H17",
      )
      .stroke(ink)
      .restore();
  }
  const offset = c.logo ? 110 : 38;
  const buyerLines = wrap(c.name, 245 - offset, 11, true);
  const title = wrap(o.title, 262, 16, true);
  buyerLines.forEach((v, i) => text(v, left + offset, y + i * 15, 11, true));
  title.forEach((v, i) => text(v, right, y + i * 21, 16, true, ink, true));
  y +=
    Math.max(c.logo ? 47 : 30, buyerLines.length * 15, title.length * 21) + 5;
  paragraph(
    join([
      join(
        [
          c.address,
          c.postalCode + " " + c.city,
          nb ? c.country : englishCountry(c.country),
        ],
        ", ",
      ),
      c.organization && l.org + " " + c.organization,
      c.vatNumber && l.vat + " " + c.vatNumber,
      join([c.email, c.telephone, c.website]),
    ]),
  );
  rule(y);
  y += 12;
  const contact = join([o.contact, o.email]);
  const supplier = [
    s.name,
    s.address,
    join([s.postalCode, s.city], " "),
    nb ? s.country : englishCountry(s.country),
    s.vatNumber ? l.vat + ": " + s.vatNumber : undefined,
    contact,
    o.reference && o.reference !== o.contact
      ? l.ref + ": " + o.reference
      : undefined,
  ];
  const delivery = [
    o.address,
    o.delivery && l.due + ": " + date(o.delivery),
    o.shipping && l.shipping + ": " + o.shipping,
  ];
  function block(title: string, values: (string | null | undefined)[]) {
    const lines = values.flatMap((value) =>
      value?.trim() ? wrap(value, 247) : [],
    );
    return lines.length
      ? [
          { value: title, heading: true },
          ...lines.map((value) => ({ value, heading: false })),
        ]
      : [];
  }
  const leftRows = block(l.supplier, supplier);
  const rightRows = block(
    nb ? "Melding til leverandør" : "Message to Supplier",
    [o.message],
  );
  const addressRows = block(l.delivery, delivery);
  if (rightRows.length && addressRows.length)
    rightRows.push({ value: "", heading: false });
  rightRows.push(...addressRows);
  room(45);
  for (let i = 0; i < Math.max(leftRows.length, rightRows.length); i++) {
    const rows = [leftRows[i], rightRows[i]];
    room(rows.some((row) => row?.heading) ? 30 : 14);
    for (const [column, row] of rows.entries()) {
      if (row)
        text(
          row.value,
          column === 0 ? left : rightColumn,
          y,
          9,
          row.heading,
          row.heading ? slate : ink,
        );
    }
    y += 14;
  }
  y += 10;
  function referenceColumn(
    labelWidth: number,
    fields: [string, string | undefined][],
  ) {
    return fields.flatMap(([label, value]) =>
      value
        ? wrap(value, 247 - labelWidth, 10, true).map((line, index) => ({
            label: index === 0 ? label : undefined,
            line,
            labelWidth,
          }))
        : [],
    );
  }
  const quotation = referenceColumn(132, [
    [nb ? "Tilbudsreferanse" : "Supplier Quotation Ref.", o.quotation],
    [
      nb ? "Tilbudsdato" : "Quotation Date",
      o.quotationDate ? date(new Date(o.quotationDate)) : undefined,
    ],
  ]);
  const buyer = referenceColumn(85, [
    [nb ? "Vår referanse" : "Our Reference", o.ourReference],
    [nb ? "LIMS-nummer" : "LIMS Number", o.supplierLimsNumber],
  ]);
  const referenceRows = Math.max(quotation.length, buyer.length);
  if (referenceRows) {
    room(referenceRows * 17 + 18);
    rule(y);
    y += 9;
    for (const [column, x] of [
      [quotation, left],
      [buyer, rightColumn],
    ] as const) {
      column.forEach(({ label, line, labelWidth }, index) => {
        const top = y + index * 17;
        if (label) text(label, x, top, 9, true, slate);
        text(line, x + labelWidth, top, 10, true);
      });
    }
    y += referenceRows * 17 + 9;
  }
  paragraph(o.description, l.description);
  const vatLabels = {
    VAT25: "25%",
    VAT15: "15%",
    VAT12: "12%",
    ZERO: "0%",
    EXEMPT: nb ? "Fritatt" : "Exempt",
    REVERSE25: nb ? "Omv. 25%" : "RC 25%",
  };
  const totals: [string, string][] = [
    [l.subtotal, money(o.subtotal)],
    [l.discount, money(o.discount)],
  ];
  if (o.grossTotal === null) {
    totals.push(
      [l.vat, nb ? "Ikke registrert" : "Not recorded"],
      [l.total + " (" + o.currency + ")", money(o.total)],
    );
  } else {
    totals.push([nb ? "Sum ekskl. MVA" : "Total excl. VAT", money(o.total)]);
    for (const code of [
      "VAT25",
      "VAT15",
      "VAT12",
      "ZERO",
      "EXEMPT",
      "REVERSE25",
    ] as const) {
      const group = o.lines.filter((line) => line.vatCode === code);
      if (!group.length) continue;
      if (code === "REVERSE25")
        totals.push([
          nb
            ? "Omvendt avgiftsplikt 25 % (kjøper)"
            : "Reverse charge 25% (buyer only)",
          money(o.reverseVat!),
        ]);
      else if (code === "EXEMPT")
        totals.push([nb ? "MVA-fritatt" : "VAT exempt", "—"]);
      else
        totals.push([
          l.vat + " (" + vatLabels[code] + ")",
          money(
            group.reduce((sum, line) => sum.plus(line.vatAmount!), new D(0)),
          ),
        ]);
    }
    totals.push([
      (nb ? "Sum inkl. MVA (" : "Total incl. VAT (") + o.currency + ")",
      money(o.grossTotal),
    ]);
  }
  const summaryHeight = totals.length * 19 + 15;
  const widths = [24, 143, 55, 38, 78, 46, 48, 91];
  const starts = widths.map(
    (_, i) => left + widths.slice(0, i).reduce((a, b) => a + b, 0),
  );
  function cell(v: string, i: number, top: number, header = false) {
    const end = i === 2 || i >= 4;
    text(v, starts[i]! + (end ? widths[i]! - 4 : 4), top, 8, header, ink, end);
  }
  function tableHead() {
    doc.rect(left, y, width, 23).fill(silver);
    l.columns.forEach((v, i) => cell(v, i, y + 6, true));
    y += 23;
  }
  let firstRow = true;
  for (const line of o.lines) {
    const cells = [
      String(line.number),
      join([line.code, line.description], "\n"),
      line.quantity.toFixed().replace(".", ","),
      line.unit,
      money(line.price),
      line.discount.toFixed().replace(".", ",") + "%",
      line.vatCode ? vatLabels[line.vatCode] : "—",
      money(line.total),
    ];
    const rows = cells.map((v, i) => wrap(v, widths[i]! - 8, 8));
    const count = Math.max(...rows.map((r) => r.length));
    // Keep the closing amounts with the final line whenever it fits.
    const reserve = line === o.lines.at(-1) ? summaryHeight + 10 : 0;
    const startPage =
      y + (firstRow ? 23 : 0) + Math.min(count * 12 + 10 + reserve, 690) >
      bottom;
    if (startPage) page();
    if (firstRow || startPage) tableHead();
    firstRow = false;
    y += 5;
    for (let j = 0; j < count; j++) {
      if (y + 17 + (j === count - 1 ? reserve : 0) > bottom) {
        page();
        tableHead();
        y += 5;
      }
      rows.forEach((r, i) => cell(r[j] ?? "", i, y));
      y += 12;
    }
    y += 5;
    rule(y);
  }
  y += 10;
  room(summaryHeight);
  for (const [i, [label, value]] of totals.entries()) {
    const bold = i === totals.length - 1;
    text(label, 235, y, bold ? 10 : 9, bold);
    text(value, right - 4, y, bold ? 10 : 9, bold, ink, true);
    y += 19;
  }
  y += 12;
  paragraph(o.footer);
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    rule(795);
    text(o.number + "   /   " + o.currency, left, 804, 8, false, slate);
    text(
      l.page + " " + (i + 1) + " " + l.of + " " + pages,
      right,
      804,
      8,
      false,
      slate,
      true,
    );
  }
  doc.end();
  return output;
}
