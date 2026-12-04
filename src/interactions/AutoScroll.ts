//===================================================================
// Moves scrollable board when ptr is near its edges
// Used when dragging objs or selecting multiple items
//===================================================================
export class AutoScroll {
    // id of curr animation frame
    private frame: number | undefined;
    // curr mouse pos relative to browser window
    private point: { x: number; y: number } | undefined;
    // time of prev frame
    private lastTime: number | undefined;
    // leftover pixels from prev frame
    private remainderX = 0;
    private remainderY = 0;

    public constructor( private viewport: HTMLElement, 
        private onScroll: () => void, private edge = 48,
        private maxSpeed = 720, private leftInset: () => number = () => 0
    ) {}
    // update curr mouse pos and check if we need to scroll
    public update(clientX: number, clientY: number): void {
        this.point = { x: clientX, y: clientY };

        const velocity = this.velocity();
        // stop if not near edge o.w. start animation if not running
        if (!velocity.x && !velocity.y) {
            this.stop();
        } else if (this.frame === undefined) {
            this.frame = window.requestAnimationFrame((time) =>
                this.step(time)
            );
        }
    }

    // stop scrolling and reset vals used for animation
    public stop(): void {
        if (this.frame !== undefined) {
            window.cancelAnimationFrame(this.frame);
        }
        this.frame = undefined;
        this.point = undefined;
        this.lastTime = undefined;
        this.remainderX = this.remainderY = 0;
    }

    // calculate direction and speed to scroll based on mouse pos
    private velocity(): { x: number; y: number } {
        // no scroll if theres no curr mouse pt
        if (!this.point) {
            return { x: 0, y: 0 };
        }
        // get bounds of visible board
        const box = this.viewport.getBoundingClientRect();
        const left = box.left + this.viewport.clientLeft;
        const top = box.top + this.viewport.clientTop;
        const right = left + this.viewport.clientWidth;
        const bottom = top + this.viewport.clientHeight;
        // allow scrolling up to 24px outside board
        // stop if ptr moves any further away
        if (
            this.point.x < left - 24 ||
            this.point.x > right + 24 ||
            this.point.y < top - 24 ||
            this.point.y > bottom + 24
        ) {
            return { x: 0, y: 0 };
        }
        // calculate scroll speed for either x or y direction
        const speed = (position: number, start: number, end: number) => {
            // size of area near edge that triggers autoscroll
            const band = Math.min(this.edge, (end - start) / 3);
            if (band <= 0) return 0;
            // get how far ptr is into scrolling area
            let distance = 0;
            if (position < start + band) {
                distance = (position - start - band) / band;
            } else if (position > end - band) {
                distance = (position - end + band) / band;
            }
            // negative scrolls left/up and positive scrolls right/down
            // limit strength between -1 and 1
            const strength = Math.max(-1, Math.min(1, distance));
            // scroll faster as ptr gets closer to edge
            return this.maxSpeed * strength * Math.abs(strength);
        };

        // left edge of scrolling area starts after pinned receipt
        const scrollLeft = left + this.leftInset();
        // dont scroll horizontally if ptr is over pinned receipt
        let x = 0;

        if (this.point.x >= scrollLeft) {
            x = speed(this.point.x, scrollLeft, right);
        }
        let y = speed(this.point.y, top, bottom);

        // stop horizontal scrolling if already at left/right limit
        if (
            (x < 0 && this.viewport.scrollLeft <= 0) ||
            (x > 0 && this.viewport.scrollLeft >=
                this.viewport.scrollWidth - this.viewport.clientWidth)
        ) {
            x = 0;
        }

        // stop vertical scrolling if already at top/bottom limit
        if (
            (y < 0 && this.viewport.scrollTop <= 0) ||
            (y > 0 && this.viewport.scrollTop >=
                this.viewport.scrollHeight - this.viewport.clientHeight)
        ) {
            y = 0;
        }

        return { x, y };
    }

    // update scroll pos for curr animation frame
    private step(time: number): void {
        this.frame = undefined;
        const velocity = this.velocity();
        // stop animation if theres no more scrolling needed
        if (!velocity.x && !velocity.y) {
            this.stop();
            return;
        }
        // get time passed since prev frame in seconds
        // assume 60fps for first frame
        let dt = 1 / 60;
        if (this.lastTime !== undefined) {
            dt = Math.max(0, Math.min(0.05,
                (time - this.lastTime) / 1000));
        }
        this.lastTime = time;
        // save curr scroll pos
        const left = this.viewport.scrollLeft;
        const top = this.viewport.scrollTop;
        // calculate amt to scroll based on speed and time passed
        const dx = velocity.x * dt + this.remainderX;
        const dy = velocity.y * dt + this.remainderY;
        // save fractional pixels for next frame
        // o.w. very slow scrolling might never move by a whole pixel
        this.remainderX = velocity.x ? dx - Math.trunc(dx) : 0;
        this.remainderY = velocity.y ? dy - Math.trunc(dy) : 0;
        // update horizontal scroll pos within allowed bounds
        this.viewport.scrollLeft = Math.max(0, Math.min(
                this.viewport.scrollWidth - this.viewport.clientWidth,
                left + Math.trunc(dx)
            )
        );

        // update vertical scroll pos within allowed bounds
        this.viewport.scrollTop = Math.max(
            0,
            Math.min(
                this.viewport.scrollHeight - this.viewport.clientHeight,
                top + Math.trunc(dy)
            )
        );

        // if board scrolled then update drag/selection pos
        if (
            left !== this.viewport.scrollLeft ||
            top !== this.viewport.scrollTop
        ) {
            this.onScroll();
        }

        // continue scrolling on next frame if gesture is still active
        if (this.point && this.frame === undefined) {
            this.frame = window.requestAnimationFrame((next) =>
                this.step(next)
            );
        }
    }
}