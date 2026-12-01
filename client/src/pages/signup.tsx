import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/AuthContext";

export function Signup() {
  const { signup } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = name.trim() !== "" && email.trim() !== "" && password.length >= 8 && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); // stop the browser's full-page form submit
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const err = await signup(email, name.trim(), password);
    if (err) {
      setError(err);
      setSubmitting(false);
    }
    // on success, user is set and GuestOnly redirects away
  }

  return (
    <form className="accountForm" onSubmit={handleSubmit}>
      <h1>Create Account</h1>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Email"
        autoComplete="email"
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Display name"
        autoComplete="name"
        maxLength={100}
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password (8+ characters)"
        autoComplete="new-password"
      />

      {error && <p role="alert" className="formError">{error}</p>}

      <button type="submit" disabled={!canSubmit}>
        {submitting ? "Creating..." : "Sign Up"}
      </button>
      <p>Already have an account? <Link to="/login">Log in</Link></p>
    </form>
  );
}

export default Signup;