//===================================================================
// Starts up app from index.html and connects board, screen and interactors
// Sets up btns, keyboard shortcuts, scrolling and resizing of board
//===================================================================

// Base class and subclasses we use
import {TopObject} from "./toolkit/TopObject.js";
// Other from my impls
import { ReceiptSplitter } from "./splitLogic/ReceiptSplitter.js";
import { ReceiptBoard } from "./display/ReceiptBoard.js";
import { DragController } from "./interactions/DragController.js";
import { EditPeople } from "./interactions/EditPeople.js";
import { EditItem } from "./interactions/EditItem.js";
import { CanvasHelp } from "./interactions/CanvasHelp.js";
import { ScreenController } from "./ScreenController.js";

// Top of our test object tree
const root = new TopObject("p2-main-canvas");

//-------------------------------------------------------------------
// Main basically -- invoked from index.html
//-------------------------------------------------------------------
export async function runTests(): Promise<void> {
    const status = document.getElementById("status")!;
    const people: { id: string; name: string }[] = [];

    try {
        // Start with empty bill and make board to display it
        const splitter = new ReceiptSplitter(
            { id: "empty-receipt", items: [] }, people);
        const board = new ReceiptBoard(root, splitter);
        // Set up interactor for dragging and selecting on canvas
        const dragging = new DragController(
            root.owningCanvas, board,
            (message) => { console.debug(message); }
        );

        // Interactors for editing people and item properties
        const editPeople = new EditPeople(
            root.owningCanvas,board, () => dragging.cancel(),
            (message) => { console.debug(message); });
        new EditItem(root.owningCanvas, board, () => dragging.cancel());

        // Find undo and redo btns and make sure to limit use to when its 
        // possible, aka when it has some history to undo or redo 
        const undoButton = document.getElementById("undo") as HTMLButtonElement;
        const redoButton = document.getElementById("redo") as HTMLButtonElement;
        board.history.onChange = () => {
            undoButton.disabled = !board.history.canUndo;
            redoButton.disabled = !board.history.canRedo;
        };
        const undo = () => {
            dragging.cancel();
            const description = board.undo();

            console.debug(
                description ? "Undid: " + description : "Nothing to undo."
            );
        };
        const redo = () => {
            dragging.cancel();
            const description = board.redo();

            console.debug(
                description ? "Redid: " + description : "Nothing to redo."
            );
        };
        undoButton.addEventListener("click", undo);
        redoButton.addEventListener("click", redo);
        // Listen for keyboard shortcuts too but not when typing into a box
        window.addEventListener("keydown", (event) => {
            if (document.querySelector("dialog[open]")) {
                return;
            }
            const target = event.target;
            const isTyping = target instanceof HTMLElement &&
                (target.closest("input, textarea, select") ||
                    target.isContentEditable);
            if (isTyping) return;

            
            const isShortcut = event.ctrlKey ;
            if (!isShortcut || event.altKey) {
                return;
            }

            // key shortcut operation to redo and undo 
            const key = event.key.toLowerCase();
            if (key === "z") {
                event.preventDefault();
                if (event.shiftKey) {
                    redo();
                } else {
                    undo();
                }
            } else if (key === "y") {
                event.preventDefault();
                redo();
            }
        });

        // Show layout objs and gap slider only when checked
        document
            .getElementById("show-layout")!
            .addEventListener("change", (event) => {
                dragging.cancel();
                const visible = (event.target as HTMLInputElement).checked;
                document.getElementById("gap-control")!.hidden = !visible;
                board.setLayoutVisible(visible);
            });
        // slider changes fixed space between items
        document
            .getElementById("fixed-gap")!
            .addEventListener("input", (event) => {
                dragging.cancel();
                const value = Number((event.target as HTMLInputElement).value);
                document.getElementById("gap-value")!.textContent =
                    value + "px";
                board.setGap(value);
            });

        // Connect screens and start on upload page
        new ScreenController(board, () => dragging.cancel());
        const viewport = document.getElementById("main-div")!;
        // Update pinned receipt and drag pt when scrolling
        viewport.addEventListener("scroll", () => {
            board.setHover();
            board.syncScroll();
            dragging.updateDragPosition();
        });
        new CanvasHelp(board, viewport, () => dragging.cancel(),
            id => editPeople.remove(id));
        // ResizeObserver checks for changes in size of board box
        const resize = () => {
            // The viewport has one pixel of padding on each side
            board.resize(viewport.clientWidth - 2, viewport.clientHeight - 2);
            dragging.updateDragPosition();
        };
        new ResizeObserver(resize).observe(viewport);
        resize();

        status.textContent = "";
        status.hidden = true;
    } catch (error) {
        status.hidden = false;
        status.textContent = "Could not load receipt. " + String(error);
        console.error(error);
    }
}


