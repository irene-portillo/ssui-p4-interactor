import { SelectionTool, CropBox } from "./SelectionTool.js";

// one pt on freehand outline
type Point = { x: number; y: number };

//===================================================================
// Freehand selection tool. Stores pts as user draws shape
//===================================================================
export class LassoSelection extends SelectionTool {
    // curr outline and prev outline for cancel
    public points: Point[] = [];
    public state: "idle" | "drawing" = "idle";
    private previous: Point[] = [];

    protected override get hasOutline(): boolean { 
        return this.points.length > 0;
    }
    // only darken outside once shape is closed
    protected override get showMask(): boolean {
        return (this.box !== undefined) && this.state === "idle";
    }
    protected override get dashed(): boolean { return this.state === "idle"; }

    // start a new outline and save the old one in case of escape
    public begin(x: number, y: number): void {
        this.previous = this.points.slice();
        this.points = [this.point(x, y)];
        this.state = "drawing";
    }

    // Collect pts as mouse moves, skip pts too close together
    public move(x: number, y: number): void {
        if (this.state !== "drawing") return;
        const point = this.point(x, y);
        const last = this.points[this.points.length - 1];
        // only add pt if its at least 2px from last pt
        if (Math.hypot(point.x - last.x, point.y - last.y) >= 2) {
            this.points.push(point);
        }
    }

    public end(): void {
        if (this.state !== "drawing") return;
        const b = this.box;
        // reject a line or tiny shape
        // check if shape has enough area
        let area = 0;
        for (let i = 0; i < this.points.length; i++) {
            const p = this.points[i];
            const q = this.points[(i + 1) % this.points.length];
            area += p.x * q.y - q.x * p.y;
        }

        if (!b || b.width < 8 || b.height < 8 || Math.abs(area) < 64) {
            this.points = this.previous;
        }
        this.state = "idle";
    }

    // esc restores prev outline
    public cancel(): void {
        if (this.state === "drawing") this.points = this.previous;
        this.state = "idle";
    }

    // remove curr and prev outline
    public clear(): void {
        this.state = "idle";
        this.points = [];
        this.previous = [];
    }

    // surrounding rectangle of all pts, used to crop original img
    public get box(): CropBox | undefined {
        if (this.points.length < 3) return undefined;
        // find left/right/top/bottom most pts
        let left = Infinity, top = Infinity;
        let right = -Infinity, bottom = -Infinity;
        for (const p of this.points) {
            left = Math.min(left, p.x);
            top = Math.min(top, p.y);
            right = Math.max(right, p.x);
            bottom = Math.max(bottom, p.y);
        }
        return { x: left, y: top, width: right - left, height: bottom - top };
    }

    // trace through selected pts and close shape for clipping
    public path(ctx: CanvasRenderingContext2D, box?: CropBox,
                width = 1, height = 1): void {
        ctx.beginPath();
        for (let i = 0; i < this.points.length; i++) {
            const p = this.points[i];
            // convert pt to output canvas coords when exporting
            const x = box ? (p.x - box.x) * width / box.width : p.x;
            const y = box ? (p.y - box.y) * height / box.height : p.y;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        // connect last pt to first after release
        if (this.state === "idle") ctx.closePath();
    }
}
