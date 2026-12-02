import { useEffect, useState } from "react";
import PersonPanel from "../components/PersonPanel";
import AddButton from "../components/AddButton";
import { usePersons } from "../hooks/usePersons";
import { useAuth } from "../auth/AuthContext";
import { useNow } from "../hooks/useNow";
import { localHour } from "../utils/timeColorConverter";
import type { Person } from "../types/Person";

type SortMethod = "Name" | "Time";

const byName = (a: Person, b: Person) =>
  a.displayName.localeCompare(b.displayName, undefined, { sensitivity: "base", numeric: true });

export function Home() {
  const { user, loading: authLoading } = useAuth();
  const { entries, status, add, update, remove } = usePersons(user);
  const now = useNow(60_000); // the time sort only needs minute accuracy
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [frozenOrder, setFrozenOrder] = useState<number[] | null>(null);
  const [searchString, setSearchString] = useState("");
  const [sortMethod, setSortMethod] = useState<SortMethod>("Name");

  useEffect(() => {
    setSelectedIndex(-1);
    setFrozenOrder(null);
  }, [user]);

  if (authLoading || status === "loading")
    return <><p className="tip">Loading...</p></>;
  if (status === "error")
    return <><p className="tip">Couldn't load your list. Refresh the page to try again.</p></>;

  // Original indices, sorted. Ties fall back to name, then to original position
  const sortedOrder = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      if (sortMethod === "Time") {
        const diff =
          localHour(now, a.entry.person.timeZone) - localHour(now, b.entry.person.timeZone);
        if (diff !== 0) return diff;
      }
      return byName(a.entry.person, b.entry.person) || a.index - b.index;
    })
    .map(({ index }) => index);

  // While a panel is open, hold the order still so it doesn't jump away mid-edit
  const order = frozenOrder
    ? [
        ...frozenOrder.filter((i) => i < entries.length),
        ...entries.map((_, i) => i).filter((i) => !frozenOrder.includes(i)), // newly added
      ]
    : sortedOrder;

  const needle = searchString.trim().toLowerCase();
  const visible = order.filter((i) =>
    entries[i].person.displayName.toLowerCase().includes(needle)
  );

  return (
    <>
      <div className="filterArea">
        <input
          className="searchbar"
          placeholder="Search"
          value={searchString}
          onChange={(e) => setSearchString(e.target.value)}
        />
        <select
          className="filterOptions"
          value={sortMethod}
          onChange={(e) => {
            setSortMethod(e.target.value as SortMethod);
            setFrozenOrder(null); // apply the new sort right away
          }}
        >
          <option value="Name">Name</option>
          <option value="Time">Time</option>
        </select>
      </div>

      {entries.length === 0 ? (
        <p className="tip">Click '+' to add a new clock and get started.</p>
      ) : visible.length === 0 ? (
        <p className="tip">No one matches "{searchString}".</p>
      ) : (
        <div className="list">
          {visible.map((index) => (
            <PersonPanel
              key={index}
              person={entries[index].person}
              open={selectedIndex === index}
              onToggleOpen={() => {
                const opening = selectedIndex !== index;
                setSelectedIndex(opening ? index : -1);
                setFrozenOrder(opening ? order : null); // closing re-sorts
              }}
              onChange={(updated) => update(index, updated)}
              onDelete={() => {
                remove(index);
                setSelectedIndex(-1);
                setFrozenOrder(null);
              }}
            />
          ))}
        </div>
      )}

      <AddButton clickFunction={add} />
    </>
  );
}