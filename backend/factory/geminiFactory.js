const { GoogleGenAI } = require("@google/genai");

//===================================================================
// Sets up the API as name says. The .env is loaded by backend/server.js 
// before the first request and then this uses it to make a post req on 
// the gemini model 
//===================================================================
function setupAPI() {

    // Check that you included your key in the env file
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
        throw new Error("Read README.md on setting up GEMINI_API_KEY in the " +
        "root .env, then restart npm start. Get a key from Google AI Studio" );
    }
    
    // Send out a request for the gemini api 
    return new GoogleGenAI({ apiKey: key });
}

module.exports = { setupAPI };