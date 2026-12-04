import { ReceiptSplitter } from "../splitLogic/ReceiptSplitter.js";

//===================================================================
// Keeps track of where people and items are in their lists
// Keeps preview order separate from order thats saved
//===================================================================
export class BoardOrder {
    // Keep order separate for every receipt
    private itemOrders = new Map<string, string[]>();
    private personOrder: string[] = [];
    public previewItems: Map<string, string[]> | undefined;
    public previewPeople: string[] | undefined;

    // clear saved and temp orders
    public clear(): void {
        this.itemOrders.clear();
        this.personOrder = [];
        this.clearPreview();
    }

    // discard preview order 
    // this happens when drag is canceled or done
    public clearPreview(): void {
        this.previewItems = undefined;
        this.previewPeople = undefined;
    }

    // get order of people, use model order if none was set yet
    public people(model: ReceiptSplitter): string[] {
        if (this.personOrder.length) return this.personOrder.slice();
        
        const ids: string[] = [];
        for (const person of model.people){
            ids.push(person.id);
        }
        return ids;
    }

    // use temp order if theres a preview o.w. use saved order
    public get displayPeople(): string[] {
        if (this.previewPeople !== undefined) {
            return this.previewPeople;
        }
        return this.personOrder;
    }

    // store copy of new order of people
    public setPeople(order: string[]): void {
        this.personOrder = order.slice();
    }

    // store new order of items in each receipt
    public setItems(order: Map<string, string[]>): void {
        this.itemOrders = new Map(order);
    }

    // get items to display in receipt
    public items(container: string, model: ReceiptSplitter, preview = true) {
        //  use preview order if showing preview
        let orders = this.itemOrders;
        if (preview && this.previewItems) orders = this.previewItems;
        
        // get order of items for this receipt
        const order = orders.get(container) || [];
        const items = [];
        for (const item of model.items) {
            // original receipt has all items
            if (container === "receipt") {
                items.push(item);
            } else {
                // only include items assigned to this person
                for (const person of model.assignedPeople(item.id)) {
                    if (person.id === container) {
                        items.push(item);
                        break;
                    }
                }
            }
        }
        // sort items based on their pos in saved order
        items.sort((a, b) => {
            let aIndex = order.indexOf(a.id);
            let bIndex = order.indexOf(b.id);
            // if item isnt in order yet put it at end of list
            if (aIndex < 0) aIndex = order.length;
            if (bIndex < 0) bIndex = order.length;

            return aIndex - bIndex;
        });

        return items;
    }

    // save curr order of items without using preview
    public snapshot(model: ReceiptSplitter): Map<string, string[]> {
        // get IDs for each receipt 
        const containers = ["receipt"];
        for (const person of model.people){ 
            containers.push(person.id);
        }
        
        // get curr item order for each receipt
        const orders = new Map<string, string[]>();
        for (const id of containers) {
            const ids: string[] = [];
            for (const item of this.items(id, model, false)) {
                ids.push(item.id);
            }
            orders.set(id, ids);
        }
        return orders;
    }

    // check if order of items changed
    public same(a: Map<string, string[]>, b: Map<string, string[]>): boolean {
        return JSON.stringify(Array.from(a)) === JSON.stringify(Array.from(b));
    }

    // create temp order of items based on where user is dragging
    public move(model: ReceiptSplitter, source: string | undefined, 
                target: string, ids: string[],
                index: (remaining: string[], committed: string[]) => number): void {
        
        // get order before drag changes anything
        const orders = this.snapshot(model);
        const committed = orders.get(target)!;
        // remove dragged items from old persons receipt if moving to another list
        if (source && source !== target) {
            const remaining: string[] = [];
            for (const id of orders.get(source)!) {
                if (!ids.includes(id)) {
                    remaining.push(id);
                }
            }
            orders.set(source, remaining);
        }

        // if ret item to original receipt just unassign it
        // no need to add another copy since its already there
        if (!(target === "receipt" && source)) {
            // get items in target receipt but not dragged ones
            const remaining: string[] = [];
            for (const id of orders.get(target)!) {
                if (!ids.includes(id)) {
                    remaining.push(id);
                }
            }
            // get pos where dragged items should be inserted
            const pos = index(remaining, committed);
            // insert dragged items at wanted pos
            for (let i = 0; i < ids.length; i++) {
                remaining.splice(pos + i, 0, ids[i]);
            }

            orders.set(target, remaining);
        }

        // only update preview order for now
        this.previewItems = orders;
    }
}