"use client";

import { useId, useState } from "react";

export function Password({
  label,
  hint,
  isNew = false,
  min,
}: {
  label: string;
  hint?: string;
  isNew?: boolean;
  min?: number;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="joined">
        <input
          id={id}
          name="password"
          aria-describedby={hint && `${id}-hint`}
          type={shown ? "text" : "password"}
          required
          minLength={min}
          maxLength={72}
          autoComplete={isNew ? "new-password" : "current-password"}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button
          type="button"
          aria-pressed={shown}
          aria-label="Show password"
          onClick={() => setShown(!shown)}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </span>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
