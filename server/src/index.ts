import "dotenv/config";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { startEmbeddedPgServer, type EmbeddedPgHandle } from "./lib/pglite-server.js";
import { ensureReferenceCatalog } from "./lib/catalog.js";

async function bootstrap() {
  let pgHandle: EmbeddedPgHandle | null = null;

  if (process.env.USE_EMBEDDED_PG === "true") {
    const port = Number(process.env.PG_PORT || 5432);
    pgHandle = await startEmbeddedPgServer(undefined, port, {
      applyInitMigration: true,
    });
  }

  await ensureReferenceCatalog(prisma);

  const app = createApp();
  const port = Number(process.env.PORT || 4000);
  const server = app.listen(port, () => {
    console.log(`[HabitQuest API] Running on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await prisma.$disconnect();
    if (pgHandle) await pgHandle.stop();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("Failed to start HabitQuest server:", err);
  process.exit(1);
});
