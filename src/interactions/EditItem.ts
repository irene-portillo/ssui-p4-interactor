import { ReceiptBoard, money } from "../display/ReceiptBoard.js";
import { splitCents } from "../splitLogic/ReceiptSplitter.js";
import { ShareWeights } from "../splitLogic/ShareWeights.js";
import { EntryTable } from "../display/EntryTable.js";
import { Popup } from "../display/Popup.js";
import { Button } from "../display/Buttons.js";

//===================================================================
// Opens popup for editing item name price and how its split
//===================================================================
export class EditItem {
    constructor(canvas: HTMLCanvasElement, private board: ReceiptBoard,
                private cancelDrag: () => void) {
        canvas.addEventListener("dblclick", event => {
            // dont open another popup if one is already open
            if (document.querySelector("dialog[open]")) return;
            // convert mouse pos to canvas coords
            const b = canvas.getBoundingClientRect();
            const x = (event.clientX - b.left) * canvas.width / b.width;
            const y = (event.clientY - b.top) * canvas.height / b.height;
            // check if user double clicked an item
            const hit = board.pickItem(x, y);
            if (hit) this.open(hit.itemId);
        });
    }

    private open(itemId: string): void {
        // reset drag and hover state
        this.cancelDrag();
        this.board.setHover();
        // get item and ppl assigned to it
        const data = this.board.itemProperties(itemId);
        if (!data) return;
        const dialog = new Popup("Item properties", "item-properties").element;
        // inputs with curr item name and price
        const name = document.createElement("input");
        name.value = data.item.name;
        name.maxLength = 120;

        const price = document.createElement("input");
        price.inputMode = "decimal";
        price.value = (data.item.cost / 100).toFixed(2);
        // reuse entry table for item properties
        const fields = new EntryTable(["Item", "Price ($)"]);
        fields.addRow([name, price]);
        dialog.append(fields.element);

        // split properties section
        const heading = document.createElement("h3");
        heading.textContent = "Split properties";
        dialog.append(heading);

        // show instructions based on how many ppl have item
        const hint = document.createElement("p");
        if (data.people.length > 1) {
            hint.textContent = "Enter a percentage to adjust split.";
        } else if (data.people.length === 1) {
            hint.textContent = "NOTE: One person has the whole item";
        } else {
            hint.textContent = "Drag this item to a person to start splitting it";
        }
        dialog.append(hint);

        const legend = new EntryTable(["Person", "Share (%)", "Amount"]);
        legend.element.classList.add("share-legend");

        // keep track of inputs and amounts for each person
        const percentages: HTMLInputElement[] = [];
        const amounts: HTMLSpanElement[] = [];
        const error = document.createElement("p");

        // only need editable shares if more than 1 person has item
        let shares: ShareWeights | undefined;
        if (data.people.length > 1) {
            shares = new ShareWeights(data.people.length, data.weights);
        }

        // convert entered price from dollars to cents
        const readPrice = (): number => {
            const value = price.value.trim();
            // check for valid price w up to 2 decimal places
            if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN;

            const [dollars, decimals = ""] = value.split(".");
            const cents = Number(dollars) * 100 +
                Number((decimals + "00").slice(0, 2));

            return Number.isSafeInteger(cents) && cents > 0 ? cents : NaN;
        };

        // update preview of shares and amounts without changing actual receipt
        const update = () => {
            const cost = readPrice();
            // get custom weights if there are any
            let weights: number[] | undefined;
            if (shares) weights = shares.weights;
            // o.w. give everyone same weight for equal split
            if (!weights) {
                weights = [];
                for (let i = 0; i < data.people.length; i++) {
                    weights.push(1);
                }
            }
            // calculate how many cents each person owes
            const cents = Number.isFinite(cost) ? splitCents(cost, weights) : [];
            // update each person's percentage and amount shown in table
            for (let index = 0; index < data.people.length; index++) {
                percentages[index].value = String(shares ? shares.percentages[index] : 100);
                amounts[index].textContent = cents.length ? money(cents[index]) : "--";
            }
        };

        // create row for each person assigned to item
        for (let index = 0; index < data.people.length; index++) {
            const person = data.people[index];
            const label = document.createElement("span");
            label.className = "share-person";
            label.textContent = person.name;
            // input for person's share
            const percent = document.createElement("input");
            percent.type = "number";
            percent.min = "1";
            percent.max = "100";
            percent.step = "any";
            // cant change share if only 1 person has item
            percent.disabled = !shares;
            // adjust other shares when one person's percentage changes
            percent.addEventListener("change", () => {
                if (shares && percent.value.trim()) {
                    shares.setPercent(index, Number(percent.value));
                }
                update();
            });

            // amount person owes based on their share
            const amount = document.createElement("span");

            // store inputs and amounts so we can update them later
            percentages.push(percent);
            amounts.push(amount);
            legend.addRow([label, percent, amount]);
        }

        // only show table if item is assigned
        if (data.people.length) dialog.append(legend.element);

        error.hidden = true;
        dialog.append(error);

        // recalculate amounts if price changes
        price.addEventListener("input", update);
        update();
        const actions = document.createElement("div");
        actions.className = "dialog-actions";

        // save changes to actual receipt when apply btn is clicked
        const apply = new Button("Apply", () => {
            try {
                let weights: number[] | undefined;
                if (shares) weights = shares.weights;
                this.board.editItem(itemId, name.value, readPrice(), weights);
                dialog.close();
            } catch (problem) {
                // show error if changes couldnt be applied
                error.hidden = false;
                error.textContent = problem instanceof Error
                    ? problem.message : String(problem);
            }
        });

        
        apply.element.className = "primary-action";
        actions.append(apply.element);

        // give option to reset everyone's share to equal split
        if (shares) {
            const equal = new Button("Equal shares", () => {
                shares.reset();
                update();
            });
            actions.append(equal.element);
        }

        dialog.append(actions);
        dialog.showModal();
        name.focus();
    }
}