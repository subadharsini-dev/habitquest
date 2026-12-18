import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const TEST_PG_PORT = 55000 + (process.pid % 4000);
export const TEST_PG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "habitquest-test-pg-"));
process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${TEST_PG_PORT}/habitquest?schema=public&connection_limit=1&sslmode=disable`;
process.env.JWT_SECRET = "test-secret-key";
