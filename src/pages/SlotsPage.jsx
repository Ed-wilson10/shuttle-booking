// src/pages/SlotsPage.jsx
// Student picks a travel date and then a time slot / bus

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchSlotsForDate, getAvailableWeekdays } from '../lib/bookings';
import '../styles/slots.css';

export default function SlotsPage() {
  const navigate = useNavigate();
  const { student, logoutStudent } = useAuth();

  const weekdays       = getAvailableWeekdays(7);
  const [selectedDate, setSelectedDate] = useState(weekdays[0] || '');
  const [slots, setSlots]               = useState([]);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  useEffect(() => {
    if (selectedDate) loadSlots(selectedDate);
  }, [selectedDate]);

  async function loadSlots(date) {
    setLoading(true);
    setError('');
    const result = await fetchSlotsForDate(date);
    setLoading(false);

    if (result.success) {
      setSlots(result.slots);
    } else {
      setError(result.message);
    }
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-GH', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function formatTime(timeStr) {
    const [h, m] = timeStr.split(':');
    const hour = parseInt(h);
    const ampm = hour < 12 ? 'AM' : 'PM';
    const display = hour > 12 ? hour - 12 : hour;
    return `${display}:${m} ${ampm}`;
  }

  function handleSelectSlot(slot) {
    if (slot.isFull) return;
    navigate(`/book/${slot.id}`, { state: { slot } });
  }

  return (
    <div className="slots-screen">
      <header className="slots-header">
        <div className="slots-brand">🚌 ShuttleUCC</div>
        <div className="slots-user">
          <span>{student?.fullName?.split(' ')[0]}</span>
          <button onClick={() => navigate('/my-bookings')} className="my-bookings-btn">
            My Tickets
          </button>
          <button onClick={logoutStudent} className="logout-btn">Sign Out</button>
        </div>
      </header>

      <main className="slots-main">
        <h1 className="slots-title">Book a Shuttle</h1>
        <p className="slots-sub">Mon – Fri · 5:00 AM – 8:30 AM · UCC Campus Route</p>

        {/* Date selector */}
        <div className="date-strip">
          {weekdays.map(date => (
            <button
              key={date}
              className={`date-pill ${selectedDate === date ? 'active' : ''}`}
              onClick={() => setSelectedDate(date)}
            >
              {formatDate(date)}
            </button>
          ))}
        </div>

        {/* Slots */}
        {loading && <div className="slots-loading">Loading slots...</div>}
        {error && <div className="slots-error">{error}</div>}

        {!loading && slots.length === 0 && (
          <div className="slots-empty">No shuttles available for this date.</div>
        )}

        <div className="slots-grid">
          {slots.map(slot => (
            <div
              key={slot.id}
              className={`slot-card ${slot.isFull ? 'full' : 'available'}`}
              onClick={() => handleSelectSlot(slot)}
            >
              <div className="slot-time">{formatTime(slot.departure_time)}</div>
              <div className="slot-bus">{slot.buses.bus_code} · {slot.buses.plate_number}</div>
              <div className="slot-driver">
                Driver: {slot.buses.drivers?.full_name || 'TBA'}
              </div>

              <div className="slot-seats">
                {slot.isFull ? (
                  <span className="seats-badge full">FULL</span>
                ) : (
                  <span className="seats-badge available">
                    {slot.remainingSeats} seat{slot.remainingSeats !== 1 ? 's' : ''} left
                  </span>
                )}
              </div>

              {!slot.isFull && (
                <div className="slot-cta">Book this slot →</div>
              )}

              {slot.isFull && (
                <div className="slot-waitlist">Join waitlist</div>
              )}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
