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
  loading: boolean;
  sessionStatus: SessionStatus;
  hasLoggedOut: boolean;
  retryRestore: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>(() =>
    localStorage.getItem("token") ? "loading" : "unauthenticated",
  );
  const [hasLoggedOut, setHasLoggedOut] = useState(false);
  const sessionVersion = useRef(0);

  const restoreSession = async () => {
    const version = ++sessionVersion.current;
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      const { data } = await client.get<AuthMeResponse>("/auth/me");
      if (version === sessionVersion.current) {
        setUser(data.user);
        setSessionStatus("authenticated");
      }
    } catch (error: unknown) {
      if (version === sessionVersion.current) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          localStorage.removeItem("token");
          setUser(null);
          setSessionStatus("unauthenticated");
        } else {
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

  const retryRestore = async () => {
    if (!localStorage.getItem("token")) {
      sessionVersion.current += 1;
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
    setHasLoggedOut(false);
    localStorage.setItem("token", token);
    setUser(u);
    setSessionStatus("authenticated");
    setLoading(false);
  };

  const login = async (email: string, password: string) => {
    const version = sessionVersion.current;
    const { data } = await client.post<AuthResponse>("/auth/login", { email, password });
    if (version === sessionVersion.current) saveSession(data);
  };

  const signup = async (name: string, email: string, password: string) => {
    const version = sessionVersion.current;
    await client.post("/auth/register", { name, email, password });
    try {
      const { data } = await client.post<AuthResponse>("/auth/login", { email, password });
      if (version === sessionVersion.current) saveSession(data);
    } catch {
      throw new AccountCreatedButSignInFailedError();
    }
  };

  const logout = () => {
    sessionVersion.current += 1;
    localStorage.removeItem("token");
    setUser(null);
    setSessionStatus("unauthenticated");
    setHasLoggedOut(true);
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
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

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
