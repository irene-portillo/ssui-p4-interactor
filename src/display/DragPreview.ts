import { Colors, canvasFont } from "./Colors.js";
import { DrawnObjectBase } from "../toolkit/DrawnObjectBase.js";

// info needed for pos, size and rotation of dragged obj
export type PaperPosition = {
    x: number;
    y: number;
    grabX: number;
    grabY: number;
    width: number;
    height: number;
    angle: number;
}

// info needed to draw dragged paper
export type PaperContent = {
    position: PaperPosition;
    title: string;
    image?: HTMLCanvasElement;
    count: number;
}

//===================================================================
// Base obj for the paper being dragged
// Both items and receipts share this to move/rotate around grab pt
// DragController decides angle of rotation
//===================================================================
export abstract class DragPreview extends DrawnObjectBase {

    protected constructor(private paper: PaperPosition,
                          private count: number = 1) {
        super();
        this.move(paper);
    }

    // update pos and bounds of paper as it moves
    public move(paper: PaperPosition): void {
        // damage old area before changing pos
        this.damageAll();
        this.paper = paper;
        // get four corners of paper before rotation
        const corners = [
            [0, 0],
            [paper.width, 0],
            [0, paper.height],
            [paper.width, paper.height]
        ];
        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        // get pos of each corner after rotating around grab pt
        for (const [x, y] of corners) {
            // get corner pos relative to grab pt
            const dx = x - paper.grabX;
            const dy = y - paper.grabY;
            // rotate corner using sin and cos of curr angle
            const rx = dx * Math.cos(paper.angle) -
                dy * Math.sin(paper.angle);
            const ry = dx * Math.sin(paper.angle) +
                dy * Math.cos(paper.angle);
            // keep track of outermost pts after rotation
            minX = Math.min(minX, rx);
            minY = Math.min(minY, ry);
            maxX = Math.max(maxX, rx);
            maxY = Math.max(maxY, ry);
        }
        // get new bounding box so rotated corners arent clipped
        // leave extra space for shadow and stacked papers
        this._x = Math.floor(paper.x + minX) - 6;
        this._y = Math.floor(paper.y + minY) - 6;
        this._w = Math.ceil(paper.x + maxX) + 6 - this._x;
        this._h = Math.ceil(paper.y + maxY) + 6 - this._y;
        // damage new area
        this.damageAll();
    }

    protected override _drawSelfOnly(ctx: CanvasRenderingContext2D): void {
        const paper = this.paper;
        ctx.save();
        // move origin to grab pt so paper rotates around it
        ctx.translate(paper.x - this.x, paper.y - this.y);
        ctx.rotate(paper.angle);
        // draw shadow slightly offset from paper
        ctx.fillStyle = Colors.selectionFill;
        ctx.fillRect(3 - paper.grabX, 4 - paper.grabY, paper.width, paper.height);
        // draw stacked papers if dragging multiple items
        // only show up to 3 layers
        for (let layer = Math.min(3, this.count) - 1; layer > 0; layer--) {
            // offset each layer slightly
            ctx.fillStyle = Colors.unassigned;
            ctx.fillRect(layer * 2 - paper.grabX,
                layer * 2 - paper.grabY, paper.width, paper.height);
            ctx.strokeStyle = Colors.text;
            ctx.strokeRect(layer * 2 - paper.grabX,
                layer * 2 - paper.grabY, paper.width, paper.height);
        }
        // draw main paper on top
        ctx.fillStyle = Colors.white;
        ctx.fillRect(-paper.grabX, -paper.grabY,
            paper.width, paper.height);
        ctx.strokeStyle = Colors.text;
        ctx.strokeRect(-paper.grabX, -paper.grabY,
            paper.width, paper.height);

        // clip content so it stays inside paper
        ctx.beginPath();
        ctx.rect(-paper.grabX, -paper.grabY, paper.width, paper.height);
        ctx.clip();

        // move origin to top left of paper to draw content
        ctx.translate(-paper.grabX, -paper.grabY);
        this.drawContent(ctx, paper.width, paper.height);

        // restore ctx before drawing other objs
        ctx.restore();
    }

    // subclasses decide what gets drawn inside paper
    protected abstract drawContent(ctx: CanvasRenderingContext2D,
        width: number, height: number): void;
}

//===================================================================
// Draws paper for item or group of items using base drag obj
//===================================================================
export class ItemDragPreview extends DragPreview {

    public constructor(paper: PaperPosition, private title: string,
                       count: number) {
        super(paper, count);
    }

    protected override drawContent(ctx: CanvasRenderingContext2D): void {
        // draw item name and dragging instructions
        ctx.fillStyle = Colors.text;
        ctx.font = canvasFont(20);
        ctx.fillText(this.title, 10, 25);

        ctx.font = canvasFont(17);
        ctx.fillText("Release to place - Esc cancels", 10, 47);
    }
}

//===================================================================
// Draws img of whole receipt using base drag obj
//===================================================================
export class ColumnDragPreview extends DragPreview {

    public constructor(paper: PaperPosition, private image: CanvasImageSource) {
        super(paper);
    }

    // draw copy of whole receipt instead of just item name
    protected override drawContent(ctx: CanvasRenderingContext2D,
                                  width: number, height: number): void {
        ctx.drawImage(this.image, 0, 0, width, height);
    }
}

//===================================================================
// Canvas layer to draw dragged paper above board and btns
//===================================================================
export class DragLayer {
    // separate canvas used only for drawing dragged objs
    private canvas = document.createElement("canvas");
    private view: DragPreview | undefined;
    private paper: PaperContent | undefined;

    constructor(private board: HTMLCanvasElement) {
        this.canvas.className = "drag-layer";
        this.canvas.hidden = true;
        // add drag canvas to same parent as board canvas
        if (board.parentElement) {
            board.parentElement.append(this.canvas);
        }
    }

    // show or update dragged obj
    public show(paper: PaperContent): void {
        // make new drag obj if content changed
        if (!this.view || !this.paper ||
            this.paper.title !== paper.title ||
            this.paper.image !== paper.image ||
            this.paper.count !== paper.count) {
            // draw whole receipt if img was given o.w. draw item
            if (paper.image) {
                this.view = new ColumnDragPreview(paper.position, paper.image);
            } else {
                this.view = new ItemDragPreview(paper.position,
                    paper.title, paper.count);
            }
        } else {
            // reuse curr obj and only update pos
            this.view.move(paper.position);
        }
        this.paper = paper;
        const view = this.view;

        // get size of visible board area
        const viewport = this.board.parentElement!;
        const width = Math.min(this.board.width, viewport.clientWidth);
        const height = Math.min(this.board.height,
            viewport.clientHeight || this.board.height);

        // move drag layer w scrolling but keep it inside board
        const left = Math.max(0, Math.min(this.board.width - width,
            viewport.scrollLeft - this.board.offsetLeft));
        const top = Math.max(0, Math.min(this.board.height - height,
            viewport.scrollTop - this.board.offsetTop));

        // only resize canvas if visible area size changed
        if (this.canvas.width !== width) this.canvas.width = width;
        if (this.canvas.height !== height) this.canvas.height = height;

        // set pos of drag layer relative to board
        this.canvas.style.left = this.board.offsetLeft + left + "px";
        this.canvas.style.top = this.board.offsetTop + top + "px";

        // clear old drawing and draw paper at curr pos
        const ctx = this.canvas.getContext("2d")!;
        ctx.clearRect(0, 0, width, height);

        ctx.save();

        // account for scroll offset when drawing paper
        ctx.translate(view.x - left, view.y - top);
        view.draw(ctx);

        ctx.restore();
        this.canvas.hidden = false;
    }

    // hide drag layer and clear dragged obj when drag ends
    public hide(): void {
        this.canvas.hidden = true;
        this.view = undefined;
        this.paper = undefined;
    }
}