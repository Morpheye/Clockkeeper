import { useLocalStorage } from "./useLocalStorage";
import { blankPerson, type PersonsStore } from "./usePersons";

export function useGuestPersons(): PersonsStore {
  const [entries, setEntries] = useLocalStorage("persons");

  return {
    entries,
    add: () => setEntries((prev) => [...prev, { person: blankPerson() }]),
    update: (i, person) =>
      setEntries((prev) => prev.map((e, j) => (j === i ? { ...e, person } : e))),
    remove: (i) => setEntries((prev) => prev.filter((_, j) => j !== i)),
    flush: async () => {},
    status: "ready"
  };
}