import { useState } from "react";
import API from "./api";

function Auth({ onLogin, onBack }) {
  const [isLogin, setIsLogin] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Switch between Login and Registration
  const switchForm = () => {
    setIsLogin((previous) => !previous);
    setFullName("");
    setEmail("");
    setPassword("");
    setMessage("");
  };

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!email.trim() || !password) {
      setMessage("Please enter your email and password.");
      return;
    }

    if (!isLogin && !fullName.trim()) {
      setMessage("Please enter your full name.");
      return;
    }

    setLoading(true);

    const url = isLogin
      ? `${API}/login`
      : `${API}/register`;

    const data = isLogin
      ? {
          email: email.trim(),
          password,
        }
      : {
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Something went wrong. Please try again."
        );
      }

      if (isLogin) {
        // Check whether the backend returned the JWT token
        if (!result.access_token || !result.student) {
          throw new Error(
            "Login response is missing student details or authentication token."
          );
        }

        setMessage("Login successful!");

        // Pass student details AND JWT token to App.jsx
        onLogin(result.student, result.access_token);
      } else {
        setMessage("Registration successful! You can now login.");

        setIsLogin(true);
        setFullName("");
        setPassword("");
      }
    } catch (error) {
      setMessage(error.message);
      console.error("Authentication error:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>
          {isLogin ? "Student Login" : "Student Registration"}
        </h2>

        <p>
          {isLogin
            ? "Login to your CampusConnect account"
            : "Create your CampusConnect account"}
        </p>

        <form onSubmit={handleSubmit}>
          {!isLogin && (
            <input
              type="text"
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          )}

          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isLogin
              ? "Login"
              : "Register"}
          </button>
        </form>

        {message && (
          <p className="auth-message">{message}</p>
        )}

        <p className="auth-switch">
          {isLogin
            ? "Don't have an account?"
            : "Already have an account?"}

          <button
            type="button"
            onClick={switchForm}
            disabled={loading}
          >
            {isLogin ? "Register" : "Login"}
          </button>
        </p>

        <button
          type="button"
          className="back-button"
          onClick={onBack}
          disabled={loading}
        >
          Back to Home
        </button>
      </div>
    </div>
  );
}

export default Auth;