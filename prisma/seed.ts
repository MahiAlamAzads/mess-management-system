import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function dateUTC(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "ChangeMe123!";
  const adminName = process.env.ADMIN_NAME || "Mess Manager";

  await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: {
      name: adminName,
      passwordHash: hashPassword(adminPassword),
    },
    create: {
      email: adminEmail,
      name: adminName,
      passwordHash: hashPassword(adminPassword),
    },
  });

  // Ensure default configurable mess month exists
  const existingPeriod = await prisma.messPeriod.findFirst({
    where: { isActive: true },
  });

  if (!existingPeriod) {
    await prisma.messPeriod.create({
      data: {
        name: "December 2026",
        startDate: dateUTC("2026-12-01"),
        endDate: dateUTC("2026-12-31"),
        isActive: true,
        notes: "Monthly billing period (1 Dec – 31 Dec 2026)",
      },
    });
  }

  // Only seed demo members/transactions when SEED_DEMO=true is explicitly passed
  const memberCount = await prisma.member.count();
  if (process.env.SEED_DEMO === "true" && memberCount === 0) {
    const mahi = await prisma.member.create({
      data: {
        fullName: "Mahi Alam",
        phone: "01711-000101",
        joiningDate: dateUTC("2026-12-01"),
        status: "ACTIVE",
        initialBalance: 0,
      },
    });

    const raju = await prisma.member.create({
      data: {
        fullName: "Raju",
        phone: "01711-000102",
        joiningDate: dateUTC("2026-12-01"),
        status: "ACTIVE",
        initialBalance: 0,
      },
    });

    const sakib = await prisma.member.create({
      data: {
        fullName: "Sakib",
        phone: "01711-000103",
        joiningDate: dateUTC("2026-12-01"),
        status: "ACTIVE",
        initialBalance: 0,
      },
    });

    const hasan = await prisma.member.create({
      data: {
        fullName: "Hasan",
        phone: "01711-000104",
        joiningDate: dateUTC("2026-12-01"),
        status: "ACTIVE",
        initialBalance: 0,
      },
    });

    // Deposits (টাকা জমা)
    await prisma.deposit.createMany({
      data: [
        {
          memberId: mahi.id,
          amount: 2000,
          date: dateUTC("2026-12-02"),
          paymentMethod: "CASH",
          description: "December mess advance deposit",
        },
        {
          memberId: raju.id,
          amount: 1500,
          date: dateUTC("2026-12-02"),
          paymentMethod: "BKASH",
          reference: "BKX92841",
          description: "December mess deposit via bKash",
        },
        {
          memberId: sakib.id,
          amount: 1000,
          date: dateUTC("2026-12-02"),
          paymentMethod: "NAGAD",
          reference: "NGD44120",
          description: "December mess deposit",
        },
        {
          memberId: hasan.id,
          amount: 1200,
          date: dateUTC("2026-12-01"),
          paymentMethod: "CASH",
          description: "Opening month deposit",
        },
      ],
    });

    // Daily Expenses
    await prisma.dailyExpense.createMany({
      data: [
        { memberId: mahi.id, amount: 700, date: dateUTC("2026-12-01"), note: "Weekly bazar & meals" },
        { memberId: raju.id, amount: 120, date: dateUTC("2026-12-01"), note: "Daily meals" },
        { memberId: sakib.id, amount: 140, date: dateUTC("2026-12-01"), note: "Daily meals" },
        { memberId: hasan.id, amount: 110, date: dateUTC("2026-12-01"), note: "Daily meals" },
        { memberId: mahi.id, amount: 50, date: dateUTC("2026-12-02"), note: "Lunch & dinner" },
        { memberId: raju.id, amount: 40, date: dateUTC("2026-12-02"), note: "Daily meals" },
        { memberId: sakib.id, amount: 60, date: dateUTC("2026-12-02"), note: "Daily meals" },
        { memberId: hasan.id, amount: 30, date: dateUTC("2026-12-02"), note: "Daily meals" },
      ],
    });

    // Fines (জরিমানা)
    await prisma.fine.create({
      data: {
        memberId: mahi.id,
        amount: 100,
        reason: "Late utility contribution",
        date: dateUTC("2026-12-02"),
        status: "UNPAID",
      },
    });

    const rajuFine = await prisma.fine.create({
      data: {
        memberId: raju.id,
        amount: 100,
        reason: "Late payment",
        date: dateUTC("2026-12-01"),
        status: "PARTIAL",
      },
    });

    await prisma.finePayment.create({
      data: {
        fineId: rajuFine.id,
        memberId: raju.id,
        amount: 50,
        date: dateUTC("2026-12-02"),
        paymentMethod: "CASH",
        note: "Partial payment",
      },
    });

    const sakibFine = await prisma.fine.create({
      data: {
        memberId: sakib.id,
        amount: 50,
        reason: "Mess rule violation",
        date: dateUTC("2026-12-01"),
        status: "PAID",
      },
    });

    await prisma.finePayment.create({
      data: {
        fineId: sakibFine.id,
        memberId: sakib.id,
        amount: 50,
        date: dateUTC("2026-12-02"),
        paymentMethod: "CASH",
        note: "Paid in full",
      },
    });

    // Shared Mess Expenses & Other Income
    await prisma.otherTransaction.createMany({
      data: [
        {
          type: "EXPENSE",
          title: "DESCO Electricity Bill",
          amount: 850,
          date: dateUTC("2026-12-01"),
          category: "ELECTRICITY",
          description: "Prepaid meter recharge for December",
          paidByMemberId: mahi.id,
        },
        {
          type: "EXPENSE",
          title: "Fiber Broadband Internet",
          amount: 600,
          date: dateUTC("2026-12-01"),
          category: "INTERNET",
          description: "Monthly 50 Mbps WiFi bill",
          paidByMemberId: raju.id,
        },
        {
          type: "EXPENSE",
          title: "Kitchen Gas Cylinder",
          amount: 450,
          date: dateUTC("2026-12-02"),
          category: "GAS",
          description: "Shared LPG gas contribution",
          paidByMemberId: hasan.id,
        },
        {
          type: "INCOME",
          title: "Guest Meal Contribution",
          amount: 200,
          date: dateUTC("2026-12-02"),
          category: "OTHER_INCOME",
          description: "Visitor lunch contribution to mess fund",
        },
      ],
    });
  }

  console.log(`Seed complete. Admin account ready: ${adminEmail}`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
