import { company, documents, vat } from "./schemas.js";
import { Router, json } from "express";
import { z } from "zod";
import sharp from "sharp";
import type { Database } from "../../lib/db.js";
import { requireAccount } from "../../middleware/session.js";
import { ApiError } from "../../middleware/errors.js";

const section = z.enum(["company", "documents", "vat"]);
const select = {
  value: true,
  version: true,
  updatedAt: true,
  updatedBy: { select: { username: true } },
} as const;

async function normalizeLogo(input: string) {
  const invalid = new ApiError(
    422,
    "INVALID_LOGO",
    "Choose a PNG or JPEG up to 1 MiB and 4096 × 4096 pixels.",
  );
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    input,
  );
  if (!match) throw invalid;
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > 1048576 || bytes.toString("base64") !== match[2])
    throw invalid;
  const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = match[1] === "png" ? pngHeader : Buffer.from([255, 216, 255]);
  if (!bytes.subarray(0, header.length).equals(header)) throw invalid;
  try {
    const image = sharp(bytes, {
      limitInputPixels: 4096 * 4096,
      failOn: "warning",
    });
    const info = await image.metadata();
    if (
      info.format !== match[1] ||
      info.width > 4096 ||
      info.height > 4096 ||
      (info.pages ?? 1) > 1
    )
      throw invalid;
    const png = await image
      .autoOrient()
      .resize(640, 240, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return "data:image/png;base64," + png.toString("base64");
  } catch {
    throw invalid;
  }
}
export function settingsRoutes(db: Database) {
  const router = Router();
  router.get("/:section", requireAccount(db), async (req, res) => {
    const key = section.parse(req.params.section);
    const data = await db.applicationSetting.findUniqueOrThrow({
      where: { section: key },
      select,
    });
    res.json({ data });
  });
  router.post(
    "/:section",
    requireAccount(db, "settings.manage"),
    json({ limit: "2mb" }),
    async (req, res) => {
      const key = section.parse(req.params.section);
      const result = z
        .strictObject({
          version: z.int().positive(),
          value: key === "company" ? company : key === "vat" ? vat : documents,
        })
        .safeParse(req.body);
      if (!result.success) {
        const issue = result.error.issues[0]!;
        const field = issue.path.slice(1).join(".");
        throw new ApiError(
          400,
          "INVALID_SETTINGS",
          field === "locations" && issue.code === "custom"
            ? "Location names must be unique. Main laboratory is reserved."
            : field
              ? "Check " + field + " — " + issue.message
              : "Check the settings and version.",
        );
      }
      const { version, value } = result.data;
      if ("logo" in value && value.logo !== null)
        value.logo = await normalizeLogo(value.logo);
      const actorId = res.locals.user.id;
      const data = await db.$transaction(async (tx) => {
        const changed = await tx.applicationSetting.updateMany({
          where: { section: key, version },
          data: {
            value,
            updatedAt: new Date(),
            updatedById: actorId,
            version: { increment: 1 },
          },
        });
        if (!changed.count)
          throw new ApiError(
            409,
            "STALE_SETTINGS",
            "Another administrator saved changes. Reload the settings before editing again.",
          );
        await tx.auditLog.create({
          data: {
            actorId,
            action:
              key === "company"
                ? "COMPANY_SETTINGS_UPDATED"
                : key === "vat"
                  ? "VAT_SETTINGS_UPDATED"
                  : "DOCUMENT_SETTINGS_UPDATED",
            detail: { version: version + 1 },
          },
        });
        return tx.applicationSetting.findUniqueOrThrow({
          where: { section: key },
          select,
        });
      });
      res.json({ data });
    },
  );
  return router;
}
