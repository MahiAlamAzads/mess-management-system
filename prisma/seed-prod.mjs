import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "crypto";

const prisma = new PrismaClient();

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  const adminName = process.env.ADMIN_NAME || "Mess Manager";

  if (adminEmail && adminPassword) {
    const existingAdminCount = await prisma.adminUser.count();
    if (existingAdminCount === 0) {
      await prisma.adminUser.create({
        data: {
          email: adminEmail,
          name: adminName,
          passwordHash: hashPassword(adminPassword),
        },
      });
      console.log(`Initialized admin account: ${adminEmail}`);
    } else {
      console.log("Admin account already exists; skipping bootstrap.");
    }
  }

  const periodCount = await prisma.messPeriod.count();
  if (periodCount === 0) {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const startDate = new Date(Date.UTC(year, month, 1));
    const endDate = new Date(Date.UTC(year, month + 1, 0));
    const label = new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(startDate);

    await prisma.messPeriod.create({
      data: {
        name: label,
        startDate,
        endDate,
        isActive: true,
        notes: "Default monthly billing period",
      },
    });
    console.log(`Initialized default billing period: ${label}`);
  }
}

main()
  .catch((err) => {
    console.error("Bootstrap seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
