import { TopObject } from "../toolkit/TopObject.js";
import { ReceiptSplitter, PeopleState, Person, ReceiptItem } from "../splitLogic/ReceiptSplitter.js";
import { CommandHistory } from "../splitLogic/CommandHistory.js";
import { PaperPosition } from "./DragPreview.js";
import { RoundButton } from "./Buttons.js";
import { BoardLayout, BoardContent, CardContent } from "./BoardLayout.js";
import { money } from "./ReceiptObjects.js";
import { BoardOrder } from "./BoardOrder.js";
import { BoardSelection } from "./BoardSelection.js";

export { money } from "./ReceiptObjects.js";

//===================================================================
// Handles changes made to receipt, previews and undo/redo
// Uses BoardLayout to display the current state
//===================================================================
export class ReceiptBoard extends BoardLayout {
    // Undo/redo actions for changes made to the receipt
    public readonly history = new CommandHistory();
    // person whose removal is being previewed
    private pendingRemoval: string | undefined;
    // counter for creating ids for new pp
    private nextPersonId = 1;
    // selected items and curr order of receipts/items
    private selectionState = new BoardSelection();
    private order = new BoardOrder();
    private dragIds: string[] = [];
    // id and snapshot of dragged col
    private columnDrag: string | undefined;
    private columnImage: HTMLCanvasElement | undefined;
    // curr pos and angle of floating paper
    private paper: PaperPosition | undefined;
    // Temp copy of split info used to preview changes before releasing
    private proposed: ReceiptSplitter | undefined;
    // item clicked to start drag
    private dragItem: string | undefined;

    // find person or item from its id
    private findPerson(id: string | undefined, people = this.splitter.people):
     Person | undefined {
        for (const person of people) {
            if (person.id === id) return person;
        }
        return undefined;
    }

    private findItem(id: string | undefined): ReceiptItem | undefined {
        for (const item of this.splitter.items) {
            if (item.id === id) return item;
        }
        return undefined;
    }

    // get drawn receipt panel using its id
    private findPanel(id: string) {
        for (const [panel, panelId] of this.targets) {
            if (panelId === id) return panel;
        }
        throw new Error("Receipt panel not found");
    }

    // get col order without the given person
    private peopleWithout(id: string): string[] {
        const remaining: string[] = [];
        for (const personId of this.order.people(this.splitter)) {
            if (personId !== id) remaining.push(personId);
        }
        return remaining;
    }

    // New bill, discard old ordering, selection and history
    public setReceipt(splitter: ReceiptSplitter): void {
        this.splitter = splitter;
        this.hoverItem = undefined;

        this.order.clear();
        this.selectionState.clear();
        this.history.clear();
        this.clearPreview();
    }

    // Build a proposed split and item order using current drop pt
    public preview(itemId: string, source: string | undefined,
        target: string | undefined, x: number, y: number): string {
        // save prev preview to check if layout needs to change
        const previousItem = this.dragItem;
        const previousTarget = this.activeTarget;
        const previousIds = this.dragIds;
        const previousOrders = this.order.previewItems;
        this.dragItem = itemId;
        // If dragged item is selected, move all selected items from same list
        const container = source || "receipt";
        this.dragIds = [];
        if (this.selectionState.has(container, itemId)) {
            for (const item of this.order.items(container, this.splitter, false)) {
                if (this.selectionState.has(container, item.id)) {
                    this.dragIds.push(item.id);
                }
            }
        } else {
            this.dragIds.push(itemId);
        }
        // clear prev proposal before calculating new one
        this.activeTarget = undefined;
        this.proposed = undefined;
        this.order.previewItems = undefined;
        let message = "Move over a destination. Escape cancels.";
        // Copy mode  change assignments on the copy not on the real bill
        if (target) {
            const proposed = this.clonePeople();
            // move each dragged item from source to target
            for (const id of this.dragIds) {
                // remove old assignment when moving between people
                if (source && source !== target) {
                    proposed.removeAssignment(id, source);
                }
                // receipt itself is not a person assignment
                if (target !== "receipt") {
                    proposed.assignItem(id, target);
                }
            }
            // preview item order and use y coord to find landing slot
            this.order.move(this.splitter, source, target, this.dragIds,
                (ids, committed) => this.insertionIndex(target, y, ids, committed));
            this.proposed = proposed;
            this.activeTarget = target;
            // show how shares will look if dropped here
            if (this.dragIds.length > 1) {
                message =
                    "Preview: " +
                    this.dragIds.length +
                    " items. Changed subtotals are below.";
            } else {
                const shares = proposed.sharesForItem(itemId);
                const amounts: string[] = [];
                for (const share of shares) {
                    const person = this.findPerson(share.personId);
                    if (person) amounts.push(person.name + " " + money(share.cents));
                }
                message = "Preview: Item's in the receipt";
                if (amounts.length) message = "Preview: " + amounts.join(" · ");
            }
        }
        // no board layout change if we're still over the same slot
        const nextOrders = this.order.previewItems;
        let sameOrders = previousOrders === nextOrders;
        if (previousOrders && nextOrders) {
            sameOrders = this.order.same(previousOrders, nextOrders);
        }
        if (previousItem !== itemId || previousTarget !== this.activeTarget ||
            JSON.stringify(previousIds) !== JSON.stringify(this.dragIds) || !sameOrders) {
            this.refresh();
        }
        return message;
    }

    // Only apply a drag once released. Save before and after for undo
    public commit(itemId: string, source: string | undefined): boolean {
        const afterOrders = this.order.previewItems;
        if (!this.activeTarget || !this.proposed || !afterOrders) {
            this.clearPreview();
            return false;
        }
        // save both item order and assignments for undo and redo
        const beforeOrders = this.order.snapshot(this.splitter);
        const beforePeople = this.splitter.peopleState();
        const afterPeople = this.proposed.peopleState();
        // no need to record action if nothing changed
        if (
            JSON.stringify(beforePeople) === JSON.stringify(afterPeople) &&
            this.order.same(beforeOrders, afterOrders)
        ) {
            this.clearPreview();
            return false;
        }
        // Action can apply new state or bring back old state
        let title = "item";
        const item = this.findItem(itemId);
        if (item) title = item.name;
        if (this.dragIds.length > 1) title = this.dragIds.length + " items";
        this.history.execute({
            description: "Place " + title,
            execute: () => {
                this.splitter.restorePeople(afterPeople);
                this.order.setItems(afterOrders);
            },
            undo: () => {
                this.splitter.restorePeople(beforePeople);
                this.order.setItems(beforeOrders);
            }
        });
        // clear selection and preview after committing
        this.selectionState.clearItems();
        this.clearPreview();
        return true;
    }

    // Rename person in model and make the change undoable
    public renamePerson(personId: string, name: string): void {
        const person = this.findPerson(personId);
        if (!person || !name.trim() || name.trim() === person.name) {
            return;
        }
        // store old and new name for undo
        const before = person.name;
        const after = name.trim();
        this.history.execute({
            description: "Rename " + before + " to " + after,
            execute: () => this.splitter.renamePerson(personId, after),
            undo: () => this.splitter.renamePerson(personId, before)
        });
        this.refresh();
    }

    // Undo/redo also clears any preview so board shows actual data
    public undo(): string | undefined {
        this.clearPreview();
        const description = this.history.undo();
        this.refresh();
        return description;
    }

    public redo(): string | undefined {
        this.clearPreview();
        const description = this.history.redo();
        this.refresh();
        return description;
    }

    // Get info for the properties popup based on the original item ID
    public itemProperties(itemId: string) {
        // find original item by id even if clicked copy on person's receipt
        const item = this.findItem(itemId);
        if (!item) return undefined;
        return {
            item,
            people: this.splitter.assignedPeople(itemId),
            weights: this.splitter.itemWeights(itemId)
        };
    }

    // Store edits to name, price and share weights as one action
    public editItem(itemId: string, name: string, cost: number,
                    weights?: number[]): void {
        const before = this.itemProperties(itemId);
        if (!before) return;
        // try changes on copy first to check if valid
        const copy = this.clonePeople();
        copy.editItem(itemId, name, cost);
        copy.setWeights(itemId, weights);
        // skip history entry if all properties are same
        if (before.item.name === name.trim() && before.item.cost === cost &&
            JSON.stringify(before.weights) === JSON.stringify(weights)) return;
        this.history.execute({
            description: "Edit " + before.item.name,
            execute: () => {
                this.splitter.editItem(itemId, name, cost);
                this.splitter.setWeights(itemId, weights);
            },
            undo: () => {
                this.splitter.editItem(itemId, before.item.name, before.item.cost);
                this.splitter.setWeights(itemId, before.weights);
            }
        });
        this.clearPreview();
    }

    // Remove temp info and draw the actual saved receipt again
    // reset all temp drag and removal state
    public clearPreview(): void {
        this.pendingRemoval = undefined;
        this.selectionState.selectionBox = undefined;
        this.dragIds = [];
        this.proposed = undefined;
        this.order.previewItems = undefined;
        this.order.previewPeople = undefined;
        this.columnDrag = undefined;
        this.columnImage = undefined;
        this.paper = undefined;
        this.activeTarget = undefined;
        this.dragItem = undefined;
        this.refresh();
    }

    // get ppl from model
    public get people() {
        return this.splitter.people;
    }

    // use same method for adding one or several ppl
    public addPerson(name: string): void {
        this.addPeople([name]);
    }

    // Create unique IDs for new people and record addition as one action
    public addPeople(names: string[]): void {
        if (!names.length) {
            throw new Error("Enter a name");
        }
        for (const name of names) {
            if (!name.trim()) throw new Error("Enter a name");
        }
        // build new people state before applying changes
        const after = this.clonePeople();
        const order = this.order.people(this.splitter);
        for (const name of names) {
            let id: string;
            // keep incrementing id until unused
            do {
                id = "person-" + this.nextPersonId++;
            } while (this.findPerson(id, after.people) !== undefined);
            after.addPerson({ id, name });
            order.push(id);
        }
        this.peopleCommand("Add " + names.join(", "), after.peopleState(), order);
    }

    // Show how other peoples shares change before confirming removal
    public previewRemove(personId: string): string {
        this.clearPreview();
        const person = this.findPerson(personId);
        if (!person) {
            throw new Error("Person no longer exists.");
        }
        // remove person from copy so actual assignments stay same
        const after = this.clonePeople();
        after.removePerson(personId);
        this.proposed = after;
        this.pendingRemoval = personId;
        // compare before and after subtotals for remaining ppl
        const changes: string[] = [];
        for (const person of after.people) {
            const before = this.splitter.subtotalCents(person.id);
            const next = after.subtotalCents(person.id);
            if (before !== next) {
                changes.push(person.name + " " + this.amount(before, next));
            }
        }
        // also show changes to unassigned amount
        if (after.unassignedCents !== this.splitter.unassignedCents) {
            changes.push(
                "Unassigned " +
                    this.amount(
                        this.splitter.unassignedCents,
                        after.unassignedCents
                    )
            );
        }
        this.refresh();
        return changes.length ? changes.join("; ") : "No item amounts change.";
    }

    // Compare current subtotals with ones after proposed removal
    public removalChanges(): { name: string; before: number; after: number }[] {
        if (!this.proposed || !this.pendingRemoval) {
            return [];
        }
        const after = this.proposed;
        // collect old and new amounts for each remaining person
        const changes: { name: string; before: number; after: number }[] = [];
        for (const person of after.people) {
            changes.push({ name: person.name,
                before: this.splitter.subtotalCents(person.id),
                after: after.subtotalCents(person.id) });
        }
        changes.push({
            name: "Unassigned",
            before: this.splitter.unassignedCents,
            after: after.unassignedCents
        });
        // only return amounts that actually changed
        const changed: typeof changes = [];
        for (const change of changes) {
            if (change.before !== change.after) changed.push(change);
        }
        return changed;
    }

    // User confirms removal, apply proposed data via history
    public confirmRemove(): void {
        const id = this.pendingRemoval;
        if (!id || !this.proposed) {
            return;
        }
        // get name and apply previewed state as undoable action
        const person = this.findPerson(id);
        if (!person) return;
        this.peopleCommand(
            "Remove " + person.name,
            this.proposed.peopleState(),
            this.peopleWithout(id)
        );
    }

    // Make copy of current model for preview so real data isnt changed
    private clonePeople(): ReceiptSplitter {
        const copy = new ReceiptSplitter(
            { id: "people-preview", items: this.splitter.items },
            this.splitter.people
        );
        copy.restorePeople(this.splitter.peopleState());
        return copy;
    }

    // Shared logic for commands that change who items are split with
    private peopleCommand(
        description: string,
        after: PeopleState,
        afterOrder: string[]
    ): void {
        // save curr ppl, col order and item order
        const before = this.splitter.peopleState();
        const beforeOrder = this.order.people(this.splitter);
        const beforeItems = this.order.snapshot(this.splitter);
        // keep orders for original receipt and ppl that still exist
        const afterItems = new Map<string, string[]>();
        for (const [id, items] of beforeItems) {
            if (id === "receipt" || this.findPerson(id, after.people)) {
                afterItems.set(id, items);
            }
        }
        // apply or restore both data and display order together
        this.history.execute({
            description,
            execute: () => {
                this.splitter.restorePeople(after);
                this.order.setPeople(afterOrder);
                this.order.setItems(afterItems);
            },
            undo: () => {
                this.splitter.restorePeople(before);
                this.order.setPeople(beforeOrder);
                this.order.setItems(beforeItems);
            }
        });
        this.selectionState.clear();
        this.clearPreview();
    }

    // Keep the moving columns btns attached to the paper, not old slot
    public override helpAnchors() {
        const anchors = super.helpAnchors(this.columnDrag);
        const paper = this.paper;
        if (!paper || !this.columnDrag) {
            return anchors;
        }

        // subtract grab offset to get floating col top left
        const left = paper.x - paper.grabX;
        const top = paper.y - paper.grabY;
        const result: typeof anchors = [];
        // leave other receipt btns at original pos
        for (const anchor of anchors) {
            if (anchor.id !== this.columnDrag) {
                result.push(anchor);
                continue;
            }

            // keep this column's help btn with it
            const moving = {
                id: anchor.id,
                name: anchor.name,
                x: left + paper.width - 45 - RoundButton.size,
                y: top + 11,
                floating: true
            };
            // only show moving btns if they fit on board
            if (moving.x >= 0 && moving.x + RoundButton.size * 2 + 3 <= this.root.w &&
                moving.y >= 0 && moving.y + RoundButton.size <= this.root.h) {
                result.push(moving);
            }
        }
        return result;
    }    
    // Take a picture of the column to use as its floating paper
    public beginColumn(personId: string): void {
        // find drawn panel for this person
        const panel = this.findPanel(personId);
        // draw panel into separate canvas for preview
        const image = document.createElement("canvas");
        image.width = Math.ceil(panel.w);
        image.height = Math.ceil(panel.h);
        // draw panel itself so pinned receipt isnt copied into the image
        const ctx = image.getContext("2d");
        if (!ctx) return;
        panel.draw(ctx);
        this.columnImage = image;
    }

    // Update only floating paper and not the entire receipt layout
    public movePaper(paper: PaperPosition): void {
        this.paper = paper;
        const content = this.paperContent();
        if (content) this.redrawPaper(content);
    }

    // Get proposed order of people based on where column is being dragged
    public previewColumn(personId: string, x: number, y: number): string {
        // save prev col preview so we only refresh when needed
        const previousColumn = this.columnDrag;
        const previousOrder = this.order.previewPeople;
        this.columnDrag = personId;
        this.order.previewPeople = undefined;
        // remove dragged col from list before inserting at new pos
        const remaining = this.peopleWithout(personId);
        // get person panels, not frozen receipt
        let firstPanel;
        for (const [panel, id] of this.targets) {
            if (id !== "receipt") {
                firstPanel = panel;
                break;
            }
        }
        if (!firstPanel) return "No people columns.";
        // check ptr is within valid drop area
        const top = this.bounds(firstPanel).y;
        if (
            y < top - 24 ||
            y > top + firstPanel.h + 24 ||
            x < this.frozenRight ||
            x > this.root.w + 24
        ) {
            if (previousColumn !== personId || previousOrder) this.refresh();
            return "Move over the people columns. Escape cancels.";
        }
        // divide x offset by col width to find insertion index
        const panelWidth = firstPanel.w + 16;
        const index = Math.max(
            0,
            Math.min(remaining.length, Math.floor((x - this.bounds(firstPanel).x) / panelWidth))
        );
        // insert col at preview index
        remaining.splice(index, 0, personId);
        this.order.previewPeople = remaining;
        if (previousColumn !== personId ||
            JSON.stringify(previousOrder) !== JSON.stringify(remaining)) {
            this.refresh();
        }
        return "Preview column order. Item shares stay unchanged.";
    }

    // Apply the new column order without changing how items are split
    public commitColumn(): boolean {
        // compare saved and proposed col order
        const before = this.order.people(this.splitter);
        const after = this.order.previewPeople;
        if (!after || JSON.stringify(before) === JSON.stringify(after)) {
            this.clearPreview();
            return false;
        }
        // undo only needs to restore col order, shares arent changed
        this.history.execute({
            description: "Reorder people columns",
            execute: () => {
                this.order.setPeople(after);
            },
            undo: () => {
                this.order.setPeople(before);
            }
        });
        this.clearPreview();
        return true;
    }

    // Figure out which slot an item should go in based on ptr y coord
    private insertionIndex(
        target: string,
        y: number,
        ids: string[],
        committed: string[]
    ): number {
        // find target panel and starting y of item list
        const panel = this.findPanel(target);
        const start = this.bounds(panel).y + 10 + 62;
        // Use committed positions, so repeated previews at the same pointer
        // position cannot keep moving the insertion gap back and forth

        let slot = 0;
        for (let index = 0; index < committed.length; index++) {
            // count only the stationary cards whose centers we passed
            // item height is 64, center is 32px down from top
            const center = start + index * (64 + this.fixedGap) + 32;
            if (!this.dragIds.includes(committed[index]) && y >= center) slot++;
        }
        return Math.min(ids.length, slot);
    }

    // get curr selection
    public selection(): { container: string | undefined; ids: string[] } {
        return this.selectionState.state;
    }

    // update selected ids and redraw
    public setSelection(container: string | undefined, ids: string[]): void {
        this.selectionState.set(container, ids);
        this.refresh();
    }

    // select or toggle clicked item
    public selectCard(itemId: string, source: string | undefined,
                      toggle: boolean): void {
        this.selectionState.selectCard(source || "receipt", itemId, toggle);
        this.refresh();
    }

    // Get cards and their bounds within the selected list
    public selectRectangle(container: string, x1: number, y1: number,
                           x2: number, y2: number, initial: string[]): number {
        // get bounds of receipt list excluding header
        const panel = this.findPanel(container);
        const box = this.bounds(panel);
        const area = { x: box.x + 10, y: box.y + 72,
            width: panel.w - 20, height: panel.h - 72 };
        const cards: { x: number; y: number; width: number; height: number; id: string }[] = [];
        // collect only cards belonging to this receipt
        for (const [card, data] of this.cards) {
            if ((data.personId || "receipt") !== container) continue;
            const bounds = this.bounds(card);
            cards.push({ x: bounds.x, y: bounds.y, width: card.w,
                height: card.h, id: data.itemId });
        }
        // let selection obj check overlap and update selected ids
        const count = this.selectionState.selectRectangle(container, area,
            x1, y1, x2, y2, initial, cards);
        this.refresh();
        return count;
    }

    // remove selection box but keep selected items
    public finishSelection(): void {
        this.selectionState.selectionBox = undefined;
        this.refresh();
    }

    // When previewing show old and proposed subtotal if different
    private amount(oldValue: number, newValue: number): string {
        return oldValue === newValue
            ? money(oldValue)
            : money(oldValue) + " → " + money(newValue) + " (preview)";
    }
    public constructor(
        root: TopObject,
        private splitter: ReceiptSplitter
    ) {
        super(root);
    }

    // check if any share differs from the others by more than 1 unit
    private unevenShares(weights: number[] | undefined): boolean {
        if (!weights || !weights.length) return false;
        let min = weights[0];
        let max = weights[0];
        for (const weight of weights) {
            min = Math.min(min, weight);
            max = Math.max(max, weight);
        }
        return max - min > 1;
    }

    // Build the info needed by layout from either actual model or preview
    protected createContent(): BoardContent {
        // use preview model if there is one, o.w. use actual bill
        let display = this.splitter;
        if (this.proposed) display = this.proposed;
        const order = this.order.displayPeople;
        // order ppl by curr layout order
        const people: Person[] = [];
        const allPeople = display.people;
        // ppl not in saved order come first (index -1)
        for (const person of allPeople) {
            if (!order.includes(person.id)) people.push(person);
        }
        for (const id of order) {
            const person = this.findPerson(id, allPeople);
            if (person) people.push(person);
        }
        // Original receipt keeps all items, even if already assigned
        const receipt: CardContent[] = [];
        for (const item of this.order.items("receipt", this.splitter)) {
                // get assignment count and check if custom shares differ
                const count = display.assignedPeople(item.id).length;
                const weights = display.itemWeights(item.id);
                const uneven = this.unevenShares(weights);
                let detail = "Unassigned";
                if (count) detail = count + " assigned";
                if (uneven) detail += " · Uneven split";
                // data for original receipt card, price is full item cost
                receipt.push({
                    itemId: item.id,
                    name: item.name,
                    price: money(item.cost),
                    detail,
                    uneven,
                    tentative:
                        this.activeTarget === "receipt" &&
                        this.dragIds.includes(item.id),
                    selected:
                        this.selectionState.has("receipt", item.id),
                    assigned: this.splitter.assignedPeople(item.id).length > 0
                });
        }
        // Each persons receipt only shows items and their own share
        const columns: BoardContent["people"] = [];
        for (const person of people) {
            const cards: CardContent[] = [];
            for (const item of this.order.items(person.id, display)) {
                // get only this person's part of item cost
                let share;
                for (const part of display.sharesForItem(item.id)) {
                    if (part.personId === person.id) {
                        share = part;
                        break;
                    }
                }
                if (!share) {
                    continue;
                }
                // mark cards being previewed in target receipt
                const tentative =
                    this.activeTarget === person.id &&
                    this.dragIds.includes(item.id);
                // check uneven shares and find this person's weight index
                const weights = display.itemWeights(item.id);
                const uneven = this.unevenShares(weights);
                const assigned = display.assignedPeople(item.id);
                let index = -1;
                for (let i = 0; i < assigned.length; i++) {
                    if (assigned[i].id === person.id) {
                        index = i;
                        break;
                    }
                }
                let detail = "";
                if (uneven && weights && index >= 0) {
                    detail = "Uneven split · " +
                        Math.round(weights[index] / 10) / 10 + "%";
                }
                // data for card drawn on person's receipt
                cards.push({
                    itemId: item.id,
                    personId: person.id,
                    name: item.name,
                    price: money(share.cents),
                    detail,
                    uneven,
                    tentative,
                    selected:
                        this.selectionState.has(person.id, item.id)
                });
            }
            // one col per person w curr or preview subtotal
            columns.push({
                id: person.id,
                name: person.name,
                cards,
                subtotal: this.amount(
                    this.splitter.subtotalCents(person.id),
                    display.subtotalCents(person.id)
                )
            });
        }
        // pass content to BoardLayout to build drawn objs
        return {
            personCount: this.splitter.people.length,
            receipt,
            people: columns,
            columnDrag: this.columnDrag,
            selectionBox: this.selectionState.selectionBox,
            paper: this.paperContent()
        };
    }

    // Get title or img for whats currently being dragged
    private paperContent(): BoardContent["paper"] {
        if (!this.paper) return undefined;
        // title comes from person or item being dragged
        let title = "Item";
        if (this.columnDrag) {
            const person = this.findPerson(this.columnDrag);
            if (person) title = person.name;
        } else {
            const item = this.findItem(this.dragItem);
            if (item) title = item.name;
        }
        // use img for col drag and text for item drag
        return {
            position: this.paper,
            title: this.dragIds.length > 1
                ? this.dragIds.length + " selected items" : title,
            image: this.columnDrag ? this.columnImage : undefined,
            count: this.dragIds.length
        };
    }
}
