# 🚌 ShuttleUCC — Seat Booking System

A full shuttle booking system for UCC students. Built with React + Supabase + Hubtel SMS.

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | React 18 + JSX + React Router v6 |
| Backend / DB | Supabase (PostgreSQL + Auth + RLS) |
| SMS / OTP | Hubtel SMS Ghana |
| Password hashing | bcryptjs |
| Build tool | Vite |

---

## Project Structure

```
src/
├── context/
│   └── AuthContext.jsx       ← Global auth state (student + driver sessions)
├── lib/
│   ├── supabase.js           ← Supabase client
│   ├── auth.js               ← Register, login, OTP send/verify, driver login
│   └── bookings.js           ← Fetch slots, book seat, cancel, admin, waitlist
├── pages/
│   ├── RegisterPage.jsx
│   ├── LoginPage.jsx
│   ├── OTPPage.jsx           ← Works for registration verify AND 2FA login
│   ├── SlotsPage.jsx         ← Date picker + slot cards
│   ├── BookingPage.jsx       ← Confirm booking
│   ├── TicketPage.jsx        ← BIG TICKET — student shows to driver
│   ├── MyBookingsPage.jsx    ← List + cancel bookings
│   ├── DriverLoginPage.jsx
│   └── AdminPage.jsx         ← Passenger list + ticket verification
├── styles/
│   ├── auth.css
│   ├── slots.css
│   ├── booking.css           ← Also contains admin + my-bookings styles
│   └── ticket.css
└── App.jsx                   ← Routing + route guards
```

---

## Setup Guide

### 1. Clone and install

```bash
git clone <your-repo>
cd shuttle-booking
npm install
```

### 2. Set up Supabase

1. Go to [supabase.com](https://supabase.com) → Create a new project
2. Go to **SQL Editor** → paste and run the entire `supabase_schema.sql` file
3. Go to **Settings → API** and copy:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public` key → `VITE_SUPABASE_ANON_KEY`

### 3. Set up Hubtel SMS

1. Go to [hubtel.com](https://hubtel.com) → Create a developer account
2. Get your **Client ID** and **Client Secret**
3. Register a **Sender ID** (e.g. `ShuttleUCC`) — takes 24-48hrs to approve
4. While waiting, use a test number or their sandbox

### 4. Configure environment

```bash
cp .env.example .env
# Edit .env with your actual values
```

### 5. Add initial data to Supabase

Run this in the Supabase SQL Editor after setting up schema:

```sql
-- First, create a driver account (hash password separately or use a setup script)
-- Password hashing should be done via your backend/Edge Function
-- For testing, you can insert a pre-hashed password

-- Example: password = "driver123"
INSERT INTO drivers (full_name, phone_number, email, password_hash)
VALUES (
  'Kofi Mensah',
  '0241234567',
  'kofi@ucc.edu.gh',
  '$2a$12$...'  -- bcrypt hash of your test password
);

-- Assign driver to a bus
UPDATE buses SET driver_id = (SELECT id FROM drivers WHERE email = 'kofi@ucc.edu.gh')
WHERE bus_code = 'BUS-A';

-- Create time slots for today (run this daily or automate it)
INSERT INTO time_slots (bus_id, departure_time, travel_date, available_seats)
SELECT id, '06:00', CURRENT_DATE, total_seats FROM buses WHERE bus_code = 'BUS-A';

INSERT INTO time_slots (bus_id, departure_time, travel_date, available_seats)
SELECT id, '07:00', CURRENT_DATE, total_seats FROM buses WHERE bus_code = 'BUS-B';

INSERT INTO time_slots (bus_id, departure_time, travel_date, available_seats)
SELECT id, '08:00', CURRENT_DATE, total_seats FROM buses WHERE bus_code = 'BUS-C';
```

### 6. Run the app

```bash
npm run dev
```

---

## Key Flows

### Student Flow
```
Register (index + name + phone + password)
    ↓
OTP sent via Hubtel SMS → Verify
    ↓
Login (index + password) → OTP 2FA → Verify
    ↓
Pick date → Pick time slot → Confirm booking
    ↓
TICKET PAGE (big ticket number + seat + bus + code)
    ↓
Show to driver → Boarded ✅
```

### Driver Flow
```
Driver login (email + password)
    ↓
Admin page → pick date
    ↓
See all passengers per slot (seat | ticket | code | name | index | status)
    ↓
Type ticket number in verify box → press Verify
    ↓
"✅ Passenger boarded! Seat 07"
```

---

## Ticket Format

```
A-07-0519
│  │  └── Date: May 19 (MMDD)
│  └───── Seat number (padded)
└──────── Bus letter (A, B, C)
```

Unique Code: `X9K2` (4 chars, no confusing chars like 0/O/I/l)

---

## Waitlist Logic

When a slot is full:
1. Student is added to waitlist with a position number
2. If someone cancels, the #1 person on the waitlist gets their seat automatically
3. They get the cancelled student's exact seat number + a fresh ticket + unique code
4. (Optional) SMS notification to the promoted student — see `cancelBooking()` in `bookings.js`

---

## Security Notes

- Passwords are hashed with bcrypt (salt rounds: 12)
- OTPs expire after 10 minutes and are single-use
- Row Level Security (RLS) is enabled — students can only see their own data
- Driver operations use the driver_id check (a driver can only board passengers on their bus)
- Service role key is NEVER exposed to the client — keep it in Edge Functions only

---

## Automating Daily Time Slots

You'll want to auto-create time slots every weekday morning. Options:
1. **Supabase Edge Function** + cron (built-in cron jobs in Supabase Pro)
2. **GitHub Actions** on a schedule
3. **Manual** for the presentation (just insert slots in SQL Editor the morning of)

---

## Flutter Mobile App

The Flutter version will share the same Supabase backend. Just use:
- `supabase_flutter` package
- Same DB schema, same tables
- Call the same Supabase endpoints
- Hubtel SMS stays the same (phone-based OTP)
