import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;

if (!uri) {
    throw new Error("Set MONGODB_URI before starting the server.");
}

export const mongoClient = new MongoClient(uri);
export const db = mongoClient.db("studiospace");