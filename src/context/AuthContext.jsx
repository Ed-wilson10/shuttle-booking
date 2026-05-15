// src/context/AuthContext.jsx
// Global auth state — wraps the entire app

import { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [student, setStudent]   = useState(null);
  const [driver, setDriver]     = useState(null);
  const [loading, setLoading]   = useState(true);

  // Rehydrate session from localStorage on mount
  useEffect(() => {
    try {
      const savedStudent = localStorage.getItem('shuttle_student');
      const savedDriver  = localStorage.getItem('shuttle_driver');

      if (savedStudent) setStudent(JSON.parse(savedStudent));
      if (savedDriver)  setDriver(JSON.parse(savedDriver));
    } catch {
      // Corrupt storage — clear it
      localStorage.removeItem('shuttle_student');
      localStorage.removeItem('shuttle_driver');
    } finally {
      setLoading(false);
    }
  }, []);

  function loginAsStudent(studentData) {
    setStudent(studentData);
    localStorage.setItem('shuttle_student', JSON.stringify(studentData));
  }

  function loginAsDriver(driverData) {
    setDriver(driverData);
    localStorage.setItem('shuttle_driver', JSON.stringify(driverData));
  }

  function logoutStudent() {
    setStudent(null);
    localStorage.removeItem('shuttle_student');
  }

  function logoutDriver() {
    setDriver(null);
    localStorage.removeItem('shuttle_driver');
  }

  return (
    <AuthContext.Provider value={{
      student,
      driver,
      loading,
      loginAsStudent,
      loginAsDriver,
      logoutStudent,
      logoutDriver,
      isStudentLoggedIn: !!student,
      isDriverLoggedIn:  !!driver,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
