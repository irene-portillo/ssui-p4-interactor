import { Colors } from "../display/Colors.js";
import { EntryTable } from "../display/EntryTable.js";
import { Popup } from "../display/Popup.js";
import { Button } from "../display/Buttons.js";
import { Receipt } from "../splitLogic/ReceiptSplitter.js";
import { ExtractItems, ReceiptDraft } from "./ExtractItems.js";
import { CropSelection } from "./CropSelection.js";
import { LassoSelection } from "./LassoSelection.js";
import { SelectionTool } from "./SelectionTool.js";

function canceled(): Error {
    const error = new Error("Import canceled.");
    error.name = "AbortError";
    return error;
}

//===================================================================
// Handles upload, selection of img region and review of items
//===================================================================
export class ReceiptImport {
    public constructor(private report: (message: string) => void) {}

    // Crop uploaded img, extract items and let user check results
    public async read(file: File): Promise<Receipt> {
        // check uploaded file 
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
            throw new Error("Choose a PNG, JPEG, or WEBP img");
        }
        // wait for user to choose part of img
        const crop = await this.selectRegion(file);
        // allow canceling extraction from progress popup
        const controller = new AbortController();
        const progress = this.dialog("Extracting receipt items", () => {
            controller.abort();
        });
        const message = document.createElement("p");
        message.textContent = "Reading..";
        progress.append(message);
        progress.showModal();
        this.report("Extracting items from selected region..");
        // stop waiting if extraction takes too long
        const timeout = setTimeout(() => controller.abort(), 60000);
        // once draft comes back close progress and open review
        const reader = new ExtractItems(async (draft) => {
            clearTimeout(timeout);
            progress.close();
            return this.review(draft);
        });
        try {
            return await reader.parseReceipt(crop, controller.signal);
        } finally {
            // clean up even if extraction fails or is canceled
            clearTimeout(timeout);
            if (progress.open) {
                progress.close();
            }
        }
    }

    // Open crop popup, returns blob of only the selected part
    private async selectRegion(file: File): Promise<Blob> {
        // decode uploaded file into img we can draw on canvas
        const image = await createImageBitmap(file);

        return new Promise<Blob>((resolve, reject) => {
            const dialog = this.dialog("Select receipt region");
            dialog.className = "crop-dialog";
            const instructions = document.createElement("p");
            instructions.className = "crop-instructions";
            instructions.textContent = "Drag to select, move inside or resize from a corner.";
            // Scale img down for display but keep original for extraction
            const canvas = document.createElement("canvas");
            // fit img inside popup without stretching it
            const scale = Math.min(1, 760 / image.width, 600 / image.height);
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));
            // keep dialog width the same for both crop tools
            dialog.style.width = Math.max(640, canvas.width + 50) + "px";
            canvas.style.maxWidth = "100%";
            canvas.style.display = "block";
            canvas.style.touchAction = "none";
            canvas.style.cursor = "crosshair";
            // default tool is rectangle
            let selection: SelectionTool = new CropSelection(canvas.width, canvas.height);
            const mode = document.createElement("select");

            for (const [value, label] of [
                ["rectangle", "Rectangle"],
                ["lasso", "Freehand lasso"]
            ]) {
                const option = document.createElement("option");
                option.value = value;
                option.textContent = label;
                mode.append(option);
            }
            // Switch between tools, both use same SelectionTool methods
            mode.addEventListener("change", () => {
                cancelGesture();
                if (mode.value === "rectangle") {
                    selection = new CropSelection(canvas.width, canvas.height);
                    instructions.textContent = "Drag to select, move inside or resize from a corner.";
                } else {
                    selection = new LassoSelection(canvas.width, canvas.height);
                    instructions.textContent = "Hold and draw around items then release to close.";
                }
                draw();
            });
            // keep track of active ptr and whether popup is done
            let pointer: number | undefined;
            let finished = false;
            const note = document.createElement("p");
            note.textContent = "Only the confirmed region is sent for extraction.";

            let exporting = false;
            // Convert selected area from displayed img coords to original img
            const exportSelection = () => {
                // only export a completed selection once
                if (finished || exporting || !selection.box 
                    || selection.state !== "idle") {return;}
                exporting = true;
                mode.disabled = true;
                extract.element.disabled = true;
                // scale selected box back to original img coords
                const box = selection.box;
                const sx = (box.x * image.width) / canvas.width;
                const sy = (box.y * image.height) / canvas.height;
                const sw = (box.width * image.width) / canvas.width;
                const sh = (box.height * image.height) / canvas.height;
                // make separate canvas for selected area
                const output = document.createElement("canvas");
                // limit exported img size 
                const shrink = Math.min(1, 2400 / Math.max(sw, sh));
                output.width = Math.max(1, Math.round(sw * shrink));
                output.height = Math.max(1, Math.round(sh * shrink));

                // Draw inside shape, lasso clips out everything outside it
                // fill white so outside lasso stays white in jpeg
                const outputCtx = output.getContext("2d")!;
                outputCtx.fillStyle = Colors.white;
                outputCtx.fillRect(0, 0, output.width, output.height);
                outputCtx.save();
                // use curr tool to clip shape in output coords
                selection.path(outputCtx, box, output.width, output.height);
                outputCtx.clip();
                // copy selected source area into output canvas
                outputCtx.drawImage(image, sx, sy, sw, sh, 0, 0,
                    output.width, output.height);
                outputCtx.restore();
                // Convert cropped canvas to file data sent to backend
                output.toBlob((blob) => {
                    // ignore result if user already closed popup
                    if (finished) return;
                    // check if crop was created
                    if (!blob) {
                        note.textContent = "Could not crop image. Try again.";
                        exporting = false;
                        mode.disabled = false;
                        draw();
                        return;
                    }  
                    // return cropped img and close popup
                    finished = true;
                    resolve(blob);
                    dialog.close();
                }, "image/jpeg", 0.92);
            };

            const extract = new Button("Use selected", exportSelection);
            extract.element.className = "primary-action";
            extract.element.disabled = true;
            // Redraw img then overlay of current crop tool
            const draw = () => {
                const ctx = canvas.getContext("2d")!;
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
                // only enable use selected after selection is complete
                const b = selection.box;
                extract.element.disabled = exporting || !b || selection.state !== "idle";
                selection.drawOverlay(ctx, image);
            };
            // Convert mouse coords to canvas coords since img may be scaled
            const position = (event: PointerEvent) => {
                const bounds = canvas.getBoundingClientRect();
                return {
                    x: ((event.clientX - bounds.left) * canvas.width) / bounds.width,
                    y: ((event.clientY - bounds.top) * canvas.height) / bounds.height
                };
            };
            // Reset unfinished selection and release pointer capture
            const cancelGesture = () => {
                selection.cancel();
                const captured = pointer;
                pointer = undefined;
                if (captured !== undefined && canvas.hasPointerCapture(captured)) {
                    canvas.releasePointerCapture(captured);
                }
                draw();
            };
            // Pass mouse events to whichever crop tool is active
            canvas.addEventListener("pointerdown", (event) => {
                if (exporting || event.button !== 0 || pointer !== undefined) {
                    return;
                }
                const p = position(event);
                // keep receiving events even if ptr leaves canvas
                pointer = event.pointerId;
                selection.begin(p.x, p.y);
                canvas.setPointerCapture(pointer);
                event.preventDefault();
                draw();
            });
            // update curr tool as ptr moves
            canvas.addEventListener("pointermove", (event) => {
                if (event.pointerId === pointer) {
                    const p = position(event);
                    selection.move(p.x, p.y);
                    draw();
                }
            });
            // Finish the selection when user releases ptr
            canvas.addEventListener("pointerup", (event) => {
                if (event.pointerId === pointer) {
                    const p = position(event);
                    selection.move(p.x, p.y);
                    selection.end();
                    const captured = pointer;
                    pointer = undefined;
                    if (captured !== undefined && canvas.hasPointerCapture(captured)) {
                        canvas.releasePointerCapture(captured);
                    }
                    draw();
                }
            });
            // restore prev selection if ptr is lost
            canvas.addEventListener("pointercancel", cancelGesture);
            canvas.addEventListener("lostpointercapture", () => {
                if (pointer !== undefined) {
                    cancelGesture();
                }
            });
            // esc cancels curr drag first instead of closing popup
            dialog.addEventListener("cancel", (event) => {
                if (selection.state !== "idle") {
                    event.preventDefault();
                    cancelGesture();
                }
            });
            dialog.addEventListener("close", () => {
                // free decoded img when popup closes
                image.close();
                if (!finished) {
                    finished = true;
                    reject(canceled());
                }
            }, { once: true });

            // Whole img option uses rectangle around entire image
            const full = new Button("Use whole image", () => {
                if (exporting) return;
                cancelGesture();
                const rectangle = new CropSelection(canvas.width, canvas.height);
                selection = rectangle;
                mode.value = "rectangle";
                rectangle.full();
                draw();
                exportSelection();
            });

            // clear curr selection but stay in popup
            const reset = new Button("Clear", () => {
                if (exporting) return;
                cancelGesture();
                selection.clear();
                draw();
            });

            // group tool controls and action btns
            const actions = document.createElement("div");
            actions.className = "crop-actions";
            const selectionActions = document.createElement("div");
            selectionActions.className = "selection-actions";
            selectionActions.append(mode, reset.element);
            const useActions = document.createElement("div");
            useActions.className = "selection-actions crop-use-actions";
            useActions.append(full.element, extract.element);
            actions.append(selectionActions, useActions);
            dialog.append(instructions, canvas, note, actions);
            dialog.showModal();
            draw();
        });
    }


    // Same review table but starts with empty item row
    public enterManually(): Promise<Receipt> {
        return this.review({
            id: "manual-" + Date.now(),
            items: [{ id: "manual-first", name: "", cost: null }],
            notes: []
        }, "Enter receipt items");
    }

    private review(draft: ReceiptDraft, title = "Review extracted items"): Promise<Receipt> {
        // wait until user loads items or closes popup
        return new Promise<Receipt>((resolve, reject) => {
            const dialog = this.dialog(title);
            const note = document.createElement("p");
            note.textContent = "Check every item name and price (must be non-negative)";
            const warnings = document.createElement("p");
            // Only show AI warning when theres actually a note
            const notes: string[] = [];
            for (const note of draft.notes) {
                if (note.trim()) notes.push(note);
            }
            warnings.textContent = "";
            if (notes.length) warnings.textContent = "AI parsing warning: " + notes.join(" ");
            warnings.hidden = notes.length === 0;
            warnings.className = "ai-warning";

            // Reuse base table for reviewing items or typing them manually
            const itemTable = new EntryTable(["Item", "Price", "Action"]);
            const itemList = itemTable.element;
            // keep row info so we can read edited values later
            const rows: {
                row: HTMLTableRowElement;
                id: string;
                name: HTMLInputElement;
                price: HTMLInputElement;
            }[] = [];
            let manual = 0;

            // Add name, price and remove btn for each item
            const addRow = (id: string, name: string, cents: number | null, focus = false) => {
                const nameInput = document.createElement("input");
                nameInput.value = name;
                nameInput.maxLength = 120;

                // show dollars not cents, leave unknown prices blank
                const price = document.createElement("input");
                price.value = cents === null ? "" : (cents / 100).toFixed(2);
                price.inputMode = "decimal";

                price.placeholder = "";
                // remove item from both table and row list
                const remove = new Button("Remove", () => {
                    for (let i = 0; i < rows.length; i++) {
                        if (rows[i].row === row) {
                            rows.splice(i, 1);
                            break;
                        }
                    }
                    row.remove();
                });
                // store refs to inputs for when user loads items
                const row = itemTable.addRow([nameInput, price, remove.element]);
                rows.push({ row, id, name: nameInput, price });
                if (focus) {
                    nameInput.focus();
                    row.scrollIntoView({ block: "nearest" });
                }
            };
            // fill table w items from Gemini or manual starter row
            for (const item of draft.items) {
                addRow(item.id, item.name, item.cost);
            }
            let accepted = false;
            const error = document.createElement("p");

            const load = new Button("Load items", () => {
                try {
                    // need at least one item to start splitting
                    if (!rows.length) {
                        throw new Error("Add at least one item, or cancel and select another region.");
                    }
                    // Check all rows and convert typed dollars to integer cents
                    let sum = 0;
                    const items: Receipt["items"] = [];
                    for (const entry of rows) {
                        const value = entry.price.value.trim();
                        if (!entry.name.value.trim() || !/^\d+(?:[.,]\d{1,2})?$/.test(value)) {
                            throw new Error("Each row needs a name and a nonnegative price " +
                                "with up to two decimal places.");
                        }
                        // convert typed price to cents without float rounding
                        const parts = value.replace(",", ".").split(".");
                        const cents = Number(parts[0]) * 100 +
                            Number(((parts[1] || "") + "00").slice(0, 2));
                        // check total can still be represented as integer cents
                        sum += cents;
                        if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(sum)) {
                            throw new Error("Price is too large.");
                        }
                        // build final item using edited fields
                        items.push({
                            id: entry.id,
                            name: entry.name.value.trim(),
                            cost: cents
                        });
                    }
                    // Ignore free items when making final receipt
                    const pricedItems: Receipt["items"] = [];
                    for (const item of items) {
                        if (item.cost > 0) pricedItems.push(item);
                    }
                    if (!pricedItems.length) {
                        throw new Error("Add at least one item with a price greater than $0.00.");
                    }
                    // Return receipt only after user accepts it
                    accepted = true;

                    resolve({ id: draft.id, items: pricedItems });
                    dialog.close();
                } catch (problem) {
                    error.textContent = problem instanceof Error ? problem.message : String(problem);
                }
            });
            // reject import if popup was closed without accepting
            dialog.addEventListener("close", () => {
                if (!accepted) reject(canceled());
            }, { once: true });

            // btns for loading items and adding more rows
            const actions = document.createElement("div");
            actions.className = "dialog-actions";
            load.element.className = "primary-action";

            const add = new Button("Add row", () => addRow("manual-" + ++manual, "", null, true));
            actions.append(load.element, add.element);

            dialog.append(note, warnings, itemList, error, actions);
            dialog.showModal();
        });
    }

    // reuse shared popup obj
    private dialog(title: string, onClose?: () => void): HTMLDialogElement {
        return new Popup(title, "", onClose).element;
    }

}
