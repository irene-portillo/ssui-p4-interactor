import type { Receipt } from "../splitLogic/ReceiptSplitter.js";

// structure of receipt data returned from backend
// cost can be null if Gemini couldnt read the price
export type ReceiptDraft = {
    id: string;
    items: { id: string; name: string; cost: number | null }[];
    notes: string[];
}

//===================================================================
// Sends cropped receipt img to backend and gets draft items
// Sends draft to review popup before returning final receipt
//===================================================================
export class ExtractItems {
    
    public constructor(
        private review: (draft: ReceiptDraft) => Promise<Receipt>
    ) {}

    public async parseReceipt(input: Blob, signal?: AbortSignal)
        : Promise<Receipt> {
        // make sure input contains img data
        if (!(input instanceof Blob)) {
            throw new Error("Choose a receipt image first please");
        }
        // convert img to send to backend
        const image = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            // return img data once reader finishes reading
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(input);
        });
        // send img to backend which then sends it to Gemini
        const response = await fetch("/api/receipt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image }),
            signal
        });
        // get receipt data from response
        // NOTE: most checks are done in backend so just relying on that 
        // validation being correct
        let data;
        try {
            data = await response.json();
        } catch (error) {
            throw new Error("Data returned was bad. Please retry");
        }
        // show error from backend if failed
        if (!response.ok || signal?.aborted) {
            throw new Error(data?.error);
        }

        // let user review/edit draft before returning receipt
        return this.review(data as ReceiptDraft);
    }
}