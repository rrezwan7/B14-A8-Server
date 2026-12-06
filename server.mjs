import express from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { auth } from "./auth.mjs";
import { db } from "./db.mjs";
import { validateStudio } from "./validate-studio.mjs";
import { ObjectId } from "mongodb";
import { parseBookingSlot } from "./booking-slot.mjs";

const app = express();
const port = process.env.PORT || 4000;

app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});

app.all("/api/auth/{*path}", toNodeHandler(auth));

app.get("/api/me", async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
        return res.status(401).json({ message: "Please sign in." });
    }

    const { id, name, email } = session.user;
    return res.json({ user: { id, name, email } });
});

app.get("/api/studios/featured", async (req, res) => {
    try {
        const studios = await db
            .collection("studios")
            .find({})
            .project({ title: 1, category: 1, imageUrl: 1, hourlyRate: 1, location: 1, rating: 1 })
            .sort({ createdAt: -1, _id: -1 })
            .limit(6)
            .toArray();

        res.json(studios);
    } catch {
        res.status(500).json({ message: "Could not load featured studios." });
    }
});
app.get("/api/studios/:id", async (req, res) => {
    const { id } = req.params;

    if (!/^[a-f\d]{24}$/i.test(id)) {
        return res.status(400).json({ message: "Invalid studio ID." });
    }

    try {
        const studio = await db.collection("studios").findOne(
            { _id: new ObjectId(id) },
            {
                projection: {
                    title: 1,
                    category: 1,
                    location: 1,
                    imageUrl: 1,
                    overview: 1,
                    hourlyRate: 1,
                    securityDeposit: 1,
                    maxCapacity: 1,
                    amenities: 1,
                    ownerName: 1,
                    rating: 1,
                },
            }
        );

        if (!studio) {
            return res.status(404).json({ message: "Studio not found." });
        }

        return res.json(studio);
    } catch {
        return res.status(500).json({ message: "Could not load studio details." });
    }
});
app.get("/api/studios", async (req, res) => {
    const category = req.query.category;

    if (category !== undefined && typeof category !== "string") {
        return res.status(400).json({ message: "Choose one studio category." });
    }

    const selectedCategory = category?.trim();
    const filter = selectedCategory ? { category: selectedCategory } : {};

    try {
        const studios = await db
            .collection("studios")
            .find(filter)
            .project({ title: 1, category: 1, imageUrl: 1, hourlyRate: 1, location: 1, rating: 1 })
            .sort({ createdAt: -1, _id: -1 })
            .toArray();

        res.json(studios);
    } catch {
        res.status(500).json({ message: "Could not load studios." });
    }
});

app.post("/api/studios", express.json(), async (req, res) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in." });
        }

        const error = validateStudio(req.body);
        if (error) {
            return res.status(400).json({ message: error });
        }

        const input = req.body;
        const studio = {
            title: input.title.trim(),
            category: input.category,
            location: input.location.trim(),
            overview: input.overview.trim(),
            imageUrl: input.imageUrl.trim(),
            hourlyRate: input.hourlyRate,
            securityDeposit: input.securityDeposit,
            maxCapacity: input.maxCapacity,
            amenities: input.amenities.map((item) => item.trim()),
            ownerEmail: session.user.email,
            ownerName: session.user.name,
            createdAt: new Date(),
        };

        const result = await db.collection("studios").insertOne(studio);
        return res.status(201).json({ _id: result.insertedId });
    } catch {
        return res.status(500).json({ message: "Could not create the studio." });
    }
});
app.get("/api/my-listings", async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in." });
        }

        const listings = await db
            .collection("studios")
            .find({ ownerEmail: session.user.email })
            .sort({ createdAt: -1, _id: -1 })
            .toArray();

        return res.json(listings);
    } catch {
        return res.status(500).json({ message: "Could not load your studio listings." });
    }
});
app.post("/api/studio-photos",
    async (req, res, next) => {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in." });
        }

        next();
    },
    express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "3mb" }),
    async (req, res) => {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
            return res.status(400).json({ message: "Choose a JPG, PNG, or WebP photo." });
        }

        const key = process.env.IMGBB_API_KEY;
        if (!key) {
            return res.status(500).json({ message: "Photo uploads are not configured." });
        }

        const form = new FormData();
        form.append("image", req.body.toString("base64"));

        try {
            const uploadUrl = new URL("https://api.imgbb.com/1/upload");
            uploadUrl.searchParams.set("key", key);

            const response = await fetch(uploadUrl, {
                method: "POST",
                body: form,
                signal: AbortSignal.timeout(20000),
            });
            const result = await response.json();

            if (!response.ok || !result.success || !result.data?.url) {
                return res.status(502).json({ message: "ImgBB could not upload the photo." });
            }

            return res.status(201).json({ imageUrl: result.data.url });
        } catch {
            return res.status(502).json({ message: "Could not reach ImgBB. Please try again." });
        }
    }
);
app.put("/api/studios/:id", express.json(), async (req, res) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in." });
        }

        const { id } = req.params;
        if (!/^[a-f\d]{24}$/i.test(id)) {
            return res.status(400).json({ message: "Invalid studio ID." });
        }

        const error = validateStudio(req.body);
        if (error) {
            return res.status(400).json({ message: error });
        }

        const input = req.body;
        const result = await db.collection("studios").updateOne(
            { _id: new ObjectId(id), ownerEmail: session.user.email },
            {
                $set: {
                    title: input.title.trim(),
                    category: input.category,
                    location: input.location.trim(),
                    overview: input.overview.trim(),
                    imageUrl: input.imageUrl.trim(),
                    hourlyRate: input.hourlyRate,
                    securityDeposit: input.securityDeposit,
                    maxCapacity: input.maxCapacity,
                    amenities: input.amenities.map((item) => item.trim()),
                    updatedAt: new Date(),
                },
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({ message: "Listing not found in your account." });
        }

        return res.json({ message: "Studio updated." });
    } catch {
        return res.status(500).json({ message: "Could not update the studio." });
    }
});
app.delete("/api/studios/:id", async (req, res) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in." });
        }

        const { id } = req.params;
        if (!/^[a-f\d]{24}$/i.test(id)) {
            return res.status(400).json({ message: "Invalid studio ID." });
        }

        const result = await db.collection("studios").deleteOne({
            _id: new ObjectId(id),
            ownerEmail: session.user.email,
        });

        if (result.deletedCount === 0) {
            return res.status(404).json({ message: "Listing not found in your account." });
        }

        return res.json({ message: "Studio deleted." });
    } catch {
        return res.status(500).json({ message: "Could not delete the studio." });
    }
});
app.post("/api/bookings", express.json(), async (req, res) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in to book a studio." });
        }

        const studioId = req.body?.studioId;
        if (typeof studioId !== "string" || !/^[a-f\d]{24}$/i.test(studioId)) {
            return res.status(400).json({ message: "Choose a valid studio." });
        }

        const slot = parseBookingSlot(req.body);
        if (slot.error) {
            return res.status(400).json({ message: slot.error });
        }

        const studio = await db.collection("studios").findOne(
            { _id: new ObjectId(studioId) },
            { projection: { title: 1, hourlyRate: 1 } }
        );

        if (!studio) {
            return res.status(404).json({ message: "Studio not found." });
        }

        const bookings = db.collection("bookings");
        const overlap = await bookings.findOne(
            {
                studioId: studio._id,
                status: "Confirmed",
                startAt: { $lt: slot.endAt },
                endAt: { $gt: slot.startAt },
            },
            { projection: { _id: 1 } }
        );

        if (overlap) {
            return res.status(409).json({
                message: "This studio already has a confirmed booking during that time.",
            });
        }

        const result = await bookings.insertOne({
            studioId: studio._id,
            studioTitle: studio.title,
            hourlyRate: studio.hourlyRate,
            userId: session.user.id,
            startAt: slot.startAt,
            endAt: slot.endAt,
            status: "Pending",
            createdAt: new Date(),
        });

        return res.status(201).json({ _id: result.insertedId, status: "Pending" });
    } catch {
        return res.status(500).json({ message: "Could not create the booking." });
    }
});

app.get("/api/my-bookings", async (req, res) => {
    res.set("Cache-Control", "private, no-store");

    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in to view your bookings." });
        }

        const bookings = await db
            .collection("bookings")
            .find({ userId: session.user.id })
            .project({
                studioId: 1,
                studioTitle: 1,
                hourlyRate: 1,
                startAt: 1,
                endAt: 1,
                status: 1,
            })
            .sort({ startAt: -1, _id: -1 })
            .toArray();

        return res.json(bookings);
    } catch {
        return res.status(500).json({ message: "Could not load your bookings." });
    }
});
app.patch("/api/bookings/:id/cancel", async (req, res) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({ message: "Please sign in to cancel a booking." });
        }

        const { id } = req.params;
        if (!/^[a-f\d]{24}$/i.test(id)) {
            return res.status(400).json({ message: "Invalid booking ID." });
        }

        const result = await db.collection("bookings").updateOne(
            {
                _id: new ObjectId(id),
                userId: session.user.id,
                status: "Pending",
            },
            {
                $set: { status: "Cancelled", cancelledAt: new Date() },
            }
        );

        if (result.matchedCount === 0) {
            return res.status(409).json({
                message: "No pending booking in your account matches this request.",
            });
        }

        return res.json({ status: "Cancelled" });
    } catch {
        return res.status(500).json({ message: "Could not cancel the booking." });
    }
});
app.listen(port, () => {
    console.log(`StudioSpace API running at http://localhost:${port}`);
});