import { useEffect, useRef, useState } from "react";
import type { Person } from "../types/Person";
import styles from "./PersonPanel.module.css";
import TimeZonePicker from "./TimeZonePicker";
import { fileToAvatarDataUrl } from "../utils/fileToAvatarDataUrl";
import defaultProfile from "../../assets/defaultAvatar.png";
import dropdown from "../../assets/dropdown.png";
import { colorForHour, localHour } from "../utils/timeColorConverter";

export type PersonPanelProps = {
    person: Person;
    open: boolean;
    onToggleOpen: (person: Person) => void;
    onChange: (person: Person) => void;
    onDelete: (person: Person) => void;
}

function tzPart(tz: string, now: Date, style: "short" | "longGeneric" | "longOffset") {
    return (
        new Intl.DateTimeFormat("en", { timeZone: tz, timeZoneName: style })
            .formatToParts(now)
            .find((p) => p.type === "timeZoneName")?.value ?? ""
    );
}

// "GMT+11:00" -> 660 (minutes), "GMT" -> 0
function offsetMinutes(label: string) {
    const m = label.match(/([+-])(\d{2}):(\d{2})/);
    if (!m) return 0;
    return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

const now = new Date();

const TIME_ZONE_OPTIONS = Intl.supportedValuesOf("timeZone")
    .map((tz) => {
        const offset = tzPart(tz, now, "longOffset");
        const city = tz.split("/").pop()!.replaceAll("_", " ");
        return {
            value: tz,
            minutes: offsetMinutes(offset),
            label: `(${offset}) ${city} – ${tzPart(tz, now, "short")}`,
        };
    })
    .sort((a, b) => a.minutes - b.minutes || a.label.localeCompare(b.label));

// Re-renders the component every `ms` so the clock stays current
function useNow(ms = 1000 * 15) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), ms);
        return () => clearInterval(id);
    }, [ms]);
    return now;
}

function formatTime(now: Date, timeZone?: string) {
    try {
        return new Intl.DateTimeFormat(undefined, {
            timeStyle: "short",
            timeZone,
        }).format(now);
    } catch {
        return "Invalid time zone";
    }
}

function isBirthday(now: Date, birthday?: string, timeZone?: string) {
    if (!birthday) return false;
    try {
        // en-CA formats as YYYY-MM-DD; this is *today in their time zone*
        const today = new Intl.DateTimeFormat("en-CA", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(now);
        return today.slice(5) === birthday.slice(5); // compare MM-DD only
    } catch {
        return false;
    }
}

export default function PersonPanel({
    person,
    open,
    onToggleOpen,
    onChange,
    onDelete,
}: PersonPanelProps) {
    const now = useNow();
    const birthdayToday = isBirthday(now, person.birthday, person.timeZone);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const timeColor = colorForHour(localHour(now, person.timeZone));

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // lets the user pick the same file again later
        if (!file) return;
        try {
            update({ image: await fileToAvatarDataUrl(file) });
        } catch {
            alert("Couldn't read that image.");
        }
    };

    const avatar = person.image ? (
        <img className={styles.avatar} src={person.image} alt="" />
    ) : (
        <img className={styles.avatar} src={defaultProfile} alt="" />
    );

    const update = (changes: Partial<Person>) =>
        onChange({ ...person, ...changes });

    return (
        <div
            className={`${styles.panel} ${birthdayToday ? styles.birthday : ""}`}
            style={{ "--time-color": timeColor } as React.CSSProperties}
        >
            <div className={styles.row}>
                <div className={`${styles.rowComponent} ${styles.left}`}>
                    {open ? (
                        <button
                            type="button"
                            className={styles.avatarButton}
                            onClick={() => fileInputRef.current?.click()}
                            aria-label="Change profile picture"
                        >
                            {avatar}
                        </button>
                    ) : (
                        avatar
                    )}
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleFile}
                    />

                    {open ? (
                        <input
                            className={styles.nameInput}
                            value={person.displayName}
                            onChange={(e) => update({ displayName: e.target.value })}
                        />
                    ) : (
                        <span className={styles.name}>{person.displayName}</span>
                    )}
                </div>
                <div className={`${styles.rowComponent} ${styles.right}`}>
                    <span className={styles.time}>
                        {formatTime(now, person.timeZone)}
                    </span>

                    <button
                        className={styles.toggle}
                        onClick={() => onToggleOpen(person)}
                        aria-expanded={open}
                        aria-label={open ? "Collapse" : "Expand"}
                    >
                        <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}>
                            <img src={dropdown} width={30}/>
                        </span>
                    </button>
                </div>
            </div>

            <div className={`${styles.collapse} ${open ? styles.collapseOpen : ""}`}>
                <div className={styles.collapseInner}>
                    <div className={styles.details}>
                        <label className={styles.field}>
                            Time zone
                            <TimeZonePicker
                                className={styles.input}
                                value={person.timeZone}
                                options={TIME_ZONE_OPTIONS}
                                onChange={(timeZone) => update({ timeZone })}
                            />
                        </label>

                        <label className={styles.field}>
                            Birthday
                            <input
                                className={styles.input}
                                type="date"
                                value={person.birthday ?? ""}
                                onChange={(e) =>
                                    update({ birthday: e.target.value || undefined })
                                }
                            />
                        </label>

                        <button
                            className={styles.delete}
                            onClick={() => onDelete(person)}
                            aria-label={"Delete"}
                        >
                            Delete
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}