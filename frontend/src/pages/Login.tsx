import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../api/client";
import type { RedirectState } from "../types/navigation";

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
      await login(email, password);
      const redirectState = location.state as RedirectState | null;
      const from = redirectState?.from;
      const destination =
        typeof from?.pathname === "string" &&
        from.pathname.startsWith("/") &&
        !from.pathname.startsWith("//")
          ? { pathname: from.pathname, search: from.search ?? "", hash: from.hash ?? "" }
          : "/";
      navigate(destination, { replace: true });
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="card auth-form" onSubmit={handleSubmit}>
      <h1>Log in</h1>
      {error && <p role="alert" className="error">{error}</p>}
      <label htmlFor="email">Email</label>
      <input id="email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} required />
      <label htmlFor="password">Password</label>
      <input id="password" type="password" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} required />
      <button type="submit" disabled={submitting}>{submitting ? "Logging in..." : "Log in"}</button>
      <p className="auth-footer">
        No account? <Link to="/signup" state={location.state}>Sign up</Link>
      </p>
    </form>
  );
}
