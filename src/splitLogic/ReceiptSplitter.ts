// Representation for a person thats will be split with 
export type Person = {
    id: string;
    name: string;
}

// Representation for an item that will be split 
export type ReceiptItem = {
    id: string;
    name: string;
    cost: number; // NOTE THAT THIS IS IN CENTS, NOT DOLLARS
}

// Representation for parsed items from a given receipt or manually input items
export type Receipt = {
    id: string;
    items: ReceiptItem[];
}

// Saves people and who shares each item (used in undo/redo)
export type PeopleState = {
    people: Person[];
    assignments: { itemId: string; personIds: string[]; weights?: number[] }[];
}

// split cents exactly even when percentages dont divide evenly
export function splitCents(cost: number, weights: number[]): number[] {
    if (!weights.length) return [];
    // Get the whole cents each person should pay first
    let total = 0;
    for (const weight of weights) total += weight;
    // Split by weight, both cost and final shares are in cents
    const base = Math.floor(cost / total);
    const rest = cost % total;
    const cents: number[] = [];
    const order: { i: number; rest: number }[] = [];
    let assigned = 0;
    for (let i = 0; i < weights.length; i++) {
        const weight = weights[i];
        const share = base * weight + Math.floor(rest * weight / total);
        cents.push(share);
        assigned += share;
        order.push({ i, rest: rest * weight % total });
    }
    // Give extra cents to people who were closest to the next cent
    // If they have same remainder use order of people
    order.sort((a, b) => b.rest - a.rest || a.i - b.i);
    const missing = cost - assigned;
    for (let i = 0; i < missing; i++) cents[order[i].i]++;
    return cents;
}

//===================================================================
// Stores actual receipt items, people and assignments
// Calculates prices for each person and handles changing shares
//===================================================================
export class ReceiptSplitter {
    private readonly personList: Person[];
    private readonly itemList: ReceiptItem[];
    // Map item ID to set of person IDs sharing it
    private readonly assignments = new Map<string, Set<string>>();
    // custom ratios in original person order, absent means equal split
    private readonly weights = new Map<string, number[]>();

    constructor(receipt: Receipt, people: Person[]) {

        // IDs made by app, check them in case any are repeated
        // Same names are fine since we use IDs to tell people apart
        const personIds = new Set<string>();
        const itemIds = new Set<string>();
        this.personList = [];
        this.itemList = [];
        for (const person of people) {
            if (personIds.has(person.id)) {
                throw new Error("Duplicate person ID");
            }
            if (!person.id.trim() || !person.name.trim()) {
                throw new Error("Missing person ID or name");
            }
            personIds.add(person.id);
            this.personList.push({
                id: person.id, name: person.name.trim()
            });
        }
        // Store item info and make empty set of people for each item
        let total = 0;
        for (const item of receipt.items) {
            if (itemIds.has(item.id)) {
                throw new Error("Duplicate item ID");
            }
            const validPrice = Number.isSafeInteger(item.cost) &&
                item.cost >= 0;
            if (!item.id.trim() || !item.name.trim() || !validPrice) {
                throw new Error("Items need ID, name and non-negative cost");
            }
            itemIds.add(item.id);
            this.itemList.push({
                id: item.id, name: item.name, cost: item.cost
            });
            this.assignments.set(item.id, new Set());
            total += item.cost;
        }
        if (!Number.isSafeInteger(total))
            throw new Error("Receipt total is too large.");
    }

    // Copies prevent a view from accidentally changing the model's IDs or
    // prices
    get people(): Person[] {
        const people: Person[] = [];
        for (const person of this.personList) {
            people.push({ id: person.id, name: person.name });
        }
        return people;
    }

    get items(): ReceiptItem[] {
        const items: ReceiptItem[] = [];
        for (const item of this.itemList) {
            items.push({ id: item.id, name: item.name, cost: item.cost });
        }
        return items;
    }

    // Only name changes, ID stays the same so assignments dont change
    renamePerson(personId: string, name: string): void {
        const person = this.requirePerson(personId);
        if (!name.trim()) throw new Error("Name cannot be empty.");
        person.name = name.trim();
    }

    // Adding/removing someone resets custom split for that item
    assignItem(itemId: string, personId: string): void {
        this.requirePerson(personId);
        if (!this.requireAssignments(itemId).has(personId)) {
            this.weights.delete(itemId);
        }
        this.requireAssignments(itemId).add(personId);
    }

    removeAssignment(itemId: string, personId: string): void {
        this.requirePerson(personId);
        if (this.requireAssignments(itemId).delete(personId)) {
            this.weights.delete(itemId);
        }
    }

    // Get people that have their ID stored in this items set
    assignedPeople(itemId: string): Person[] {
        const assigned = this.requireAssignments(itemId);
        const people: Person[] = [];
        for (const person of this.people) {
            if (assigned.has(person.id)) people.push(person);
        }
        return people;
    }

    // Keep same order of people even if they were assigned at diff times
    sharesForItem(itemId: string): { personId: string; cents: number }[] {
        const people = this.assignedPeople(itemId);
        if (people.length === 0) return [];
        const item = this.itemList.find(
            (candidate) => candidate.id === itemId
        )!;
        // If no custom split then everyone gets equal weight
        let weights = this.weights.get(itemId);
        if (weights === undefined) {
            weights = [];
            for (let i = 0; i < people.length; i++) weights.push(1);
        }
        const cents = splitCents(item.cost, weights);
        const shares: { personId: string; cents: number }[] = [];
        // Match each calculated price with the person its for
        for (let i = 0; i < people.length; i++) {
            shares.push({ personId: people[i].id, cents: cents[i] });
        }
        return shares;
    }

    // Return a copy of custom shares if item has them
    public itemWeights(itemId: string): number[] | undefined {
        const weights = this.weights.get(itemId);
        if (weights) return weights.slice();
        return undefined;
    }

    // Custom shares must match assigned people and add up to 100%
    public setWeights(itemId: string, weights?: number[]): void {
        const count = this.assignedPeople(itemId).length;
        if (!weights) {
            this.weights.delete(itemId);
            return;
        }
        // Check each share and make sure they all add up to 10000 units
        let total = 0;
        let validWeights = true;
        for (const weight of weights) {
            if (!Number.isInteger(weight) || weight < 0) validWeights = false;
            total += weight;
        }
        if (weights.length !== count || count === 0 ||
            !validWeights || total !== 10000) {
            throw new Error("Shares must add up to 100%!");
        }
        this.weights.set(itemId, weights.slice());
    }

    // Change original item so all receipts showing it get updated
    public editItem(itemId: string, name: string, cost: number): void {
        const item = this.itemList.find(i => i.id === itemId);
        let total = 0;
        for (const current of this.itemList) {
            if (current.id === itemId) total += cost;
            else total += current.cost;
        }
        const validCost = Number.isSafeInteger(cost) && cost > 0;
        if (!item || !name.trim() || !validCost || !Number.isSafeInteger(total)) {
            throw new Error("Enter a valid name and positive price.");
        }
        item.name = name.trim();
        item.cost = cost;
    }

    // Add up this persons share of every item
    subtotalCents(personId: string): number {
        this.requirePerson(personId);
        let total = 0;
        for (const item of this.itemList) {
            const share = this.sharesForItem(item.id).find(
                (part) => part.personId === personId
            );
            if (share) total += share.cents;
        }
        return total;
    }

    // Sum prices of items that dont have anybody assigned to them
    get unassignedCents(): number {
        let total = 0;
        for (const item of this.itemList) {
            if (this.requireAssignments(item.id).size === 0) total += item.cost;
        }
        return total;
    }

    // Add new person with separate ID even if name is already used
    public addPerson(person: Person): void {
        if (
            !person.id.trim() ||
            !person.name.trim() ||
            this.personList.some((existing) => existing.id === person.id)
        ) {
            throw new Error("Person needs a unique ID and a nonempty name.");
        }
        this.personList.push({ id: person.id, name: person.name.trim() });
    }

    // Remove person from every item they were assigned to
    public removePerson(personId: string): void {
        this.requirePerson(personId);
        this.personList.splice(
            this.personList.findIndex((person) => person.id === personId),
            1
        );
        for (const [itemId, assigned] of this.assignments) {
            if (assigned.delete(personId)) this.weights.delete(itemId);
        }
    }

    // Save copy of people and assignments for undo/redo
    public peopleState(): PeopleState {
        const assignments: PeopleState["assignments"] = [];
        for (const item of this.items) {
            const personIds: string[] = [];
            for (const person of this.assignedPeople(item.id)) {
                personIds.push(person.id);
            }
            assignments.push({ itemId: item.id, personIds,
                weights: this.itemWeights(item.id) });
        }
        return { people: this.people, assignments };
    }

    public restorePeople(state: PeopleState): void {
        // Check saved state before replacing actual data
        const checked = new ReceiptSplitter(
            { id: "restore", items: this.items },
            state.people
        );
        const itemIds = new Set<string>();
        for (const item of state.assignments) itemIds.add(item.itemId);
        if (
            state.assignments.length !== this.itemList.length ||
            itemIds.size !== this.itemList.length
        ) {
            throw new Error(
                "Restored assignments must cover every item " + "exactly once."
            );
        }
        for (const item of state.assignments) {
            checked.requireAssignments(item.itemId);
            for (const personId of item.personIds) {
                checked.assignItem(item.itemId, personId);
            }
            checked.setWeights(item.itemId, item.weights);
        }
        // replace saved people and rebuild each set of assigned IDs
        this.personList.length = 0;
        for (const person of checked.people) this.personList.push(person);
        this.weights.clear();
        for (const item of checked.items) {
            const ids = new Set<string>();
            for (const person of checked.assignedPeople(item.id)) {
                ids.add(person.id);
            }
            this.assignments.set(item.id, ids);
            const weights = checked.itemWeights(item.id);
            if (weights) this.weights.set(item.id, weights);
        }
    }

    private requirePerson(personId: string): Person {
        const person = this.personList.find(
            (candidate) => candidate.id === personId
        );
        if (!person) throw new Error(`Unknown person: ${personId}`);
        return person;
    }

    private requireAssignments(itemId: string): Set<string> {
        const assigned = this.assignments.get(itemId);
        if (!assigned) throw new Error(`Unknown item: ${itemId}`);
        return assigned;
    }
}

