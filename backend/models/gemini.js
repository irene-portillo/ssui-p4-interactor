const { schema, validateDraft } = require("../receiptData.js");
const { setupAPI } = require("../factory/geminiFactory.js");
const { readFile } = require("node:fs/promises");
const path = require("path");

//===================================================================
// Actually run through and try to get a response from gemini given 
// an image 
//===================================================================
async function promptGemini(image, options = {}) {
    // Make sure an img was privideds
    if (!image) {
        throw new Error("No receipt image provided");
    }

    // Get img type and data from uploaded img but only allow png, jpeg, and webp
    // Get file type from img header
    const [header, imageData] = image.split(",");
    const fileType = header.replace("data:", "").replace(";base64", "");
    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(fileType) || !imageData) {
        throw new Error("Invalid receipt image");
    }

    // Get instructions from our prompt file
    const promptPath = path.join(__dirname, "..", "prompt.txt");
    const prompt = await readFile(promptPath, "utf8");
    const ai = setupAPI();

    // Stop waiting after 50 seconds or if user cancels
    const timeout = AbortSignal.timeout(50000);
    let signal = timeout;
    if (options.signal) {
        signal = AbortSignal.any([options.signal, timeout]);
    }

    // Send img + our instructions to gemini
    let response;

    try {
        response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: [
                { text: prompt },
                {
                    inlineData: {
                        mimeType: fileType,
                        data: imageData
                    }
                }
            ],
            config: {
                responseMimeType: "application/json",
                responseJsonSchema: schema,
                abortSignal: signal
            }
        });
    } catch (error) {
        // Make sure to make errors clearer if failed API request
        if (options.signal?.aborted) {
            throw new Error("Receipt extraction canceled");
        }

        if (timeout.aborted) {
            throw new Error("Extraction timed out, try a smaller crop");
        }
    
        throw new Error("API request failed. Please "+
            "check your API key or useage/limit or try again later");
    
    }

    // Make sure Gemini finished getting items
    if (!response.text) {
        throw new Error("API request succeeded but no text returned! Please "+
            "check receipt to see if you can get a smaller or clearer receipt "+
            "region or try again" );
    }

    // Get JSON contents from returned response
    let draft = "";

    try {
        draft = JSON.parse(response.text);
    } catch (error) {
        throw new Error("Bad/invalid JSON received!");
    }

    return validateDraft(draft);
}

module.exports = { promptGemini };