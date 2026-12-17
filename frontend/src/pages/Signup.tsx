import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AccountCreatedButSignInFailedError } from "../context/AuthErrors";
import { getErrorMessage } from "../api/client";
import type { RedirectState } from "../types/navigation";
import Brand from "../components/Brand";

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [event.target.name]: event.target.value });
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setSubmitting(true);
    try {
      const committed = await signup(form.name, form.email, form.password);
      if (!committed) {
        setError(new AccountCreatedButSignInFailedError().message);
        return;
      }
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
      setError(
        err instanceof AccountCreatedButSignInFailedError
          ? err.message
          : getErrorMessage(err),
      );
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
          <h1>Create your space</h1>
          <p className="auth-intro">A few details and you’re ready to start.</p>
          {error && <p role="alert" className="error">{error}</p>}
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" autoComplete="name" value={form.name} onChange={onChange} required />
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" value={form.email} onChange={onChange} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={onChange} required />
          <button type="submit" disabled={submitting}>
            {submitting ? "Creating..." : "Create account"}
            {!submitting && <ArrowRight size={16} aria-hidden="true" />}
          </button>
          <p className="auth-footer">
            Already have an account? <Link to="/login" state={location.state}>Log in</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
