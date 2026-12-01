import { useEffect, useState } from "react";
import type { Entry } from "./usePersons";

function getInitialValue(): Entry[] {
  return [];
}

export function useLocalStorage(key: string) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved !== null ? (JSON.parse(saved) as Entry[]) : getInitialValue();
    } catch {
      return getInitialValue(); // corrupted JSON or storage unavailable
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage full or blocked (e.g. private mode); ignore
    }
  }, [key, value]);

  return [value, setValue] as const;
}