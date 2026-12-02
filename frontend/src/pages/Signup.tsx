import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getErrorMessage } from "../api/client";

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onChange = (event: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [event.target.name]: event.target.value });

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
      navigate("/");
    } catch (err: unknown) {
      setError(getErrorMessage(err));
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
      <p className="auth-footer">Already registered? <Link to="/login">Log in</Link></p>
    </form>
  );
}
