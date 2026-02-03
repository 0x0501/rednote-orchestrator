import dotenv from "dotenv";
import path from "path";

dotenv.config({
    path: path.resolve(__dirname, "../.env.test"),
});

console.log("✅ Environment variables loaded for tests");
