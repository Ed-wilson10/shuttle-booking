// src/pages/TicketPage.jsx
// THE most important page — student shows this to the driver
// Ticket number displayed VERY boldly. Clean, fast to scan.

import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import '../styles/ticket.css';

export default function TicketPage() {
  const location  = useNavigate();
  const navigate  = useNavigate();
  const { bookingId } = useParams();
  const state     = useLocation().state;

  const [booking, setBooking] = useState(state?.booking || null);
  const [loading, setLoading] = useState(!state?.booking);

  // If navigating directly (not via booking flow), fetch from DB
  useEffect(() => {
    if (!booking && bookingId) {
      fetchBooking(bookingId);
    }
  }, [bookingId]);

  async function fetchBooking(id) {
    setLoading(true);
    const { data, error } = await supabase
      .from('bookings')
      .select(`
        id, ticket_number, unique_code, seat_number, status, booked_at,
        time_slots (
          departure_time, travel_date,
          buses ( bus_code, plate_number, drivers(full_name) )
        ),
        students ( full_name, index_number )
      `)
      .eq('id', id)
      .single();

    setLoading(false);

    if (!error && data) {
      setBooking({
        id:            data.id,
        ticketNumber:  data.ticket_number,
        uniqueCode:    data.unique_code,
        seatNumber:    data.seat_number,
        status:        data.status,
        busCode:       data.time_slots.buses.bus_code,
        plateNumber:   data.time_slots.buses.plate_number,
        departureTime: data.time_slots.departure_time,
        travelDate:    data.time_slots.travel_date,
        studentName:   data.students.full_name,
        indexNumber:   data.students.index_number,
        driverName:    data.time_slots.buses.drivers?.full_name,
        bookedAt:      data.booked_at,
      });
    }
  }

  function formatTime(timeStr) {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':');
    const hour = parseInt(h);
    const ampm = hour < 12 ? 'AM' : 'PM';
    return `${hour > 12 ? hour - 12 : hour}:${m} ${ampm}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-GH', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    });
  }

  const statusColors = {
    confirmed: '#22c55e',
    boarded:   '#3b82f6',
    cancelled: '#ef4444',
    no_show:   '#f59e0b',
  };

  if (loading) {
    return (
      <div className="ticket-screen loading">
        <div className="ticket-spinner">Loading ticket...</div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="ticket-screen">
        <div className="ticket-not-found">
          <p>Ticket not found.</p>
          <button onClick={() => navigate('/my-bookings')}>← My Tickets</button>
        </div>
      </div>
    );
  }

  return (
    <div className="ticket-screen">
      <div className="ticket-wrap">

        {/* Status banner */}
        <div
          className="ticket-status-banner"
          style={{ background: statusColors[booking.status] || '#6b7280' }}
        >
          {booking.status.toUpperCase()}
        </div>

        {/* ── THE TICKET CARD ── */}
        <div className="ticket-card">

          {/* Header */}
          <div className="ticket-header">
            <span className="ticket-brand">🚌 ShuttleUCC</span>
            <span className="ticket-date">{formatDate(booking.travelDate)}</span>
          </div>

          <div className="ticket-divider dashed" />

          {/* THE BIG TICKET NUMBER — what the driver looks at */}
          <div className="ticket-main">
            <p className="ticket-label-sm">TICKET NUMBER</p>
            <div className="ticket-number-big">{booking.ticketNumber}</div>
            <p className="ticket-label-sm" style={{ marginTop: 16 }}>UNIQUE CODE</p>
            <div className="ticket-code">{booking.uniqueCode}</div>
          </div>

          <div className="ticket-divider dashed" />

          {/* Details grid */}
          <div className="ticket-details-grid">
            <div className="td-item">
              <span className="td-label">SEAT</span>
              <span className="td-value seat-num">{String(booking.seatNumber).padStart(2, '0')}</span>
            </div>
            <div className="td-item">
              <span className="td-label">BUS</span>
              <span className="td-value">{booking.busCode}</span>
            </div>
            <div className="td-item">
              <span className="td-label">DEPARTURE</span>
              <span className="td-value">{formatTime(booking.departureTime)}</span>
            </div>
            <div className="td-item">
              <span className="td-label">PLATE</span>
              <span className="td-value">{booking.plateNumber}</span>
            </div>
          </div>

          <div className="ticket-divider" />

          {/* Passenger */}
          <div className="ticket-passenger">
            <div className="passenger-name">{booking.studentName}</div>
            <div className="passenger-index">{booking.indexNumber}</div>
          </div>

          {booking.driverName && (
            <div className="ticket-driver">
              Driver: {booking.driverName}
            </div>
          )}
        </div>

        {/* Instructions */}
        <div className="ticket-instructions">
          <p>📋 Show this ticket to your driver when boarding.</p>
          <p>The driver will verify your <strong>Ticket Number</strong>.</p>
        </div>

        {/* Actions */}
        <div className="ticket-actions">
          <button
            className="ticket-action-btn secondary"
            onClick={() => navigate('/slots')}
          >
            Book Another
          </button>
          <button
            className="ticket-action-btn secondary"
            onClick={() => navigate('/my-bookings')}
          >
            My Tickets
          </button>
        </div>

      </div>
    </div>
  );
}
