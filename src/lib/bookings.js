// src/lib/bookings.js
// All booking operations: fetch slots, book a seat, generate ticket, cancel, waitlist

import { supabase } from './supabase';

// ─── TICKET GENERATION ────────────────────────────────────────────────────────

/**
 * Generate a readable ticket number
 * Format: {BUS_CODE}-{SEAT_NUM padded to 2}-{MMDD}
 * Example: A-07-0519  (Bus A, Seat 7, May 19)
 *
 * @param {string} busCode   - e.g. "BUS-A" → we extract "A"
 * @param {number} seatNum
 * @param {string} date      - ISO date string e.g. "2025-05-19"
 */
function generateTicketNumber(busCode, seatNum, date) {
  const letter = busCode.replace('BUS-', '').toUpperCase();
  const seat   = String(seatNum).padStart(2, '0');
  const d      = new Date(date);
  const mmdd   = String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  return `${letter}-${seat}-${mmdd}`;
}

/**
 * Generate a short readable unique code (4 chars, no confusing chars)
 * Uses DB function to guarantee uniqueness — fallback: generate client-side
 */
async function generateUniqueCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0,O,1,I,l
  let code = '';
  let isUnique = false;

  while (!isUnique) {
    code = Array.from({ length: 4 }, () =>
      chars[Math.floor(Math.random() * chars.length)]
    ).join('');

    const { data } = await supabase
      .from('bookings')
      .select('id')
      .eq('unique_code', code)
      .limit(1);

    isUnique = !data || data.length === 0;
  }

  return code;
}

// ─── TIME SLOTS ───────────────────────────────────────────────────────────────

/**
 * Fetch all available time slots for a given date (Mon-Fri only)
 * Returns slots with bus info and available seat count
 *
 * @param {string} date - ISO date e.g. "2025-05-19"
 */
export async function fetchSlotsForDate(date) {
  try {
    const { data, error } = await supabase
      .from('time_slots')
      .select(`
        id,
        departure_time,
        travel_date,
        available_seats,
        is_open,
        buses (
          id,
          bus_code,
          plate_number,
          total_seats,
          drivers (
            full_name
          )
        )
      `)
      .eq('travel_date', date)
      .eq('is_open', true)
      .order('departure_time', { ascending: true });

    if (error) throw error;

    // Attach real-time remaining seats
    const slotsWithCounts = await Promise.all(
      (data || []).map(async (slot) => {
        const { count } = await supabase
          .from('bookings')
          .select('id', { count: 'exact', head: true })
          .eq('time_slot_id', slot.id)
          .neq('status', 'cancelled');

        const booked = count || 0;
        const remaining = slot.buses.total_seats - booked;

        return {
          ...slot,
          bookedCount: booked,
          remainingSeats: Math.max(remaining, 0),
          isFull: remaining <= 0,
        };
      })
    );

    return { success: true, slots: slotsWithCounts };
  } catch (err) {
    console.error('Fetch slots error:', err);
    return { success: false, message: 'Could not load time slots.', slots: [] };
  }
}

/**
 * Get the next available weekday dates (Mon-Fri) from today
 * Returns array of date strings for the date picker
 */
export function getAvailableWeekdays(count = 7) {
  const dates = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);

  while (dates.length < count) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day >= 1 && day <= 5) {
      // Check if within shuttle hours (booking opens same day for next departure)
      dates.push(d.toISOString().split('T')[0]);
    }
  }

  // Also include today if it's a weekday and before 8:30 PM
  const now = new Date();
  const todayDay = now.getDay();
  const cutoffHour = 20; // 8pm cutoff for same-day booking

  if (todayDay >= 1 && todayDay <= 5 && now.getHours() < cutoffHour) {
    dates.unshift(now.toISOString().split('T')[0]);
  }

  return dates;
}

// ─── BOOKING ─────────────────────────────────────────────────────────────────

/**
 * Book a seat for a student on a given time slot
 *
 * @param {string} studentId
 * @param {string} timeSlotId
 * @returns {{ success: boolean, booking?: Object, message: string }}
 */
export async function bookSeat(studentId, timeSlotId) {
  try {
    // 1. Verify student exists
    const { data: student, error: sErr } = await supabase
      .from('students')
      .select('id, index_number, full_name, is_verified')
      .eq('id', studentId)
      .single();

    if (sErr || !student) return { success: false, message: 'Student not found.' };
    if (!student.is_verified) return { success: false, message: 'Account not verified.' };

    // 2. Fetch slot + bus info
    const { data: slot, error: slotErr } = await supabase
      .from('time_slots')
      .select(`
        id, departure_time, travel_date, is_open,
        buses ( id, bus_code, plate_number, total_seats )
      `)
      .eq('id', timeSlotId)
      .single();

    if (slotErr || !slot) return { success: false, message: 'Time slot not found.' };
    if (!slot.is_open) return { success: false, message: 'This time slot is closed.' };

    // 3. Check if student already booked this slot
    const { data: existingBooking } = await supabase
      .from('bookings')
      .select('id, ticket_number')
      .eq('student_id', studentId)
      .eq('time_slot_id', timeSlotId)
      .neq('status', 'cancelled')
      .single();

    if (existingBooking) {
      return {
        success: false,
        message: 'You already have a booking for this slot.',
        alreadyBooked: true,
        ticketNumber: existingBooking.ticket_number,
      };
    }

    // 4. Count confirmed bookings to find next seat
    const { count: bookedCount } = await supabase
      .from('bookings')
      .select('id', { count: 'exact', head: true })
      .eq('time_slot_id', timeSlotId)
      .neq('status', 'cancelled');

    const nextSeat = (bookedCount || 0) + 1;

    // 5. Check capacity — if full, add to waitlist
    if (nextSeat > slot.buses.total_seats) {
      const waitlistResult = await addToWaitlist(studentId, timeSlotId);
      return {
        success: false,
        isFull: true,
        waitlisted: waitlistResult.success,
        waitlistPosition: waitlistResult.position,
        message: waitlistResult.success
          ? `Slot is full. You're #${waitlistResult.position} on the waitlist.`
          : 'Slot is full and waitlist unavailable.',
      };
    }

    // 6. Generate ticket number and unique code
    const ticketNumber = generateTicketNumber(slot.buses.bus_code, nextSeat, slot.travel_date);
    const uniqueCode   = await generateUniqueCode();

    // 7. Insert booking
    const { data: booking, error: bookErr } = await supabase
      .from('bookings')
      .insert({
        student_id:    studentId,
        time_slot_id:  timeSlotId,
        seat_number:   nextSeat,
        ticket_number: ticketNumber,
        unique_code:   uniqueCode,
        status:        'confirmed',
      })
      .select()
      .single();

    if (bookErr) throw bookErr;

    // 8. Return full booking details for the ticket page
    return {
      success: true,
      message: 'Booking confirmed!',
      booking: {
        id:            booking.id,
        ticketNumber,
        uniqueCode,
        seatNumber:    nextSeat,
        busCode:       slot.buses.bus_code,
        plateNumber:   slot.buses.plate_number,
        departureTime: slot.departure_time,
        travelDate:    slot.travel_date,
        studentName:   student.full_name,
        indexNumber:   student.index_number,
        status:        'confirmed',
        bookedAt:      booking.booked_at,
      },
    };
  } catch (err) {
    console.error('Booking error:', err);
    return { success: false, message: err.message || 'Booking failed. Try again.' };
  }
}

/**
 * Cancel a booking and promote the first person on the waitlist
 *
 * @param {string} bookingId
 * @param {string} studentId - must match booking's student_id
 */
export async function cancelBooking(bookingId, studentId) {
  try {
    // 1. Fetch booking
    const { data: booking, error } = await supabase
      .from('bookings')
      .select('*, time_slots(*, buses(*))')
      .eq('id', bookingId)
      .eq('student_id', studentId)
      .single();

    if (error || !booking) return { success: false, message: 'Booking not found.' };
    if (booking.status === 'boarded') return { success: false, message: 'Cannot cancel — already boarded.' };

    // 2. Cancel the booking
    await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId);

    // 3. Promote first person on waitlist (if any)
    const { data: nextInLine } = await supabase
      .from('waitlist')
      .select('*, students(*)')
      .eq('time_slot_id', booking.time_slot_id)
      .eq('status', 'waiting')
      .order('position', { ascending: true })
      .limit(1)
      .single();

    if (nextInLine) {
      // Promote: create a booking for waitlisted student
      const promotedSeat = booking.seat_number;
      const ticketNumber = generateTicketNumber(
        booking.time_slots.buses.bus_code,
        promotedSeat,
        booking.time_slots.travel_date
      );
      const uniqueCode = await generateUniqueCode();

      await supabase.from('bookings').insert({
        student_id:    nextInLine.student_id,
        time_slot_id:  booking.time_slot_id,
        seat_number:   promotedSeat,
        ticket_number: ticketNumber,
        unique_code:   uniqueCode,
        status:        'confirmed',
      });

      // Mark as promoted in waitlist
      await supabase
        .from('waitlist')
        .update({ status: 'promoted' })
        .eq('id', nextInLine.id);

      // TODO: Send SMS notification to promoted student
      // await sendSMS(nextInLine.students.phone_number, `Great news! A seat opened up. Your ticket is ${ticketNumber}. Seat ${promotedSeat}.`);
    }

    return { success: true, message: 'Booking cancelled successfully.' };
  } catch (err) {
    console.error('Cancel error:', err);
    return { success: false, message: 'Cancellation failed. Try again.' };
  }
}

// ─── WAITLIST ─────────────────────────────────────────────────────────────────

/**
 * Add student to waitlist for a full slot
 */
async function addToWaitlist(studentId, timeSlotId) {
  try {
    // Get current waitlist length
    const { count } = await supabase
      .from('waitlist')
      .select('id', { count: 'exact', head: true })
      .eq('time_slot_id', timeSlotId)
      .eq('status', 'waiting');

    const position = (count || 0) + 1;

    const { error } = await supabase.from('waitlist').insert({
      student_id:    studentId,
      time_slot_id:  timeSlotId,
      position,
      status:        'waiting',
    });

    if (error) throw error;

    return { success: true, position };
  } catch (err) {
    console.error('Waitlist error:', err);
    return { success: false };
  }
}

// ─── STUDENT BOOKINGS ─────────────────────────────────────────────────────────

/**
 * Fetch all bookings for a student (today + upcoming)
 */
export async function fetchStudentBookings(studentId) {
  try {
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('bookings')
      .select(`
        id, ticket_number, unique_code, seat_number, status, booked_at,
        time_slots (
          departure_time, travel_date,
          buses ( bus_code, plate_number, drivers(full_name) )
        )
      `)
      .eq('student_id', studentId)
      .gte('time_slots.travel_date', today)
      .order('booked_at', { ascending: false });

    if (error) throw error;

    return { success: true, bookings: data || [] };
  } catch (err) {
    console.error('Fetch bookings error:', err);
    return { success: false, bookings: [], message: 'Could not load bookings.' };
  }
}

// ─── ADMIN / DRIVER ───────────────────────────────────────────────────────────

/**
 * Fetch all passengers for a specific bus on a given date
 * Used by driver's admin page
 *
 * @param {string} busId
 * @param {string} date
 */
export async function fetchPassengersForBus(busId, date) {
  try {
    const { data: slots, error: slotErr } = await supabase
      .from('time_slots')
      .select('id, departure_time')
      .eq('bus_id', busId)
      .eq('travel_date', date);

    if (slotErr) throw slotErr;

    const allPassengers = [];

    for (const slot of slots || []) {
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          id, ticket_number, unique_code, seat_number, status,
          students ( index_number, full_name, phone_number )
        `)
        .eq('time_slot_id', slot.id)
        .neq('status', 'cancelled')
        .order('seat_number', { ascending: true });

      if (error) throw error;

      allPassengers.push({
        slotId:        slot.id,
        departureTime: slot.departure_time,
        passengers:    data || [],
      });
    }

    return { success: true, slots: allPassengers };
  } catch (err) {
    console.error('Fetch passengers error:', err);
    return { success: false, slots: [], message: 'Could not load passenger list.' };
  }
}

/**
 * Driver marks a passenger as boarded by verifying their ticket number
 *
 * @param {string} ticketNumber - from the student's phone or ticket page
 * @param {string} driverId
 */
export async function markAsBoarded(ticketNumber, driverId) {
  try {
    // 1. Find booking by ticket number
    const { data: booking, error } = await supabase
      .from('bookings')
      .select('*, time_slots(*, buses(driver_id))')
      .eq('ticket_number', ticketNumber.toUpperCase().trim())
      .single();

    if (error || !booking) {
      return { success: false, message: 'Ticket not found. Check the number and try again.' };
    }

    // 2. Verify this bus belongs to the driver
    if (booking.time_slots.buses.driver_id !== driverId) {
      return { success: false, message: 'This ticket is not for your bus.' };
    }

    if (booking.status === 'boarded') {
      return { success: false, alreadyBoarded: true, message: 'Passenger already boarded.' };
    }

    if (booking.status === 'cancelled') {
      return { success: false, message: 'This booking was cancelled.' };
    }

    // 3. Mark as boarded
    await supabase
      .from('bookings')
      .update({ status: 'boarded' })
      .eq('id', booking.id);

    return {
      success: true,
      message: 'Passenger boarded!',
      passenger: {
        seatNumber:  booking.seat_number,
        ticketNumber: booking.ticket_number,
      },
    };
  } catch (err) {
    console.error('Board error:', err);
    return { success: false, message: 'Could not mark as boarded.' };
  }
}

/**
 * Driver fetches their assigned bus info
 */
export async function fetchDriverBus(driverId) {
  try {
    const { data, error } = await supabase
      .from('buses')
      .select('id, bus_code, plate_number, total_seats')
      .eq('driver_id', driverId)
      .eq('is_active', true)
      .single();

    if (error) throw error;
    return { success: true, bus: data };
  } catch (err) {
    return { success: false, message: 'No bus assigned to your account.' };
  }
}
