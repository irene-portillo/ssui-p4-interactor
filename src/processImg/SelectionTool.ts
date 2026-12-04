import { Colors } from "../display/Colors.js";

export type CropBox = {
    x: number;
    y: number;
    width: number;
    height: number;
}

//===================================================================
// Base obj for tools used to select a part of receipt img
//===================================================================
export abstract class SelectionTool {
    constructor(public width: number, public height: number) {}

    public abstract get box(): CropBox | undefined;
    public abstract state: "idle" | "drawing" | "moving" | "resizing";
    public abstract begin(x: number, y: number): void;
    public abstract move(x: number, y: number): void;
    public abstract end(): void;
    public abstract cancel(): void;
    public abstract clear(): void;

    // path used for drawing outline and clipping final crop
    public abstract path(ctx: CanvasRenderingContext2D, box?: CropBox,
                         width?: number, height?: number): void;

    // Keep selected pt within img bounds
    protected point(x: number, y: number) {
        return {
            x: Math.max(0, Math.min(this.width, x)),
            y: Math.max(0, Math.min(this.height, y))
        };
    }

    //  can change when to show outline, mask or handles
    protected get hasOutline(): boolean { return !!this.box; }
    protected get showMask(): boolean { return !!this.box; }
    protected get dashed(): boolean { return true; }
    protected drawHandles(_ctx: CanvasRenderingContext2D): void {}

    // both tools darken the outside and draw the outline the same way
    public drawOverlay(ctx: CanvasRenderingContext2D,
                       image: CanvasImageSource): void {
        if (!this.hasOutline) return;
        // darken entire img then redraw only selected region
        if (this.showMask) {
            ctx.save();
            ctx.fillStyle = Colors.backdrop;
            ctx.fillRect(0, 0, this.width, this.height);
            this.path(ctx);
            // only draw within selected shape
            ctx.clip();
            ctx.drawImage(image, 0, 0, this.width, this.height);
            ctx.restore();
        }
        ctx.save();
        this.path(ctx);
        // draw border on top of img
        ctx.strokeStyle = Colors.text;
        ctx.lineWidth = 2;
        if (this.dashed) ctx.setLineDash([5, 3]);
        ctx.stroke();
        // reset line dash before drawing handles
        ctx.setLineDash([]);
        this.drawHandles(ctx);
        ctx.restore();
    }
}
