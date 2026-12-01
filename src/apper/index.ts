import "./assets/styles/style.css";
import "@fontsource/nunito/500.css";
import "@fontsource/cousine";

import icon_closeButton from "./assets/icons/close-button.svg";
import icon_toolbarToggler from "./assets/icons/toolbar-toggler.svg";

import { Vector2, Viewport, type Vector2Like } from "./math";
import { beforeUnloadHandler, getTextMetrics } from "./util";


export const config = {
    defaultMessageSeconds: 10,
    scrollZoomMultiplier: 0.0005,
    minPinchDistance: 4,
};


export interface ApperWidget {
    readonly element: HTMLElement;
}

export interface ApperApplication extends ApperWidget {
    toolbar: Toolbar;
    redraw(): void;
    focusCanvas(): void;
}

export interface ApperResizeEvent {
    width: number;
    height: number;
}

export interface ApperDragEvent {
    x: number;
    y: number;
    button: number;
}

export interface ApperWheelEvent {
    dx: number;
    dy: number;
}

export interface ApperKeyEvent {
    key: string;
}

interface ModifierKeys {
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
}

interface PointerState {
    id: number;
    x: number;
    y: number;
    button: number;
}

type Gesture = {
    type: "reset", // All input ignored until no more active pointers left.
} | {
    type: "none", // No active pointers, hovering is tracked.
} | {
    type: "drag", // One active pointer currently dragging.
    id: number,
    startState: Omit<PointerState, "id">,
} | {
    type: "view", // Two active pointers panning/zooming the viewport.
    id1: number,
    id2: number,
    startView: Viewport,
    startMidpoint: Vector2,
    startDistance: number,
};

const resetGesture = () => ({
    type: "reset" as const,
});
const noneGesture = () => ({
    type: "none" as const,
});
const dragGesture = (pointer: PointerState) => ({
    type: "drag" as const,
    id: pointer.id,
    startState: {
        x: pointer.x,
        y: pointer.y,
        button: pointer.button,
    },
});
const viewGesture = (pointer1: PointerState, pointer2: PointerState, view: Viewport) => ({
    type: "view" as const,
    id1: pointer1.id,
    id2: pointer2.id,
    startView: view.copy(),
    startMidpoint: Vector2.midpoint(pointer1, pointer2),
    startDistance: Math.max(config.minPinchDistance, Vector2.distance(pointer1, pointer2)) * view.zoom,
});


export interface GraphicalEditorDescriptor {
    defaultTitle: string;
    toolbar: ToolbarDescriptor;

    onRedraw?: () => void;
    onResize?: (event: ApperResizeEvent) => void;
    onHoverMove?: () => boolean;
    onDragStart?: (event: ApperDragEvent) => boolean;
    onDragMove?: (event: ApperDragEvent) => boolean;
    onDragFinish?: (event: ApperDragEvent) => boolean;
    onDragCancel?: (event: ApperDragEvent) => boolean;
    onWheel?: (event: ApperWheelEvent) => boolean;
    onKeyDown?: (event: ApperKeyEvent) => boolean;
    onKeyUp?: (event: ApperKeyEvent) => boolean;
}

export class GraphicalEditor {
    #element: HTMLElement;
    #canvas: HTMLCanvasElement;
    #ctx: CanvasRenderingContext2D;
    #view: Viewport = new Viewport();
    #title: HTMLInputElement;
    #defaultTitle: string = "";
    #activePointers: Map<number, PointerState> = new Map();
    #currentGesture: Gesture = noneGesture();
    #hoverPos: Vector2 | null = null;
    #altKey: boolean = false;
    #ctrlKey: boolean = false;
    #shiftKey: boolean = false;
    #toolbar: Toolbar;
    #panels: Panel[] = [];
    #modals: Modal[] = [];
    #message: HTMLElement | null = null;
    #messageTimeout: number | null = null;
    #hasUnsavedChanges: boolean = false;

    redrawCallback?: () => void;
    resizeCallback?: (event: ApperResizeEvent) => void;
    hoverMoveCallback?: () => boolean;
    dragStartCallback?: (event: ApperDragEvent) => boolean;
    dragMoveCallback?: (event: ApperDragEvent) => boolean;
    dragFinishCallback?: (event: ApperDragEvent) => boolean;
    dragCancelCallback?: (event: ApperDragEvent) => boolean;
    wheelCallback?: (event: ApperWheelEvent) => boolean;
    keyDownCallback?: (event: ApperKeyEvent) => boolean;
    keyUpCallback?: (event: ApperKeyEvent) => boolean;

    constructor(element: HTMLElement, descriptor: GraphicalEditorDescriptor) {
        this.#element = element;
        this.#element.classList.add("apper");

        this.#canvas = this.#element.appendChild(document.createElement("canvas"));
        this.#canvas.tabIndex = -1; // Allows the canvas to have focus
        this.#canvas.width = 0;
        this.#canvas.height = 0;

        this.#title = this.#element.appendChild(document.createElement("input"));
        this.#title.classList.add("apper-title");
        this.#title.type = "text";
        this.#title.value = this.#defaultTitle = descriptor.defaultTitle;
        this.#title.spellcheck = false;
        this.#title.autocomplete = "off";
        this.#title.addEventListener("input", () => {
            this.#updateTitleWidth();
        }, { passive: true });
        this.#title.addEventListener("blur", () => {
            this.title ||= this.defaultTitle();
            this.#updateTitleWidth();
        }, { passive: true });
        this.#title.addEventListener("keypress", (event) => {
            if (event.key === "Enter") {
                this.focusCanvas();
            }
        }, { passive: true });
        this.#updateTitleWidth();

        let ctx = this.#canvas.getContext("2d");
        if (!ctx) {
            throw new Error("2d rendering context not supported!");
        }
        this.#ctx = ctx;

        // TODO: is window resize really the right event to listen for?
        window.addEventListener("resize", this.#handleResize.bind(this), { passive: true });
        this.#canvas.addEventListener("pointerdown", this.#handlePointerDown.bind(this), { passive: false });
        this.#canvas.addEventListener("pointermove", this.#handlePointerMove.bind(this), { passive: true });
        this.#canvas.addEventListener("pointerup", this.#handlePointerUp.bind(this), { passive: true });
        this.#canvas.addEventListener("pointercancel", this.#handlePointerCancel.bind(this), { passive: true });
        this.#canvas.addEventListener("pointerenter", this.#handlePointerEnter.bind(this), { passive: true });
        this.#canvas.addEventListener("pointerleave", this.#handlePointerLeave.bind(this), { passive: true });
        this.#canvas.addEventListener("contextmenu", this.#handleContextMenu.bind(this), { passive: false });
        this.#canvas.addEventListener("wheel", this.#handleWheel.bind(this), { passive: false });
        document.addEventListener("keydown", this.#handleKeyDown.bind(this), { capture: true, passive: false });
        document.addEventListener("keyup", this.#handleKeyUp.bind(this), { capture: true, passive: true });
        document.fonts.addEventListener("loadingdone", this.#updateTitleWidth.bind(this), { passive: true });

        this.#toolbar = new Toolbar(this, descriptor.toolbar);

        this.#view.scale = window.devicePixelRatio;
        this.#handleResize();

        this.redrawCallback = descriptor.onRedraw;
        this.resizeCallback = descriptor.onResize;
        this.hoverMoveCallback = descriptor.onHoverMove;
        this.dragStartCallback = descriptor.onDragStart;
        this.dragMoveCallback = descriptor.onDragMove;
        this.dragFinishCallback = descriptor.onDragFinish;
        this.dragCancelCallback = descriptor.onDragCancel;
        this.wheelCallback = descriptor.onWheel;
        this.keyDownCallback = descriptor.onKeyDown;
        this.keyUpCallback = descriptor.onKeyUp;
    }

    get element(): HTMLElement {
        return this.#element;
    }

    get canvas(): HTMLCanvasElement {
        return this.#canvas;
    }

    get ctx(): CanvasRenderingContext2D {
        return this.#ctx;
    }

    get width(): number {
        return this.#element.clientWidth;
    }

    get height(): number {
        return this.#element.clientHeight;
    }

    get title(): string {
        return this.#title.value;
    }

    set title(text: string) {
        this.#title.value = text;
        this.#updateTitleWidth();
    }

    defaultTitle(): string {
        return this.#defaultTitle;
    }

    setDefaultTitle(text: string): this {
        this.title ||= text;
        this.#defaultTitle = text;
        return this;
    }

    get view(): Viewport {
        return this.#view;
    }

    get scale(): number {
        return this.#view.scale;
    }

    set scale(scale: number) {
        if (scale !== this.scale) {
            this.#view.scale = scale;
            this.#handleResize();
        }
    }

    get hoverPos(): Vector2 | null {
        return this.#hoverPos && this.#hoverPos.copy();
    }

    get toolbar(): Toolbar {
        return this.#toolbar;
    }

    get tool(): Tool | null {
        return this.#toolbar.tool;
    }

    set tool(tool: Tool | null) {
        if (this.#toolbar.tool != tool) {
            this.invalidateDrag();
        }
        this.#toolbar.tool = tool;
    }

    get altKey(): boolean {
        return this.#altKey;
    }

    get ctrlKey(): boolean {
        return this.#ctrlKey;
    }

    get shiftKey(): boolean {
        return this.#shiftKey;
    }

    get hasUnsavedChanges(): boolean {
        return this.#hasUnsavedChanges;
    }

    set hasUnsavedChanges(unsaved: boolean) {
        if (unsaved) {
            window.addEventListener("beforeunload", beforeUnloadHandler);
        } else {
            window.removeEventListener("beforeunload", beforeUnloadHandler);
        }
        this.#hasUnsavedChanges = unsaved;
    }

    onRedraw(callback: () => void): this {
        this.redrawCallback = callback;
        return this;
    }

    onResize(callback: (event: ApperResizeEvent) => void): this {
        this.resizeCallback = callback;
        return this;
    }

    onHoverMove(callback: () => boolean): this {
        this.hoverMoveCallback = callback;
        return this;
    }

    onDragStart(callback: (event: ApperDragEvent) => boolean): this {
        this.dragStartCallback = callback;
        return this;
    }

    onDragMove(callback: (event: ApperDragEvent) => boolean): this {
        this.dragMoveCallback = callback;
        return this;
    }

    onDragFinish(callback: (event: ApperDragEvent) => boolean): this {
        this.dragFinishCallback = callback;
        return this;
    }

    onDragCancel(callback: (event: ApperDragEvent) => boolean): this {
        this.dragCancelCallback = callback;
        return this;
    }

    onWheel(callback: (event: ApperWheelEvent) => boolean): this {
        this.wheelCallback = callback;
        return this;
    }

    onKeyDown(callback: (event: ApperKeyEvent) => boolean): this {
        this.keyDownCallback = callback;
        return this;
    }

    onKeyUp(callback: (event: ApperKeyEvent) => boolean): this {
        this.keyUpCallback = callback;
        return this;
    }

    addPanel(descriptor: PanelDescriptor): Panel {
        let panel = new Panel(this, descriptor);
        return this.#panels[panel.id] = panel;
    }

    addModal(descriptor: ModalDescriptor): Modal {
        let modal = new Modal(this, descriptor);
        return this.#modals[modal.id] = modal;
    }

    focusCanvas(): void {
        this.#canvas.focus();
    }

    invalidateDrag(): void {
        if (this.#currentGesture.type === "drag") {
            let { startState } = this.#currentGesture;
            this.#currentGesture = resetGesture();
            this.#hoverPos = null;
            if (this.dragCancelCallback?.(startState)) {
                this.redraw();
            }
        }
    }

    #updateTitleWidth(): void {
        this.#title.style.width = `${getTextMetrics(this.title, "normal 16px 'Nunito'").width + 12}px`;
    }

    showMessage(text: string, seconds: number | undefined = undefined, error: boolean = false): void {
        this.hideMessage();
        this.#message = document.createElement("div");
        this.#message.classList.add("apper-message", "apper-shown");
        if (error) {
            this.#message.classList.add("apper-error");
        }
        this.#message.textContent = text;
        this.#element.appendChild(this.#message);
        this.#messageTimeout = window.setTimeout(() => this.hideMessage(), (seconds ?? config.defaultMessageSeconds) * 1000);
    }

    showError(text: string, seconds: number | undefined = undefined): void {
        this.showMessage(text, seconds, true);
    }

    hideMessage(): void {
        if (this.#messageTimeout == null || this.#message == null) {
            return;
        }
        window.clearTimeout(this.#messageTimeout);
        this.#messageTimeout = null;
        let message = this.#message;
        this.#message = null;
        message.classList.remove("apper-shown");
        let failsafeTimeout = window.setTimeout(() => message.remove(), config.defaultMessageSeconds * 1000);
        message.addEventListener("transitionend", () => {
            window.clearTimeout(failsafeTimeout);
            message.remove();
        }, { once: true, passive: true });
    }

    transform(worldPos: Vector2Like): Vector2 {
        return this.#view.transform(worldPos);
    }

    transformX(worldX: number): number {
        return this.#view.transformX(worldX);
    }

    transformY(worldY: number): number {
        return this.#view.transformY(worldY);
    }

    locate(screenPos: Vector2Like): Vector2 {
        return this.#view.locate(screenPos);
    }

    locateX(screenX: number): number {
        return this.#view.locateX(screenX);
    }

    locateY(screenY: number): number {
        return this.#view.locateY(screenY);
    }

    redraw(): void {
        this.#ctx.clearRect(0, 0, this.width, this.height);

        this.redrawCallback?.();
    }

    #handleResize(): void {
        this.#canvas.width = this.width * this.#view.scale;
        this.#canvas.height = this.height * this.#view.scale;
        this.#ctx.resetTransform();
        this.#ctx.scale(this.#view.scale, this.#view.scale);
        this.#view.size.set(this.width, this.height);

        let info = {
            width: this.width,
            height: this.height,
        };

        this.resizeCallback?.(info);

        this.redraw();
    }

    #updateModifiers(mods: ModifierKeys): void {
        this.#altKey = mods.altKey;
        this.#ctrlKey = mods.ctrlKey || mods.metaKey;
        this.#shiftKey = mods.shiftKey;
    }

    #updateGesture(): void {
        let activePointers = [...this.#activePointers.values()];

        if (this.#currentGesture.type === "none") {
            if (activePointers.length === 1) {
                let pointer = activePointers[0]!;
                this.#currentGesture = dragGesture(pointer);
                this.#hoverPos = new Vector2(pointer);
                if (this.dragStartCallback?.(pointer)) {
                    this.redraw();
                }
            }
            else if (activePointers.length !== 0) {
                console.log("Programmer error: more than 1 new pointer at once in none gesture!");
            }
        }
        else if (this.#currentGesture.type === "drag") {
            if (activePointers.length === 0) {
                let { startState } = this.#currentGesture;
                this.#currentGesture = noneGesture();
                if (this.dragFinishCallback?.(startState)) {
                    this.redraw();
                }
            }
            else if (activePointers.length === 1) {
                let pointer = activePointers[0]!;
                if (pointer.id !== this.#currentGesture.id) {
                    console.error("Programmer error: pointer ID mismatch detected during drag gesture!");
                }
                this.#hoverPos = new Vector2(pointer);
                if (this.dragMoveCallback?.(pointer)) {
                    this.redraw();
                }
            }
            else if (activePointers.length === 2) {
                let pointer1 = activePointers[0]!;
                let pointer2 = activePointers[1]!;
                if (pointer1.id !== this.#currentGesture.id) {
                    [pointer1, pointer2] = [pointer2, pointer1];
                }
                if (pointer1.id !== this.#currentGesture.id) {
                    console.error("Programmer error: pointer ID mismatch detected during transition from drag to view gesture!");
                }
                let { startState } = this.#currentGesture;
                this.#currentGesture = viewGesture(pointer1, pointer2, this.#view);
                this.#hoverPos = null;
                if (this.dragCancelCallback?.(startState)) {
                    this.redraw();
                }
            }
            else {
                console.log("Programmer error: more than 1 new pointer at once in drag gesture!");
            }
        }
        else if (this.#currentGesture.type === "view") {
            if (activePointers.length === 2) {
                let pointer1 = activePointers[0]!;
                let pointer2 = activePointers[1]!;
                if (pointer1.id !== this.#currentGesture.id1) {
                    [pointer1, pointer2] = [pointer2, pointer1];
                }
                if (pointer1.id !== this.#currentGesture.id1 || pointer2.id !== this.#currentGesture.id2) {
                    console.error("Programmer error: pointer ID mismatch detected during view gesture!");
                }
                // Calculate the new viewport center and zoom level
                let midpoint = Vector2.midpoint(pointer1, pointer2);
                let distance = Math.max(config.minPinchDistance, Vector2.distance(pointer1, pointer2));
                let zoomChange = distance / this.#currentGesture.startDistance;
                this.#view.center.set(this.#currentGesture.startView.center.add(this.#currentGesture.startMidpoint.sub(midpoint).div(zoomChange)));
                this.#view.zoom = this.#currentGesture.startView.zoom * zoomChange;
            }
            else {
                this.#currentGesture = resetGesture();
            }
            this.redraw();
        }
        else { // reset
            if (activePointers.length === 0) {
                this.#currentGesture = noneGesture();
            }
        }
    }

    #handlePointerDown(event: PointerEvent): void {
        event.stopPropagation();
        event.preventDefault();

        let pointerX = event.pageX - this.#element.offsetLeft;
        let pointerY = event.pageY - this.#element.offsetTop;

        this.#canvas.setPointerCapture(event.pointerId);
        this.focusCanvas();

        this.#activePointers.set(event.pointerId, {
            id: event.pointerId,
            x: pointerX,
            y: pointerY,
            button: event.button,
        });
        this.#updateGesture();
    }

    #handlePointerMove(event: PointerEvent): void {
        let pointerX = event.pageX - this.#element.offsetLeft;
        let pointerY = event.pageY - this.#element.offsetTop;

        let activePointer = this.#activePointers.get(event.pointerId);
        if (activePointer) {
            activePointer.x = pointerX;
            activePointer.y = pointerY;
            this.#updateGesture();
        }
        else if (this.#activePointers.size === 0) {
            // TODO: This assumes at most one hovering pointer. Unlikely to have
            // TODO: more than that, but it's not guaranteed.
            this.#hoverPos = new Vector2(pointerX, pointerY);
            if (this.hoverMoveCallback?.()) {
                this.redraw();
            }
        }
    }

    #handlePointerUp(event: PointerEvent): void {
        this.#activePointers.delete(event.pointerId);
        this.#updateGesture();
    }

    #handlePointerCancel(event: PointerEvent): void {
        // FIXME: This should actually cancel the current gesture and reset.
        this.#activePointers.delete(event.pointerId);
        this.#updateGesture();
    }

    #handlePointerEnter(event: PointerEvent): void {
        this.#updateModifiers(event);
    }

    #handlePointerLeave(event: PointerEvent): void {
        // It's fine to check that there are no active pointers here. The spec
        // states that pointerleave is always fired after pointerup, so any
        // changes to the current gesture are already processed.
        if (this.#activePointers.size === 0) {
            this.#hoverPos = null;
            if (this.hoverMoveCallback?.()) {
                this.redraw();
            }
        }
    }

    #handleContextMenu(event: PointerEvent): void {
        event.preventDefault();
        event.stopPropagation();
    }

    #handleWheel(event: WheelEvent): void {
        event.preventDefault();
        event.stopPropagation();

        let info = {
            altKey: this.#altKey = event.altKey ?? this.#altKey,
            ctrlKey: this.#ctrlKey = (event.ctrlKey || event.metaKey) ?? this.#ctrlKey,
            shiftKey: this.#shiftKey = event.shiftKey ?? this.#shiftKey,
            dx: event.deltaX,
            dy: event.deltaY,
        };

        if (this.wheelCallback?.(info)) {
            this.redraw();
        }
    }

    #handleKeyDown(event: KeyboardEvent): void {
        this.#updateModifiers(event);
        if (event.target !== this.#canvas) {
            this.redraw();
            return;
        }

        let info = {
            altKey: this.#altKey = event.altKey ?? this.#altKey,
            ctrlKey: this.#ctrlKey = (event.ctrlKey || event.metaKey) ?? this.#ctrlKey,
            shiftKey: this.#shiftKey = event.shiftKey ?? this.#shiftKey,
            key: event.key,
        };

        if (this.keyDownCallback?.(info)) {
            event.preventDefault();
            event.stopPropagation();
        }

        this.redraw();
    }

    #handleKeyUp(event: KeyboardEvent): void {
        this.#updateModifiers(event);
        if (event.target !== this.#canvas) {
            this.redraw();
            return;
        }

        let info = {
            altKey: this.#altKey = event.altKey ?? this.#altKey,
            ctrlKey: this.#ctrlKey = (event.ctrlKey || event.metaKey) ?? this.#ctrlKey,
            shiftKey: this.#shiftKey = event.shiftKey ?? this.#shiftKey,
            key: event.key,
        };

        if (this.keyUpCallback?.(info)) {}

        this.redraw();
    }
}


// TODO: method for testing key state
export class Shortcut {
    #key: string;
    #ctrl: boolean;
    #alt: boolean;
    #shift: boolean;

    constructor(key: string, mods: { ctrl?: boolean, alt?: boolean, shift?: boolean } | undefined = undefined) {
        this.#key = key;
        this.#ctrl = !!mods?.ctrl;
        this.#alt = !!mods?.alt;
        this.#shift = !!mods?.shift;
    }

    toString(): string {
        let name = this.#key.toUpperCase();
        if (this.#shift) {
            name = "Shift+" + name;
        }
        if (this.#alt) {
            name = "Alt+" + name;
        }
        if (this.#ctrl) {
            name = "Ctrl+" + name;
        }
        return name;
    }
}


var nextToolID: number = 0;
var toolList: Tool[] = [];

export class Tool {
    #id: number;
    #name: string;
    #displayName: string;
    #icon: string;
    #shortcut: Shortcut | null;

    get id(): number { return this.#id; }
    get name(): string { return this.#name; }
    get displayName(): string { return this.#displayName; }
    get icon(): string { return this.#icon; }
    get shortcut(): Shortcut | null { return this.#shortcut; }

    constructor(name: string, displayName: string, icon: string, shortcut: Shortcut | null = null) {
        this.#id = nextToolID++;
        this.#name = name;
        this.#displayName = displayName;
        this.#icon = icon;
        this.#shortcut = shortcut;

        toolList.push(this);
    }
}


export type ToolbarItemDescriptor = {
    tool: Tool,
    makeDefault?: boolean,
} | {
    type: "spacer",
};

export interface ToolbarDescriptor {
    show?: boolean;
    layout: ToolbarItemDescriptor[];
}

export class Toolbar {
    #app: ApperApplication;
    #element: HTMLElement;
    #buttons: HTMLElement[] = [];
    #tools: number[] = [];
    #tool: number = NaN;
    #defaultTool: number = NaN;

    get app(): ApperApplication { return this.#app; }
    get element(): HTMLElement { return this.#element; }
    get tools(): number[] { return this.#tools; }

    constructor(app: ApperApplication, descriptor: ToolbarDescriptor) {
        this.#app = app;

        this.#element = this.#app.element.appendChild(document.createElement("div"));
        this.#element.classList.add("apper-toolbar");
        if (descriptor.show ?? true) {
            this.#element.classList.add("apper-shown");
        }

        let toggler = this.#app.element.appendChild(document.createElement("button"));
        toggler.classList.add("apper-toolbar-toggler");
        toggler.ariaLabel = "Show/Hide Toolbar";
        toggler.addEventListener("click", this.toggleVisibility.bind(this));
        let togglerImg = toggler.appendChild(document.createElement("img"));
        togglerImg.src = icon_toolbarToggler;
        togglerImg.draggable = false;

        descriptor.layout.forEach(item => {
            if ("tool" in item) {
                this.addTool(item.tool, item.makeDefault);
            }
            else if (item.type === "spacer") {
                this.addSpacer();
            }
        });
    }

    get tool(): Tool | null {
        return toolList[this.#tool] || null;
    }

    set tool(tool: Tool | null) {
        this.#tool = tool ? tool.id : NaN;
        this.#update();
    }

    get defaultTool(): Tool | null {
        return toolList[this.#defaultTool] || null;
    }

    set defaultTool(tool: Tool | null) {
        this.#defaultTool = tool ? tool.id: NaN;
    }

    #update(): void {
        this.#buttons.forEach(button => button.classList.remove("apper-button-selected"));
        let selectedButton = this.#buttons[this.#tool];
        if (selectedButton) {
            selectedButton.classList.add("apper-button-selected");
        }
        this.#app.redraw();
    }

    show(): this {
        this.#element.classList.add("apper-shown");
        return this;
    }

    hide(): this {
        this.#element.classList.remove("apper-shown");
        return this;
    }

    toggleVisibility(): this {
        this.#element.classList.toggle("apper-shown");
        return this;
    }

    addTool(tool: Tool, makeDefault: boolean = false): this {
        this.#tools.push(tool.id);
        if (makeDefault) {
            this.#tool = this.#defaultTool = tool.id;
        }

        let button = this.#element.appendChild(document.createElement("button"));
        this.#buttons[tool.id] = button;
        button.classList.add("apper-toolbutton");
        button.ariaLabel = tool.displayName;
        if (this.#tool === tool.id) {
            button.classList.add("apper-button-selected");
        }
        button.addEventListener("click", () => {
            this.#tool = this.#tool === tool.id ? this.#defaultTool : tool.id;
            this.#app.focusCanvas();
            this.#update();
        }, { passive: true });

        let icon = button.appendChild(document.createElement("img"));
        icon.src = tool.icon;
        icon.draggable = false;

        let tip = button.appendChild(document.createElement("div"));
        tip.classList.add("apper-toolbutton-tip");
        tip.role = "tooltip";
        button.ariaDescribedByElements = [tip];
        tip.textContent = tool.displayName;

        if (tool.shortcut) {
            let shortcut = tip.appendChild(document.createElement("span"));
            shortcut.textContent = tool.shortcut.toString().toLowerCase();
        }

        return this;
    }

    addSpacer(): this {
        let spacer = this.#element.appendChild(document.createElement("div"));
        spacer.classList.add("apper-toolbar-spacer");
        return this;
    }
}

export interface PanelDescriptor {
    show?: boolean;
    title: string;
    layout: ApperWidget[];
}

var nextPanelID: number = 0;

export class Panel {
    #id: number;
    #app: ApperApplication;
    #frame: HTMLElement;
    #element: HTMLElement;
    #title: HTMLElement;

    get id(): number { return this.#id; }
    get app(): ApperApplication { return this.#app; }
    get element(): HTMLElement { return this.#element; }
    get title(): string { return this.#title.textContent; }
    set title(text: string) { this.#title.textContent = text; }

    constructor(app: ApperApplication, descriptor: PanelDescriptor) {
        this.#id = nextPanelID++;
        this.#app = app;

        this.#frame = this.#app.element.appendChild(document.createElement("div"));
        this.#frame.classList.add("apper-panel");
        if (descriptor.show ?? false) {
            this.#frame.style.visibility = "visible";
            this.#frame.classList.add("apper-shown");
        }
        else {
            this.#frame.style.visibility = "hidden";
        }
        this.#frame.addEventListener("transitionend", () => {
            if (!this.#frame.classList.contains("apper-shown")) {
                this.#frame.style.visibility = "hidden";
            }
        }, { passive: true });

        this.#title = this.#frame.appendChild(document.createElement("span"));
        this.#title.classList.add("apper-panel-title");
        this.#title.textContent = descriptor.title;

        this.#element = this.#frame.appendChild(document.createElement("div"));

        this.addSeparator(); // TODO: just incorporate into CSS

        descriptor.layout.forEach(widget => this.add(widget));
    }

    show(): this {
        this.#frame.style.visibility = "visible";
        this.#frame.classList.add("apper-shown");
        return this;
    }

    hide(): this {
        this.#frame.classList.remove("apper-shown");
        return this;
    }

    add(widget: ApperWidget): this {
        this.#element.appendChild(widget.element);
        return this;
    }

    addSeparator(): this {
        let separator = this.#element.appendChild(document.createElement("span"));
        separator.classList.add("apper-separator");
        return this;
    }
}

export interface ModalDescriptor {
    show?: boolean;
    title: string;
    layout: ApperWidget[];
}

var nextModalID: number = 0;

export class Modal {
    #id: number;
    #app: ApperApplication;
    #frame: HTMLElement;
    #element: HTMLElement;
    #title: HTMLElement;

    get id(): number { return this.#id; }
    get app(): ApperApplication { return this.#app; }
    get element(): HTMLElement { return this.#element; }
    get title(): string { return this.#title.textContent; }
    set title(text: string) { this.#title.textContent = text; }

    constructor(app: ApperApplication, descriptor: ModalDescriptor) {
        this.#id = nextModalID++;
        this.#app = app;

        this.#frame = this.#app.element.appendChild(document.createElement("div"));
        this.#frame.classList.add("apper-modal");
        if (descriptor.show ?? false) {
            this.#frame.style.visibility = "visible";
            this.#frame.classList.add("apper-shown");
        }
        else {
            this.#frame.style.visibility = "hidden";
        }
        this.#frame.addEventListener("transitionend", () => {
            if (!this.#frame.classList.contains("apper-shown")) {
                this.#frame.style.visibility = "hidden";
            }
        }, { passive: true });

        this.#title = this.#frame.appendChild(document.createElement("span"));
        this.#title.classList.add("apper-modal-title");
        this.#title.textContent = descriptor.title;

        let closeButton = this.#frame.appendChild(document.createElement("img"));
        closeButton.classList.add("apper-close-button");
        closeButton.src = icon_closeButton;
        closeButton.draggable = false;
        closeButton.addEventListener("click", () => {
            this.hide();
            // TODO: no
            this.#app.toolbar.tool = this.#app.toolbar.defaultTool;
        });

        this.#element = this.#frame.appendChild(document.createElement("div"));

        this.addSeparator(); // TODO: just incorporate into CSS

        descriptor.layout.forEach(widget => this.add(widget));
    }

    show(): this {
        this.#frame.style.visibility = "visible";
        this.#frame.classList.add("apper-shown");
        return this;
    }

    hide(): this {
        this.#frame.classList.remove("apper-shown");
        return this;
    }

    add(widget: ApperWidget): this {
        this.#element.appendChild(widget.element);
        return this;
    }

    addSeparator(): this {
        let separator = this.#element.appendChild(document.createElement("span"));
        separator.className = "apper-separator";
        return this;
    }
}
