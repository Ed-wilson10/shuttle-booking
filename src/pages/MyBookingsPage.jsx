// src/pages/MyBookingsPage.jsx

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchStudentBookings, cancelBooking } from '../lib/bookings';
import '../styles/bookings.css';

export default function MyBookingsPage() {
  const navigate = useNavigate();
  const { student } = useAuth();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [cancelling, setCancelling] = useState(null);

  useEffect(() => { loadBookings(); }, []);

  async function loadBookings() {
    setLoading(true);
    const result = await fetchStudentBookings(student.id);
    setLoading(false);
    if (result.success) setBookings(result.bookings);
  }

  async function handleCancel(bookingId) {
    if (!window.confirm('Cancel this booking?')) return;
    setCancelling(bookingId);
    await cancelBooking(bookingId, student.id);
    setCancelling(null);
    loadBookings(); // Refresh
  }

  function formatTime(t) {
    if (!t) return '';
    const [h, m] = t.split(':');
    const hr = parseInt(h);
    return `${hr > 12 ? hr - 12 : hr}:${m} ${hr < 12 ? 'AM' : 'PM'}`;
  }

  function formatDate(d) {
    if (!d) return '';
    return new Date(d + 'T00:00:00').toLocaleDateString('en-GH', {
      weekday: 'short', month: 'short', day: 'numeric',
    });
  }

  const statusLabel = {
    confirmed: '✅ Confirmed',
    boarded:   '🚌 Boarded',
    cancelled: '❌ Cancelled',
    no_show:   '⚠️ No Show',
  };

  return (
    <div className="mybookings-screen">
      <header className="mybookings-header">
        <button onClick={() => navigate('/slots')} className="back-btn">← Back</button>
        <h1>My Tickets</h1>
      </header>

      {loading && <div className="bookings-loading">Loading...</div>}

      {!loading && bookings.length === 0 && (
        <div className="bookings-empty">
          <p>No upcoming bookings.</p>
          <button onClick={() => navigate('/slots')} className="book-now-btn">
            Book a shuttle →
          </button>
        </div>
      )}

      <div className="bookings-list">
        {bookings.map(b => (
          <div
            key={b.id}
            className={`booking-item status-${b.status}`}
          >
            <div className="bi-left" onClick={() => navigate(`/ticket/${b.id}`)}>
              <div className="bi-ticket">{b.ticket_number}</div>
              <div className="bi-info">
                {formatDate(b.time_slots?.travel_date)} · {formatTime(b.time_slots?.departure_time)}
              </div>
              <div className="bi-bus">
                {b.time_slots?.buses?.bus_code} · Seat {String(b.seat_number).padStart(2,'0')}
              </div>
              <div className={`bi-status status-${b.status}`}>
                {statusLabel[b.status] || b.status}
              </div>
            </div>

            <div className="bi-right">
              {b.status === 'confirmed' && (
                <button
                  className="cancel-btn"
                  onClick={() => handleCancel(b.id)}
                  disabled={cancelling === b.id}
                >
                  {cancelling === b.id ? '...' : 'Cancel'}
                </button>
              )}
              {b.status === 'confirmed' && (
                <button
                  className="view-btn"
                  onClick={() => navigate(`/ticket/${b.id}`)}
                >
                  View
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
