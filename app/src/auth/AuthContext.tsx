import { onAuthStateChanged, type User } from 'firebase/auth'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { firebase } from '../firebase/config'

// Who is signed in (REQ-012). Firebase keeps the session in this browser, so the owner
// stays signed in until she signs out.

interface AuthValue {
  /** undefined while Firebase is still restoring the session. */
  user: User | null | undefined
}

const AuthContext = createContext<AuthValue>({ user: undefined })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(firebase().auth, setUser), [])
  return <AuthContext.Provider value={{ user }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  return useContext(AuthContext)
}

/** Screens inside need a signed-in user; others are sent to sign in, then back. */
export function RequireAuth() {
  const { user } = useAuth()
  const location = useLocation()
  if (user === undefined) return <div className="splash" aria-busy="true" />
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  return <Outlet />
}
