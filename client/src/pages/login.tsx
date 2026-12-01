import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/AuthContext";

export function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = email.trim() !== "" && password.length >= 8 && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); // stop the browser's full-page form submit
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const err = await login(email, password);
    if (err) {
      setError(err);
      setSubmitting(false);
    }
    // on success, user is set and GuestOnly redirects away
  }

  return (
    <form className="accountForm" onSubmit={handleSubmit}>
      <h1>Welcome Back</h1>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Email"
        autoComplete="email"
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
        autoComplete="current-password"
      />

      {error && <p role="alert" className="formError">{error}</p>}

      <button type="submit" disabled={!canSubmit}>
        {submitting ? "Logging in..." : "Log in"}
      </button>
      <p>Don't have an account? <Link to="/signup">Sign up</Link></p>
    </form>
  );
}

export default Login;