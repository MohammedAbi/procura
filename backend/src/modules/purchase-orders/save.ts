import { defaultVat } from "./vat.js";
import { updateFiles } from "./quotationFiles.js";
import type { z } from "zod";
import type { Database } from "../../lib/db.js";
import type { saveForm } from "./schemas.js";
import { createOrder, editable, editOrder } from "./drafts.js";
import {
  audit,
  check,
  conflict,
  load,
  priced,
  type Actor,
  type Order,
  type Tx,
} from "./model.js";
import { transaction, mutate } from "./repository.js";
import { transition } from "./workflow.js";
type Form = z.infer<typeof saveForm>;

async function syncLines(tx: Tx, order: Order, lines: Form["lines"]) {
  const fallback = lines.some((l) => !l.id && !l.vatCode)
    ? await defaultVat(tx)
    : null;
  const stored = new Map(order.lines.map((l) => [l.id, l]));
  let number = order.lines.at(-1)?.number ?? 0;
  for (const line of lines) {
    if (!line.id) {
      await tx.purchaseOrderLine.create({
        data: {
          orderId: order.id,
          number: ++number,
          comment: "",
          ...priced(line, line.vatCode ?? fallback),
        },
      });
      continue;
    }
    const old = stored.get(line.id);
    check(old, "Unknown or duplicate line.");
    stored.delete(line.id);
    const values = priced(line, line.vatCode ?? old.vatCode);
    if (old.cancelled || old.receipts.length) {
      check(
        old.code === values.code &&
          old.description === values.description &&
          old.unit === values.unit &&
          old.package === values.package &&
          old.price.eq(values.price) &&
          old.quantity.eq(values.quantity) &&
          old.discount.eq(values.discount) &&
          old.vatCode === values.vatCode,
        "Historical lines cannot be changed.",
      );
    } else
      await tx.purchaseOrderLine.update({
        where: { id: old.id },
        data: values,
      });
  }
  for (const old of stored.values())
    check(
      !old.cancelled && !old.receipts.length,
      "Historical lines cannot be removed.",
    );
  if (stored.size)
    await tx.purchaseOrderLine.deleteMany({
      where: { orderId: order.id, id: { in: [...stored.keys()] } },
    });
}

export function saveFormOrder(
  db: Database,
  actor: Actor,
  form: Form,
  production: boolean,
) {
  const {
    id,
    version,
    source,
    requestId,
    submit,
    lines,
    uploads,
    removeFiles,
    ...fields
  } = form;
  if (id && version)
    return mutate(
      db,
      actor,
      id,
      version,
      submit ? "SUBMIT" : "EDIT",
      async (tx, order) => {
        editable(actor, order);
        await updateFiles(tx, actor, order, uploads, removeFiles, production);
        await syncLines(tx, order, lines);
        const refreshed = await load(tx, actor, id);
        const changes = await editOrder(tx, actor, refreshed, fields);
        if (submit)
          await transition(tx, actor, await load(tx, actor, id), "submit");
        return { ...changes, lineCount: lines.length };
      },
    );
  return transaction(db, async (tx) => {
    check(
      lines.every((l) => !l.id),
      "New orders must contain new lines.",
    );
    const original = source ? await load(tx, actor, source.id) : undefined;
    if (original && original.version !== source?.version) conflict();
    const order = await createOrder(
      tx,
      actor,
      fields,
      lines,
      requestId,
      original?.orderNumber,
    );
    await updateFiles(tx, actor, order, uploads, removeFiles, production);
    if (!submit) return uploads.length ? load(tx, actor, order.id) : order;
    await transition(tx, actor, order, "submit");
    const result = await load(tx, actor, order.id);
    await audit(tx, actor, result, "SUBMIT", { previousStatus: "DRAFT" });
    return result;
  });
}
