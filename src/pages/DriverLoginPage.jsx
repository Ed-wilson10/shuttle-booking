// src/pages/DriverLoginPage.jsx

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { loginDriver } from '../lib/auth';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

export default function DriverLoginPage() {
  const navigate = useNavigate();
  const { loginAsDriver } = useAuth();

  const [form, setForm]       = useState({ email: '', password: '' });
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.email || !form.password) return setError('Both fields are required.');

    setLoading(true);
    const result = await loginDriver({ email: form.email, password: form.password });
    setLoading(false);

    if (result.success) {
      loginAsDriver(result.driver);
      navigate('/driver/admin', { replace: true });
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="auth-screen driver-theme">
      <div className="auth-card">
        <div className="auth-logo">🚌</div>
        <h1 className="auth-title">Driver Portal</h1>
        <p className="auth-subtitle">Sign in to view your passengers</p>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="field-group">
            <label>Email</label>
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="driver@ucc.edu.gh"
            />
          </div>

          <div className="field-group">
            <label>Password</label>
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              placeholder="Your password"
            />
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-btn driver-btn" type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Access Dashboard →'}
          </button>
        </form>

        <p style={{ marginTop: 24, textAlign: 'center' }}>
          <Link to="/login" className="driver-link">← Student login</Link>
        </p>
      </div>
    </div>
  );
}
