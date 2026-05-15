// src/pages/LoginPage.jsx

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { loginStudent } from '../lib/auth';
import '../styles/auth.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm]       = useState({ indexNumber: '', password: '' });
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.indexNumber || !form.password) return setError('Both fields are required.');

    setLoading(true);
    const result = await loginStudent({ indexNumber: form.indexNumber, password: form.password });
    setLoading(false);

    if (result.success && result.requires2FA) {
      // Go to OTP page for 2FA verification
      navigate('/verify', {
        state: {
          phoneNumber: result.phoneNumber,
          studentId:   result.studentId,
          student:     result.student,
          mode:        'login',
          redirectTo:  '/slots',
        },
      });
    } else if (!result.success && result.requiresVerification) {
      // Account exists but not verified
      navigate('/verify', {
        state: {
          phoneNumber: result.phoneNumber,
          studentId:   result.studentId,
          mode:        'registration',
          redirectTo:  '/login',
          message:     result.message,
        },
      });
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-logo">🚌</div>
        <h1 className="auth-title">ShuttleUCC</h1>
        <p className="auth-subtitle">Sign in to book your seat</p>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="field-group">
            <label>Index Number</label>
            <input
              name="indexNumber"
              value={form.indexNumber}
              onChange={handleChange}
              placeholder="e.g. UCC/CS/20/0042"
              autoCapitalize="characters"
            />
          </div>

          <div className="field-group">
            <label>Password</label>
            <input
              name="password"
              value={form.password}
              onChange={handleChange}
              type="password"
              placeholder="Your password"
            />
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-btn" type="submit" disabled={loading}>
            {loading ? 'Checking...' : 'Continue →'}
          </button>
        </form>

        <p className="auth-switch">
          No account? <Link to="/register">Register here</Link>
        </p>

        <Link to="/driver/login" className="driver-link">
          Driver login →
        </Link>
      </div>
    </div>
  );
}
