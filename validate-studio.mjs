const categories = new Set([
    "Photo Studio",
    "Film Stage",
    "Podcast Lounge",
    "Music Suite",
    "Workshop",
]);

export function validateStudio(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        return "Send a studio listing.";
    }

    for (const field of ["title", "location", "overview"]) {
        if (typeof input[field] !== "string" || !input[field].trim()) {
            return `Please enter the studio ${field}.`;
        }
    }

    if (!categories.has(input.category)) {
        return "Choose a valid studio category.";
    }

    if (!Number.isFinite(input.hourlyRate) || input.hourlyRate <= 0) {
        return "Hourly rate must be greater than zero.";
    }

    if (!Number.isFinite(input.securityDeposit) || input.securityDeposit < 0) {
        return "Security deposit must be zero or greater.";
    }

    if (!Number.isSafeInteger(input.maxCapacity) || input.maxCapacity < 1) {
        return "Maximum capacity must be a positive whole number.";
    }

    if (typeof input.imageUrl !== "string" || !URL.canParse(input.imageUrl)) {
        return "Enter a valid studio image URL.";
    }

    if (!["http:", "https:"].includes(new URL(input.imageUrl).protocol)) {
        return "Use an HTTP or HTTPS studio image URL.";
    }

    if (!Array.isArray(input.amenities) || input.amenities.some(
        (item) => typeof item !== "string" || !item.trim()
    )) {
        return "Provide amenities as a list of names.";
    }

    return null;
}