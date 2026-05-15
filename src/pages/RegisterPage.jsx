// src/pages/RegisterPage.jsx

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { registerStudent } from '../lib/auth';
import '../styles/auth.css';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm]       = useState({ indexNumber: '', fullName: '', phoneNumber: '', password: '', confirmPassword: '' });
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!form.indexNumber || !form.fullName || !form.phoneNumber || !form.password) {
      return setError('All fields are required.');
    }
    if (form.password !== form.confirmPassword) {
      return setError('Passwords do not match.');
    }
    if (form.password.length < 6) {
      return setError('Password must be at least 6 characters.');
    }
    // Ghana phone validation
    if (!/^0[2-9]\d{8}$/.test(form.phoneNumber)) {
      return setError('Enter a valid Ghana phone number (e.g. 0241234567).');
    }

    setLoading(true);
    const result = await registerStudent({
      indexNumber:  form.indexNumber,
      fullName:     form.fullName,
      phoneNumber:  form.phoneNumber,
      password:     form.password,
    });
    setLoading(false);

    if (result.success) {
      // Pass phone + studentId to OTP page via location state
      navigate('/verify', {
        state: {
          phoneNumber: result.phoneNumber,
          studentId:   result.studentId,
          mode:        'registration',
          redirectTo:  '/login',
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
        <p className="auth-subtitle">Create your student account</p>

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
            <label>Full Name</label>
            <input
              name="fullName"
              value={form.fullName}
              onChange={handleChange}
              placeholder="Your full name"
            />
          </div>

          <div className="field-group">
            <label>Phone Number</label>
            <input
              name="phoneNumber"
              value={form.phoneNumber}
              onChange={handleChange}
              placeholder="0241234567"
              type="tel"
              inputMode="numeric"
            />
          </div>

          <div className="field-group">
            <label>Password</label>
            <input
              name="password"
              value={form.password}
              onChange={handleChange}
              type="password"
              placeholder="At least 6 characters"
            />
          </div>

          <div className="field-group">
            <label>Confirm Password</label>
            <input
              name="confirmPassword"
              value={form.confirmPassword}
              onChange={handleChange}
              type="password"
              placeholder="Repeat your password"
            />
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-btn" type="submit" disabled={loading}>
            {loading ? 'Sending OTP...' : 'Register →'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
