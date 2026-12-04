import { EntryTable } from "./EntryTable.js";

//===================================================================
// Table for entering names when setting up or adding people
//===================================================================
export class PeopleEntry extends EntryTable {
    private inputs: HTMLInputElement[] = [];

    constructor(private onRemove: () => void = () => {}) {
        super(["Name", "Action"]);
    }

    public get names(): HTMLInputElement[] {
        return this.inputs.slice();
    }
    // empty rows dont count as people
    public get values(): string[] {
        const names: string[] = [];
        for (const input of this.inputs) {
            const name = input.value.trim();
            if (name) names.push(name);
        }
        return names;
    }

    // Make name textbox and remove btn using base entry table
    public addName(name = "", focus = true): HTMLInputElement {
        // make the textbox here
        const input = document.createElement("input");
        input.value = name;
        input.maxLength = 24;
        // then the btn 
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        // then set up remove action 
        const row = this.addRow([input, remove]);
        remove.addEventListener("click", () => {
            row.remove();
            this.inputs = this.inputs.filter(i => i !== input);
            this.onRemove();
        });

        // story created textbox in array
        this.inputs.push(input);
        if (focus) input.focus();
        return input;
    }

    public override clear(): void {
        super.clear();
        this.inputs = [];
    }
}
