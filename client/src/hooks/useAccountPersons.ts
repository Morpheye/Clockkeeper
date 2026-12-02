import { useCallback, useEffect, useRef, useState } from "react";
import type { Person } from "../types/Person";
import { blankPerson, type Entry, type PersonsStore } from "./usePersons";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const json = { "Content-Type": "application/json" };
const SYNC_INTERVAL_MS = 30_000;

export function useAccountPersons(enabled: boolean): PersonsStore {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [entries, setEntries] = useState<Entry[]>([]);
  const entriesRef = useRef<Entry[]>([]);
  entriesRef.current = entries; // lets callbacks read the latest list

  const dirty = useRef(new Map<number, Person>()); // unsent edits: latest version per id
  const deleted = useRef(new Set<number>());       // unsent deletions
  const inFlight = useRef(false);

  // Load on login, clear on logout
  useEffect(() => {
    if (!enabled) {
      setEntries([]);
      setStatus("loading"); // so the next login starts in the loading state
      return;
    }
    let cancelled = false;
    setStatus("loading");
    fetch(`${API}/api/persons`, { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error(`Load failed: ${r.status}`);
        return r.json();
      })
      .then((data: Entry[]) => {
        if (cancelled) return;
        setEntries(data);
        setStatus("ready");
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  // Send everything queued as ONE request
  const flush = useCallback(async (unloading = false) => {
    if (dirty.current.size === 0 && deleted.current.size === 0) return;
    if (inFlight.current && !unloading) return; // a sync is already running

    const updates = [...dirty.current].map(([id, person]) => ({ id, person }));
    const deletes = [...deleted.current];
    dirty.current.clear();
    deleted.current.clear();

    inFlight.current = true;
    let retry = false;
    try {
      const res = await fetch(`${API}/api/persons/sync`, {
        method: "POST",
        headers: json,
        credentials: "include",
        body: JSON.stringify({ updates, deletes }),
        keepalive: unloading, // lets the request finish while the page is closing
      });
      if (!res.ok) {
        console.error("Sync failed:", res.status);
        retry = res.status >= 500 || res.status === 429; // retrying a 4xx would never succeed
      }
    } catch (err) {
      console.error(err);
      retry = true; // network problem: try again next time
    } finally {
      inFlight.current = false;
    }

    if (retry) {
      // Put the batch back, without overwriting anything edited since
      for (const { id, person } of updates) {
        if (!dirty.current.has(id) && !deleted.current.has(id)) dirty.current.set(id, person);
      }
      for (const id of deletes) deleted.current.add(id);
    }
  }, []);

  // Sync every 30s, and whenever the user leaves or hides the page
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => flush(), SYNC_INTERVAL_MS);
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    const onPageHide = () => flush(true);

    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      flush();
    };
  }, [enabled, flush]);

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
    if (id !== undefined) dirty.current.set(id, person); // just queue it
  };

  const remove = (index: number) => {
    if (!enabled) return;
    const id = entriesRef.current[index]?.id;
    setEntries((prev) => prev.filter((_, i) => i !== index));
    if (id !== undefined) {
      dirty.current.delete(id); // no point sending an edit for something being deleted
      deleted.current.add(id);
    }
  }

  return { entries, add, update, remove, flush, status };
}