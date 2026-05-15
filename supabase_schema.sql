-- ============================================================
-- SHUTTLE BOOKING SYSTEM - SUPABASE SCHEMA
-- Run this entire file in your Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- STUDENTS TABLE
-- ============================================================
CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  index_number TEXT UNIQUE NOT NULL,         -- e.g. UCC/CS/20/0042
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,                -- used for SMS OTP
  password_hash TEXT NOT NULL,               -- bcrypt hashed
  is_verified BOOLEAN DEFAULT FALSE,         -- true after OTP verified
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- DRIVERS TABLE
-- ============================================================
CREATE TABLE drivers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- BUSES TABLE
-- ============================================================
CREATE TABLE buses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bus_code TEXT UNIQUE NOT NULL,             -- e.g. BUS-A, BUS-B
  plate_number TEXT NOT NULL,
  total_seats INTEGER NOT NULL DEFAULT 30,
  driver_id UUID REFERENCES drivers(id),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TIME SLOTS TABLE
-- Each slot = a bus departure for a specific date + time
-- ============================================================
CREATE TABLE time_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bus_id UUID NOT NULL REFERENCES buses(id),
  departure_time TIME NOT NULL,              -- e.g. 06:00, 07:00, 08:00
  travel_date DATE NOT NULL,                 -- e.g. 2025-05-19
  available_seats INTEGER NOT NULL,
  is_open BOOLEAN DEFAULT TRUE,              -- admin can close a slot
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(bus_id, departure_time, travel_date)
);

-- ============================================================
-- BOOKINGS TABLE
-- ============================================================
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES students(id),
  time_slot_id UUID NOT NULL REFERENCES time_slots(id),
  seat_number INTEGER NOT NULL,              -- auto-assigned in order
  ticket_number TEXT UNIQUE NOT NULL,        -- readable, e.g. UCC-A7-042
  unique_code TEXT UNIQUE NOT NULL,          -- short readable code e.g. X9K2
  status TEXT NOT NULL DEFAULT 'confirmed'   -- confirmed | cancelled | boarded | no_show
    CHECK (status IN ('confirmed', 'cancelled', 'boarded', 'no_show')),
  booked_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, time_slot_id)           -- one booking per slot per student
);

-- ============================================================
-- OTP TABLE
-- ============================================================
CREATE TABLE otps (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone_number TEXT NOT NULL,
  otp_code TEXT NOT NULL,                    -- 6-digit code
  expires_at TIMESTAMPTZ NOT NULL,           -- 10 min window
  used BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- WAITLIST TABLE
-- Stores next-in-line when a slot is full
-- ============================================================
CREATE TABLE waitlist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES students(id),
  time_slot_id UUID NOT NULL REFERENCES time_slots(id),
  position INTEGER NOT NULL,                 -- 1 = first in line
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'promoted', 'expired')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, time_slot_id)
);

-- ============================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================
CREATE INDEX idx_bookings_student ON bookings(student_id);
CREATE INDEX idx_bookings_slot ON bookings(time_slot_id);
CREATE INDEX idx_bookings_ticket ON bookings(ticket_number);
CREATE INDEX idx_timeslots_date ON time_slots(travel_date);
CREATE INDEX idx_otps_phone ON otps(phone_number);
CREATE INDEX idx_waitlist_slot ON waitlist(time_slot_id, position);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE waitlist ENABLE ROW LEVEL SECURITY;

-- Students can only read/update their own data
CREATE POLICY "Students read own data"
  ON students FOR SELECT
  USING (id = auth.uid());

-- Students can read their own bookings
CREATE POLICY "Students read own bookings"
  ON bookings FOR SELECT
  USING (student_id = auth.uid());

-- Anyone can read time slots (to see available buses)
CREATE POLICY "Anyone reads time slots"
  ON time_slots FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Drivers bypass RLS via service role key (used server-side)

-- ============================================================
-- FUNCTIONS
-- ============================================================

-- Auto-assign next available seat in a slot
CREATE OR REPLACE FUNCTION get_next_seat(slot_id UUID)
RETURNS INTEGER AS $$
DECLARE
  next_seat INTEGER;
  total INTEGER;
BEGIN
  SELECT total_seats INTO total
  FROM time_slots ts
  JOIN buses b ON b.id = ts.bus_id
  WHERE ts.id = slot_id;

  SELECT COALESCE(MAX(seat_number), 0) + 1
  INTO next_seat
  FROM bookings
  WHERE time_slot_id = slot_id
    AND status != 'cancelled';

  IF next_seat > total THEN
    RAISE EXCEPTION 'No seats available';
  END IF;

  RETURN next_seat;
END;
$$ LANGUAGE plpgsql;

-- Generate readable unique code (4 chars, no confusing chars like 0/O/I/l)
CREATE OR REPLACE FUNCTION generate_unique_code()
RETURNS TEXT AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code TEXT := '';
  i INTEGER;
  is_unique BOOLEAN := FALSE;
BEGIN
  WHILE NOT is_unique LOOP
    code := '';
    FOR i IN 1..4 LOOP
      code := code || substr(chars, floor(random() * length(chars) + 1)::int, 1);
    END LOOP;
    SELECT NOT EXISTS (SELECT 1 FROM bookings WHERE unique_code = code) INTO is_unique;
  END LOOP;
  RETURN code;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- SEED DATA - Buses and sample time slots
-- Run AFTER inserting drivers
-- ============================================================

-- Sample buses (update driver_id after creating drivers)
INSERT INTO buses (bus_code, plate_number, total_seats) VALUES
  ('BUS-A', 'GR-1234-24', 30),
  ('BUS-B', 'GR-5678-24', 30),
  ('BUS-C', 'GR-9012-24', 45);

-- ============================================================
-- NOTES FOR BACKEND DEV:
-- 1. Ticket number format: {BUS_CODE}-{SEAT_NUM}-{DATE_SHORT}
--    e.g. A-07-0519 (Bus A, Seat 7, May 19)
-- 2. Always use service role key for admin/driver operations
-- 3. OTP expires in 10 minutes - enforce in app logic
-- 4. Waitlist promotion happens server-side via Edge Function
-- ============================================================
