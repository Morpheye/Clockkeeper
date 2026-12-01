import { useEffect, useRef, useState } from "react";
import type { Person } from "../types/Person";
import { blankPerson, type Entry, type PersonsStore } from "./usePersons";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const json = { "Content-Type": "application/json" };

export function useAccountPersons(enabled: boolean): PersonsStore {
  const [entries, setEntries] = useState<Entry[]>([]);
  const entriesRef = useRef<Entry[]>([]);
  entriesRef.current = entries; // lets callbacks read the latest list

  const timers = useRef(new Map<number, number>());
  const pending = useRef(new Map<number, Person>());

  // Load on login, clear on logout
  useEffect(() => {
    if (!enabled) {
      setEntries([]);
      return;
    }
    let cancelled = false;
    fetch(`${API}/api/persons`, { credentials: "include" }) // include the logged in session cookie
      .then((r) => r.json())
      .then((data: Entry[]) => !cancelled && setEntries(data))
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const flush = (id: number) => {
    const person = pending.current.get(id);
    if (!person) return;
    pending.current.delete(id);
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    fetch(`${API}/api/persons/${id}`, {
      method: "PUT",
      headers: json,
      credentials: "include",
      body: JSON.stringify(person),
      keepalive: true,
    }).catch(console.error);
  };

  // Send unsent edits if the tab closes
  useEffect(() => {
    if (!enabled) return;
    const flushAll = () => [...pending.current.keys()].forEach(flush);
    window.addEventListener("pagehide", flushAll);
    return () => window.removeEventListener("pagehide", flushAll);
  }, [enabled]);

  const add = async () => {
    if (!enabled) return;
    const res = await fetch(`${API}/api/persons`, {
      method: "POST",
      headers: json,
      credentials: "include",
      body: JSON.stringify(blankPerson()),
    });
    const created: Entry = await res.json();
    setEntries((prev) => [...prev, created]);
  };

  const update = (index: number, person: Person) => {
    if (!enabled) return;
    const id = entriesRef.current[index]?.id;
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, person } : e)));
    if (id === undefined) return;
    pending.current.set(id, person);
    clearTimeout(timers.current.get(id));
    timers.current.set(id, window.setTimeout(() => flush(id), 500));
  };

  const remove = (index: number) => {
    if (!enabled) return;
    const id = entriesRef.current[index]?.id;
    setEntries((prev) => prev.filter((_, i) => i !== index));
    if (id === undefined) return;
    pending.current.delete(id);
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    fetch(`${API}/api/persons/${id}`, {
      method: "DELETE",
      credentials: "include",
    }).catch(console.error);
  };

  return { entries, add, update, remove };
}