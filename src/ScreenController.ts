import { PeopleEntry } from "./display/PeopleEntry.js";
import { ReceiptImport } from "./processImg/ReceiptImport.js";
import { ReceiptBoard } from "./display/ReceiptBoard.js";
import { ReceiptSplitter, Receipt, Person} 
    from "./splitLogic/ReceiptSplitter.js";
    

//===================================================================
// Object that decides what shows up on current screen 
// It guides the workflow of adding a receipt, adding people, 
// then going to splitting screen. Mostly sets up events for moving screens too
//===================================================================
export class ScreenController {

    // What screen state should currently be showning. Start is our basic  
    // intro screen asking to upload receipt, then people is adding who youre
    // splitting with and board is the splitting reciepts display    
    private screen: "start" | "people" | "board" = "start";

    // Holds receipt item if one was given. Receipt obj has own id and items 
    // that it contains 
    private pending: Receipt | undefined;

    // Used to let only 1 import at a time as to avoid concurrency issues 
    private busy = false;
    
    private peopleTable = new PeopleEntry(() => {
        this.status.textContent = "";
        this.status.hidden = true;
    });

    // This handles the crop of receipt img, extraction of items with ai 
    // and review done by user  
    private importer = new ReceiptImport((message) => console.debug(message));

    // The window that appears to pick file when pressing upload btn
    private upload = document.getElementById(
        "receipt-upload"
    ) as HTMLInputElement;

    // Helps show errors mssgs 
    private status = document.getElementById("status")!;


    // Store the board and a function to stop dragging
    // Set up event handlers on btns or action items and set up start screen 
    public constructor(
        private board: ReceiptBoard,
        private cancelDrag: () => void
    ) {

        // Upload btns for an id should do the same
        for (const id of ["start-upload", "upload-another"]) {
            document
                .getElementById(id)!
                .addEventListener("click", () => this.upload.click());
        }
        
        // Put shared table on the people setup page
        document.getElementById("setup-names")!.append(
            this.peopleTable.element
        );
        // Inputing itms manually can be done on start or board screen
        // Sending in true tells read() to open the item editor instead 
        // of reading an uploaded receipt img. Loading it from the board replaces 
        // the items but keeps people
        document
            .getElementById("manual-items")!
            .addEventListener("click", () => this.read(true));
        document
            .getElementById("manual-another")!
            .addEventListener("click", () => this.read(true));
        // User chooses a new file, false means ot use the img for items 
        this.upload.addEventListener("change", () => this.read(false));
        // Add another empty name row to the people setup page
        document
            .getElementById("setup-add-person")!
            .addEventListener("click", () => this.addName(""));
        // Cancels action of adding people and discard receipt obj   
        document
            .getElementById("setup-cancel")!
            .addEventListener("click", () => {
                this.pending = undefined;
                this.show("start");
            });
        // Take in info from both the receipt obj and people added to set up 
        // board page  
        document
            .getElementById("people-setup")!
            .addEventListener("submit", (event) => {
                event.preventDefault();
                if (!this.pending) { return; }

                // Make people objs numbered and storing name 
                const people: Person[] = [];
                for (const name of this.peopleTable.values) {
                    people.push({ id: "person-" + (people.length + 1), name });
                }
                this.load(this.pending, people);
            });
        // Start off on screen one, the start screen 
        this.show("start");
    }

    // Get items via manual entry or ai parsed imgs 
    private async read(manual: boolean): Promise<void> {

        // Make sure one of the options is chosen to load in items 
        const file = this.upload.files?.[0];
        if (this.busy || (!manual && !file)) {
            return;
        }

        // Finish any board interactions before opening dialogs 
        this.busy = true;
        this.cancelDrag();
        this.status.textContent = "";
        this.status.hidden = true;
        for (const id of [
            "start-upload",
            "upload-another",
            "manual-items",
            "manual-another"
        ]) {
            (document.getElementById(id) as HTMLButtonElement).disabled = true;
        }

    
        try {
            
            // Try getting the receipt obj one way or other and decide what 
            // to do with info based on the current screen. 
            let receipt: Receipt;
            if (manual) {
                receipt = await this.importer.enterManually();
            } else {
                receipt = await this.importer.read(file!);
            }
            
            // If its board then info is ready to be displayed
            // Otherwise, just store 
            if (this.screen === "board") {
                this.load(receipt, this.board.people);
            } else {
                this.pending = receipt;
                this.peopleTable.clear();

                this.addName("", false);
                this.addName("", false);
                this.show("people");
                this.peopleTable.names[0].focus();
            }
        } catch (error) {
            // Bring up issue if you can't load receipt 
            if (!(error instanceof Error && error.name === "AbortError")) {
                console.debug(error);
                this.status.textContent = error instanceof Error
                    ? error.message : "Could not import receipt!";
                this.status.hidden = false;
        }
        } finally {
            // Completed getting receipt obj so restore controlls
            this.busy = false;
            this.upload.value = "";
            for (const id of [
                "start-upload",
                "upload-another",
                "manual-items",
                "manual-another"
            ]) {
                (document.getElementById(id) as HTMLButtonElement).disabled =
                    false;
            }
        }
    }

    // Used to add people by creating a name row 
    private addName(name: string, focus = true): void {
        this.peopleTable.addName(name, focus);
    }

    // Load in the receipt and peple
    private load(receipt: Receipt, people: Person[]): void {
        this.board.setReceipt(new ReceiptSplitter(receipt, people));
        this.pending = undefined;
        this.show("board");
        document.getElementById("main-div")!.focus();
    }

    // Show wanted screen and hide the others based on current state 
    private show(screen: "start" | "people" | "board"): void {
        this.screen = screen;
        document.body.dataset.screen = screen;
        document.getElementById("start-screen")!.hidden = screen !== "start";
        document.getElementById("people-screen")!.hidden = screen !== "people";
        document.getElementById("board-screen")!.hidden = screen !== "board";
        this.status.textContent = "";
        this.status.hidden = true;
    }
}

