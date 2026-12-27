export const HAZARD_META = {
    flood: {
        label: "Flood Prone",
        short: "Flood",
        color: "#0284c7",
        bg: "rgba(2, 132, 199, 0.22)",
    },
    landslide: {
        label: "Landslide Prone",
        short: "Landslide",
        color: "#ea580c",
        bg: "rgba(234, 88, 12, 0.22)",
    },
    storm_surge: {
        label: "Storm Surge",
        short: "Storm Surge",
        color: "#7c3aed",
        bg: "rgba(124, 58, 237, 0.22)",
    },
    fault: {
        label: "Seismic / Fault",
        short: "Fault",
        color: "#dc2626",
        bg: "rgba(220, 38, 38, 0.22)",
    },
    road_blocked: {
        label: "Road Blocked",
        short: "Road Blocked",
        color: "#d97706",
        bg: "rgba(217, 119, 6, 0.22)",
    },
};

export function HazardIcon({ type, size = 16, color = "#ffffff" }) {
    switch (type) {
        case "flood":
            return (
                <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l8 6v4" />
                    <path d="M4 9l8-6" />
                    <path d="M2 16c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2" />
                    <path d="M2 20c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2" />
                </svg>
            );
        case "landslide":
            return (
                <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 20h18" />
                    <path d="M3 20L10 6l5 8 6 6" />
                    <circle cx="17" cy="7" r="1.5" fill={color} />
                    <circle cx="20" cy="11" r="1.5" fill={color} />
                </svg>
            );
        case "storm_surge":
            return (
                <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 18c2 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2" />
                    <path d="M4 13c3-6 10-8 14-4-2 0-4 1-4 3 0 1 1 2 3 2" />
                </svg>
            );
        case "fault":
            return (
                <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12h4l3-7 4 14 3-7h6" />
                </svg>
            );
        case "road_blocked":
            return (
                <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
            );
        default:
            return (
                <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2">
                    <circle cx="12" cy="12" r="8" />
                </svg>
            );
    }
}