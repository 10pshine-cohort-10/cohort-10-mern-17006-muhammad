import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AccountCreatedButSignInFailedError } from "../context/AuthErrors";
import { getErrorMessage } from "../api/client";
import type { RedirectState } from "../types/navigation";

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
      await signup(form.name, form.email, form.password);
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
    <form className="card auth-form" onSubmit={handleSubmit}>
      <h1>Sign up</h1>
      {error && <p role="alert" className="error">{error}</p>}
      <label htmlFor="name">Name</label>
      <input id="name" name="name" value={form.name} onChange={onChange} required />
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" value={form.email} onChange={onChange} required />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" value={form.password} onChange={onChange} required />
      <button type="submit" disabled={submitting}>{submitting ? "Creating..." : "Create account"}</button>
      <p className="auth-footer">
        Already registered? <Link to="/login" state={location.state}>Log in</Link>
      </p>
    </form>
  );
}
