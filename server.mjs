import express from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { auth } from "./auth.mjs";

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

app.listen(port, () => {
    console.log(`StudioSpace API running at http://localhost:${port}`);
});