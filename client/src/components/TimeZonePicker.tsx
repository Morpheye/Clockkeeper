import { useEffect, useId, useState } from "react";

export type TimeZoneOption = { value: string; label: string };

type Props = {
    value: string | undefined;
    options: TimeZoneOption[];
    onChange: (timeZone: string | undefined) => void;
    className?: string;
};

export default function TimeZonePicker({ value, options, onChange, className }: Props) {
    const listId = useId();
    const selectedLabel = options.find((o) => o.value === value)?.label ?? "";
    const [text, setText] = useState(selectedLabel);

    // Keep the text in sync if the value changes from outside
    useEffect(() => setText(selectedLabel), [selectedLabel]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const typed = e.target.value;
        setText(typed);

        const match = options.find((o) => o.label === typed);
        if (match) onChange(match.value);
        else if (typed === "") onChange(undefined); // cleared = local time
    };

    return (
        <>
            <input
                className={className}
                list={listId}
                value={text}
                placeholder="Local time"
                onChange={handleChange}
                onFocus={(e) => e.target.select()}
                onBlur={() => setText(selectedLabel)} // discard half-typed text
            />
            <datalist id={listId}>
                {options.map((o) => (
                    <option key={o.value} value={o.label} />
                ))}
            </datalist>
        </>
    );
}