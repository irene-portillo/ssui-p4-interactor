import { ReceiptBoard } from "../display/ReceiptBoard.js";
import { AutoScroll } from "./AutoScroll.js";

//===================================================================
// Handles mouse events for dragging items, columns and selecting
// Calls board for previews and applies changes on release
//===================================================================
export class DragController {
    // Which interaction is currently happening. Pressed doesnt start a drag yet
    private state: "idle" | "pressed" | "dragging" | "selecting" = "idle";
    // item or col being dragged
    private item: { itemId: string; personId?: string } | undefined;
    private column: string | undefined;
    // save selection before drag in case user cancels
    private selectionContainer: string | undefined;
    private selectionBefore:
        { container: string | undefined; ids: string[] } | undefined;
    private selectionBase: string[] = [];
    // active ptr and start/curr canvas coords
    private pointerId: number | undefined;
    private startX = 0;
    private startY = 0;
    private x = 0;
    private y = 0;
    // Stores where on the obj the user grabbed and how big it is
    private grab = { x: 0, y: 0, width: 0, height: 0 };
    // Values for the tilt animation, current angle vs wanted angle
    private angle = 0;
    private angularVelocity = 0;
    private targetAngle = 0;
    private frame: number | undefined;
    private lastFrame = 0;
    private edgeScroll: AutoScroll | undefined;
    // last screen coords needed when scrolling
    private clientX = 0;
    private clientY = 0;

    public constructor(
        private canvas: HTMLCanvasElement,
        private board: ReceiptBoard,
        private report: (message: string) => void
    ) {
        // autoscroll within 48px 
        if (canvas.parentElement) {
            this.edgeScroll = new AutoScroll(canvas.parentElement, () =>
                this.afterScroll(), 48, 720, () => board.frozenInset);
        }
        canvas.style.touchAction = "none";
        // On mouse down check what obj was clicked and set up the interaction
        canvas.addEventListener("pointerdown", (event) => {
            // left mouse btn only and one gesture at a time
            if (event.button !== 0 || this.state !== "idle") {
                return;
            }
            const point = this.position(event);

            // clear hover then hit test item first
            board.setHover();
            this.item = board.pickItem(point.x, point.y);
            const selecting = event.shiftKey;
            // dont pick col if selecting or clicked item
            this.column = undefined;
            if (!this.item && !selecting) {
                this.column = board.pickColumn(point.x, point.y);
            }

            // Ctrl/Cmd adds to selection
            // Shift on empty space makes selection box
            const additive = event.ctrlKey || event.metaKey;
            if (!this.column && !this.item) {
                if (!selecting) {
                    board.setSelection(undefined, []);
                    return;
                }
                // shift drag can only select within one receipt
                const container = board.pickList(point.x, point.y);
                if (!container) {
                    return;
                }
                // Save old selection in case they press escape while selecting
                this.selectionBefore = board.selection();
                this.selectionContainer = container;
                // ctrl + shift keeps old selection in same receipt
                this.selectionBase = [];
                if (additive && this.selectionBefore.container === container) {
                    this.selectionBase = this.selectionBefore.ids;
                }
                this.startX = this.x = point.x;
                this.startY = this.y = point.y;
                this.pointerId = event.pointerId;
                this.state = "selecting";
                board.selectRectangle(container,point.x, point.y, point.x, 
                    point.y, this.selectionBase);
                // keep getting ptr events even outside canvas
                canvas.setPointerCapture(event.pointerId);
                event.preventDefault();
                return;
            }
            // Get obj bounds so paper wont jump to ptr at its corner
            // get id of receipt being dragged or containing dragged item
            let personId = this.column;
            let itemId: string | undefined;

            if (this.item) {
                itemId = this.item.itemId;
                if (!personId) personId = this.item.personId;
            }

            const box = board.grabBounds(itemId, personId);
            // capture col img or update selected items
            if (this.column) {
                board.beginColumn(this.column);
            } else {
                board.selectCard(
                    this.item!.itemId,
                    this.item!.personId,
                    additive
                );
            }
            // offset from obj top left to grab pt
            this.grab = {
                x: point.x - box.x,
                y: point.y - box.y,
                width: box.width,
                height: box.height
            };
            this.startX = this.x = point.x;
            this.startY = this.y = point.y;
            this.angle = this.angularVelocity = 0;
            this.pointerId = event.pointerId;
            // wait for movement before starting actual drag
            this.state = "pressed";
            canvas.setPointerCapture(event.pointerId);
            event.preventDefault();
        });
        // While moving show hover FEEDBACK or continue the active gesture
        canvas.addEventListener("pointermove", (event) => {
            const point = this.position(event);
            if (this.state === "idle") {
                const item = board.pickItem(point.x, point.y);
                board.setHover(item?.itemId);
                const selecting = event.shiftKey;
                if (board.pickRemove(point.x, point.y)) {
                    canvas.style.cursor = "pointer";
                    return;
                }
                // show grab or crosshair based on what user can do here
                canvas.style.cursor =
                    item || (!selecting && board.pickColumn(point.x, point.y))
                        ? "grab"
                        : selecting && board.pickList(point.x, point.y)
                          ? "crosshair"
                          : "default";
                return;
            }
            // ignore events from other ptrs
            if (event.pointerId !== this.pointerId) {
                return;
            }
            this.clientX = event.clientX;
            this.clientY = event.clientY;
            // Update selection from start pt to the current mouse pt
            if (this.state === "selecting") {
                this.x = point.x;
                this.y = point.y;
                const count = board.selectRectangle(this.selectionContainer!, 
                    this.startX, this.startY, point.x, point.y, this.selectionBase
                );
                this.report(count + (" items selected. Drag selected item to move "));
                this.edgeScroll?.update(event.clientX, event.clientY);
                return;
            }
            // Only start dragging once the mouse has moved at least 5px
            const movement = point.x - this.x;
            this.x = point.x;
            this.y = point.y;
            if (Math.hypot(point.x - this.startX, point.y - this.startY) >= 5) {
                this.state = "dragging";
            }
            if (this.state === "dragging") {
                canvas.style.cursor = "grabbing";
                // Angle depends on grab pt and how fast ptr is moving
                // use atan2 to get angle relative to center of card
                const hanging = Math.atan2(
                    this.grab.width / 2 - this.grab.x,
                    Math.max(24, this.grab.height / 2 - this.grab.y)
                );

                // add tilt based on movement and limit angle to 0.18 radians
                this.targetAngle = this.column
                    ? 0
                    : Math.max(-0.18,
                          Math.min(0.18, hanging * 0.15 + movement * 0.002)
                      );
                // update landing slot 
                this.updatePreview();
                this.drawPaper();
                this.animate();
                this.edgeScroll?.update(event.clientX, event.clientY);
            }
        });
        // On release use the final ptr pt to commit or finish selecting
        canvas.addEventListener("pointerup", (event) => {
            if (event.pointerId !== this.pointerId) {
                return;
            }
            if (this.state === "selecting") {
                const point = this.position(event);
                const count = board.selectRectangle(
                    this.selectionContainer!, this.startX, this.startY,
                    point.x, point.y, this.selectionBase);
                // keep completed selection instead of restoring old one
                this.selectionBefore = undefined;
                board.finishSelection();
                this.cancel();
                this.report(count +(" items selected. Drag selected item to move "));
                return;
            }
            // Dont change  until user releases paper
            let committed = false;
            if (this.state === "dragging") {
                const point = this.position(event);
                this.x = point.x;
                this.y = point.y;
                this.updatePreview();
                // apply col order or item placement depending on whats dragged
                committed = this.column
                    ? board.commitColumn()
                    : board.commit(this.item!.itemId, this.item!.personId);
            }
            this.cancel();
            this.report(
                committed ? "Placement updated." : "Placement unchanged."
            );
        });
        canvas.addEventListener("pointerleave", () => board.setHover());
        // cancel gesture if ptr is lost or window loses focus
        canvas.addEventListener("pointercancel", () => this.cancel());
        canvas.addEventListener("lostpointercapture", () => this.cancel());
        window.addEventListener("blur", () => this.cancel());
        window.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && this.state !== "idle") {
                this.cancel();
                this.report("Drag canceled. Layout and assignments unchanged.");
            }
        });
    }

    // Reset the gesture, restore old selection if needed and stop animation
    public cancel(): void {
        this.edgeScroll?.stop();
        if (this.state === "idle") {
            return;
        }
        // restore selection from before gesture
        if (this.selectionBefore) {
            this.board.setSelection(
                this.selectionBefore.container,
                this.selectionBefore.ids
            );
        }
        this.selectionBefore = undefined;
        this.selectionContainer = undefined;
        this.selectionBase = [];
        // reset state before releasing pointer capture
        const pointerId = this.pointerId;
        this.pointerId = undefined;
        this.state = "idle";
        this.item = undefined;
        this.column = undefined;
        // stop animation loop
        if (this.frame !== undefined) {
            window.cancelAnimationFrame(this.frame);
            this.frame = undefined;
        }
        this.canvas.style.cursor = "default";
        this.board.clearPreview();
        if (
            pointerId !== undefined &&
            this.canvas.hasPointerCapture(pointerId)
        ) {
            this.canvas.releasePointerCapture(pointerId);
        }
    }

    // Scroll changes canvas coords even when the mouse itself doesnt move
    private afterScroll(): void {
        // get new canvas coords from last screen coords
        const point = this.position({clientX: this.clientX, clientY: this.clientY});
        this.x = point.x;
        this.y = point.y;
        if (this.state === "selecting") {
            const count = this.board.selectRectangle( this.selectionContainer!, 
                this.startX, this.startY, this.x, this.y, this.selectionBase );
            this.report(count +(" items selected. Drag selected item to move "));
        } else if (this.state === "dragging") {
            this.updatePreview();
            this.drawPaper();
        }
    }

    // keep the grab point at the ptr even between animation frames
    private drawPaper(): void {
        this.board.movePaper({
            x: this.x,
            y: this.y,
            grabX: this.grab.x,
            grabY: this.grab.y,
            width: this.grab.width,
            height: this.grab.height,
            angle: this.angle
        });
    }

    // update active gesture when viewport changes
    public updateDragPosition(): void {
            if (this.state === "dragging" || this.state === "selecting") {
            this.afterScroll();
        }
    }

    // Ask board for proposed destination/order but dont commit yet
    private updatePreview(): void {
        let message: string;
        if (this.column) {
            message = this.board.previewColumn(this.column, this.x, this.y);
        } else {
            message = this.board.preview(this.item!.itemId, this.item!.personId,
                this.board.pickTarget(this.x, this.y), this.x, this.y);
        }
        this.report(message);
    }

    // Update tilt each frame, gradually bringing angle toward target
    private animate(): void {
        if (this.frame !== undefined) {
            return;
        }
        // start timing animation frames
        this.lastFrame = performance.now();
        const step = (time: number) => {
            this.frame = undefined;
            if (this.state !== "dragging") {
                return;
            }
            // time since last frame in seconds, cap jumps
            const dt = Math.min(
                0.032,
                Math.max(0.001, (time - this.lastFrame) / 1000)
            );
            this.lastFrame = time;
            // effect
            this.angularVelocity +=
                ((this.targetAngle - this.angle) * 75 -
                    this.angularVelocity * 14) *
                dt;
            // move angle by curr velocity over this frame
            this.angle += this.angularVelocity * dt;
            this.drawPaper();
            // keep animating until angle and velocity are close enough
            if (
                Math.abs(this.targetAngle - this.angle) +
                    Math.abs(this.angularVelocity) >
                0.001
            ) {
                this.frame = window.requestAnimationFrame(step);
            }
        };
        this.frame = window.requestAnimationFrame(step);
    }

    // Convert browser mouse coords to the coords of the canvas
    private position(event: { clientX: number; clientY: number }): {
        x: number;
        y: number;
    } {
        this.board.syncScroll();
        const box = this.canvas.getBoundingClientRect();
        return {
            x: ((event.clientX - box.left) * this.canvas.width) / box.width,
            y: ((event.clientY - box.top) * this.canvas.height) / box.height
        };
    }
}
