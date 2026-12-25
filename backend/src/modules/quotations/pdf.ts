import { quotationName } from "../../lib/pdfName.js";
import PDFDocument from "pdfkit";
import { fileURLToPath } from "node:url";
import { company } from "../settings/schemas.js";
import { emailPreview, log, type Quote, type Tx } from "./model.js";

const date = (d: Date) =>
  d.toISOString().slice(0, 10).split("-").reverse().join(".");
function amount(value: Quote["total"]) {
  const [a, b] = value.toFixed(2).split(".");
  return a!.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + b;
}
export function external(q: Quote) {
  return {
    name: quotationName(q),
    number: q.number,
    revision: q.revision,
    customer: q.customerName,
    address: q.address,
    contact: q.contact,
    email: q.email,
    reference: q.reference,
    issued: date(q.issued),
    until: date(q.validUntil),
    terms: q.terms,
    turnaround: q.turnaround,
    description: q.description,
    language: q.language,
    currency: q.currency,
    total: amount(q.total),
    lines: q.lines.map((l) => [
      String(l.position),
      [l.code, l.analysis, l.method, l.description].filter(Boolean).join(" · "),
      l.quantity.toString().replace(".", ","),
      l.unit,
      amount(l.price),
      l.discount.toString().replace(".", ",") + "%",
      amount(l.total),
    ]),
  };
}
function render(
  q: ReturnType<typeof external>,
  c: ReturnType<typeof company.parse>,
  draft: boolean,
) {
  const nb = q.language === "nb";
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    autoFirstPage: false,
    bufferPages: true,
    info: { Title: q.name.slice(0, -4), Author: c.name },
  });
  const output = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (b) => chunks.push(b));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const [key, font] of [
    ["r", "DejaVuSans"],
    ["b", "DejaVuSans-Bold"],
  ] as const)
    doc.registerFont(
      key,
      fileURLToPath(
        import.meta.resolve("dejavu-fonts-ttf/ttf/" + font + ".ttf"),
      ),
    );
  let y = 0;
  const style = (bold = false, size = 9) =>
    doc
      .fillColor("#212529")
      .font(bold ? "b" : "r")
      .fontSize(size);
  const rule = () =>
    doc.moveTo(36, y).lineTo(559, y).strokeColor("#adb5bd").stroke();
  function page() {
    doc.addPage();
    style(true, 11).text(q.number + "   /   Rev. " + q.revision, 36, 28);
    style(true, 16).text(nb ? "Tilbud" : "Quotation", 360, 23, {
      width: 199,
      align: "right",
    });
    y = 52;
    rule();
    y += 12;
  }
  function room(height: number) {
    if (y + height > 780) page();
  }
  function block(value: string, bold = false) {
    if (!value) return;
    function printLine(value: string) {
      room(14);
      style(bold).text(value, 36, y, { lineBreak: false });
      y += 14;
    }
    for (const paragraph of value.split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? line + " " + word : word;
        if (style(bold).widthOfString(candidate) <= 523) {
          line = candidate;
          continue;
        }
        if (line) printLine(line);
        line = "";
        for (const char of word) {
          if (doc.widthOfString(line + char) > 523) {
            printLine(line);
            line = "";
          }
          line += char;
        }
      }
      printLine(line);
    }
    y += 4;
  }
  page();
  if (c.logo)
    doc.image(Buffer.from(c.logo.split(",")[1]!, "base64"), 36, y, {
      fit: [82, 38],
    });
  else
    doc
      .save()
      .translate(36, y)
      .lineWidth(2)
      .path(
        "M9 3 H15 M10 3 V10 L4 19 Q3 21 5 21 H19 Q21 21 20 19 L14 10 V3 M7 15 H17",
      )
      .stroke("#212529")
      .restore();
  const offset = c.logo ? 94 : 34;
  style(true, 12).text(c.name, 36 + offset, y, { width: 523 - offset });
  y = Math.max(doc.y + 5, y + (c.logo ? 44 : 29));
  block(
    [
      c.address,
      c.postalCode + " " + c.city,
      c.country,
      c.email,
      c.telephone,
      c.vatNumber || c.organization,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  y += 5;
  rule();
  y += 12;
  block((nb ? "Kunde    " : "Customer    ") + q.customer, true);
  block([q.address, q.contact, q.email].filter(Boolean).join(" · "));
  if (q.reference)
    block((nb ? "Kundereferanse    " : "Customer reference    ") + q.reference);
  block(
    (nb ? "Tilbudsdato    " : "Quotation date    ") +
      q.issued +
      (nb ? "        Gyldig til    " : "        Valid until    ") +
      q.until +
      (nb ? "        Valuta    " : "        Currency    ") +
      q.currency,
    true,
  );
  block(
    [
      q.terms && (nb ? "Betalingsvilkår    " : "Payment terms    ") + q.terms,
      q.turnaround &&
        (nb ? "Leveringstid    " : "Turnaround    ") + q.turnaround,
    ]
      .filter(Boolean)
      .join("        "),
  );
  block(q.description);
  const widths = [27, 196, 57, 54, 76, 44, 69];
  function row(values: string[], header = false) {
    const options = (i: number) => ({
      width: widths[i]! - 8,
      align: i >= 4 || i === 2 ? ("right" as const) : ("left" as const),
    });
    const height =
      10 +
      Math.max(
        ...values.map((v, i) => style(header, 8).heightOfString(v, options(i))),
      );
    if (y + height > 775) {
      page();
      if (!header) heading();
    }
    if (header) doc.rect(36, y, 523, height).fill("#e2e5e9");
    let x = 36;
    values.forEach((v, i) => {
      style(header, 8).text(v, x + 4, y + 5, options(i));
      x += widths[i]!;
    });
    y += height;
    rule();
  }
  function heading() {
    row(
      [
        nb ? "Nr." : "No.",
        nb
          ? "Analyse / metode / beskrivelse"
          : "Analysis / Method / Description",
        nb ? "Ant." : "Qty",
        nb ? "Enhet" : "Unit",
        nb ? "Enhetspris" : "Unit price",
        nb ? "Rab." : "Disc.",
        nb ? "Beløp" : "Amount",
      ],
      true,
    );
  }
  y += 8;
  heading();
  for (const l of q.lines) row(l);
  room(50);
  y += 12;
  style(true, 11).text(
    (nb ? "Totalt ekskl. mva. (" : "Total excl. VAT (") +
      q.currency +
      ")     " +
      q.total,
    36,
    y,
    { width: 523, align: "right" },
  );
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    if (draft) {
      doc
        .save()
        .rotate(-35, { origin: [298, 421] })
        .opacity(0.14);
      style(true, 84).text(nb ? "UTKAST" : "DRAFT", 36, 370, {
        width: 523,
        align: "center",
        lineBreak: false,
      });
      doc.restore();
      style(true, 10).text(nb ? "UTKAST" : "DRAFT", 260, 28, {
        width: 75,
        align: "center",
        lineBreak: false,
      });
    }
    style(false, 8).text(q.number + "   /   Rev. " + q.revision, 36, 803);
    style(false, 8).text(
      (nb ? "Side " : "Page ") + (i + 1) + (nb ? " av " : " of ") + pages,
      360,
      803,
      {
        width: 199,
        align: "right",
      },
    );
  }
  doc.end();
  return output;
}
export async function documentFor(
  tx: Tx,
  actor: number,
  q: Quote,
  send: boolean,
) {
  // Legacy previews used q.version. Reserve the next key for watermarked
  // previews and the following one for issuance, keeping old files immutable.
  const issued = q.documents[0]?.preview ? q.documents[0].version : undefined;
  const draft =
    !send && (q.status === "DRAFT" || (q.status === "CANCELLED" && !issued));
  const version = issued ?? q.version + (send ? 2 : draft ? 1 : 0);
  const key = { quotationId: q.id, version };
  const where = { quotationId_version: key };
  let file = await tx.quotationDocument.findUnique({ where });
  if (!file) {
    const settings = await tx.applicationSetting.findUniqueOrThrow({
      where: { section: "company" },
    });
    const content = new Uint8Array(
      await render(external(q), company.parse(settings.value), draft),
    );
    file = await tx.quotationDocument.create({ data: { ...key, content } });
    await log(tx, actor, q, "PDF");
  }
  if (send) {
    await tx.quotationDocument.update({
      where,
      data: {
        preview: emailPreview(q),
      },
    });
  }
  return file;
}
