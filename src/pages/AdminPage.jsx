// src/pages/AdminPage.jsx
// Driver's dashboard — view passengers per slot, verify ticket numbers

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchPassengersForBus, fetchDriverBus, markAsBoarded } from '../lib/bookings';
import '../styles/admin.css';

export default function AdminPage() {
  const navigate = useNavigate();
  const { driver, logoutDriver } = useAuth();

  const today = new Date().toISOString().split('T')[0];

  const [bus, setBus]               = useState(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [slots, setSlots]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [busError, setBusError]     = useState('');

  // Ticket verification
  const [ticketInput, setTicketInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifying, setVerifying]   = useState(false);

  // Load driver's bus on mount
  useEffect(() => {
    loadBus();
  }, []);

  useEffect(() => {
    if (bus) loadPassengers(bus.id, selectedDate);
  }, [bus, selectedDate]);

  async function loadBus() {
    const result = await fetchDriverBus(driver.id);
    if (result.success) {
      setBus(result.bus);
    } else {
      setBusError(result.message);
      setLoading(false);
    }
  }

  async function loadPassengers(busId, date) {
    setLoading(true);
    const result = await fetchPassengersForBus(busId, date);
    setLoading(false);
    if (result.success) setSlots(result.slots);
  }

  async function handleVerifyTicket() {
    if (!ticketInput.trim()) return;
    setVerifying(true);
    setVerifyResult(null);

    const result = await markAsBoarded(ticketInput, driver.id);
    setVerifying(false);
    setVerifyResult(result);

    if (result.success) {
      // Refresh passenger list to show updated status
      loadPassengers(bus.id, selectedDate);
      setTicketInput('');
    }
  }

  function formatTime(t) {
    if (!t) return '';
    const [h, m] = t.split(':');
    const hr = parseInt(h);
    return `${hr > 12 ? hr - 12 : hr}:${m} ${hr < 12 ? 'AM' : 'PM'}`;
  }

  const statusBadge = {
    confirmed: { label: 'Waiting',  color: '#f59e0b' },
    boarded:   { label: 'Boarded',  color: '#22c55e' },
    cancelled: { label: 'Cancelled',color: '#ef4444' },
    no_show:   { label: 'No Show',  color: '#6b7280' },
  };

  const totalPassengers = slots.reduce((acc, s) => acc + s.passengers.length, 0);
  const totalBoarded    = slots.reduce(
    (acc, s) => acc + s.passengers.filter(p => p.status === 'boarded').length, 0
  );

  return (
    <div className="admin-screen">

      {/* ── HEADER ── */}
      <header className="admin-header">
        <div className="admin-brand">🚌 ShuttleUCC Admin</div>
        <div className="admin-driver-info">
          <span className="admin-driver-name">{driver?.fullName}</span>
          {bus && <span className="admin-bus-badge">{bus.bus_code}</span>}
          <button onClick={logoutDriver} className="admin-logout">Sign Out</button>
        </div>
      </header>

      <div className="admin-body">

        {busError && (
          <div className="admin-error">{busError}</div>
        )}

        {bus && (
          <>
            {/* Bus Info */}
            <div className="bus-info-bar">
              <div className="bus-info-item">
                <span className="bi-label">Bus</span>
                <span className="bi-val">{bus.bus_code}</span>
              </div>
              <div className="bus-info-item">
                <span className="bi-label">Plate</span>
                <span className="bi-val">{bus.plate_number}</span>
              </div>
              <div className="bus-info-item">
                <span className="bi-label">Capacity</span>
                <span className="bi-val">{bus.total_seats} seats</span>
              </div>
              <div className="bus-info-item">
                <span className="bi-label">Boarded</span>
                <span className="bi-val green">{totalBoarded} / {totalPassengers}</span>
              </div>
            </div>

            {/* Date Selector */}
            <div className="admin-date-row">
              <label className="admin-date-label">Date</label>
              <input
                type="date"
                className="admin-date-input"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                min={today}
              />
              <button
                className="refresh-btn"
                onClick={() => loadPassengers(bus.id, selectedDate)}
              >
                ↻ Refresh
              </button>
            </div>

            {/* ── TICKET VERIFICATION BOX ── */}
            <div className="verify-box">
              <h2 className="verify-title">🎟 Verify Ticket</h2>
              <p className="verify-sub">Type or scan the student's ticket number to mark as boarded</p>

              <div className="verify-input-row">
                <input
                  className="verify-input"
                  placeholder="e.g. A-07-0519"
                  value={ticketInput}
                  onChange={e => {
                    setTicketInput(e.target.value.toUpperCase());
                    setVerifyResult(null);
                  }}
                  onKeyDown={e => e.key === 'Enter' && handleVerifyTicket()}
                />
                <button
                  className="verify-btn"
                  onClick={handleVerifyTicket}
                  disabled={verifying || !ticketInput.trim()}
                >
                  {verifying ? 'Checking...' : 'Verify'}
                </button>
              </div>

              {verifyResult && (
                <div className={`verify-result ${verifyResult.success ? 'success' : 'fail'}`}>
                  {verifyResult.success ? '✅' : '❌'} {verifyResult.message}
                  {verifyResult.success && (
                    <span className="verify-seat">Seat {verifyResult.passenger?.seatNumber}</span>
                  )}
                </div>
              )}
            </div>

            {/* ── PASSENGER LIST ── */}
            {loading && <div className="admin-loading">Loading passengers...</div>}

            {!loading && slots.length === 0 && (
              <div className="admin-empty">No slots scheduled for this date.</div>
            )}

            {slots.map(slot => (
              <div key={slot.slotId} className="slot-section">
                <div className="slot-section-header">
                  <span className="ssh-time">{formatTime(slot.departureTime)}</span>
                  <span className="ssh-count">
                    {slot.passengers.length} passenger{slot.passengers.length !== 1 ? 's' : ''}
                  </span>
                  <span className="ssh-boarded">
                    {slot.passengers.filter(p => p.status === 'boarded').length} boarded
                  </span>
                </div>

                {slot.passengers.length === 0 && (
                  <div className="slot-empty">No bookings for this slot yet.</div>
                )}

                <div className="passenger-table">
                  <div className="pt-head">
                    <span>SEAT</span>
                    <span>TICKET</span>
                    <span>CODE</span>
                    <span>NAME</span>
                    <span>INDEX</span>
                    <span>STATUS</span>
                  </div>

                  {slot.passengers.map(p => {
                    const badge = statusBadge[p.status] || { label: p.status, color: '#888' };
                    return (
                      <div key={p.id} className={`pt-row status-${p.status}`}>
                        <span className="pt-seat">{String(p.seat_number).padStart(2, '0')}</span>
                        <span className="pt-ticket">{p.ticket_number}</span>
                        <span className="pt-code">{p.unique_code}</span>
                        <span className="pt-name">{p.students?.full_name}</span>
                        <span className="pt-index">{p.students?.index_number}</span>
                        <span
                          className="pt-status"
                          style={{ color: badge.color }}
                        >
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
