import { Colors } from "../display/Colors.js";
import { SelectionTool, CropBox } from "./SelectionTool.js";
export type { CropBox } from "./SelectionTool.js";

//===================================================================
// Rectangle selection tool for cropping img
// Handles drawing, moving and resizing selection box
//===================================================================
export class CropSelection extends SelectionTool {
    public box: CropBox | undefined;
    public state: "idle" | "drawing" | "moving" | "resizing" = "idle";
    private previous: CropBox | undefined;
    // starting mouse pos
    private startX = 0;
    private startY = 0;
    // fixed pt when drawing or resizing box
    private anchorX = 0;
    private anchorY = 0;

    // select whole img
    public full(): void {
        this.state = "idle";
        this.box = { x: 0, y: 0, width: this.width, height: this.height };
    }

    // determine what user is trying to do when starting drag
    public begin(x: number, y: number): void {
        // keep starting pt within img bounds
        const pt = this.point(x, y);
        x = pt.x;
        y = pt.y;
        // save copy of prev box in case user cancels
        this.previous = undefined;
        if (this.box) {
            this.previous = {
                x: this.box.x,
                y: this.box.y,
                width: this.box.width,
                height: this.box.height
            };
        }

        this.startX = x;
        this.startY = y;

        if (this.box) {
            const b = this.box;
            // get 4 corners of curr selection box
            const corners = [
                [b.x, b.y],
                [b.x + b.width, b.y],
                [b.x, b.y + b.height],
                [b.x + b.width, b.y + b.height]
            ];
            // check if mouse is within 12px of a corner
            let index = -1;
            for (let i = 0; i < corners.length; i++) {
                const cx = corners[i][0];
                const cy = corners[i][1];
                if (Math.hypot(cx - x, cy - y) <= 12) {
                    index = i;
                    break;
                }
            }
            // resize if user grabbed a corner
            if (index >= 0) {
                this.state = "resizing";
                // keep opposite corner fixed while resizing
                this.anchorX = corners[3 - index][0];
                this.anchorY = corners[3 - index][1];
                return;
            }
            // move whole box if user clicked inside it
            const insideX = x >= b.x && x <= b.x + b.width;
            const insideY = y >= b.y && y <= b.y + b.height;
            if (insideX && insideY) {
                this.state = "moving";
                return;
            }
        }

        // o.w. start drawing new box from mouse pos
        this.state = "drawing";
        this.anchorX = x;
        this.anchorY = y;
        this.box = { x, y, width: 0, height: 0 };
    }

    // update selection box as mouse moves
    public move(x: number, y: number): void {
        if (this.state === "idle") return;
        // move box without changing its size
        if (this.state === "moving") {
            const before = this.previous!;
            // get how far mouse moved from starting pt
            const dx = x - this.startX;
            const dy = y - this.startY;
            // restrict new pos so whole box stays within img
            this.box = {
                x: Math.max(0, Math.min(this.width - before.width, before.x + dx)),
                y: Math.max(0, Math.min(this.height - before.height, before.y + dy)),
                width: before.width,
                height: before.height
            };
            return;
        }
        // keep curr mouse pt within img bounds
        const pt = this.point(x, y);
        x = pt.x;
        y = pt.y;

        // drawing and resizing both use anchor pt and curr mouse pt
        // use min and abs so user can drag in any direction
        this.box = {
            x: Math.min(x, this.anchorX),
            y: Math.min(y, this.anchorY),
            width: Math.abs(x - this.anchorX),
            height: Math.abs(y - this.anchorY)
        };
    }

    // finish selection when user releases mouse
    public end(): void {
        // restore prev box if new box is too small
        if (this.box && (this.box.width < 8 || this.box.height < 8)) {
            this.box = this.previous;
        }
        this.state = "idle";
    }

    // cancel curr drag and restore prev box
    public cancel(): void {
        if (this.state !== "idle") {
            this.box = this.previous;
            this.state = "idle";
        }
    }

    // remove selection completely
    public clear(): void {
        this.state = "idle";
        this.box = undefined;
        this.previous = undefined;
    }

    // create path for drawing or clipping selected region
    public path(ctx: CanvasRenderingContext2D, box?: CropBox,
                width = 1, height = 1): void {
        ctx.beginPath();

        if (box) {
            // path relative to new cropped img
            ctx.rect(0, 0, width, height);
        } else if (this.box) {
            // path relative to original displayed img
            const b = this.box;
            ctx.rect(b.x, b.y, b.width, b.height);
        }
    }

    // draw small white handles at each corner for resizing
    protected override drawHandles(ctx: CanvasRenderingContext2D): void {
        const b = this.box;
        if (!b) return;

        const corners = [
            [b.x, b.y],
            [b.x + b.width, b.y],
            [b.x, b.y + b.height],
            [b.x + b.width, b.y + b.height]
        ];

        for (const [x, y] of corners) {
            // center each handle on corner pt
            ctx.fillStyle = Colors.white;
            ctx.fillRect(x - 4, y - 4, 8, 8);
            ctx.strokeRect(x - 4, y - 4, 8, 8);
        }
    }
}