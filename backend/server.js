// Ultra-simple web server implemented with Express
// This just serves everything in the folder named below when requested

// Bring in the object for the express API
const express = require("express");
const path = require("node:path");
const { existsSync } = require("node:fs");

// folder we will serve files out of
const SERVICE_FOLDER = path.join(__dirname, "..", "out");

// port we will use for HTTP on localhost
const PORT = 8080;

// load in the .env file
const envFile = path.join(__dirname, "..", ".env");

if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

// create and run the server
const { promptGemini } = require("./models/gemini.js");

express()
    // set it up to serve static content from our folder
    .use(express.static(SERVICE_FOLDER))
    .use(express.json({ limit: "9mb" }))
    // Receive receipt img from frontend and get items from Gemini
    .post("/api/receipt", async (req, res) => {
        // Stop waiting for Gemini if user cancels request
        const controller = new AbortController();
        res.on("close", () => {
            if (!res.writableEnded) {
                controller.abort();
            }
        });
        // Send extracted receipt data back to frontend
        try {
            const draft = await promptGemini(req.body.image, {
                signal: controller.signal
            });
            res.json(draft);
        } catch (error) {
            if (!res.destroyed) {
                res.status(500).json({ error: error.message });
            }
        }
    })
    // and start it listening on our port
    .listen(PORT);

// report to the console to show we have (re)started
console.log(`Local server listening on ${PORT}, serving files from "${SERVICE_FOLDER}"`);