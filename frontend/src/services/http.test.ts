import { afterEach, expect, it, vi } from "vitest";
import { client, endSession, session, type User } from "./http";

const user: User = {
  id: 1,
  username: "Tester",
  displayName: "Tester",
  department: { id: 2, name: "Lab" },
  roles: ["Employee"],
  permissions: ["orders.read.own"],
};
function populate() {
  client.setQueryData(["session"], user);
  for (const name of [
    "orders",
    "administration",
    "exchange-rates",
    "quotations",
    "shipments",
    "new-module",
  ])
    client.setQueryData([name, "detail"], "private");
}
afterEach(() => {
  client.clear();
  vi.unstubAllGlobals();
});
it("clears every protected cache on logout", () => {
  populate();
  endSession();
  expect(client.getQueriesData({})).toEqual([[["session"], null]]);
});
it.each([null, { ...user, id: 2 }, { ...user, permissions: [] }])(
  "drops protected data when the session expires or access changes (%#)",
  async (next) => {
    populate();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ data: next }, { status: next ? 200 : 401 }),
        ),
    );
    await client.fetchQuery({
      queryKey: ["session"],
      queryFn: ({ signal }) => session(signal),
    });
    expect(client.getQueriesData({})).toEqual([[["session"], next]]);
  },
);
it("keeps caches on a routine session refresh", async () => {
  populate();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ data: user })),
  );
  await session(new AbortController().signal);
  expect(client.getQueryData(["orders", "detail"])).toBe("private");
});
