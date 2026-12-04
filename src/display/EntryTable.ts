//===================================================================
// Base table used for entering people and items
// Makes headers and rows that can be added/removed
//===================================================================
export class EntryTable {
    public readonly element = document.createElement("div");
    private table = document.createElement("table");
    private body = document.createElement("tbody");

    constructor(headings: string[]) {
        // keep long lst inside scrollable box
        this.element.className = "entry-table";
        this.element.tabIndex = 0;
        this.element.setAttribute("role", "region");

        // Make one header row and caller chooses the column names
        const head = document.createElement("thead");
        const row = document.createElement("tr");
        for (const heading of headings) {
            const cell = document.createElement("th");
            cell.textContent = heading;
            cell.scope = "col";
            row.append(cell);
        }
        head.append(row);

        // Keep header separate from rows that can be removed
        this.table.append(head, this.body);
        this.element.append(this.table);
    }

    // Put each input or button into a cell and return the new row
    // NOTE: caller can remove this row with row.remove()
    public addRow(controls: HTMLElement[]): HTMLTableRowElement {
        const row = document.createElement("tr");
        for (const control of controls) {
            const cell = document.createElement("td");
            cell.append(control);
            row.append(cell);
        }
        this.body.append(row);
        return row;
    }

    // Remove all input rows while keeping the headings
    public clear(): void {
        this.body.replaceChildren();
    }
}
