import icon_checkboxCheck from "./assets/icons/checkbox-check.svg";


export class Separator {
    #element: HTMLElement;

    get element(): HTMLElement { return this.#element; }

    constructor() {
        this.#element = document.createElement("div");
        this.#element.classList.add("apper-separator");
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export class Paragraph {
    #element: HTMLElement;

    get element(): HTMLElement { return this.#element; }
    get text(): string { return this.#element.textContent; }
    set text(content: string) { this.#element.textContent = content; }

    constructor(content = "") {
        this.#element = document.createElement("p");
        this.#element.classList.add("apper-paragraph");
        this.#element.innerHTML = content;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export interface ButtonDescriptor {
    label: string;
    labelIcon?: string;
    url?: string;
    filename?: string;

    show?: boolean;

    onClick?: (event: PointerEvent) => void;
}

// TODO: Split off DownloadButton?
export class Button {
    #element: HTMLAnchorElement;

    clickCallback?: (event: PointerEvent) => void;

    get element(): HTMLElement { return this.#element; }
    get label(): string { return this.#element.textContent; }
    set label(text: string) { this.#element.textContent = text; }

    get url(): string { return this.#element.href; }
    set url(content: string) { this.#element.href = content; }
    get filename(): string { return this.#element.download; }
    set filename(content: string) { this.#element.download = content; }

    constructor(descriptor: ButtonDescriptor) {
        this.#element = document.createElement("a");
        this.#element.classList.add("apper-button");
        if (descriptor.url) {
            this.#element.href = descriptor.url;
        }
        if (descriptor.filename) {
            this.#element.download = descriptor.filename;
        }
        // FIXME: get rid of this nonsense
        this.#element.innerHTML = descriptor.labelIcon
            ? `<img src="${descriptor.labelIcon}"> ${descriptor.label}`
            : descriptor.label;
        this.#element.addEventListener("click", (event) => {
            this.clickCallback?.(event);
        }, { passive: true });

        this.clickCallback = descriptor.onClick;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
    }

    onClick(callback: (event: PointerEvent) => void): this {
        this.clickCallback = callback;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export interface CheckboxDescriptor {
    name: string;
    label: string;
    checked: boolean;

    show?: boolean;
    enable?: boolean;

    onChange?: (value: boolean, event: Event) => void;
}

export class Checkbox {
    #element: HTMLElement;
    #label: HTMLElement;
    #input: HTMLInputElement;

    changeCallback?: (value: boolean, event: Event) => void;

    get element(): HTMLElement { return this.#element; }
    get name(): string { return this.#input.name; }
    get label(): string { return this.#label.textContent; }
    set label(text: string) { this.#label.textContent = text; }
    get checked(): boolean { return this.#input.checked; }
    set checked(value: boolean) { this.#input.checked = value; }

    constructor(descriptor: CheckboxDescriptor) {
        this.#element = document.createElement("label");
        this.#element.classList.add("apper-checkbox");
        this.#element.addEventListener("change", (event) => {
            this.changeCallback?.(this.checked, event);
        }, { passive: true });

        this.#input = this.#element.appendChild(document.createElement("input"));
        this.#input.type = "checkbox";
        this.#input.name = descriptor.name;
        this.#input.checked = descriptor.checked;

        this.#label = this.#element.appendChild(document.createElement("span"));
        this.#label.textContent = descriptor.label;

        let box = this.#element.appendChild(document.createElement("div"));
        let check = box.appendChild(document.createElement("img"));
        check.src = icon_checkboxCheck;

        this.changeCallback = descriptor.onChange;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
        this.#input.disabled = !(descriptor.enable ?? true);
    }

    onChange(callback: (value: boolean, event: Event) => void): this {
        this.changeCallback = callback;
        return this;
    }

    setChecked(value: boolean): this {
        this.checked = value;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }

    enable(): this {
        this.#input.disabled = false;
        return this;
    }

    disable(): this {
        this.#input.disabled = true;
        return this;
    }
}


export interface HSpreadDescriptor {
    name: string;
    label: string;
    labelIcon?: string;
    optionIcons: string[];
    value?: number;

    show?: boolean;

    onChange?: (value: number, event: Event) => void;
}

// TODO: This implementation is really goofy
export class HSpread {
    #element: HTMLElement;
    #name: string;
    #label: HTMLElement;
    #value: number | undefined;

    changeCallback?: (value: number, event: Event) => void;

    get element(): HTMLElement { return this.#element; }
    get name(): string { return this.#name; }
    get label(): string { return this.#label.textContent; }
    set label(text: string) { this.#label.textContent = text; }
    get value(): number | undefined { return this.#value; }

    set value(value: number | undefined) {
        document.querySelectorAll(`.apper-hspread input[name="${this.#name}"]`).forEach(input => {
            let radio = input as HTMLInputElement;
            radio.checked = parseInt(radio.value) === value;
        });
        this.#value = value;
    }

    constructor(descriptor: HSpreadDescriptor) {
        this.#name = descriptor.name;
        this.#value = descriptor.value;

        this.#element = document.createElement("div");
        this.#element.classList.add("apper-hspread");

        this.#label = this.#element.appendChild(document.createElement("span"));
        this.#label.textContent = descriptor.label;

        if (descriptor.labelIcon) {
            let icon = this.#element.appendChild(document.createElement("img"));
            icon.src = descriptor.labelIcon;
        }

        let spread = this.#element.appendChild(document.createElement("div"));

        descriptor.optionIcons.forEach((iconSrc, value) => {
            let container = spread.appendChild(document.createElement("label"));

            let input = container.appendChild(document.createElement("input"));
            input.type = "radio";
            input.name = this.#name;
            input.value = value.toString();
            input.checked = value === this.#value;
            input.addEventListener("change", (event) => {
                this.#value = value;
                this.changeCallback?.(value, event);
            }, { passive: true });

            let button = container.appendChild(document.createElement("span"));

            let icon = button.appendChild(document.createElement("img"));
            icon.src = iconSrc;
        });

        this.changeCallback = descriptor.onChange;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
    }

    onChange(callback: (value: number, event: Event) => void): this {
        this.changeCallback = callback;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export interface TextEditorDescriptor {
    name: string;
    placeholder?: string;
    text?: string;

    show?: boolean;

    onChange?: (text: string, event: Event) => void;
}

export class TextEditor {
    #element: HTMLTextAreaElement;

    changeCallback?: (text: string, event: Event) => void;

    get element(): HTMLElement { return this.#element; }
    get name(): string { return this.#element.name; }
    get placeholder(): string { return this.#element.placeholder; }
    set placeholder(text: string) { this.#element.placeholder = text; }
    get text(): string { return this.#element.value; }
    set text(value: string) { this.#element.value = value; this.#update(); }
    get valid(): boolean { return !this.#element.classList.contains("apper-invalid"); }
    set valid(value: boolean) { this.#element.classList.toggle("apper-invalid", !value); }
    get editing(): boolean { return document.activeElement === this.#element; }

    constructor(descriptor: TextEditorDescriptor) {
        this.#element = document.createElement("textarea");
        this.#element.classList.add("apper-text-editor");
        this.#element.name = descriptor.name;
        this.#element.placeholder = descriptor.placeholder ?? "";
        this.#element.value = descriptor.text ?? "";
        this.#element.spellcheck = false;
        this.#element.autocomplete = "off";
        this.#element.addEventListener("input", (event) => {
            this.changeCallback?.(this.text, event);
            this.#update();
        }, { passive: true });

        this.changeCallback = descriptor.onChange;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }

        this.#update();
    }

    #update(): void {
        // Solution from DreamTeK on StackOverflow:
        // https://stackoverflow.com/questions/454202/creating-a-textarea-with-auto-resize
        this.#element.style.height = "auto";
        this.#element.style.height = this.#element.scrollHeight + "px";
    }

    onChange(callback: (text: string, event: Event) => void): this {
        this.changeCallback = callback;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}

export interface ButtonListDescriptor {
    label: string;
    buttons: {
        label: string,
        value: string,
    }[];

    show?: boolean;

    onClick?: (value: string, event: PointerEvent) => void;
}

export class ButtonList {
    #element: HTMLElement;
    #label: HTMLElement;
    #buttons: HTMLButtonElement[];

    clickCallback?: (value: string, event: PointerEvent) => void;

    get element(): HTMLElement { return this.#element; }
    get label(): string { return this.#label.textContent; }
    set label(text: string) { this.#label.textContent = text; }

    constructor(descriptor: ButtonListDescriptor) {
        this.#element = document.createElement("div");
        this.#element.classList.add("apper-button-list");

        this.#label = this.#element.appendChild(document.createElement("span"));
        this.#label.textContent = descriptor.label;

        let list = this.#element.appendChild(document.createElement("div"));
        this.#buttons = descriptor.buttons.map(({ label, value }) => {
            let button = list.appendChild(document.createElement("button"));
            button.textContent = label;
            button.value = value;
            button.addEventListener("click", (event) => {
                this.clickCallback?.(value, event);
            }, { passive: true });
            return button;
        });

        this.clickCallback = descriptor.onClick;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
    }

    onClick(callback: (value: string, event: PointerEvent) => void): this {
        this.clickCallback = callback;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export interface NumberInputDescriptor {
    name: string;
    label: string;
    labelIcon?: string;
    value: number;
    min?: number;
    max?: number;

    show?: boolean;

    onChange?: (value: number, event: Event) => void;
}

export class NumberInput {
    #element: HTMLElement;
    #label: HTMLElement;
    #input: HTMLInputElement;
    #min: number = -Infinity;
    #max: number = Infinity;

    changeCallback?: (value: number, event: Event) => void;

    get element(): HTMLElement { return this.#element; }
    get name(): string { return this.#input.name; }
    get label(): string { return this.#label.textContent; }
    set label(text: string) { this.#label.textContent = text; }
    get value(): number { return parseFloat(this.#input.value); }
    set value(value: number) { this.#input.value = value.toString(); }

    constructor(descriptor: NumberInputDescriptor) {
        this.#element = document.createElement("label");
        this.#element.classList.add("apper-number-input");
        this.#element.addEventListener("change", (event) => {
            this.value = Math.min(this.#max, Math.max(this.#min, this.value));
            this.changeCallback?.(this.value, event);
        }, { passive: true });

        if (descriptor.labelIcon) {
            let icon = this.#element.appendChild(document.createElement("img"));
            icon.src = descriptor.labelIcon;
        }

        this.#label = this.#element.appendChild(document.createElement("span"));
        this.#label.textContent = descriptor.label;

        this.#input = this.#element.appendChild(document.createElement("input"));
        this.#input.type = "number";
        this.#input.name = descriptor.name;
        this.#input.value = descriptor.value.toString();

        this.setMin(descriptor.min ?? this.#min);
        this.setMax(descriptor.max ?? this.#max);

        this.changeCallback = descriptor.onChange;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
    }

    setMin(value: number): this {
        this.#min = value;
        this.#input.min = isFinite(value) ? value.toString() : "";
        return this;
    }

    setMax(value: number): this {
        this.#max = value;
        this.#input.max = isFinite(value) ? value.toString() : "";
        return this;
    }

    onChange(callback: (value: number, event: Event) => void): this {
        this.changeCallback = callback;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export interface FileInputDescriptor {
    label: string;
    labelIcon?: string;

    show?: boolean;

    onChange?: (value: FileList | null, event: Event) => void;
}

export class FileInput {
    #element: HTMLElement;
    #label: HTMLElement;
    #input: HTMLInputElement;
    #files: FileList | null = null;

    changeCallback?: (value: FileList | null, event: Event) => void;

    get element(): HTMLElement { return this.#element; }
    get label(): string { return this.#label.textContent; }
    set label(text: string) { this.#label.textContent = text; }
    get files(): FileList | null { return this.#files; }

    constructor(descriptor: FileInputDescriptor) {
        this.#element = document.createElement("label");
        this.#element.classList.add("apper-file-input");
        this.#element.addEventListener("change", (event) => {
            this.#files = this.#input.files;
            this.changeCallback?.(this.#files, event);
            this.#input.files = null;
        }, { passive: true });

        this.#label = this.#element.appendChild(document.createElement("span"));
        // FIXME: get rid of this nonsense
        this.#label.innerHTML = descriptor.labelIcon
            ? `<img src="${descriptor.labelIcon}"> ${descriptor.label}`
            : descriptor.label;

        this.#input = this.#element.appendChild(document.createElement("input"));
        this.#input.type = "file";

        this.changeCallback = descriptor.onChange;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
    }

    onChange(callback: (value: FileList | null, event: Event) => void): this {
        this.changeCallback = callback;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}


export interface CanvasImageDescriptor {
    label: string;
    width?: number;
    height?: number;

    show?: boolean;
}

export class CanvasImage {
    #element: HTMLElement;
    #label: HTMLElement;
    #canvas: HTMLCanvasElement;
    #ctx: CanvasRenderingContext2D;

    get element(): HTMLElement { return this.#element; }
    get label(): string { return this.#label.textContent; }
    set label(text: string) { this.#label.textContent = text; }
    get canvas(): HTMLCanvasElement { return this.#canvas; }
    get ctx(): CanvasRenderingContext2D { return this.#ctx; }

    constructor(descriptor: CanvasImageDescriptor) {
        this.#element = document.createElement("div");
        this.#element.classList.add("apper-canvas-image");

        this.#label = this.#element.appendChild(document.createElement("span"));
        this.#label.textContent = descriptor.label;

        this.#canvas = this.#element.appendChild(document.createElement("canvas"));
        if (typeof descriptor.width === "number") {
            this.#canvas.width = descriptor.width;
        }
        if (typeof descriptor.height === "number") {
            this.#canvas.height = descriptor.height;
        }

        let ctx = this.#canvas.getContext("2d");
        if (!ctx) {
            throw new Error("2d rendering context not supported.");
        }
        this.#ctx = ctx;

        if (descriptor.show ?? true) {
            this.show();
        } else {
            this.hide();
        }
    }

    resize(width: number, height: number): this {
        this.#canvas.width = width;
        this.#canvas.height = height;
        return this;
    }

    show(): this {
        this.#element.style.display = "";
        return this;
    }

    hide(): this {
        this.#element.style.display = "none";
        return this;
    }
}
