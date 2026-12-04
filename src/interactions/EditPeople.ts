import { ReceiptBoard, money } from "../display/ReceiptBoard.js";
import { Popup } from "../display/Popup.js";
import { PeopleEntry } from "../display/PeopleEntry.js";
import { Button } from "../display/Buttons.js";

//===================================================================
// Handles adding removing and renaming people on board
// Gets user input and passes changes to receipt board
//===================================================================
export class EditPeople {
    private editor: HTMLInputElement | undefined;
    private dialog: HTMLDialogElement | undefined;

    public constructor(
        private canvas: HTMLCanvasElement,
        private board: ReceiptBoard,
        private cancelDrag: () => void,
        private report: (message: string) => void
    ) {
        // open add person popup on btn click
        document.getElementById("add-person")!
            .addEventListener("click", () => this.add());
        // check if user double clicked a person name
        canvas.addEventListener("dblclick", (event) => {
            const point = this.position(event);
            // ignore if user clicked remove btn
            if (board.pickRemove(point.x, point.y)) return;

            const person = board.pickName(point.x, point.y);
            if (person) {
                this.rename(person);
            }
        });
        // close name editor if board pos changes
        window.addEventListener("resize", () => this.closeEditor());
        window.addEventListener("scroll", () => this.closeEditor(), true);
    }
    // put editable textbox over name 
    private rename(personId: string): void {
        this.cancelDrag();
        this.closeEditor();
        // find person based on id
        const person = this.board.people.find(
            (person) => person.id === personId
        );
        if (!person) return;
        // get bounds of name on canvas
        const bounds = this.board.nameBounds(personId);
        if (bounds.width <= 15) return;
        // get canvas scale to convert canvas coords to screen coords
        const canvasBox = this.canvas.getBoundingClientRect();
        const scaleX = canvasBox.width / this.canvas.width;
        const scaleY = canvasBox.height / this.canvas.height;
        // create textbox w curr name
        const input = document.createElement("input");
        input.type = "text";
        input.value = person.name;
        input.maxLength = 24;
        // position textbox over drawn name
        input.style.position = "fixed";
        input.style.left = canvasBox.left + (bounds.x + 5) * scaleX + "px";
        input.style.top = canvasBox.top + (bounds.y + 3) * scaleY + "px";
        input.style.width = Math.max(0, (bounds.width - 5) * scaleX) + "px";
        input.style.height = "30px";

        document.body.append(input);
        this.editor = input;

        // esc cancels editing and enter saves new name
        input.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                this.closeEditor();
            } else if (event.key === "Enter") {
                event.preventDefault();
                // dont allow empty name
                if (!input.value.trim()) {
                    input.setCustomValidity("Enter a name.");
                    input.reportValidity();
                    return;
                }
                // update person's name on board
                this.board.renamePerson(personId, input.value);
                this.closeEditor();
                this.report("Name updated.");
            }
        });

        // clear error when user changes input
        input.addEventListener("input", () => input.setCustomValidity(""));
        // close editor if user clicks away
        input.addEventListener("blur", () => this.closeEditor());
        // highlight curr name so user can replace it right away
        input.focus();
        input.select();
    }

    // popup for adding one or more people
    private add(): void {
        this.cancelDrag();
        const dialog = this.open("Add person");

        // reuse people entry table from setup screen
        const form = document.createElement("form");
        const table = new PeopleEntry();
        table.addName("", false);

        const actions = document.createElement("div");
        actions.className = "dialog-actions";

        // submit btn for adding people to board
        const add = document.createElement("button");
        add.type = "submit";
        add.textContent = "Add people";
        add.className = "primary-action";

        // btn for adding another row to table
        const row = new Button("Add row", () => table.addName());

        actions.append(add, row.element);
        form.append(table.element, actions);

        // add entered names to board when form is submitted
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            if (table.values.length) {
                this.board.addPeople(table.values);
                this.report("Person added.");
            }
            dialog.close();
        });

        dialog.append(form);
        dialog.showModal();
        table.names[0].focus();
    }

    // preview changes before removing person
    public remove(personId: string): void {
        this.cancelDrag();
        // find person based on id
        const person = this.board.people.find(
            (person) => person.id === personId
        );
        if (!person) return;
        const dialog = this.open("Remove " + person.name + "?");
        // preview removal without changing actual receipt yet
        this.board.previewRemove(personId);
        // get changes in amounts owed after removing person
        const details = document.createElement("div");
        const changes = this.board.removalChanges();
        // show prev and new amount for each affected person
        for (const change of changes) {
            const row = document.createElement("p");
            const amount = document.createElement("strong");
            amount.textContent = money(change.after);
            row.append(
                change.name + ": " + money(change.before) + " → ",// arrow copy paste
                amount
            );
            details.append(row);
        }

        if (!changes.length) {
            details.textContent = "No item amounts change.";
        }

        // actually remove person when user confirms
        const confirm = new Button("Remove " + person.name, () => {
            this.board.confirmRemove();
            dialog.close();
            this.report("Person removed. Undo restores their assignments.");
        });

        // clear preview when popup closes
        dialog.addEventListener("close", () => this.board.clearPreview(), {
            once: true
        });
        dialog.append(details, confirm.element);
        dialog.showModal();

        const close = dialog.querySelector<HTMLButtonElement>(".close-button");
        if (close) close.focus();
    }

    // make sure only one person popup/editor is open at a time
    private open(title: string): HTMLDialogElement {
        this.closeEditor();

        // close prev popup if there is one
        if (this.dialog) {
            this.dialog.close();
        }
        const dialog = new Popup(title).element;

        // reset stored popup when it closes
        dialog.addEventListener("close", () => {
            if (this.dialog === dialog) {
                this.dialog = undefined;
            }
        }, { once: true });

        this.dialog = dialog;
        return dialog;
    }

    // remove name textbox from screen
    private closeEditor(): void {
        const input = this.editor;
        this.editor = undefined;
        if (input) input.remove();
    }

    // convert mouse pos from screen coords to canvas coords
    private position(event: MouseEvent): { x: number; y: number } {
        const box = this.canvas.getBoundingClientRect();
        return {
            x: ((event.clientX - box.left) * this.canvas.width) / box.width,
            y: ((event.clientY - box.top) * this.canvas.height) / box.height
        };
    }
}