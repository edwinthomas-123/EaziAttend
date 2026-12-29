# EaziAttend (`by EaziBusiness`)

Multi-tenant, mobile-first **Staff Attendance, Leave Management, and Automatic Salary Calculation PWA** for small and medium businesses in India.

## Features
- **Anti-Proxy Phone QR Check-In / Out**:
  - Rotating HMAC-SHA256 QR tokens on `/kiosk` (refreshes every 30–60s; optional static shop QR).
  - Phone camera QR scanning (`html5-qrcode`) + Haversine GPS geofencing + bound device ID fingerprinting + optional compressed selfie proof.
  - Instant Punch-In / Break / Punch-Out tracking with live ticking timer.
- **Leave Management**: Apply for Paid, Casual, Sick, Unpaid, or Half-Day leave; 1-tap Approve/Reject with comments.
- **Automatic Salary Calculation Engine**:
  - Supports `MONTHLY_FIXED`, `DAILY_WAGE`, and `HOURLY_RATE`.
  - Configurable shift timings, grace minutes, late penalty rules (`THREE_LATES_HALF_DAY`, `FLAT_PER_LATE`, `PER_MINUTE`), half-day hour thresholds, overtime multipliers, paid holidays, weekly offs, and advance/loan deductions.
- **Payslips & Reports**:
  - 1-tap Monthly Payslip PDF download (`jspdf`).
  - WhatsApp salary summary share (`wa.me`).
  - Excel (`.xlsx`) & CSV payroll register export (`xlsx`).
  - Immutable Audit Log for manual attendance overrides and device resets.
- **Multi-Tenant Roles**: `SUPER_ADMIN`, `OWNER`, `MANAGER`, `EMPLOYEE`.
- **Cost-Optimized PostgreSQL Schema**: Bounded `MonthlyPayrollSummary` (1 row per employee per month) + 1 `AttendanceRecord` per employee per day.

## Quick Start

1. **Configure PostgreSQL** (Neon, Supabase, or local Postgres) in `.env`:
   ```env
   DATABASE_URL="postgresql://..."
   DIRECT_URL="postgresql://..."
   AUTH_SECRET="your-32-char-secret"
   ```
2. **Push schema & seed demo data**:
   ```bash
   npx prisma db push
   npm run db:seed
   ```
3. **Run development server**:
   ```bash
   npm run dev
   ```
4. **Run unit tests**:
   ```bash
   npm test
   ```
