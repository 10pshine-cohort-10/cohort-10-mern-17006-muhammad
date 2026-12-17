import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import axios from "axios";
import client from "../api/client";
import { AccountCreatedButSignInFailedError } from "./AuthErrors";

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
}

interface AuthResponse {
  token: string;
  user: User;
}

interface AuthMeResponse {
  user: User;
}

type SessionStatus = "loading" | "unknown" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: User | null;
  sessionToken: string | null;
  loading: boolean;
  sessionStatus: SessionStatus;
  hasLoggedOut: boolean;
  retryRestore: () => Promise<void>;
  login: (email: string, password: string) => Promise<boolean>;
  signup: (name: string, email: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(() =>
    localStorage.getItem("token"),
  );
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>(() =>
    localStorage.getItem("token") ? "loading" : "unauthenticated",
  );
  const [hasLoggedOut, setHasLoggedOut] = useState(false);
  const sessionVersion = useRef(0);
  const authAttemptVersion = useRef(0);
  const sessionTokenRef = useRef<string | null>(sessionToken);

  const restoreSession = async () => {
    const version = ++sessionVersion.current;
    const token = localStorage.getItem("token");
    if (!token) {
      sessionTokenRef.current = null;
      setSessionToken(null);
      setUser(null);
      setSessionStatus("unauthenticated");
      setLoading(false);
      return;
    }
    sessionTokenRef.current = token;
    setSessionToken(token);
    setUser(null);
    setSessionStatus("loading");
    setLoading(true);

    try {
      const { data } = await client.get<AuthMeResponse>("/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (version === sessionVersion.current) {
        setUser(data.user);
        setSessionStatus("authenticated");
      }
    } catch (error: unknown) {
      if (version === sessionVersion.current) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          if (localStorage.getItem("token") === token) {
            localStorage.removeItem("token");
          }
          sessionTokenRef.current = null;
          setSessionToken(null);
          setUser(null);
          setSessionStatus("unauthenticated");
        } else {
          setUser(null);
          setSessionStatus("unknown");
        }
      }
    } finally {
      if (version === sessionVersion.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (localStorage.getItem("token")) void restoreSession();
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== "token") return;
      const nextToken = event.key === null ? localStorage.getItem("token") : event.newValue;
      if (nextToken === sessionTokenRef.current) return;

      authAttemptVersion.current += 1;
      if (!nextToken) {
        sessionVersion.current += 1;
        sessionTokenRef.current = null;
        setSessionToken(null);
        setUser(null);
        setSessionStatus("unauthenticated");
        setHasLoggedOut(true);
        setLoading(false);
        return;
      }

      setHasLoggedOut(false);
      setUser(null);
      setSessionStatus("loading");
      setLoading(true);
      void restoreSession();
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const retryRestore = async () => {
    authAttemptVersion.current += 1;
    if (!localStorage.getItem("token")) {
      sessionVersion.current += 1;
      sessionTokenRef.current = null;
      setSessionToken(null);
      setUser(null);
      setSessionStatus("unauthenticated");
      setLoading(false);
      return;
    }
    setLoading(true);
    await restoreSession();
  };

  const saveSession = ({ token, user: u }: AuthResponse) => {
    sessionVersion.current += 1;
    authAttemptVersion.current += 1;
    setHasLoggedOut(false);
    localStorage.setItem("token", token);
    sessionTokenRef.current = token;
    setSessionToken(token);
    setUser(u);
    setSessionStatus("authenticated");
    setLoading(false);
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    const attemptId = ++authAttemptVersion.current;
    const { data } = await client.post<AuthResponse>("/auth/login", { email, password });
    if (attemptId !== authAttemptVersion.current) return false;
    saveSession(data);
    return true;
  };

  const signup = async (name: string, email: string, password: string): Promise<boolean> => {
    const attemptId = ++authAttemptVersion.current;
    await client.post("/auth/register", { name, email, password });
    if (attemptId !== authAttemptVersion.current) return false;
    try {
      const { data } = await client.post<AuthResponse>("/auth/login", { email, password });
      if (attemptId !== authAttemptVersion.current) return false;
      saveSession(data);
      return true;
    } catch {
      if (attemptId !== authAttemptVersion.current) return false;
      throw new AccountCreatedButSignInFailedError();
    }
  };

  const logout = () => {
    sessionVersion.current += 1;
    authAttemptVersion.current += 1;
    localStorage.removeItem("token");
    sessionTokenRef.current = null;
    setSessionToken(null);
    setUser(null);
    setSessionStatus("unauthenticated");
    setHasLoggedOut(true);
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        sessionToken,
        loading,
        sessionStatus,
        hasLoggedOut,
        retryRestore,
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useOptionalAuth = (): AuthContextValue | null => useContext(AuthContext);

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
