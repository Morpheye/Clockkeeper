// Hour of day (0-24, fractional) in the person's time zone
export function localHour(now: Date, timeZone?: string) {
    try {
        const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone,
            hour: "numeric",
            minute: "numeric",
            hourCycle: "h23", // avoids the "24:00" quirk
        }).formatToParts(now);
        const get = (type: string) =>
            Number(parts.find((p) => p.type === type)?.value);
        return get("hour") + get("minute") / 60;
    } catch {
        return 12; // invalid zone: fall back to midday
    }
}

// Color keyframes across the day: [hour, [r, g, b]]
const STOPS: [number, [number, number, number]][] = [
    [0,  [11, 16, 48]],    // midnight
    [5,  [42, 42, 90]],    // pre-dawn
    [7,  [224, 122, 95]],  // sunrise
    [10, [74, 144, 194]],  // morning
    [13, [63, 167, 224]],  // midday
    [17, [91, 143, 208]],  // afternoon
    [19, [214, 58, 180]],  // sunset
    [21, [58, 42, 106]],   // dusk
    [24, [11, 16, 48]],    // midnight again, so it wraps smoothly
];

export function colorForHour(hour: number) {
    for (let i = 0; i < STOPS.length - 1; i++) {
        const [h0, c0] = STOPS[i];
        const [h1, c1] = STOPS[i + 1];
        if (hour >= h0 && hour <= h1) {
            const t = (hour - h0) / (h1 - h0);
            const rgb = c0.map((v, k) => Math.round(v + (c1[k] - v) * t));
            return `rgb(${rgb.join(", ")})`;
        }
    }
    return "rgb(11, 16, 48)";
}