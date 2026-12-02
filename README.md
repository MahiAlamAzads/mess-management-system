# MessKhata — Mess Management System

A modern, responsive **Mess Management System** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, and **Prisma ORM** — designed for managing shared living expenses in Bangladesh with **Bangladeshi Taka (`৳`)** support.

## Features

- **Dashboard**: Real-time summary cards (total members, deposits, expenses, fines collected, remaining mess fund, today's expenses, current month's expenses), interactive charts with accessible data-table toggles, and individual member balances.
- **Member Management**: Add, edit, activate/deactivate, or safely remove members; individual member profiles with complete ledger breakdown (`Opening + Deposits − Daily Spending − Outstanding Fines = Available Balance`) and running balance history.
- **Daily Expense Management**: Fast **one-screen batch entry** for all active members on any selected date with live auto-calculated daily totals, previous/next/today date navigation, duplicate-entry protection, multiple entries per member per date when confirmed, and monthly history.
- **Member Deposits (টাকা জমা)**: Track Cash, bKash, Nagad, Rocket, Bank, and other deposits with edit/delete authorization and member-wise totals.
- **Fine Management (জরিমানা)**: Assign fines with reasons, track Unpaid/Partial/Paid status, collect **partial or full** fine payments, and inspect per-fine payment history.
- **Shared Expenses & Other Income**: Record grocery shopping, electricity, gas, internet, water, cleaning, maintenance, rent, and miscellaneous income with optional payer attribution.
- **Centralized Transaction History**: Unified ledger filterable by exact date, month/billing period, member, transaction type, and search text.
- **Monthly & Period Reports**: View period-wise financial statements and export cleanly to **PDF** and **Excel (`.xlsx`)**.
- **Configurable Mess Months**: Define standard calendar months or custom billing cycles (e.g., 25th to 24th) with automatic balance carry-forward.
- **Admin Authentication & Dark/Light Mode**: Secure signed `HttpOnly` session cookies (`scrypt` password hashing) and system-aware Light/Dark/System theme switching.

## Quick Start

1. **Configure Environment**
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` in `.env` to point to your PostgreSQL database (or start Postgres with `docker compose up -d`).

2. **Install Dependencies & Sync Database**
   ```bash
   npm install
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```

3. **Run Development Server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and sign in with the seeded admin account from `.env` (default: `admin@mess.local` / `MessAdmin123!`).
