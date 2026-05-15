// src/pages/OTPPage.jsx
// Handles OTP verification for both registration and 2FA login

import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { verifyOTP, sendOTP } from '../lib/auth';
import { useAuth } from '../context/AuthContext';
import '../styles/auth.css';

export default function OTPPage() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const { loginAsStudent } = useAuth();

  const state = location.state;

  // If no state (direct navigation), redirect away
  useEffect(() => {
    if (!state?.phoneNumber) navigate('/login', { replace: true });
  }, []);

  const [otp, setOtp]           = useState(['', '', '', '', '', '']);
  const [error, setError]       = useState(state?.message || '');
  const [loading, setLoading]   = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const inputRefs               = useRef([]);

  // Countdown for resend
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Mask phone number for display: 024*****567
  const maskedPhone = state?.phoneNumber
    ? state.phoneNumber.slice(0, 3) + '*****' + state.phoneNumber.slice(-3)
    : '***';

  function handleOtpChange(index, value) {
    if (!/^\d?$/.test(value)) return; // digits only

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    setError('');

    // Auto-advance
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index, e) {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setOtp(pasted.split(''));
      inputRefs.current[5]?.focus();
    }
  }

  async function handleVerify() {
    const code = otp.join('');
    if (code.length < 6) return setError('Enter all 6 digits.');

    setLoading(true);
    setError('');

    // Pass studentId only during registration to mark as verified
    const studentId = state.mode === 'registration' ? state.studentId : null;
    const result = await verifyOTP(state.phoneNumber, code, studentId);

    setLoading(false);

    if (result.success) {
      if (state.mode === 'login' && state.student) {
        // Complete login: store student in auth context
        loginAsStudent({
          id:          state.student.id,
          fullName:    state.student.full_name,
          indexNumber: state.student.index_number,
          phoneNumber: state.student.phone_number,
        });
      }
      navigate(state.redirectTo || '/slots', { replace: true });
    } else {
      setError(result.message);
    }
  }

  async function handleResend() {
    if (countdown > 0) return;
    setResending(true);
    const result = await sendOTP(state.phoneNumber);
    setResending(false);

    if (result.success) {
      setCountdown(60);
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } else {
      setError(result.message);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card otp-card">
        <div className="auth-logo">📱</div>
        <h1 className="auth-title">Verify Your Phone</h1>
        <p className="auth-subtitle">
          We sent a 6-digit code to <strong>{maskedPhone}</strong>
        </p>

        <p style={{ 
          color: '#f5c518', 
          fontFamily: 'monospace', 
          fontSize: '0.85rem',
          marginBottom: 8 
        }}>
          (Demo mode: check browser console for OTP)
        </p>

        <div className="otp-inputs" onPaste={handlePaste}>
          {otp.map((digit, i) => (
            <input
              key={i}
              ref={el => inputRefs.current[i] = el}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={e => handleOtpChange(i, e.target.value)}
              onKeyDown={e => handleKeyDown(i, e)}
              className={`otp-box ${digit ? 'filled' : ''}`}
              autoFocus={i === 0}
            />
          ))}
        </div>

        {error && <div className="auth-error">{error}</div>}

        <button
          className="auth-btn"
          onClick={handleVerify}
          disabled={loading || otp.join('').length < 6}
        >
          {loading ? 'Verifying...' : 'Confirm Code →'}
        </button>

        <div className="resend-row">
          {countdown > 0 ? (
            <span className="resend-timer">Resend in {countdown}s</span>
          ) : (
            <button
              className="resend-btn"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? 'Sending...' : "Didn't receive it? Resend"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
