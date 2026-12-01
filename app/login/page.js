"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    setBusy(false);
    if (res.ok) router.push("/");
    else setErr("Password vul hoiche, abar try koro");
  }

  return (
    <div className="loginwrap">
      <form className="logincard" onSubmit={submit}>
        <div className="logo">C</div>
        <h1 style={{ fontSize: 22 }}>Carousel Studio</h1>
        <div className="sub">@thealgorithm.ai — private tool</div>
        <input
          type="password"
          placeholder="Password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoFocus
        />
        <div className="err">{err}</div>
        <button className="btn btn-main" style={{ width: "100%" }} disabled={busy}>
          {busy ? "Checking..." : "Dhuko"}
        </button>
      </form>
    </div>
  );
}
