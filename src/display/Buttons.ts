//===================================================================
// Base obj for creating btns w given text and action
//===================================================================
export class Button {
    public readonly element: HTMLButtonElement;

    // All round btns share same look, but do diff actions
    constructor(text: string, action: () => void) {
        this.element = document.createElement("button");
        this.element.type = "button";
        this.element.textContent = text;
        this.element.onclick = action;
    }
}

//===================================================================
// Base obj for round btns
//===================================================================
export class RoundButton extends Button {
    public static readonly size = 32;

    protected constructor(symbol: string, kind: string, onClick: () => void) {
        super(symbol, onClick);
        this.element.className = "round-button " + kind;
    }

    // top left corner location
    public position(x: number, y: number): void {
        this.element.style.left = x + "px";
        this.element.style.top = y + "px";
    }
}

//===================================================================
// Round btn that closes a popup
//===================================================================
export class CloseButton extends RoundButton {
    constructor(close: () => void) {
        super("x", "close-button", close);
    }

    public static create(close: () => void){
        return new CloseButton(close).element;
    }

}

//===================================================================
// Round btn that opens instructions for one receipt
//===================================================================
export class HelpButton extends RoundButton {
    constructor(text: string, note: HelpNote) {
        super("?", "canvas-help", () => {note.toggle(this.element, text);});
    }
}

//===================================================================
// Round btn for removing a person
//===================================================================
export class RemoveButton extends RoundButton {
    constructor(remove: () => void) { super("x", "close-button", remove);}
}

//===================================================================
// One shared box for help text, changes based on btn clicked
//===================================================================
export class HelpNote {
    public readonly element = document.createElement("div");
    private active: HTMLButtonElement | undefined;

    constructor(private viewport: HTMLElement,
                private cancelDrag: () => void) {
        this.element.className = "canvas-help-note";
        this.element.id = "canvas-help-note";
        this.element.setAttribute("role", "note");
        this.element.hidden = true;
        viewport.append(this.element);
        // add a way to close help note with escp key 
        window.addEventListener("keydown", event => {
            if (event.key === "Escape") this.close();
        });
        // cloe if user clicks outside help note or its help btn
        document.addEventListener("pointerdown", event => {
            const target = event.target as Node;
            if (!this.element.contains(target) &&
                !this.active?.contains(target)) this.close();
        });
    }

    // Click same help btn again to close it, otherwise show its text
    public toggle(button: HTMLButtonElement, text: string): void {
        const wasOpen = (this.active === button);
        this.cancelDrag();
        this.close();
        if (wasOpen) return;
        // open up text box basically with what you want to display 
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        const close = CloseButton.create(() => {
            this.close();
            button.focus();
        });
        this.element.replaceChildren(paragraph, close);
        this.active = button;
        this.element.hidden = false;
        this.position();
    }

    // keep note next to its help button when the board moves
    public position(): void {
        if (!this.active) return;
        const x = parseFloat(this.active.style.left);
        const y = parseFloat(this.active.style.top);
        const left = this.viewport.scrollLeft + 8;
        this.element.style.left = Math.max(left, Math.min(x - 240,
            left + this.viewport.clientWidth - 300)) + "px";
        this.element.style.top = y + RoundButton.size + 2 + "px";
    }

    public close(): void {
        this.active = undefined;
        this.element.hidden = true;
    }

    public removed(button: HTMLButtonElement): void {
        if (this.active === button) this.close();
    }
}

