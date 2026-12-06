export function parseBookingSlot(input, now = new Date()) {
    const { startAt, endAt } = input ?? {};

    if (typeof startAt !== "string" || typeof endAt !== "string") {
        return { error: "Choose a start and end time." };
    }

    const start = new Date(startAt);
    const end = new Date(endAt);

    // The client will send UTC timestamps using Date.toISOString().
    if (
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        start.toISOString() !== startAt ||
        end.toISOString() !== endAt
    ) {
        return { error: "Provide valid UTC timestamps for the booking." };
    }

    if (start <= now) {
        return { error: "Choose a start time in the future." };
    }

    if (end <= start) {
        return { error: "End time must be after start time." };
    }

    return { startAt: start, endAt: end };
}