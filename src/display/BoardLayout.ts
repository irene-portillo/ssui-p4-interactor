// layout, canvas sizing + picking, without receipt  edits
import { DrawnObjectBase } from "../toolkit/DrawnObjectBase.js";
import { TopObject } from "../toolkit/TopObject.js";
import { Row } from "../toolkit/Row.js";
import { Spring } from "../toolkit/Spring.js";
import { Strut } from "../toolkit/Strut.js";
import { SizeConfig } from "../toolkit/SizeConfig.js";
import { DragLayer, PaperContent } from "./DragPreview.js";
import { RoundButton } from "./Buttons.js";
import {
    ReceiptLabel,
    ReceiptPanel,
    FrozenReceiptArea,
    LayoutSpring,
    LayoutStrut,
    SelectionRectangle
} from "./ReceiptObjects.js";

// info card needs to draw
export type CardContent= {
    itemId: string;
    personId?: string;
    name: string;
    price: string;
    detail: string;
    tentative: boolean; // preview of item before dropping
    selected: boolean;
    assigned?: boolean;
    uneven?: boolean; // if item has uneven share
}

// info needed to draw curr state of board
export type BoardContent = {
    personCount: number;
    receipt: CardContent[];
    people: {
        id: string;
        name: string;
        cards: CardContent[];
        subtotal: string;
    }[];
    columnDrag?: string ;
    paper?: PaperContent;
    selectionBox?: { x: number; y: number; width: number; height: number };
}

//===================================================================
// Makes objs and lays out the receipt board on canvas
// Also figures out what obj the ptr is over
//===================================================================
export abstract class BoardLayout {
    // called after updating layout to reposition btns
    public onLayout: (() => void) | undefined;

    // curr target receipt while dragging
    protected activeTarget: string | undefined;
    // fixed space between items
    protected fixedGap = 10;
    // id of item being hovered on
    protected hoverItem: string | undefined;
    // map drawn objs to their item and person ids
    protected cards = new Map<
        DrawnObjectBase,
        { itemId: string; personId?: string }
    >();
    // map receipt panels and headers to their ids
    protected targets = new Map<DrawnObjectBase, string>();
    protected personHeaders = new Map<DrawnObjectBase, string>();
    
    // map person ids to names
    private names = new Map<string, string>();
    // available space in board
    private availableWidth = 0;
    private availableHeight = 0;
    // whether to draw springs/struts
    private showLayout = false;
    // area for pinned receipt and layer for dragged objs
    private frozenArea: FrozenReceiptArea | undefined;
    private dragLayer: DragLayer | undefined;


    // width of pinned area
    public get frozenInset(): number {
        if (this.availableWidth >= 520) {
            return FrozenReceiptArea.width;
        }
        return 0;
    }

    // get how far board has been scrolled horizontally
    private get scrollOffset(): number {
        const viewport = this.root.owningCanvas.parentElement;
        if (this.frozenInset && viewport) {
            return viewport.scrollLeft;
        }
        return 0;
    }

    // get right edge of pinned receipt 
    protected get frozenRight(): number {
        if (this.frozenArea) {
            return this.frozenArea.x + FrozenReceiptArea.width;
        }
        return FrozenReceiptArea.width;
    }

    // move pinned receipt when scrolling so it stays visible
    public syncScroll(): void {
        // no need to redraw if pinned receipt hasnt moved
        if (!this.frozenArea ||
            this.frozenArea.x === this.scrollOffset) {
            return;
        }
        this.frozenArea.x = this.scrollOffset;
        this.root.damageAll();
        this.root.layoutAndDrawAll();
        // update btn pos
        if (this.onLayout) this.onLayout();
    }

    protected constructor(protected root: TopObject) {}

    // subclass provides info needed to draw curr board
    protected abstract createContent(): BoardContent;

    // redraw moving paper without rebuilding whole board
    protected redrawPaper(paper: PaperContent): void {
        this.showPaper(paper);
        // update btn pos if moving whole receipt
        if (paper.image && this.onLayout) {
            this.onLayout();
        }
    }

    // show or hide layer used for dragged objs
    private showPaper(paper?: PaperContent): void {
        // hide layer if nothing is being dragged
        if (!paper) {
            if (this.dragLayer) this.dragLayer.hide();
            return;
        }
        // create layer if it doesnt already exist
        if (!this.dragLayer) {
            this.dragLayer = new DragLayer(this.root.owningCanvas);
        }

        this.dragLayer.show(paper);
    }

    // show or hide springs/struts
    public setLayoutVisible(visible: boolean): void {
        this.showLayout = visible;
        this.refresh();
    }

    // update which item is being hovered on
    public setHover(itemId?: string): void {

        // dont redraw if still hovering over same item
        if (this.hoverItem === itemId) return;

        this.hoverItem = itemId;
        this.refresh();
    }

    // save new board size and update layout
    public resize(width: number, height: number): void {
        this.availableWidth = width;
        this.availableHeight = height;
        this.refresh();
    }

    // change fixed gap between items, limit from 0 to 96px
    public setGap(value: number): void {
        this.fixedGap = Math.max(0, Math.min(96, value));
        this.refresh();
    }

    // set canvas size based on available space and amt of people/items
    private fitCanvas(content: BoardContent): void {
        const canvas = this.root.owningCanvas;

        // leave enough width for original receipt and people cols
        const width = Math.max(
            1000,
            FrozenReceiptArea.width + 16 + content.personCount * 226,
            Math.floor(this.availableWidth || canvas.width)
        );

        // get height needed for items, gaps, header and subtotal
        const rows = Math.max(1, content.receipt.length);
        const contentHeight = 32 + 20 + 62 + 58 +
            rows * (64 + this.fixedGap);

        // canvas can be bigger than visible board so user can scroll
        const height = Math.max(
            440,
            contentHeight,
            Math.floor(this.availableHeight || canvas.height)
        );

        // update canvas and root obj size if dimensions changed
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;

            this.root.wConfig = SizeConfig.fixed(width);
            this.root.hConfig = SizeConfig.fixed(height);
            this.root.w = width;
            this.root.h = height;
        }
    }

    // rebuild drawn objs based on curr state of board
    public refresh(): void {

        // get curr board info and fit canvas to it
        const content = this.createContent();
        this.fitCanvas(content);

        // remove old objs before rebuilding board
        for (const child of this.root.children.slice()) {
            this.root.detachChild(child);
        }

        // clear maps since old drawn objs no longer exist
        this.cards.clear();
        this.targets.clear();
        this.personHeaders.clear();
        this.names.clear();

        // make row to hold people cols next to pinned receipt
        const row = new Row(
            FrozenReceiptArea.width,
            16,
            this.root.w - FrozenReceiptArea.width - 16
        );

        this.root.addChild(row);

        // leave 16px on top and bottom of panels
        const panelHeight = this.root.h - 32;

        // make original receipt panel
        const receipt = new ReceiptPanel(
            260, panelHeight, false, true
        );

        this.targets.set(receipt, "receipt");
        this.names.set("receipt", "Receipt");

        // add header to original receipt
        receipt.addContent(
            new ReceiptLabel(
                240, 62, "RECEIPT", "Drag an item to a person(s)"
            )
        );

        // add all original items
        for (const card of content.receipt) {
            this.addCard(receipt, card, 240);
        }

        // spring fills remaining space in receipt
        receipt.addContent(this.spring("h", 240));

        // divide available width among people
        // subtract space used by struts between cols
        const width = Math.floor(
            (row.w - content.people.length * 16) /
                Math.max(1, content.people.length)
        );

        // make receipt col for each person
        for (const person of content.people) {

            // add fixed and flexible space between people cols
            row.addChild(this.strut(16, panelHeight));
            row.addChild(this.spring("w", panelHeight));

            // leave empty preview panel if curr person is being dragged
            const panel = new ReceiptPanel(
                width,
                panelHeight,
                content.columnDrag === person.id
            );

            // store panel and id for picking later
            this.targets.set(panel, person.id);
            this.names.set(person.id, person.name);

            // make name header for curr person
            const header = new ReceiptLabel((width - 20), 62,
                person.name + "'s receipt", "",
                false, false, false, true
            );
            panel.addContent(header);
            this.personHeaders.set(header, person.id);

            // add cards assigned to curr person
            for (const card of person.cards) {
                this.addCard(panel, card, width - 20);
            }

            // show instructions if no items assigned yet
            if (!person.cards.length) {
                panel.addContent(
                    new ReceiptLabel( (width - 20), 64,
                        "No items yet", "Drag a receipt item here."
                    )
                );
            }

            // spring fills remaining space to keep subtotal at bottom
            panel.addContent(this.spring("h", width - 20));
            // add subtotal label
            panel.addContent(
                new ReceiptLabel( (width - 20), 58, "Subtotal", person.subtotal)
            );
            // add finished person panel to row
            row.addChild(panel);
        }

        // show instructions if there arent any people
        if (!content.people.length) {
            row.addChild(this.strut(16, panelHeight));

            row.addChild(
                new ReceiptLabel( (row.w - 16), 100,
                    "No people yet", "Use Add person to create a column."
                )
            );
        }

        // add pinned receipt last so its drawn above people cols
        this.frozenArea = new FrozenReceiptArea( 
            this.scrollOffset, this.root.h, receipt
        );
        this.root.addChild(this.frozenArea);

        // draw selection box if user is selecting multiple items
        if (content.selectionBox) {
            const box = content.selectionBox;
            this.root.addChild(
                new SelectionRectangle(
                    box.x, box.y, box.width, box.height
                )
            );
        }

        // redraw board and update drag layer
        this.root.damageAll();
        this.root.layoutAndDrawAll();
        this.showPaper(content.paper);

        // reposition btns after layout changes
        if (this.onLayout) this.onLayout();
    }

    // make drawn obj for item and add it to receipt panel
    private addCard( panel: ReceiptPanel,card: CardContent,width: number): void{

        // pass curr state of item to its drawn obj
        const view = new ReceiptLabel(width , 64, card.name, card.detail,
            true, card.tentative, card.selected, false, (card.assigned === true),
            (card.itemId === this.hoverItem), card.price, card.uneven === true
        );

        panel.addContent(view);

        // map drawn obj to item/person id for picking
        this.cards.set(view, {
            itemId: card.itemId,
            personId: card.personId
        });

        // add fixed space after item
        panel.addContent(this.strut(width, this.fixedGap));
    }

    // calculate pos of help and remove btns on canvas
    public helpAnchors(includeId?: string): {
        id: string, name: string, x: number, y: number, floating?: boolean
    }[] {

        const anchors: {
            id: string, name: string, x: number, y: number, floating?: boolean
        }[] = [];

        for (const [panel, id] of this.targets) {
            const box = this.bounds(panel);

            let name = this.names.get(id);
            if (name === undefined) {
                name = "Receipt";
            }

            // leave extra room for remove btn on person receipts
            let offset = 45;
            if (id === "receipt") {
                offset = 10;
            }

            // calculate help btn pos relative to top right of panel
            const anchor = { id, name,
                x: box.x + panel.w - offset - RoundButton.size,
                y: box.y + 11
            };

            // dont show btns hidden behind pinned receipt
            // includeId is used to keep btns of moving col
            if (
                id === "receipt" ||
                id === includeId ||
                anchor.x >= this.frozenRight
            ) {
                anchors.push(anchor);
            }
        }

        return anchors;
    }

    // get item under ptr
    public pickItem(x: number,y: number): { itemId: string; personId?: string } | 
        undefined{
        for (const [card, data] of this.cards) {
            if (this.contains(card, x, y)) {
                return data;
            }
        }
        // no item at curr mouse pos
        return undefined;
    }

    // find panel based on its id
    private findTarget(id: string | undefined):DrawnObjectBase | undefined {
        for (const [panel, targetId] of this.targets) {
            if (targetId === id) {
                return panel;
            }
        }
        return undefined;
    }

    // get receipt to use as drop target based on curr ptr pos
    public pickTarget(x: number, y: number): string | undefined {
        // first check if ptr is directly inside receipt
        const hit = this.pickList(x, y);
        if (hit) {
            // avoid switching targets too quickly near edges of cols
            if (
                this.activeTarget &&
                hit !== this.activeTarget &&
                hit !== "receipt" &&
                this.activeTarget !== "receipt"
            ) {
                const previous = this.findTarget(this.activeTarget);
                const next = this.findTarget(hit);
                // keep prev target if still close to it
                if (
                    previous && next &&
                    this.distanceTo(previous, x, y) <= 24
                ) {
                    const box = this.bounds(next);
                    // keep prev target if ptr barely entered new col
                    if (
                        x - box.x < 4 ||
                        box.x + next.w - x < 4
                    ) {
                        return this.activeTarget;
                    }
                }
            }
            return hit;
        }

        // dont pick people cols behind pinned receipt
        if (x < this.frozenRight) {
            const receipt = this.findTarget("receipt");
            // give curr target more room before losing snap
            let tolerance = 12;
            if (this.activeTarget === "receipt") {
                tolerance = 24;
            }
            if (
                receipt &&
                this.distanceTo(receipt, x, y) <= tolerance
            ) {
                return "receipt";
            }
            return undefined;
        }

        // keep curr person target if ptr is still within 24px
        const active = this.findTarget(this.activeTarget);
        if (
            active &&
            this.activeTarget !== "receipt" &&
            this.bounds(active).x + active.w > this.frozenRight &&
            this.distanceTo(active, x, y) <= 24
        ) {
            return this.activeTarget;
        }

        // find nearest receipt to ptr
        let closest: string | undefined;
        let distance = 13;

        for (const [panel, id] of this.targets) {
            // ignore people cols completely hidden by pinned receipt
            if (
                id !== "receipt" &&
                this.bounds(panel).x + panel.w <= this.frozenRight
            ) {
                continue;
            }

            // keep track of closest panel so far
            const curr = this.distanceTo(panel, x, y);
            if (curr < distance) {
                distance = curr;
                closest = id;
            }
        }

        // snap to target if within 12px o.w. no target
        if (distance <= 12) {
            return closest;
        }

        return undefined;
    }

    // get distance from ptr to nearest edge of panel
    // distance is 0 if ptr is inside panel
    private distanceTo( panel: DrawnObjectBase, x: number, y: number): number {
        const box = this.bounds(panel);
        // horizontal and vertical distance outside panel
        const dx = Math.max(box.x - x, 0, x - box.x - panel.w);
        const dy = Math.max(box.y - y, 0, y - box.y - panel.h);
        // get straight line distance using pythagorean theorem
        return Math.hypot(dx, dy);
    }

    // check if ptr is inside area of remove btn
    public pickRemove(x: number, y: number): string | undefined {
        // ignore people headers behind pinned receipt
        if (x < this.frozenRight) return undefined;
        for (const [header, id] of this.personHeaders) {
            const box = this.bounds(header);
            // check top right area of header for remove btn
            if (
                (x >= box.x + header.w - 34) && (x <= box.x + header.w) &&
                (y >= box.y) && (y <= box.y + 34)
            ) {
                return id;
            }
        }
        return undefined;
    }

    // check if ptr is inside editable name area
    public pickName(x: number, y: number): string | undefined {
        if (x < this.frozenRight) return undefined;
        for (const id of this.personHeaders.values()) {
            const box = this.nameBounds(id);
            // check if ptr is within name bounds
            if (
                x >= box.x &&
                x < box.x + box.width &&
                y >= box.y &&
                y < box.y + 34
            ) {
                return id;
            }
        }

        return undefined;
    }

    // get pos and available width for name textbox
    public nameBounds(personId: string):{ x:number, y: number, width: number;}{

        // find header belonging to given person
        let header: DrawnObjectBase | undefined;
        for (const [obj, id] of this.personHeaders) {
            if (id === personId) {
                header = obj;
                break;
            }
        }

        if (!header) {
            throw new Error("Person header not found");
        }

        const box = this.bounds(header);
        const viewport = this.root.owningCanvas.parentElement;

        let scrollLeft = 0;
        let viewportWidth = this.root.w;

        if (viewport) {
            scrollLeft = viewport.scrollLeft;
            viewportWidth = viewport.clientWidth;
        }

        // dont allow textbox behind pinned receipt or outside viewport
        const x = Math.max(box.x, this.frozenRight, scrollLeft);

        // leave room for help and remove btns
        const right = Math.min(
            box.x + header.w - 2 * RoundButton.size - 9,
            scrollLeft + viewportWidth
        );

        return {x,y: box.y,width: Math.max(0, right - x)};
    }

    // pick person header or edge of receipt panel
    public pickHeader(x: number, y: number): string | undefined {
        // first check if ptr is inside header
        for (const [header, id] of this.personHeaders) {
            if (this.contains(header, x, y)) {
                return id;
            }
        }
        // check small area along edges of person panels
        for (const [panel, id] of this.targets) {
            const box = this.bounds(panel);
            if (
                id !== "receipt" &&
                this.contains(panel, x, y) &&
                (
                    x < box.x + 7 ||
                    x > box.x + panel.w - 7 ||
                    y > box.y + panel.h - 7
                )
            ) {
                return id;
            }
        }
        return undefined;
    }

    // get bounds of item or whole receipt being grabbed
    public grabBounds(itemId: string | undefined,personId: string | undefined): 
    { x: number; y: number; width: number; height: number } {
        let view: DrawnObjectBase | undefined;
        if (itemId) {
            // find drawn card w matching item and person ids
            for (const [card, data] of this.cards) {
                if (
                    data.itemId === itemId &&
                    data.personId === personId
                ) {
                    view = card;
                    break;
                }
            }
        } else {

            // find whole receipt panel if grabbing a col
            view = this.findTarget(personId);
        }

        if (!view) {
            throw new Error("Dragged obj not found");
        }

        const box = this.bounds(view);

        return {x: box.x, y: box.y, width: view.w, height: view.h
        };
    }

    // get person col under ptr, original receipt cant be moved
    public pickColumn(x: number, y: number): string | undefined {
        for (const [panel, id] of this.targets) {
            if (id !== "receipt" && this.contains(panel, x, y)) {
                return id;
            }
        }

        return undefined;
    }

    // get receipt under ptr including original receipt
    public pickList(x: number, y: number): string | undefined {
        for (const [panel, id] of this.targets) {
            if (this.contains(panel, x, y)) {
                return id;
            }
        }

        return undefined;
    }

    // get obj pos relative to canvas instead of its parent
    protected bounds(object: DrawnObjectBase): {
        x: number;
        y: number;
    } {
        let x = object.x;
        let y = object.y;
        let parent = object.parent;
        // add pos of all parents until reaching root
        while (parent) {
            x += parent.x;
            y += parent.y;
            parent = parent.parent;
        }

        return { x, y };
    }

    // check if ptr is within obj and its parent bounds
    protected contains(object: DrawnObjectBase, x: number, y: number): boolean {
        let curr: DrawnObjectBase | undefined = object;
        while (curr) {
            // original receipt is drawn on top of people cols
            if (curr === this.frozenArea) return true;
            // dont pick objs behind pinned receipt
            if (
                curr.parent === this.root &&
                curr !== this.frozenArea &&
                x < this.frozenRight
            ) {
                return false;
            }
            const box = this.bounds(curr);
            // check if ptr is outside curr obj bounds
            if (
                x < box.x ||
                y < box.y ||
                x >= box.x + curr.w ||
                y >= box.y + curr.h
            ) {
                return false;
            }
            // check next parent since children can be clipped
            curr = curr.parent;
        }

        return true;
    }

    // use visible strut if show layout is checked
    private strut(width: number, height: number): Strut {
        if (this.showLayout) {
            return new LayoutStrut(width, height);
        }

        return new Strut(width, height);
    }

    // use visible spring if show layout is checked
    private spring(direction: "w" | "h", thickness: number): Spring {
        if (this.showLayout) {
            return new LayoutSpring(direction, thickness);
        }

        return new Spring();
    }
}