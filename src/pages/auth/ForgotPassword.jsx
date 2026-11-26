import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, GraduationCap, KeyRound } from "lucide-react";
import "./Login.css";

function ForgotPassword() {
  const [accountIdentifier, setAccountIdentifier] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <main className="login-page">
      <div className="login-background-orb login-orb-one" />
      <div className="login-background-orb login-orb-two" />

      <section className="login-container">
        <Link to="/login" className="login-back-link">
          <ArrowLeft size={14} aria-hidden="true" /> Back to student login
        </Link>

        <Link to="/" className="login-brand" aria-label="Return to GradTrack home">
          <span className="login-brand-icon">
            <GraduationCap size={27} strokeWidth={1.8} />
          </span>
          <span className="login-brand-name">
            Grad<span>Track</span>
          </span>
        </Link>

        <p className="login-subtitle">Graduation Project Management System</p>

        <div className="login-heading">
          <span className="login-heading-icon">
            <KeyRound size={17} />
          </span>
          <h2>Forgot Password</h2>
        </div>
        <p className="login-description">
          Enter your University ID or Staff ID to view password recovery options.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="accountIdentifier">University ID or Staff ID</label>
            <input
              id="accountIdentifier"
              name="accountIdentifier"
              type="text"
              autoComplete="username"
              inputMode="numeric"
              maxLength={11}
              pattern="(?:[0-9]{5}|[0-9]{11})"
              title="Enter a 5-digit Staff ID or an 11-digit University ID."
              value={accountIdentifier}
              onChange={(event) => {
                setAccountIdentifier(event.target.value);
                setSubmitted(false);
              }}
              required
            />
          </div>

          {submitted && (
            <p className="login-success-message" role="status" aria-live="polite">
              Password recovery is not available in GradTrack yet. No account was checked and no message was sent. Please contact your administrator for help.
            </p>
          )}

          <button className="login-submit-button" type="submit">
            View recovery options
          </button>
        </form>

        <p className="register-link">
          <Link to="/supervisor/login">Supervisor login</Link>
        </p>
      </section>
    </main>
  );
}

export default ForgotPassword;
