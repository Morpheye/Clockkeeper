import type { Person } from "../types/Person";
import { useGuestPersons } from "./useGuestPersons.ts";
import { useAccountPersons } from "./useAccountPersons.ts";
import type { User } from "../types/User.ts";

export type Entry = { id?: number; person: Person };

export type PersonsStore = {
  entries: Entry[];
  status: "loading" | "ready" | "error";
  add: () => void;
  update: (index: number, person: Person) => void;
  remove: (index: number) => void;
  flush: () => Promise<void>;   // send any queued changes now
};

// src/hooks/usePersons.ts
export function usePersons(user: User | undefined): PersonsStore {
  const guest = useGuestPersons();
  const account = useAccountPersons(!!user);
  return user ? account : guest;
}

export const blankPerson = (): Person => ({
  image: undefined,
  displayName: "",
  timeZone: undefined,
  birthday: undefined,
});