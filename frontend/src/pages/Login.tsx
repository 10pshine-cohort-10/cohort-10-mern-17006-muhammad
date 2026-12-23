import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../api/client";
import type { RedirectState } from "../types/navigation";
import Brand from "../components/Brand";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const committed = await login(email, password);
      if (!committed) return;
      const redirectState = location.state as RedirectState | null;
      const from = redirectState?.from;
      const destination =
        typeof from?.pathname === "string" &&
        from.pathname.startsWith("/") &&
        !from.pathname.startsWith("//")
          ? { pathname: from.pathname, search: from.search ?? "", hash: from.hash ?? "" }
          : "/";
      void navigate(destination, { replace: true });
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Brand linked={false} />
        <div className="auth-message">
          <h2>Keep the good ideas close.</h2>
          <p>Capture the little sparks, plans, and passing thoughts that make up your day.</p>
        </div>
        <p className="auth-aside-footer">A little more clarity, one note at a time.</p>
      </aside>
      <main className="auth-main">
        <form className="card auth-form" onSubmit={handleSubmit}>
          <h1>Welcome back</h1>
          <p className="auth-intro">Pick up right where your thoughts left off.</p>
          {error && <p role="alert" className="error">{error}</p>}
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} required />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} required />
          <button type="submit" disabled={submitting}>
            {submitting ? "Logging in..." : "Log in"}
            {!submitting && <ArrowRight size={16} aria-hidden="true" />}
          </button>
          <p className="auth-footer">
            New to Notes? <Link to="/signup" state={location.state}>Create an account</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
