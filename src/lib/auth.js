// src/lib/auth.js
// All authentication operations for students and drivers

import { supabase } from './supabase';
import bcrypt from 'bcryptjs';

// ─── HUBTEL SMS CONFIG ────────────────────────────────────────────────────────
const HUBTEL_CLIENT_ID     = import.meta.env.VITE_HUBTEL_CLIENT_ID;
const HUBTEL_CLIENT_SECRET = import.meta.env.VITE_HUBTEL_CLIENT_SECRET;
const HUBTEL_SENDER_ID     = import.meta.env.VITE_HUBTEL_SENDER_ID || 'ShuttleUCC';

// ─── HELPERS ──────────────────────────────────────────────────────────────────

/**
 * Generate a 6-digit OTP
 */
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Send SMS via Hubtel
 * @param {string} phoneNumber - Ghana format: 0241234567 or +233241234567
 * @param {string} message
 */

async function sendSMS(phoneNumber, message) {
  // For demo: log OTP to console instead of sending SMS
  console.log(`📱 OTP for ${phoneNumber}: ${message}`);
  return { status: 0 };
}

// ─── STUDENT AUTH ─────────────────────────────────────────────────────────────

/**
 * Register a new student
 * @param {Object} details - { indexNumber, fullName, phoneNumber, password }
 * @returns {{ success: boolean, message: string }}
 */
export async function registerStudent({ indexNumber, fullName, phoneNumber, password }) {
  try {
    // 1. Check if index number already exists
    const { data: existing } = await supabase
      .from('students')
      .select('id')
      .eq('index_number', indexNumber)
      .single();

    if (existing) {
      return { success: false, message: 'This index number is already registered.' };
    }

    // 2. Hash the password
    const passwordHash = await bcrypt.hash(password, 12);

    // 3. Insert student (unverified)
    const { data: student, error } = await supabase
      .from('students')
      .insert({
        index_number: indexNumber.toUpperCase().trim(),
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim(),
        password_hash: passwordHash,
        is_verified: false,
      })
      .select()
      .single();

    if (error) throw error;

    // 4. Send OTP
    const otpResult = await sendOTP(phoneNumber);
    if (!otpResult.success) throw new Error(otpResult.message);

    return {
      success: true,
      message: 'Registration successful. Check your phone for your OTP.',
      studentId: student.id,
      phoneNumber,
    };
  } catch (err) {
    console.error('Registration error:', err);
    return { success: false, message: err.message || 'Registration failed. Try again.' };
  }
}

/**
 * Log in a student with index number + password, then trigger OTP
 * @param {Object} credentials - { indexNumber, password }
 */
export async function loginStudent({ indexNumber, password }) {
  try {
    // 1. Fetch student
    const { data: student, error } = await supabase
      .from('students')
      .select('*')
      .eq('index_number', indexNumber.toUpperCase().trim())
      .single();

    if (error || !student) {
      return { success: false, message: 'Index number not found.' };
    }

    // 2. Check password
    const passwordMatch = await bcrypt.compare(password, student.password_hash);
    if (!passwordMatch) {
      return { success: false, message: 'Incorrect password.' };
    }

    // 3. Check if account is verified
    if (!student.is_verified) {
      // Resend OTP and prompt verification
      await sendOTP(student.phone_number);
      return {
        success: false,
        requiresVerification: true,
        message: 'Account not verified. A new OTP has been sent to your phone.',
        phoneNumber: student.phone_number,
        studentId: student.id,
      };
    }

    // 4. Send OTP for 2FA
    const otpResult = await sendOTP(student.phone_number);
    if (!otpResult.success) throw new Error(otpResult.message);

    return {
      success: true,
      requires2FA: true,
      message: 'OTP sent to your phone. Enter it to complete login.',
      studentId: student.id,
      phoneNumber: student.phone_number,
      student,
    };
  } catch (err) {
    console.error('Login error:', err);
    return { success: false, message: err.message || 'Login failed. Try again.' };
  }
}

/**
 * Generate and store an OTP, then send via Hubtel SMS
 * @param {string} phoneNumber
 */
export async function sendOTP(phoneNumber) {
  try {
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

    // Invalidate any existing unused OTPs for this number
    await supabase
      .from('otps')
      .update({ used: true })
      .eq('phone_number', phoneNumber)
      .eq('used', false);

    // Store new OTP
    const { error } = await supabase.from('otps').insert({
      phone_number: phoneNumber,
      otp_code: otp,
      expires_at: expiresAt,
      used: false,
    });

    if (error) throw error;

    // Send SMS
    await sendSMS(phoneNumber, `Your ShuttleUCC verification code is: ${otp}. Valid for 10 minutes. Do not share.`);

    return { success: true, message: 'OTP sent successfully.' };
  } catch (err) {
    console.error('OTP send error:', err);
    return { success: false, message: 'Failed to send OTP. Check your phone number.' };
  }
}

/**
 * Verify an OTP code
 * @param {string} phoneNumber
 * @param {string} enteredCode
 * @param {string} studentId - to mark student as verified after registration
 */
export async function verifyOTP(phoneNumber, enteredCode, studentId = null) {
  try {
    // Find the latest unused OTP for this phone
    const { data: otpRecord, error } = await supabase
      .from('otps')
      .select('*')
      .eq('phone_number', phoneNumber)
      .eq('used', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !otpRecord) {
      return { success: false, message: 'No active OTP found. Request a new one.' };
    }

    // Check expiry
    if (new Date() > new Date(otpRecord.expires_at)) {
      return { success: false, message: 'OTP has expired. Request a new one.' };
    }

    // Check code
    if (otpRecord.otp_code !== enteredCode.trim()) {
      return { success: false, message: 'Incorrect OTP code.' };
    }

    // Mark OTP as used
    await supabase.from('otps').update({ used: true }).eq('id', otpRecord.id);

    // If verifying after registration, mark student as verified
    if (studentId) {
      await supabase
        .from('students')
        .update({ is_verified: true })
        .eq('id', studentId);
    }

    return { success: true, message: 'OTP verified successfully.' };
  } catch (err) {
    console.error('OTP verify error:', err);
    return { success: false, message: 'Verification failed. Try again.' };
  }
}

// ─── DRIVER AUTH ──────────────────────────────────────────────────────────────

/**
 * Log in a driver
 * @param {Object} credentials - { email, password }
 */
export async function loginDriver({ email, password }) {
  try {
    const { data: driver, error } = await supabase
      .from('drivers')
      .select('*')
      .eq('email', email.toLowerCase().trim())
      .single();

    if (error || !driver) {
      return { success: false, message: 'Driver account not found.' };
    }

    if (!driver.is_active) {
      return { success: false, message: 'Your driver account has been deactivated.' };
    }

    const passwordMatch = await bcrypt.compare(password, driver.password_hash);
    if (!passwordMatch) {
      return { success: false, message: 'Incorrect password.' };
    }

    return {
      success: true,
      driver: {
        id: driver.id,
        fullName: driver.full_name,
        email: driver.email,
      },
    };
  } catch (err) {
    console.error('Driver login error:', err);
    return { success: false, message: 'Login failed. Try again.' };
  }
}
