import { PrismaClient } from "@prisma/client";
import { ensureReferenceCatalog } from "../src/lib/catalog.js";

async function main() {
  const prisma = new PrismaClient();
  try {
    await ensureReferenceCatalog(prisma);
    console.log("Seeded HabitQuest achievements and reward shop catalog.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
