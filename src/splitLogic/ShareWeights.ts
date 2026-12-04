import { splitCents } from "./ReceiptSplitter.js";

//===================================================================
// Stores draft percentages for one item while editing its properties
// If one share changes then split remaining percentage among other people
//===================================================================
export class ShareWeights {
    private parts: number[];
    private custom: boolean;

    constructor(private count: number, weights?: number[]) {
        // check if item already has a custom split
        this.custom = weights !== undefined;
        if (weights) {
            this.parts = weights.slice();
        } else {
            this.parts = this.equalParts();
        }
    }

    // use 10000 units to represent 100% so no rounding issues
    private equalParts(): number[] {
        const parts: number[] = [];
        const base = Math.floor(10000 / this.count);
        const rest = 10000 % this.count;
        // give each person equal share and distribute leftover 
        for (let i = 0; i < this.count; i++) {
            if (i < rest) {
                parts.push(base + 1);
            } else {
                parts.push(base);
            }
        }

        return parts;
    }

    // undefined means to use normal equal split in model
    public get weights(): number[] | undefined {
        if (this.custom) {
            return this.parts.slice();
        }
        return undefined;
    }

    // convert units back to percentages for display
    public get percentages(): number[] {
        const values: number[] = [];
        for (const part of this.parts) {
            values.push(part / 100);
        }
        return values;
    }

    // change one person's share and update other shares as needed
    public setPercent(index: number, percent: number): void {
        // make sure valid percent and index were given
        if (!Number.isFinite(percent) || index < 0 ||
            index >= this.count) {
            return;
        }
        // leave at least 1% for each person when possible
        const minimum = this.count <= 100 ? 100 : 1;
        // max share person can have while leaving minimum for others
        const max = 10000 - minimum * (this.count - 1);
        // convert entered percent to units and keep within min/max
        const value = Math.max(minimum,
            Math.min(max, Math.round(percent * 100)));
        // get units left after new share and min shares for others
        const remaining = 10000 - value - minimum * (this.count - 1);
        const ratios: number[] = [];
        let hasRatio = false;
        // get curr shares of other people without their minimum
        // use these as ratios to keep their relative shares
        for (let i = 0; i < this.parts.length; i++) {
            // skip person whose percentage is being edited
            if (i === index) continue;
            const ratio = Math.max(0, this.parts[i] - minimum);
            ratios.push(ratio);
            if (ratio > 0) hasRatio = true;
        }
        if (!hasRatio) ratios.fill(1);
        // reuse splitCents to distribute remaining units exactly
        const shares = splitCents(remaining, ratios);
        // update each person's share
        let next = 0;
        for (let i = 0; i < this.parts.length; i++) {
            // use new value for person being edited
            if (i === index) {
                this.parts[i] = value;
            } else {
                // add back minimum and their part of remaining units
                this.parts[i] = minimum + shares[next];
                next++;
            }
        }
        this.custom = true;
    }

    // reset everyone back to equal shares
    public reset(): void {
        this.parts = this.equalParts();
        this.custom = false;
    }
}