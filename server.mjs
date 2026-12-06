import express from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { auth } from "./auth.mjs";
import { db } from "./db.mjs";
import { validateStudio } from "./validate-studio.mjs";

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
app.listen(port, () => {
    console.log(`StudioSpace API running at http://localhost:${port}`);
});