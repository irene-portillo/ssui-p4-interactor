export type Command = {
    description: string;
    execute(): void;
    undo(): void;
}

//===================================================================
// Stores actions that can be undone and redone
//===================================================================
export class CommandHistory {
    private undoStack: Command[] = [];
    private redoStack: Command[] = [];
    public onChange: () => void = () => {};

    public get canUndo(): boolean {
        return this.undoStack.length > 0;
    }
    public get canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    // Run action and add it to history, throw away old redo actions
    public execute(command: Command): void {
        command.execute();
        this.undoStack.push(command);
        this.redoStack = [];
        this.onChange();
    }

    // Move last command to redo stack after reversing it
    public undo(): string | undefined {
        const command = this.undoStack[this.undoStack.length - 1];
        if (!command) {
            return undefined;
        }
        command.undo();
        this.undoStack.pop();
        this.redoStack.push(command);
        this.onChange();
        return command.description;
    }

    // Run last undone command again and move it back
    public redo(): string | undefined {
        const command = this.redoStack[this.redoStack.length - 1];
        if (!command) {
            return undefined;
        }
        command.execute();
        this.redoStack.pop();
        this.undoStack.push(command);
        this.onChange();
        return command.description;
    }

    public clear(): void {
        this.undoStack = [];
        this.redoStack = [];
        this.onChange();
    }
}
