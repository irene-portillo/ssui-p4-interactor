import { Colors, canvasFont } from "./Colors.js";
import { DrawnObjectBase } from "../toolkit/DrawnObjectBase.js";
import { Column } from "../toolkit/Column.js";
import { Spring } from "../toolkit/Spring.js";
import { Strut } from "../toolkit/Strut.js";
import { SizeConfig } from "../toolkit/SizeConfig.js";

export function money(cents: number): string {
    return "$" + (cents / 100).toFixed(2);
}

//===================================================================
// Draws text or item card with price and state of item
//===================================================================
export class ReceiptLabel extends DrawnObjectBase {
    constructor(
        width: number,
        height: number,
        private title: string,
        private detail: string = "",

        private card: boolean = false,

        private tentative: boolean = false,

        private selected: boolean = false,

        private removable: boolean = false,
        private assigned: boolean = false,
        private hovered: boolean = false,
        private price: string = "",
        private uneven: boolean = false
    ) {
        super(0, 0, width, height);
        this.wConfig = SizeConfig.fixed(width);
        this.hConfig = SizeConfig.fixed(height);
    }

    public get isHovered(): boolean { return this.hovered; }

    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        if (this.card) {
            if (this.tentative) {
                // preview slot without drawing a second solid item
                ctx.strokeStyle = Colors.outline;
                ctx.lineWidth = 1;
                ctx.setLineDash([6, 4]);
                ctx.strokeRect(1, 1, this.w - 2, this.h - 2);
                ctx.setLineDash([]);
                ctx.restore();
                return;
            }
            // Green if assigned, grey o.w.
            if (this.assigned) {
                ctx.fillStyle = Colors.assigned;
            } else {
                ctx.fillStyle = Colors.unassigned;
            }
            ctx.fillRect(0, 0, this.w, this.h);
            // Add extra reaction if being hoverred on too 
            if (this.hovered) {
                ctx.strokeStyle = Colors.hover;
                ctx.lineWidth = 1;
                ctx.strokeRect(0.5, 0.5, this.w - 1, this.h - 1);
            }
        }
        // Extra outline for items in current selection
        if (this.selected) {
            ctx.strokeStyle = Colors.selected;
            ctx.lineWidth = 2;
            ctx.strokeRect(2, 2, this.w - 4, this.h - 4);
        }

        ctx.fillStyle = Colors.text;

        ctx.font = canvasFont(20);

        if (this.card && this.price) {
            // fit item name and price on the same line
            const right = this.w - 10;
            // Get w of price text cant take up more than 45% of card
            const priceWidth = Math.min(
                ctx.measureText(this.price).width,
                this.w * 0.45);
            // get remaining space for item name
            const nameWidth = Math.max(1, right - priceWidth - 30);
            let title = this.title;
            // shorten name one char at a time until fits and add .. at end to 
            // show its cut off
            while (title.length > 1 && ctx.measureText(title).width > nameWidth) {
                title = title.slice(0, -1);
            }
            if (title !== this.title) {
                while (title.length > 1 && ctx.measureText(title + "..").width > nameWidth) {
                    title = title.slice(0, -1);
                }
                title += "..";
            }
            // move text higher up if theres details to show underneath like 
            // when split 
            const y = this.detail ? 25 : (this.h / 2 + 6);
            // draw item names on left with price on right like normal receipt
            ctx.fillText(title, 10, y, nameWidth);
            ctx.textAlign = "right";
            ctx.fillText(this.price, right, y, priceWidth);
            ctx.textAlign = "left";
        // Leave room on person header for help and remove btns
        } else if (this.removable) {
            ctx.fillText(this.title, 10, 25, this.w - 82);
        } else {
            ctx.fillText(this.title, 10, 25);
        }

        ctx.fillStyle = this.uneven ? Colors.warning : Colors.text;

        ctx.font = canvasFont(17);
        if (this.detail) ctx.fillText(this.detail, 10, 47, this.w - 20);
        if (!this.card && (this.removable || this.title === "RECEIPT" ||
            this.title === "Subtotal")) {
            // add dots effect 
            this.dots(ctx, 10, this.w - 10, this.title === "Subtotal" ? 5 : 54);
        }
        ctx.restore();
    }

    // Draw dotted divider under header and above subtotal
    private dots(ctx: CanvasRenderingContext2D, left: number,
                 right: number, y: number): void {
        if (right <= left) return;
        ctx.save();
        // set design for dotted line 
        ctx.strokeStyle = Colors.outline;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([1, 5]);
        ctx.lineCap = "round";
        // draw dotten line 
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        ctx.restore();
    }
}

//===================================================================
// Strut that can be seen when showing layout
//===================================================================
export class LayoutStrut extends Strut {
    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        ctx.fillStyle = Colors.lightOutline;
        ctx.fillRect(0, 0, this.w, this.h);
    }
}

//===================================================================
// Spring that can be seen when showing layout
//===================================================================
export class LayoutSpring extends Spring {
    constructor(private direction: "w" | "h", thickness: number) {
        super();
        // give spring thickness 
        if (direction === "w") {
            this.h = this.hConfig.nat = thickness;
        } else {
            this.w = this.wConfig.nat = thickness;
        }
    }

    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        // fill in background 
        ctx.fillStyle = Colors.unassigned;
        ctx.fillRect(0, 0, this.w, this.h);
        
        // start drawing zigzags for spring
        ctx.strokeStyle = Colors.outline;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        // add to middle of zigzag based on direction
        if (this.direction === "w") {
            ctx.lineTo(this.w / 3, this.h);
            ctx.lineTo((2 * this.w) / 3, 0);
        } else {
            ctx.lineTo(this.w, this.h / 3);
            ctx.lineTo(0, (2 * this.h) / 3);
        }
        // finish zigzag
        ctx.lineTo(this.w, this.h);
        ctx.stroke();
    }
}

//===================================================================
// Obj for a receipt panel with a column of item objs
//===================================================================
export class ReceiptPanel extends DrawnObjectBase {
    private readonly column = new Column();

    constructor(
        width: number,
        height: number,
        private active: boolean = false,
        private source: boolean = false
    ) {
        super(0, 0, width, height);
        this.wConfig = SizeConfig.fixed(width);
        this.hConfig = SizeConfig.fixed(height);
        this.addChild(this.column);
        // inset col from panel border
        this.column.x = 10;
        this.column.y = 10;
    }

    // add item or label obj to the receipt column
    addContent(child: DrawnObjectBase): void {
        this.column.addChild(child);
    }

    // set col height based on receipt height
    protected override _completeLocalLayout(): void {
        this.column.h = this.h - 20;
    }

    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        // draw background/outline 
        ctx.fillStyle = this.source ? Colors.paper : Colors.paper;
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.strokeStyle = Colors.outline;
        ctx.strokeRect(0.5, 0.5, this.w - 1, this.h - 1);

        // dashed outline where dragged receipt can land
        if (this.active) {
            ctx.save();
            ctx.strokeStyle = Colors.outline;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.strokeRect(3, 3, this.w - 6, this.h - 6);
            ctx.restore();
        }
    }

    protected override _drawChildren(ctx: CanvasRenderingContext2D): void {
        // dont draw items inside receipt if its being dragged
        if (this.active) {
            ctx.save();
            ctx.fillStyle = Colors.text;
            ctx.font = canvasFont(14);
            ctx.restore();
            return;
        }

        // use base class to draw all child objs
        super._drawChildren(ctx);
        
        // draw glow around hovered items
        // did this here so glow isnt clipped by item bounds
        for (const child of this.column.children) {

            // ignore if obj isnt being hovered on
            if (!(child instanceof ReceiptLabel) || !child.isHovered) continue;
            
            // get item position relative to receipt panel
            const x = this.column.x + child.x;
            const y = this.column.y + child.y;
            
            // clip!
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, this.w, this.h);
            ctx.rect(x, y, child.w, child.h);
            ctx.clip("evenodd");
            // draw glow 
            ctx.shadowColor = Colors.hover;
            ctx.shadowBlur = 12;
            ctx.strokeStyle = Colors.hover;
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, child.w, child.h);
            ctx.restore();
        }
    }
}

//===================================================================
// Keeps the original receipt on left while scrolling board
//===================================================================
export class FrozenReceiptArea extends DrawnObjectBase {
    public static readonly width = 292;

    constructor(x: number, height: number, panel: ReceiptPanel) {
        super(x, 0, FrozenReceiptArea.width, height);

        this.wConfig = SizeConfig.fixed(this.w);
        this.hConfig = SizeConfig.fixed(this.h);

        // add original receipt w space around edges
        this.addChild(panel);
        panel.x = panel.y = 16;
    }

    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        // draw background
        ctx.fillStyle = Colors.board;
        ctx.fillRect(0, 0, this.w, this.h);
        // draw line for frozen/pinned receipt 
        ctx.strokeStyle = Colors.lightOutline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.w - 0.5, 0);
        ctx.lineTo(this.w - 0.5, this.h);
        ctx.stroke();
    }
}

//===================================================================
// Draws the box used for selecting multiple items
//===================================================================
export class SelectionRectangle extends DrawnObjectBase {
    // set pos and size of selection box
    public constructor(x: number, y: number, width: number, height: number) {
        super(x, y, width, height);
    }
 
    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        ctx.save();

        // fill so items under can still be seen
        ctx.fillStyle = Colors.selectionFill;
        ctx.fillRect(0, 0, this.w, this.h);

        // draw outline of selection box
        ctx.strokeStyle = Colors.outline;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(0.5, 0.5, this.w - 1, this.h - 1);
        
        ctx.restore();
    }
}


