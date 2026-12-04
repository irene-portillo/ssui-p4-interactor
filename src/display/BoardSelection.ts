type Box = { x: number; y: number; width: number; height: number };
type Card = { x: number; y: number; width: number; height: number; id: string };

//===================================================================
// Keeps track of selected items and which list they are from
// Used for ctrl click and shift drag selection
//===================================================================
export class BoardSelection {
    // id of receipt where items are currently being selected
    private container: string | undefined;
    // ids of curr selected items to avoid duplicates
    private ids = new Set<string>();

    // box drawn when selecting multiple items w shift drag
    public selectionBox: Box | undefined;

    // get curr selection
    public get state() {
        return {
            container: this.container,
            ids: Array.from(this.ids)
        };
    }

    // set receipt and items that are selected
    public set(container: string | undefined, ids: string[]): void {
        this.container = container;
        this.ids = new Set(ids);
    }

    // clear selection and remove selection box
    public clear(): void {
        this.set(undefined, []);
        this.selectionBox = undefined;
    }

    // deselect all items
    public clearItems(): void {
        this.ids.clear();
    }

    // check if item is selected in receipt
    public has(container: string, id: string): boolean {
        return this.container === container && this.ids.has(id);
    }

    // ctrl/cmd click toggles selection of an item
    // regular click selects item if not already selected
    public selectCard(container: string, id: string, toggle: boolean): void {
        // clear if clicking in another receipt
        if (this.container !== container) {
            this.ids.clear();
        }
        this.container = container;

        // if ctrl/cmd pressed then add or remove item from selection
        if (toggle) {
            if (this.ids.has(id)) {
                this.ids.delete(id);
            } else {
                this.ids.add(id);
            }
        } else if (!this.ids.has(id)) {
            this.ids = new Set([id]);
        }
    }

    // select items that overlap w selection box
    public selectRectangle(container: string, area: Box,
                           x1: number, y1: number, x2: number, y2: number,
                           init: string[], cards: Card[]): number {
        // get edges of selection box 
        // also make sure box stays within curr receipt area
        const left = Math.max(area.x, Math.min(x1, x2));
        const top = Math.max(area.y, Math.min(y1, y2));
        const right = Math.min(area.x + area.width, Math.max(x1, x2));
        const bottom = Math.min(area.y + area.height, Math.max(y1, y2));
        // start w items selected before 
        this.set(container, init);
        // store pos and size of box to be drawn
        this.selectionBox = { x: left, y: top, width: Math.max(0, right - left),
            height: Math.max(0, bottom - top) };
        // only check for items if box is valid
        if (right > left && bottom > top) {
            // check if bounds of each card overlap w selection box
            for (const card of cards) {
                if (card.x < right && card.x + card.width > left &&
                    card.y < bottom && card.y + card.height > top) {
                    this.ids.add(card.id);
                }
            }
        }
        // return amt of selected items
        return this.ids.size;
    }
}
