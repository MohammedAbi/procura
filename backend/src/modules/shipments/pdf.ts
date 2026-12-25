import PDFDocument from "pdfkit";
import { fileURLToPath } from "node:url";
import { date, totalKg, type Row } from "./model.js";
import { ApiError } from "../../middleware/errors.js";

export function external(s: Row) {
  return {
    language: s.language,
    number: s.number,
    sender: s.sender,
    senderAddress: s.senderAddress,
    company: s.company,
    contact: s.contact,
    address: s.address,
    postalCode: s.postalCode,
    city: s.city,
    country: s.country,
    telephone: s.telephone,
    email: s.email,
    carrier: s.carrier,
    method: s.method,
    tracking: s.tracking,
    shippingDate: date(s.shippingDate),
    description: s.description,
    handling: s.handling,
    totalKg: totalKg(s.packages),
    packages: s.packages.map((p) => ({
      position: p.position,
      description: p.description,
      sampleId: p.sampleId,
      quantity: p.quantity,
      weight: p.weight?.toString().replace(".", ","),
      unit: p.unit,
      reference: p.reference,
      dimensions: [p.length, p.width, p.height]
        .join(" × ")
        .replaceAll(".", ","),
    })),
  };
}
export function render(
  s: ReturnType<typeof external>,
  kind: "labels" | "packing-list",
  profile?: { logo?: string | null; email?: string; telephone?: string },
) {
  const nb = s.language === "nb";
  const labels = kind === "labels";
  const doc = new PDFDocument({
    bufferPages: true,
    autoFirstPage: false,
    margin: 0,
    size: labels ? "A5" : "A4",
    info: {
      Title:
        s.number +
        " " +
        (labels
          ? nb
            ? "Fraktetiketter"
            : "Shipping labels"
          : nb
            ? "Pakkseddel"
            : "Packing list"),
    },
  });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const [key, font] of [
    ["normal", "DejaVuSans"],
    ["bold", "DejaVuSans-Bold"],
  ] as const)
    doc.registerFont(
      key,
      fileURLToPath(
        import.meta.resolve("dejavu-fonts-ttf/ttf/" + font + ".ttf"),
      ),
    );
  const recipient = [
    s.company,
    s.contact,
    s.address,
    [s.postalCode, s.city].join(" "),
    s.country.toUpperCase(),
  ]
    .filter(Boolean)
    .join("\n");
  const from = s.sender + "\n" + s.senderAddress;
  const route = [s.carrier, s.method, s.tracking].filter(Boolean).join(" · ");
  const contact = [s.telephone, s.email].filter(Boolean).join(" · ");
  const width = labels ? 364 : 539;
  let y = 0;
  function text(value: string, size = 10, bold = false) {
    if (!value) return;
    doc
      .font(bold ? "bold" : "normal")
      .fontSize(size)
      .fillColor("#212529")
      .text(value, 28, y, { width, lineGap: 1 });
    y = doc.y + 5;
  }
  function rule() {
    doc
      .moveTo(28, y)
      .lineTo(28 + width, y)
      .strokeColor("#ADB5BD")
      .stroke();
    y += 10;
  }
  function page(title: string) {
    doc.addPage();
    y = 25;
    if (profile?.logo)
      doc.image(
        Buffer.from(profile.logo.split(",")[1]!, "base64"),
        width - 32,
        19,
        { fit: [60, 26] },
      );
    text(title + "   /   " + s.number, 15, true);
    rule();
  }
  if (labels) {
    for (const p of s.packages) {
      page(nb ? "Fraktetikett" : "Shipping label");
      text(
        (nb ? "Kolli " : "Package ") +
          p.position +
          (nb ? " av " : " of ") +
          s.packages.length +
          "   ·   " +
          p.weight +
          " " +
          p.unit,
        11,
        true,
      );
      const blocks: [string, number, boolean][] = [
        [nb ? "FRA" : "FROM", 9, true],
        [from, 10, false],
        [nb ? "TIL" : "TO", 10, true],
        [recipient, 16, true],
        [contact, 10, false],
        [route, 10, true],
        [s.handling, 10, false],
      ];
      let scale = 1;
      while (
        blocks.reduce(
          (height, [value, size, bold]) =>
            height +
            doc
              .font(bold ? "bold" : "normal")
              .fontSize(size * scale)
              .heightOfString(value, { width, lineGap: 1 }) +
            5,
          y,
        ) > 566
      ) {
        scale -= 0.04;
        if (scale < 0.65)
          throw new ApiError(
            422,
            "LABEL_LENGTH",
            "Shorten the address or handling instructions to fit the label.",
          );
      }
      for (const [value, size, bold] of blocks) text(value, size * scale, bold);
    }
  } else {
    page(nb ? "Pakkseddel" : "Packing list");
    text(nb ? "FRA" : "FROM", 9, true);
    text(from);
    text(nb ? "TIL" : "TO", 9, true);
    text(recipient, 11, true);
    text(contact);
    text(route);
    text(
      s.shippingDate
        ? (nb ? "Forsendelsesdato · " : "Shipping date · ") +
            s.shippingDate.split("-").reverse().join(".")
        : "",
    );
    text((nb ? "Innhold · " : "Contents · ") + s.description, 10, true);
    text(s.handling ? (nb ? "Håndtering · " : "Handling · ") + s.handling : "");
    text(
      s.packages.length +
        (nb ? " kolli · " : " package(s) · ") +
        s.totalKg?.replace(".", ",") +
        (nb ? " kg totalt" : " kg total"),
      11,
      true,
    );
    for (const p of s.packages) {
      const heading =
        (nb ? "Kolli " : "Package ") +
        p.position +
        (nb ? "   ·   Antall " : "   ·   Qty ") +
        p.quantity +
        "   ·   " +
        p.weight +
        " " +
        p.unit +
        "   ·   " +
        p.dimensions +
        " cm";
      const body = [
        p.description,
        p.sampleId &&
          (nb ? "Prøve-ID / varenr. · " : "Sample / item ID · ") + p.sampleId,
        p.reference && (nb ? "Referanse · " : "Reference · ") + p.reference,
      ]
        .filter(Boolean)
        .join("\n");
      if (
        y +
          60 +
          doc
            .font("normal")
            .fontSize(10)
            .heightOfString(body, { width, lineGap: 1 }) >
        806
      )
        page(nb ? "Pakkseddel (forts.)" : "Packing list (continued)");
      rule();
      text(heading, 10, true);
      text(body);
    }
  }
  const pages = doc.bufferedPageRange().count;
  const issued = new Date().toLocaleDateString("nb-NO", {
    timeZone: "Europe/Oslo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    doc
      .font("normal")
      .fontSize(8)
      .text(
        [
          issued,
          profile?.telephone,
          profile?.email,
          (nb ? "Side " : "Page ") + (i + 1) + " / " + pages,
        ]
          .filter(Boolean)
          .join("   ·   "),
        28,
        labels ? 568 : 810,
        { width, align: "right", height: 24, ellipsis: true },
      );
  }
  doc.end();
  return result;
}
