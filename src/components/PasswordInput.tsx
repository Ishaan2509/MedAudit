"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

/** A password field with a show/hide toggle. `className` styles the input itself. */
export function PasswordInput({ value, onChange, className = "", autoComplete = "new-password" }: { value: string; onChange: (value: string) => void; className?: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <input type={show ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} className={`${className} pr-12`} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#718079] hover:text-[#164d40]">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </span>
  );
}
