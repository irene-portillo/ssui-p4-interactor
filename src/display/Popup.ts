import { CloseButton } from "./Buttons.js";

//===================================================================
// Shared popup obj with heading and close btn
// Other dialogs add their own contents to it
//===================================================================
export class Popup {
    public element = document.createElement("dialog");

    constructor(title: string, className = "", onCancel?: () => void) {
        // shared setup for all popups title and close btn
        const dialog = this.element;
        dialog.className = className;
        const heading = document.createElement("h3");
        heading.textContent = title;
        // give it a close btn
        dialog.append(heading, CloseButton.create(() => {
            if (onCancel) {
                onCancel();
            }
            dialog.close();
        }));
        // run cancel action if given
        if (onCancel) dialog.addEventListener("cancel", onCancel);
        // remove popup obj from html when closed
        dialog.addEventListener("close", () => dialog.remove(), { once: true });
        document.body.append(dialog);
    }
}
