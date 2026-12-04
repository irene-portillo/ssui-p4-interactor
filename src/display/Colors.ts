//===================================================================
// Colors and font used by both canvas objs and HTML
//===================================================================
export const Colors = {
    // general ui colors
    text: "#333333",
    white: "#ffffff",
    paper: "#fafaf8",
    board: "#f5f5f2",
    outline: "#888888",
    lightOutline: "#aaaaaa",

    // changes in item state
    unassigned: "#f0f0f0",
    assigned: "#ddedda",
    selected: "#555555",
    hover: "#ba9147",
    warning: "#95521d",

    // transparent overlays
    backdrop: "rgba(0, 0, 0, 0.4)",
    selectionFill: "rgba(0, 0, 0, 0.1)"
};

export const AppFont = '"Patrick Hand", sans-serif';

export function canvasFont(size: number): string {
    return size + "px " + AppFont;
}

// give css access to the same colors and font as canvas
export function applyTheme(): void {
    for (const key of Object.keys(Colors) as (keyof typeof Colors)[]) {
        document.documentElement.style.setProperty("--color-" + key, Colors[key]);
    }
    document.documentElement.style.setProperty("--app-font", AppFont);
}
