// src/pages/BookingPage.jsx
// Confirms booking details before student finalises

import { useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { bookSeat } from '../lib/bookings';
import '../styles/booking.css';

export default function BookingPage() {
  const { slotId }   = useParams();
  const location     = useLocation();
  const navigate     = useNavigate();
  const { student }  = useAuth();

  const slot = location.state?.slot;

  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  function formatTime(timeStr) {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':');
    const hour = parseInt(h);
    const ampm = hour < 12 ? 'AM' : 'PM';
    const display = hour > 12 ? hour - 12 : hour;
    return `${display}:${m} ${ampm}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-GH', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
  }

  async function handleConfirmBooking() {
    setLoading(true);
    setError('');

    const result = await bookSeat(student.id, slotId);
    setLoading(false);

    if (result.success) {
      navigate(`/ticket/${result.booking.id}`, {
        state: { booking: result.booking },
        replace: true,
      });
    } else if (result.alreadyBooked) {
      setError(`You already booked this slot. Ticket: ${result.ticketNumber}`);
    } else if (result.isFull && result.waitlisted) {
      setError(`Bus is full. You're #${result.waitlistPosition} on the waitlist.`);
    } else {
      setError(result.message);
    }
  }

  if (!slot) {
    return (
      <div className="booking-screen">
        <div className="booking-error-page">
          <p>Slot information missing.</p>
          <button onClick={() => navigate('/slots')}>← Back to slots</button>
        </div>
      </div>
    );
  }

  return (
    <div className="booking-screen">
      <button className="back-btn" onClick={() => navigate('/slots')}>← Back</button>

      <div className="booking-card">
        <h1 className="booking-title">Confirm Your Booking</h1>

        <div className="booking-details">
          <div className="detail-row">
            <span className="detail-label">Date</span>
            <span className="detail-value">{formatDate(slot.travel_date)}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Departure</span>
            <span className="detail-value highlight">{formatTime(slot.departure_time)}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Bus</span>
            <span className="detail-value">{slot.buses?.bus_code} · {slot.buses?.plate_number}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Driver</span>
            <span className="detail-value">{slot.buses?.drivers?.full_name || 'TBA'}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Seats left</span>
            <span className="detail-value">{slot.remainingSeats}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Passenger</span>
            <span className="detail-value">{student?.fullName}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Index</span>
            <span className="detail-value">{student?.indexNumber}</span>
          </div>
        </div>

        <div className="booking-note">
          Your seat will be auto-assigned. A ticket number will be generated instantly.
        </div>

        {error && <div className="booking-error">{error}</div>}

        <button
          className="confirm-btn"
          onClick={handleConfirmBooking}
          disabled={loading}
        >
          {loading ? 'Booking...' : '🎟 Confirm & Get Ticket'}
        </button>
      </div>
    </div>
  );
}
