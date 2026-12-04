import { ReceiptBoard } from "../display/ReceiptBoard.js";
import { RoundButton, HelpButton, HelpNote, RemoveButton } from "../display/Buttons.js";

//===================================================================
// Places help and remove btns on top of canvas receipts
// Updates their pos as receipts are moved or board is scrolled
//===================================================================
export class CanvasHelp {
    // map receipt/person ids to their btn objs
    private buttons = new Map<string, HelpButton>();
    private removeButtons = new Map<string, RemoveButton>();
    private note: HelpNote;

    public constructor(private board: ReceiptBoard, 
        private viewport: HTMLElement, cancelDrag: () => void,
        private removePerson: (id: string) => void = () => {}
    ) {
        // reuse one help popup for all help btns
        this.note = new HelpNote(viewport, cancelDrag);
        // update btn positions whenever board layout changes
        board.onLayout = () => this.update();
        this.update();
    }

    // get instructions based on type of receipt
    private instructions(id: string): string {
        return id === "receipt"
            ? "CONTROLS: \nDrag item to person(s) to assign " +
              "\nOR shift+drag mouse along empty space to select many items" +
              " \nOR Ctrl+click toggles selection" +
              " \nOR esc. cancels move\nDouble-click item to edit properties"
            : "CONTROLS: \nDouble-click name to rename " +
              "\nOR drag empty space to move whole column  " +
              "\nOR items to reorder or transfer them " +
              "\nOR return item to receipt to unassign\nDouble-click item to edit properties";
    }

    // Place help/remove btns at their current canvas positions
    private update(): void {
        // get curr positions and ids of visible receipt headers
        const anchors = this.board.helpAnchors();
        const active = new Set<string>();
        for (const anchor of anchors) active.add(anchor.id);

        // remove btns for receipts that are no longer visible
        for (const [id, button] of this.buttons) {
            if (!active.has(id)) {
                //  close help note if it belongs to this btn
                this.note.removed(button.element);
                button.element.remove();
                this.buttons.delete(id);
                //  do the same for remove btn if there is one
                this.removeButtons.get(id)?.element.remove();
                this.removeButtons.delete(id);
            }
        }

        // go through each visible receipt
        for (const anchor of anchors) {
            let button = this.buttons.get(anchor.id);
            // create help btn if receipt doesnt have one yet
            if (!button) {
                button = new HelpButton(this.instructions(anchor.id), this.note);
                this.buttons.set(anchor.id, button);
                this.viewport.append(button.element);
            }
            // move existing btn to curr receipt pos
            button.position(anchor.x, anchor.y);
            // keep btn on top of its receipt if being dragged
            button.element.style.zIndex = anchor.floating ? "4" : "";
            // only person receipts have a remove btn
            if (anchor.id !== "receipt") {
                let remove = this.removeButtons.get(anchor.id);
                // create remove btn if needed
                if (!remove) {
                    remove = new RemoveButton(() => this.removePerson(anchor.id));
                    this.removeButtons.set(anchor.id, remove);
                    this.viewport.append(remove.element);
                }
                // place remove btn to the right of help btn w a 3px gap
                remove.position(anchor.x + RoundButton.size + 3, anchor.y);
                remove.element.style.zIndex = anchor.floating ? "4" : "";
            }
        }
        // update pos of help note if open
        this.note.position();
    }
}