import { initializeRouting } from "./modules/departments/companyApproval.js";
import { createApp } from "./app.js";
import { readConfig } from "./config/env.js";
import { database } from "./lib/db.js";

async function start() {
  const config = readConfig(process.env);
  const db = database(config.DATABASE_URL);
  await db.$connect();
  await initializeRouting(db, process.env.PO_GENERAL_APPROVERS);
  const { app, store } = createApp(config, db);
  const server = app.listen(config.PORT, "127.0.0.1", () =>
    console.log("Procura API listening on port " + config.PORT),
  );
  server.on("error", () => {
    console.error("Cannot start API listener.");
    process.exit(1);
  });
  function stop() {
    server.close(() => {
      void store.shutdown().catch(() => {
        process.exitCode = 1;
      });
    });
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
start().catch(() => {
  console.error(
    "Unable to start API. Check server configuration and database access.",
  );
  process.exit(1);
});
