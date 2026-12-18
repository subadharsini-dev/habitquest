import path from "node:path";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

export interface EmbeddedPgHandle {
  stop: () => Promise<void>;
  port: number;
  db: PGlite;
}

export async function startEmbeddedPgServer(
  dataDir?: string,
  port: number = 5432,
  options: { applyInitMigration?: boolean } = {}
): Promise<EmbeddedPgHandle> {
  const dir = dataDir ?? path.resolve(process.cwd(), "pglite-data");
  fs.mkdirSync(dir, { recursive: true });

  const db = await PGlite.create(dir);
  await db.waitReady;

  if (options.applyInitMigration) {
    const check = await db.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'User') AS exists;`
    );
    if (!check.rows[0]?.exists) {
      const migrationPath = path.resolve(
        process.cwd(),
        "prisma/migrations/0001_init/migration.sql"
      );
      if (fs.existsSync(migrationPath)) {
        const sql = fs.readFileSync(migrationPath, "utf8");
        await db.exec(sql);
        console.log("[HabitQuest DB] Applied initial PostgreSQL schema migration.");
      }
    }
  }

  const server = new PGLiteSocketServer({
    db,
    port,
    host: "127.0.0.1",
  });

  await server.start();
  console.log(`[HabitQuest DB] Embedded PostgreSQL wire server listening on 127.0.0.1:${port} (${dir})`);

  return {
    port,
    db,
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}
