// Receipt data shape and validation. This is not an AI model, instead how 
// we want to return our info

const schema = {
    type: "object",
    properties: {
        items: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    name: { type: "string" },
                    cost: { type: ["integer", "null"] }
                },
                required: ["name", "cost"],
                additionalProperties: false
            }
        },
        notes: { type: "array", items: { type: "string" } }
    },
    required: ["items", "notes"],
    additionalProperties: false
};

function validateDraft(value) {
    // Make sure values exist
    if (!value || !Array.isArray(value.items) || !Array.isArray(value.notes)){
        throw new Error("Issue, try clearer please");
    }

    // Make item objs and give each one its own ID
    const items = [];
    for (let i = 0; i < value.items.length; i++) {
        const item = value.items[i];
        // try to see if it has a valid price aka number too 
        const validCost = item.cost === null ||
            (Number.isSafeInteger(item.cost) && item.cost >= 0);
        if (!item.name.trim() || !validCost) {
            throw new Error("Invalid item. Try a clearer crop");
        }
        // add to our items with given metadata 
        items.push({
            id: "item-" + (i + 1),
            name: item.name.trim(),
            cost: item.cost
        });
}
    // we only proccess one at a time so it's alright to keep this id
    return { id: "receipt", items, notes: value.notes };
}

module.exports = { schema, validateDraft };
