import { useEffect, useState } from "react";
import { authClient } from "#/lib/auth-client";
import { Button } from "./ui/button";

export function VerificationResend({ email }: { email: string }) {
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((remaining) => remaining - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function resend() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/login" });
      if (error && error.status >= 500) throw new Error();
      if (error?.status === 429) {
        setMessage("Please wait a minute before requesting another link.");
      } else {
        setMessage(
          "If this account needs verification, a new link has been sent. Check your email.",
        );
      }
      setSeconds(60);
    } catch {
      setMessage("Could not request a verification link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          void resend();
        }}
        disabled={busy || seconds > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)}
      >
        {busy ? "Sending…" : seconds ? `Resend in ${seconds}s` : "Resend verification email"}
      </Button>
      {message && (
        <p role="status" className="text-sm text-ink-3">
          {message}
        </p>
      )}
    </div>
  );
}
