// src/App.jsx
// Main app entry — handles all routing

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';

// Pages
import RegisterPage    from './pages/RegisterPage';
import LoginPage       from './pages/LoginPage';
import OTPPage         from './pages/OTPPage';
import SlotsPage       from './pages/SlotsPage';
import BookingPage     from './pages/BookingPage';
import TicketPage      from './pages/TicketPage';
import MyBookingsPage  from './pages/MyBookingsPage';
import DriverLoginPage from './pages/DriverLoginPage';
import AdminPage       from './pages/AdminPage';

// ─── ROUTE GUARDS ─────────────────────────────────────────────────────────────

function StudentRoute({ children }) {
  const { isStudentLoggedIn, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return isStudentLoggedIn ? children : <Navigate to="/login" replace />;
}

function DriverRoute({ children }) {
  const { isDriverLoggedIn, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return isDriverLoggedIn ? children : <Navigate to="/driver/login" replace />;
}

function LoadingScreen() {
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0a0a0a',
      color: '#fff',
      fontFamily: 'monospace',
      fontSize: '1rem',
      letterSpacing: '0.1em',
    }}>
      LOADING...
    </div>
  );
}

// ─── APP ──────────────────────────────────────────────────────────────────────

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/"              element={<Navigate to="/login" replace />} />
          <Route path="/register"      element={<RegisterPage />} />
          <Route path="/login"         element={<LoginPage />} />
          <Route path="/verify"        element={<OTPPage />} />

          {/* Student protected */}
          <Route path="/slots"         element={<StudentRoute><SlotsPage /></StudentRoute>} />
          <Route path="/book/:slotId"  element={<StudentRoute><BookingPage /></StudentRoute>} />
          <Route path="/ticket/:bookingId" element={<StudentRoute><TicketPage /></StudentRoute>} />
          <Route path="/my-bookings"   element={<StudentRoute><MyBookingsPage /></StudentRoute>} />

          {/* Driver */}
          <Route path="/driver/login"  element={<DriverLoginPage />} />
          <Route path="/driver/admin"  element={<DriverRoute><AdminPage /></DriverRoute>} />

          {/* Fallback */}
          <Route path="*"              element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
