import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { db, mongoClient } from "./db.mjs";
import { APIError, createAuthMiddleware } from "better-auth/api";

export const auth = betterAuth({
    appName: "StudioSpace",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(db, { client: mongoClient }),
    hooks: {
        before: createAuthMiddleware(async (ctx) => {
            if (ctx.path !== "/sign-up/email") return;

            const password = ctx.body?.password;
            if (
                typeof password !== "string" ||
                !/[A-Z]/.test(password) ||
                !/[a-z]/.test(password)
            ) {
                throw new APIError("BAD_REQUEST", {
                    message: "Use at least one uppercase and one lowercase letter.",
                });
            }
        }),
    },
    socialProviders: {
        google: {
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
    },
    emailAndPassword: {
        enabled: true,
        minPasswordLength: 6,
        autoSignIn: false,
    },
});