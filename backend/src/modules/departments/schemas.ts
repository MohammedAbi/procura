import { z } from "zod";
const positive = z.int().positive().max(2147483647);
export const id = z.coerce.number().pipe(positive);
const name = z.string().trim().min(1);
const department = z.strictObject({ name: name.max(100) });
const centre = z.strictObject({
  name: name.max(150),
  code: z.string().trim().min(1).max(200),
  departmentId: positive,
});
const status = z.strictObject({ version: positive, active: z.boolean() });
export const changes = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("department"), data: department }),
  z.strictObject({ kind: z.literal("centre"), data: centre }),
  z.strictObject({
    kind: z.literal("editDepartment"),
    id: positive,
    data: department.extend({ version: positive }),
  }),
  z.strictObject({
    kind: z.literal("editCentre"),
    id: positive,
    data: centre.extend({ version: positive }),
  }),
  z.strictObject({
    kind: z.literal("departmentStatus"),
    id: positive,
    data: status,
  }),
  z.strictObject({
    kind: z.literal("centreStatus"),
    id: positive,
    data: status,
  }),
]);
export type Change = z.infer<typeof changes>;
