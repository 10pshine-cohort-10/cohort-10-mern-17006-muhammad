import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import client from "../api/client";

interface User {
  id: string;
  name: string;
  email: string;
}

interface AuthResponse {
  token: string;
  user: User;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      setLoading(false);
      return;
    }

    client
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => setLoading(false));
  }, []);

  const saveSession = ({ token, user: u }: AuthResponse) => {
    localStorage.setItem("token", token);
    setUser(u);
  };

  const login = async (email: string, password: string) => {
    const { data } = await client.post<AuthResponse>("/auth/login", { email, password });
    saveSession(data);
  };

  const signup = async (name: string, email: string, password: string) => {
    await client.post("/auth/register", { name, email, password });
    const { data } = await client.post<AuthResponse>("/auth/login", { email, password });
    saveSession(data);
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
