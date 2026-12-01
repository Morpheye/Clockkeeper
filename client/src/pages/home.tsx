import { useEffect, useState } from "react";
import PersonPanel from "../components/PersonPanel";
import AddButton from "../components/AddButton";
import { usePersons } from "../hooks/usePersons";
import { useAuth } from "../auth/AuthContext";

export function Home() {
    const { user, loading } = useAuth();
    const { entries, add, update, remove } = usePersons(user);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    useEffect(() => setSelectedIndex(-1), [user]);

    if (loading) return null; // after all hooks
    return (
        <>
            {entries.length > 0 ? (
                <div className="list">{
                entries.map((entry, index) => (
                    <PersonPanel
                    key={index}
                    person={entry.person}
                    open={selectedIndex === index}
                    onToggleOpen={() =>
                        setSelectedIndex((prev) => (prev === index ? -1 : index))
                    }
                    onChange={(updated) => update(index, updated)}
                    onDelete={() => {
                        remove(index);
                        setSelectedIndex(-1);
                    }}
                    />
                ))
                }</div>
            ) : (
                <p className="tip">Click '+' to add a new clock and get started.</p>
            )}
            
            <AddButton clickFunction={add} />
        </>
        
    )
}