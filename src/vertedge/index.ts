import "./assets/styles/style.css";

import exampleGraphs from "./assets/data/examples.json";

import icon_capture from "./assets/icons/capture.svg";
import icon_color from "./assets/icons/color.svg";
import icon_data from "./assets/icons/data.svg";
import icon_download from "./assets/icons/download.svg";
import icon_draw from "./assets/icons/draw.svg";
import icon_erase from "./assets/icons/erase.svg";
import icon_grid from "./assets/icons/grid.svg";
import icon_height from "./assets/icons/height.svg";
import icon_help from "./assets/icons/help.svg";
import icon_lineWidth from "./assets/icons/line-width.svg";
import icon_load from "./assets/icons/load.svg";
import icon_move from "./assets/icons/move.svg";
import icon_radius from "./assets/icons/radius.svg";
import icon_save from "./assets/icons/save.svg";
import icon_select from "./assets/icons/select.svg";
import icon_settings from "./assets/icons/settings.svg";
import icon_shape from "./assets/icons/shape.svg";
import icon_shapeCircle from "./assets/icons/shape-circle.svg";
import icon_shapeSquare from "./assets/icons/shape-square.svg";
import icon_shapeDiamond from "./assets/icons/shape-diamond.svg";
import icon_shapeStar from "./assets/icons/shape-star.svg";
import icon_stroke from "./assets/icons/stroke.svg";
import icon_style from "./assets/icons/style.svg";
import icon_upload from "./assets/icons/upload.svg";
import icon_width from "./assets/icons/width.svg";

import { GraphicalEditor, Modal, Panel, Shortcut, Tool, type ApperDragEvent, type ApperKeyEvent, type ApperWheelEvent } from "@/apper";
import { Edge, getVertexShapeByID, graphSchema, Vertex, VertexShape, type EdgeDescriptor } from "./graph";
import { Color, getEdgeColorIcon, getVertexFillColorIcon as getVertexColorIcon, getVertexOutlineColorIcon, linesIntersect, nearestOnLineSegment, nearestOnQuadraticCurve, quadraticCurve, quadraticCurveVertexX, quadraticCurveVertexY } from "./util";
import { Button, ButtonList, CanvasImage, Checkbox, FileInput, HSpread, NumberInput, Paragraph, Separator, TextEditor } from "@/apper/widget";
import { BoxRegion, getResizeCursor } from "@/apper/util";
import { Rect, Vector2, Viewport, type Vector2Like } from "@/apper/math";
import { SVGGraphDrawingContext } from "./svg";

// TODO: Many of these should be global settings, not internal config
export const config = {
    currentVersion: 1,
    curveSamplingInterval: 0.01,
    revertProximityPixels: 8,
    resizeProximityPixels: 12,
    straightenCurveRadius: 20,
    scrollZoomMultiplier: 0.0005,
    keyZoomAmount: 0.1,
    gridMinStepPixels: 8,
    defaults: {
        grid: {
            stepX: 50,
            stepY: 50,
        },
        vertex: {
            color: Color.DARK,
            outlineColor: Color.LIGHT,
            radius: 10,
            outlineWidth: 4,
            outlineDashArray: [2], // Only if line dash enabled.
            shape: VertexShape.CIRCLE,
        },
        edge: {
            color: Color.DARK,
            width: 4,
            dashArray: [2], // Only if line dash enabled.
            arrowAngle: 30,
            arrowLength: 20,
        },
    },
};

const colorOptions: string[] = [
    Color.NONE, Color.LIGHT, Color.MEDIUM, Color.DARK, Color.RED, Color.ORANGE,
    Color.YELLOW, Color.GREEN, Color.CYAN, Color.BLUE, Color.PURPLE, Color.PINK,
];
const shapeOptions: string[] = [
    icon_shapeCircle,
    icon_shapeSquare,
    icon_shapeDiamond,
    icon_shapeStar,
];

// TODO: eliminate the need to really even store these. the tools should be actions that handle their own state.
const Tools = {
    SELECT: new Tool("select", "Select", icon_select, new Shortcut("v")),
    MOVE: new Tool("move", "Move", icon_move, new Shortcut("m")),
    DRAW: new Tool("draw", "Draw", icon_draw, new Shortcut("d")),
    ERASE: new Tool("erase", "Erase", icon_erase, new Shortcut("x")),
    STYLE: new Tool("style", "Style", icon_style, new Shortcut("s")),
    GRID: new Tool("grid", "Grid", icon_grid, new Shortcut("g")),
    CAPTURE: new Tool("capture", "Capture", icon_capture),
    DATA: new Tool("data", "View Data", icon_data),
    LOAD: new Tool("load", "Load", icon_load, new Shortcut("o", { ctrl: true })),
    SAVE: new Tool("save", "Save", icon_save, new Shortcut("s", { ctrl: true })),
    SETTINGS: new Tool("settings", "Settings", icon_settings),
    HELP: new Tool("help", "Help", icon_help, new Shortcut("h")),
};

export class Vertedge {
    app: GraphicalEditor;
    vertices: Vertex[] = [];
    edges: Edge[] = [];
    selection: (Vertex | Edge)[] = [];
    color: string = "";
    captureArea: Rect | null = null;
    dragState: {
        button: number,
        x: number,
        y: number,
        view: Viewport,
        elements: {
            element: Vertex | Edge,
            index: number,
        }[],
        prevVertices: Vertex[],
        prevEdges: Edge[],
        prevSelection: (Vertex | Edge)[],
        drawFromVertex: Vertex | null,
        captureArea: Rect | null,
        resizeBoxRegion: BoxRegion | null,
    } | null = null;

    stylePanel: Panel;
    style_vertexColor: HSpread;
    style_vertexOutlineColor: HSpread;
    style_edgeColor: HSpread;
    style_vertexShape: HSpread;
    style_vertexRadius: NumberInput;
    style_vertexOutlineWidth: NumberInput;
    style_vertexOutlineDash: Checkbox;
    style_edgeDirected: Checkbox;
    style_reverseEdge: Button;
    style_edgeArrowAngle: NumberInput;
    style_edgeArrowLength: NumberInput;
    style_edgeWidth: NumberInput;
    style_edgeDash: Checkbox;

    gridPanel: Panel;
    grid_showAxes: Checkbox;
    grid_enableGrid: Checkbox;
    grid_gridStepX: NumberInput;
    grid_gridStepY: NumberInput;

    capturePanel: Panel;
    capture_prompt: Paragraph;
    capture_instructions: Paragraph;
    capture_selectionOnly: Checkbox;
    capture_fitGraph: Button;
    capture_emptyPreview: Paragraph;
    capture_preview: CanvasImage;
    capture_downloadPNG: Button;
    capture_downloadSVG: Button;

    saveModal: Modal;
    save_download: Button;

    loadModal: Modal;

    dataPanel: Panel;
    data_editor: TextEditor;

    settingsModal: Modal;
    settings_useHiDPI: Checkbox;

    helpModal: Modal;

    constructor(element: HTMLElement) {
        this.app = new GraphicalEditor(element, {
            defaultTitle: "Untitled Graph",
            toolbar: {
                layout: [
                    { tool: Tools.SELECT, makeDefault: true },
                    { tool: Tools.MOVE },
                    { tool: Tools.DRAW },
                    { tool: Tools.ERASE },
                    { tool: Tools.STYLE },
                    { tool: Tools.GRID },
                    { type: "spacer" },
                    { tool: Tools.CAPTURE },
                    { tool: Tools.LOAD },
                    { tool: Tools.SAVE },
                    { tool: Tools.DATA },
                    { tool: Tools.SETTINGS },
                    { tool: Tools.HELP },
                ],
            },
            onRedraw: this.redraw.bind(this),
            onHoverMove: this.handleHoverMove.bind(this),
            onDragStart: this.handleDragStart.bind(this),
            onDragMove: this.handleDragMove.bind(this),
            onDragFinish: this.handleDragFinish.bind(this),
            onDragCancel: this.handleDragCancel.bind(this),
            onWheel: this.handleWheel.bind(this),
            onKeyDown: this.handleKeyDown.bind(this),
        });

        const applyToSelectedVertices = (apply: (vertex: Vertex) => void) => {
            this.selection.forEach(element => {
                if (element instanceof Vertex) {
                    apply(element);
                }
            });
            this.app.redraw();
        };
        const applyToSelectedEdges = (apply: (edge: Edge) => void) => {
            this.selection.forEach(element => {
                if (element instanceof Edge) {
                    apply(element);
                }
            });
            this.app.redraw();
        };

        this.stylePanel = this.app.addPanel({
            title: "Element Style",
            layout: [
                this.style_vertexColor = new HSpread({
                    name: "vertedge-vertex-color",
                    label: "Vertex color:",
                    labelIcon: icon_color,
                    optionIcons: colorOptions.map(getVertexColorIcon),
                    onChange: (value) => {
                        let color = colorOptions[value];
                        if (!color) return;
                        applyToSelectedVertices(vertex => vertex.fill = color);
                    },
                }),
                this.style_vertexOutlineColor = new HSpread({
                    name: "vertedge-vertex-outline-color",
                    label: "Vertex outline color:",
                    labelIcon: icon_stroke,
                    optionIcons: colorOptions.map(getVertexOutlineColorIcon),
                    onChange: (value) => {
                        let color = colorOptions[value];
                        if (!color) return;
                        applyToSelectedVertices(vertex => vertex.stroke = color);
                    },
                }),
                this.style_vertexShape = new HSpread({
                    name: "vertedge-vertex-shape",
                    label: "Vertex shape:",
                    labelIcon: icon_shape,
                    optionIcons: shapeOptions,
                    onChange: (value) => {
                        let shape = getVertexShapeByID(value);
                        if (!shape) return;
                        applyToSelectedVertices(vertex => vertex.shape = shape);
                    },
                }),
                this.style_vertexRadius = new NumberInput({
                    name: "vertedge-vertex-radius",
                    label: "Vertex radius:",
                    labelIcon: icon_radius,
                    value: config.defaults.vertex.radius,
                    min: 0,
                    onChange: (value) => {
                        applyToSelectedVertices(vertex => vertex.r = value);
                    },
                }),
                this.style_vertexOutlineWidth = new NumberInput({
                    name: "vertedge-vertex-outline-width",
                    label: "Vertex outline thickness:",
                    labelIcon: icon_lineWidth,
                    value: config.defaults.vertex.outlineWidth,
                    min: 0,
                    onChange: (value) => {
                        applyToSelectedVertices(vertex => vertex.lineWidth = value);
                    },
                }),
                this.style_vertexOutlineDash = new Checkbox({
                    name: "vertedge-vertex-outline-dash",
                    label: "Dashed vertex outline",
                    checked: false,
                    onChange: (value) => {
                        let lineDash = value ? config.defaults.vertex.outlineDashArray : [];
                        applyToSelectedVertices(vertex => vertex.lineDash = lineDash);
                    },
                }),
                new Separator(),
                this.style_edgeColor = new HSpread({
                    name: "vertedge-edge-color",
                    label: "Edge color:",
                    labelIcon: icon_stroke,
                    optionIcons: colorOptions.map(getEdgeColorIcon),
                    onChange: (value) => {
                        let color = colorOptions[value];
                        if (!color) return;
                        applyToSelectedEdges(edge => edge.stroke = color);
                    },
                }),
                this.style_edgeWidth = new NumberInput({
                    name: "vertedge-edge-width",
                    label: "Edge thickness:",
                    labelIcon: icon_lineWidth,
                    value: config.defaults.edge.width,
                    min: 0,
                    onChange: (value) => {
                        applyToSelectedEdges(edge => edge.lineWidth = value);
                    },
                }),
                this.style_edgeDash = new Checkbox({
                    name: "vertedge-edge-dash",
                    label: "Dashed edge",
                    checked: false,
                    onChange: (value) => {
                        let lineDash = value ? config.defaults.edge.dashArray : [];
                        applyToSelectedEdges(edge => edge.lineDash = lineDash);
                    },
                }),
                this.style_edgeDirected = new Checkbox({
                    name: "vertedge-edge-directed",
                    label: "Directed edge",
                    checked: false,
                    onChange: (value) => {
                        applyToSelectedEdges(edge => edge.directed = value);
                    },
                }),
                this.style_reverseEdge = new Button({
                    label: "Reverse Edge Direction",
                    onClick: () => {
                        applyToSelectedEdges(edge => edge.reverse());
                    },
                }),
                this.style_edgeArrowAngle = new NumberInput({
                    name: "vertedge-edge-arrow-angle",
                    label: "Arrow angle (degrees):",
                    value: config.defaults.edge.arrowAngle,
                    min: 0,
                    max: 90,
                    onChange: (value) => {
                        applyToSelectedEdges(edge => edge.arrowAngle = value);
                    },
                }),
                this.style_edgeArrowLength = new NumberInput({
                    name: "vertedge-edge-arrow-length",
                    label: "Arrow length:",
                    value: config.defaults.edge.arrowLength,
                    min: 0,
                    onChange: (value) => {
                        applyToSelectedEdges(edge => edge.arrowLength = value);
                    },
                }),
            ],
        });

        this.gridPanel = this.app.addPanel({
            title: "Grid Settings",
            layout: [
                this.grid_showAxes = new Checkbox({
                    name: "vertedge-show-axes",
                    label: "Show axes",
                    checked: false,
                    onChange: () => this.app.redraw(),
                }),
                this.grid_enableGrid = new Checkbox({
                    name: "vertedge-enable-grid",
                    label: "Enable grid",
                    checked: false,
                    onChange: () => this.app.redraw(),
                }),
                this.grid_gridStepX = new NumberInput({
                    name: "vertedge-grid-step-x",
                    label: "Horizontal spacing:",
                    labelIcon: icon_width,
                    value: config.defaults.grid.stepX,
                    min: 1,
                    onChange: () => this.app.redraw(),
                }),
                this.grid_gridStepY = new NumberInput({
                    name: "vertedge-grid-step-y",
                    label: "Vertical spacing:",
                    labelIcon: icon_height,
                    value: config.defaults.grid.stepY,
                    min: 1,
                    onChange: () => this.app.redraw(),
                }),
            ],
        });

        this.capturePanel = this.app.addPanel({
            title: "Capture Image",
            layout: [
                this.capture_prompt = new Paragraph("To capture a graph image, try adding some elements to the graph."),
                this.capture_instructions = new Paragraph("Resize the box to crop the resulting image. To move the view, drag from outside the box.").hide(),
                this.capture_selectionOnly = new Checkbox({
                    name: "vertedge-capture-selection-only",
                    label: "Capture selection only",
                    checked: false,
                    show: false,
                    onChange: () => this.app.redraw(),
                }),
                this.capture_fitGraph = new Button({
                    label: "Fit Entire Graph",
                    show: false,
                    onClick: () => {
                        this.captureArea = this.getBoundingBox(this.allElements());
                        this.app.redraw();
                    },
                }),
                new Separator(),
                this.capture_emptyPreview = new Paragraph("An image preview will appear here."),
                this.capture_preview = new CanvasImage({
                    label: "Preview:",
                    show: false,
                }),
                this.capture_downloadPNG = new Button({
                    label: "Download as PNG (bitmap image)",
                    labelIcon: icon_download,
                    show: false,
                }),
                this.capture_downloadSVG = new Button({
                    label: "Download as SVG (vector image)",
                    labelIcon: icon_download,
                    show: false,
                }),
            ],
        });

        this.saveModal = this.app.addModal({
            title: "Save Graph",
            layout: [
                new Paragraph("Save the state of your graph to a file on your device:"),
                this.save_download = new Button({
                    label: "Download JSON",
                    labelIcon: icon_download,
                }),
            ],
        });

        this.loadModal = this.app.addModal({
            title: "Load a Graph",
            layout: [
                new Paragraph("Import an existing graph from your device by clicking the button below:"),
                new FileInput({
                    label: "Upload JSON",
                    labelIcon: icon_upload,
                    onChange: (files) => {
                        this.app.redraw();
                        if (files && files[0]) {
                            this.loadFromFile(files[0]);
                        }
                        this.app.tool = this.app.toolbar.defaultTool;
                    },
                }),
                new ButtonList({
                    label: "Example Graphs:",
                    buttons: exampleGraphs.map(({ url, title }) => ({
                        label: title,
                        value: url,
                    })),
                    onClick: (url) => {
                        this.app.redraw();
                        this.loadFromURL(url);
                        this.app.tool = this.app.toolbar.defaultTool;
                    },
                }),
            ],
        });

        this.dataPanel = this.app.addPanel({
            title: "Raw Graph Data",
            layout: [
                this.data_editor = new TextEditor({
                    name: "vertedge-data-editor",
                    placeholder: "Raw JSON data...",
                    onChange: (text) => {
                        if (!text) {
                            this.loadFromData({});
                        }
                        else {
                            try {
                                this.loadFromData(JSON.parse(text));
                                this.data_editor.valid = true;
                            }
                            catch (err) {
                                if (!(err instanceof SyntaxError)) {
                                    console.error(err);
                                }
                                this.data_editor.valid = false;
                            }
                        }
                        this.app.redraw();
                    },
                }),
            ],
        });

        this.settingsModal = this.app.addModal({
            title: "Vertedge Settings",
            layout: [
                this.settings_useHiDPI = new Checkbox({
                    name: "vertedge-use-hi-dpi",
                    label: "Use increased picture quality for HiDPI displays",
                    checked: true,
                    onChange: (value) => {
                        this.app.scale = value ? window.devicePixelRatio : 1;
                    },
                }),
            ],
        });

        this.helpModal = this.app.addModal({
            title: "Vertedge Help",
            layout: [
                new Paragraph("Hi! I built this in my spare time a while back, so I hope you'll understand that this is still a bit rough around the <i>edges</i> (pun intended)."),
                new Paragraph("If you still need help beyond this page, you can email me at <a href='mailto:seanedwardsclarke@gmail.com' target='_blank' rel='noopener noreferrer'>seanedwardsclarke@gmail.com</a>."),
                new Paragraph("Found a bug or issue? You can report it on <a href='https://github.com/xarkenz/vertedge/issues' target='_blank' rel='noopener noreferrer'>the GitHub page</a> or in an email to the address above. Thanks for your help!"),
                new Separator(),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_select}"><b>Select</b> - <kbd>V</kbd><br>This is the default tool. Click on vertices and edges to select them, and drag them to move them around. If you drag an edge, it will become a curve which you can adjust to your needs. To select multiple elements at once, drag from empty space to select a region or hold <kbd>Shift</kbd> when clicking on elements.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_move}"><b>Move</b> - <kbd>M</kbd><br>This tool allows you to move the entire view by dragging. This can be especially helpful if you find yourself running out of room on the screen.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_draw}"><b>Draw</b> - <kbd>D</kbd><br>This tool allows you to create new edges and vertices by clicking and dragging. You can split edges by clicking on them. While drawing an edge, holding <kbd>Ctrl</kbd>/<kbd>⌘Cmd</kbd> creates a loop which connects a vertex to itself.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_erase}"><b>Erase</b> - <kbd>X</kbd><br>Use this tool to remove vertices and edges from the graph. You can also use <kbd>Delete</kbd> or <kbd>Backspace</kbd> to remove the current selection in any mode. If a vertex is removed, all connecting edges are removed.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_style}"><b>Style</b> - <kbd>S</kbd><br>This tool allows you to modify the appearance of selected elements through a menu.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_grid}"><b>Grid</b> - <kbd>G</kbd><br>This menu allows you to enable/disable and modify settings for a grid if you want to make your graph more orderly.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_capture}"><b>Capture</b><br>This tool allows you to download a PNG image of a region of your graph with a transparent background for convenience. If any graph elements are currently selected and the "Capture selection only" option is used, unselected elements will not be included in the capture. The resolution of a capture is currently fixed at 1 unit = 1 pixel, but this may change in the future.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_load}"><b>Load</b> - <kbd>Ctrl</kbd>/<kbd>⌘Cmd</kbd> <kbd>O</kbd><br>This menu allows you to load a graph either from a file on your device or from the list of examples.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_save}"><b>Save</b> - <kbd>Ctrl</kbd>/<kbd>⌘Cmd</kbd> <kbd>S</kbd><br>This menu allows you to save the current graph to a file on your device. Unfortunately, cloud saving is not supported. Maybe someday.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_data}"><b>View Data</b><br>This menu contains the raw JSON data for the graph. You can mess around with it if you like, and the graph will update dynamically. Usually, you won't need to use this.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_settings}"><b>Settings</b><br>This menu contains settings for the Vertedge application as a whole. At the moment, these settings are not saved; this functionality will (hopefully) be added in the future.`),
                new Paragraph(`<img class="vertedge-help-tool-icon" src="${icon_help}"><b>Help</b> - <kbd>H</kbd><br>You are here. Congratulations!`),
                new Separator(),
                new Paragraph(`<b>Zoom In</b> - <kbd>+</kbd><br>Zoom in to the graph by a fixed amount.`),
                new Paragraph(`<b>Zoom Out</b> - <kbd>-</kbd><br>Zoom out of the graph by a fixed amount.`),
                new Paragraph(`<b>Zoom Default</b> - <kbd>0</kbd><br>Zoom to the default zoom level.`),
                new Paragraph(`<b>Center View</b> - <kbd>.</kbd><br>Move the view to the center of the graph.`),
                new Paragraph(`<b>Select All</b> - <kbd>Ctrl</kbd>/<kbd>⌘Cmd</kbd> <kbd>A</kbd><br>Select all elements in the graph.`),
                new Paragraph(`<b>Deselect All</b> - <kbd>Ctrl</kbd>/<kbd>⌘Cmd</kbd> <kbd>Shift</kbd> <kbd>A</kbd> or <kbd>Esc</kbd><br>Deselect all currently selected graph elements.`),
                new Paragraph(`<b>Erase Selected</b> - <kbd>Delete</kbd> or <kbd>Backspace</kbd><br>Remove all currently selected elements from the graph. If a vertex is removed, all connecting edges are removed.`),
            ],
        });

        this.app.redraw();

        let graphSourceURL = new URLSearchParams(window.location.search).get("src");
        if (graphSourceURL) {
            this.loadFromURL(graphSourceURL);
        }
    }

    allElements(): (Vertex | Edge)[] {
        let vertices: (Vertex | Edge)[] = this.vertices;
        return vertices.concat(this.edges);
    }

    redraw(): void {
        this.app.hasUnsavedChanges = this.vertices.length > 0 || this.edges.length > 0;

        let element = this.app.tool === Tools.MOVE || this.app.tool === Tools.CAPTURE ? null : this.elementAtCursor();
        this.color = this.app.tool === Tools.DRAW ? Color.GREEN_DARK
            : this.app.tool === Tools.ERASE ? Color.RED
            : Color.PURPLE;
        let resizeBoxRegion = this.app.tool === Tools.CAPTURE ? this.getResizeBoxRegion() : null;

        if (this.app.tool === Tools.STYLE && this.selection.length > 0) {
            const getColorValue = (color: string | undefined): number | undefined => {
                if (typeof color !== "string") return undefined;
                let index = colorOptions.indexOf(color);
                return index >= 0 ? index : undefined;
            };

            if (this.selection.some(element => element instanceof Vertex)) {
                this.style_vertexColor.show();
                this.style_vertexOutlineColor.show();
                this.style_vertexShape.show();
                this.style_vertexRadius.show();
                this.style_vertexOutlineWidth.show();
                this.style_vertexOutlineDash.show();

                const computeSelectedStyle = <T>(getStyle: (vertex: Vertex) => T): T | undefined => {
                    let selected: T | undefined = undefined;
                    for (let element of this.selection) {
                        if (element instanceof Vertex) {
                            let style = getStyle(element);
                            if (selected === undefined) {
                                selected = style;
                            } else if (style !== selected) {
                                return undefined;
                            }
                        }
                    }
                    return selected;
                };

                let vertexColor = computeSelectedStyle(vertex => vertex.fill);
                let vertexOutlineColor = computeSelectedStyle(vertex => vertex.stroke);
                let vertexShape = computeSelectedStyle(vertex => vertex.shape);
                let vertexRadius = computeSelectedStyle(vertex => vertex.r);
                let vertexOutlineWidth = computeSelectedStyle(vertex => vertex.lineWidth);

                this.style_vertexColor.value = getColorValue(vertexColor);
                this.style_vertexOutlineColor.value = getColorValue(vertexOutlineColor);
                this.style_vertexShape.value = vertexShape?.id;
                this.style_vertexRadius.value = vertexRadius ?? config.defaults.vertex.radius;
                this.style_vertexOutlineWidth.value = vertexOutlineWidth ?? config.defaults.vertex.outlineWidth;
                this.style_vertexOutlineDash.checked = this.selection.some(element => element instanceof Vertex && element.lineDash.length > 0);
            }
            else {
                this.style_vertexColor.hide();
                this.style_vertexOutlineColor.hide();
                this.style_vertexShape.hide();
                this.style_vertexRadius.hide();
                this.style_vertexOutlineWidth.hide();
                this.style_vertexOutlineDash.hide();
            }

            if (this.selection.some(element => element instanceof Edge)) {
                this.style_edgeColor.show();
                this.style_edgeWidth.show();
                this.style_edgeDash.show();
                this.style_edgeDirected.show();
                this.style_reverseEdge.show();
                this.style_edgeArrowAngle.show();
                this.style_edgeArrowLength.show();

                const computeSelectedStyle = <T>(getStyle: (edge: Edge) => T): T | undefined => {
                    let selected: T | undefined = undefined;
                    for (let element of this.selection) {
                        if (element instanceof Edge) {
                            let style = getStyle(element);
                            if (selected === undefined) {
                                selected = style;
                            } else if (style !== selected) {
                                return undefined;
                            }
                        }
                    }
                    return selected;
                };

                let edgeColor = computeSelectedStyle(edge => edge.stroke);
                let edgeWidth = computeSelectedStyle(edge => edge.lineWidth);
                let edgeArrowAngle = computeSelectedStyle(edge => edge.arrowAngle);
                let edgeArrowLength = computeSelectedStyle(edge => edge.arrowLength);

                this.style_edgeColor.value = getColorValue(edgeColor);
                this.style_edgeWidth.value = edgeWidth ?? config.defaults.edge.width;
                this.style_edgeDash.checked = this.selection.some(element => element instanceof Edge && element.lineDash.length > 0);
                this.style_edgeDirected.checked = this.selection.some(element => element instanceof Edge && element.directed);
                this.style_edgeArrowAngle.value = edgeArrowAngle ?? config.defaults.edge.arrowAngle;
                this.style_edgeArrowLength.value = edgeArrowLength ?? config.defaults.edge.arrowLength;
            }
            else {
                this.style_edgeColor.hide();
                this.style_edgeWidth.hide();
                this.style_edgeDash.hide();
                this.style_edgeDirected.hide();
                this.style_reverseEdge.hide();
                this.style_edgeArrowAngle.hide();
                this.style_edgeArrowLength.hide();
            }

            this.stylePanel.show();
        }
        else {
            this.stylePanel.hide();
        }

        if (this.app.tool === Tools.GRID) {
            this.gridPanel.show();
        }
        else {
            this.gridPanel.hide();
        }

        if (this.app.tool === Tools.CAPTURE) {
            this.captureArea ||= this.getBoundingBox(this.selection.length > 0 ? this.selection : this.allElements());
            if (!this.captureArea) {
                this.capture_prompt.show();
                this.capture_emptyPreview.show();
                this.capture_instructions.hide();
                this.capture_selectionOnly.hide();
                this.capture_fitGraph.hide();
                this.capture_preview.hide();
                this.capture_downloadPNG.hide();
                this.capture_downloadPNG.url = "";
                this.capture_downloadPNG.filename = "";
                this.capture_downloadSVG.hide();
                this.capture_downloadSVG.url = "";
                this.capture_downloadSVG.filename = "";
            }
            else {
                this.capture_prompt.hide();
                this.capture_emptyPreview.hide();
                this.capture_instructions.show();
                this.capture_selectionOnly.show();
                this.capture_fitGraph.show();
                this.capture_preview.show();
                this.capture_downloadPNG.show();
                this.capture_downloadSVG.show();

                if (this.selection.length > 0) {
                    this.capture_selectionOnly.enable();
                } else {
                    this.capture_selectionOnly.disable().setChecked(false);
                }

                let captureX = Math.floor(this.captureArea.x);
                let captureY = Math.floor(this.captureArea.y);
                let captureW = Math.ceil(this.captureArea.w);
                let captureH = Math.ceil(this.captureArea.h);

                this.capture_preview.label = `Preview (${captureW} \u00d7 ${captureH}):`;
                this.capture_preview.resize(captureW, captureH);
                this.capture_preview.ctx.resetTransform();
                this.capture_preview.ctx.clearRect(0, 0, captureW, captureH);
                this.capture_preview.ctx.translate(-captureX, -captureY);
                this.capture_preview.ctx.lineCap = "round";
                this.capture_preview.ctx.lineJoin = "round";

                let svgCtx = new SVGGraphDrawingContext(captureX, captureY, captureW, captureH);
                svgCtx.lineCap = "round";
                svgCtx.lineJoin = "round";

                let view = new Viewport();

                // TODO: users should be able to modify resolution through capture menu
                this.edges.forEach(edge => {
                    if (!this.capture_selectionOnly.checked || this.selection.includes(edge)) {
                        edge.draw(this.capture_preview.ctx, view);
                        edge.draw(svgCtx, view);
                    }
                });
                this.vertices.forEach(vertex => {
                    if (!this.capture_selectionOnly.checked || this.selection.includes(vertex)) {
                        vertex.draw(this.capture_preview.ctx, view);
                        vertex.draw(svgCtx, view);
                    }
                });

                this.capture_downloadPNG.url = this.capture_preview.canvas.toDataURL("image/png");
                this.capture_downloadPNG.filename = `${this.app.title}.png`;
                this.capture_downloadSVG.url = svgCtx.toDataURL();
                this.capture_downloadSVG.filename = `${this.app.title}.svg`;
            }

            this.capturePanel.show();
        }
        else {
            this.capturePanel.hide();
            
            this.captureArea = null;
            this.capture_downloadPNG.url = "";
            this.capture_downloadPNG.filename = "";
            this.capture_downloadSVG.url = "";
            this.capture_downloadSVG.filename = "";
        }

        if (this.app.tool === Tools.LOAD) {
            this.loadModal.show();
        }
        else {
            this.loadModal.hide();
        }

        if (this.app.tool === Tools.SAVE) {
            this.save_download.url = `data:application/json;base64,${btoa(this.getGraphData())}`;
            this.save_download.filename = `${this.app.title}.json`;

            this.saveModal.show();
        }
        else {
            this.saveModal.hide();

            this.save_download.url = "";
            this.save_download.filename = "";
        }

        if (this.app.tool === Tools.DATA) {
            if (!this.data_editor.editing) {
                this.data_editor.text = this.getGraphData();
                this.data_editor.valid = true;
            }

            this.dataPanel.show();
        }
        else {
            this.dataPanel.hide();
        }

        if (this.app.tool === Tools.SETTINGS) {
            this.settingsModal.show();
        }
        else {
            this.settingsModal.hide();
        }

        if (this.app.tool === Tools.HELP) {
            this.helpModal.show();
        }
        else {
            this.helpModal.hide();
        }

        // Set cursor appearance
        if (this.app.tool === Tools.MOVE || (this.dragState && this.dragState.button === 2)) {
            this.app.element.style.cursor = this.dragState ? "grabbing" : "";
            this.app.canvas.style.cursor = this.dragState ? "" : "grab";
        }
        else if (this.app.tool === Tools.CAPTURE) {
            let resizeCursor = getResizeCursor(this.dragState?.resizeBoxRegion ?? resizeBoxRegion!);
            this.app.element.style.cursor = this.dragState ? (resizeCursor ?? "grabbing") : "";
            this.app.canvas.style.cursor = this.dragState ? "" : (resizeCursor ?? "grab");
        }
        else {
            this.app.element.style.cursor = "";
            this.app.canvas.style.cursor = "";
        }

        this.app.ctx.lineCap = "round";
        this.app.ctx.lineJoin = "round";

        // Draw grid and/or axes
        let axesVisible = this.grid_showAxes.checked;
        let gridEnabled = this.grid_enableGrid.checked;
        if (gridEnabled || axesVisible) {
            let xStep = this.grid_gridStepX.value;
            let yStep = this.grid_gridStepY.value;
            let topLeft = this.app.locate(new Vector2(0, 0));
            let bottomRight = this.app.locate(new Vector2(this.app.width, this.app.height));
            let startX = this.app.transformX(Math.floor(topLeft.x / xStep) * xStep);
            let startY = this.app.transformY(Math.floor(topLeft.y / yStep) * yStep);
            let endX = this.app.transformX(Math.ceil(bottomRight.x / xStep) * xStep);
            let endY = this.app.transformY(Math.ceil(bottomRight.y / yStep) * yStep);
            let x0 = this.app.transformX(0);
            let y0 = this.app.transformY(0);

            this.app.ctx.strokeStyle = "white";
            this.app.ctx.lineWidth = 2;
            this.app.ctx.setLineDash([]);

            if (gridEnabled) {
                this.app.ctx.beginPath();
                if (xStep * this.app.view.zoom >= config.gridMinStepPixels) {
                    for (let x = startX; x <= endX; x += xStep * this.app.view.zoom) {
                        if (axesVisible && x === x0) {
                            continue;
                        }
                        this.app.ctx.moveTo(x, 0);
                        this.app.ctx.lineTo(x, this.app.height);
                    }
                }
                if (yStep * this.app.view.zoom >= config.gridMinStepPixels) {
                    for (let y = startY; y <= endY; y += yStep * this.app.view.zoom) {
                        if (axesVisible && y === y0) {
                            continue;
                        }
                        this.app.ctx.moveTo(0, y);
                        this.app.ctx.lineTo(this.app.width, y);
                    }
                }
                this.app.ctx.globalAlpha = 0.1;
                this.app.ctx.stroke();
            }

            if (axesVisible) {
                this.app.ctx.beginPath();
                this.app.ctx.moveTo(startX, y0);
                this.app.ctx.lineTo(endX, y0);
                this.app.ctx.moveTo(x0, startY);
                this.app.ctx.lineTo(x0, endY);
                this.app.ctx.globalAlpha = 0.2;
                this.app.ctx.stroke();
            }
        }

        // Draw indicators for the original positions of vertices being dragged,
        // or for the original shape and control point of an edge being dragged,
        // but not both.
        if (this.dragState) {
            this.app.ctx.fillStyle = this.color;
            this.app.ctx.strokeStyle = this.color;
            this.app.ctx.globalAlpha = 0.7;
            this.app.ctx.lineWidth = 2;

            for (let { element } of this.dragState.elements) {
                if (element instanceof Vertex) {
                    // Draw a dot to represent the vertex's original position.
                    let pos = this.app.transform(element);
                    this.app.ctx.beginPath();
                    this.app.ctx.ellipse(pos.x, pos.y, 5, 5, 0, 0, 2 * Math.PI);
                    this.app.ctx.fill();
                }
                else if (element instanceof Edge && this.dragState.elements.length === 1) {
                    // Draw the edge as a dashed line to represent the edge's
                    // original shape.
                    this.app.ctx.beginPath();
                    element.path(this.app.ctx, this.app.view);
                    this.app.ctx.setLineDash([5, 5]);
                    this.app.ctx.stroke();

                    if (element.cp) {
                        // Draw a diamond outline to represent the control
                        // point's original position.
                        let cp = this.app.transform(element.cp);
                        this.app.ctx.beginPath();
                        this.app.ctx.moveTo(cp.x, cp.y + 6);
                        this.app.ctx.lineTo(cp.x + 6, cp.y);
                        this.app.ctx.lineTo(cp.x, cp.y - 6);
                        this.app.ctx.lineTo(cp.x - 6, cp.y);
                        this.app.ctx.closePath();
                        this.app.ctx.setLineDash([]);
                        this.app.ctx.stroke();
                    }
                }
            }
        }

        // Edges, then vertices (last index appears on top, vertices always in front of edges)
        this.edges.forEach(edge => {
            let hovered = !this.dragState && element === edge;
            let selected = this.selection.includes(edge);
            let showControls = selected && this.selection.length === 1;

            edge.drawHighlight(this.app.ctx, this.app.view, this.color, hovered, selected);
            edge.draw(this.app.ctx, this.app.view);
            if (showControls) {
                edge.drawControls(this.app.ctx, this.app.view, this.color);
            }
        });
        this.vertices.forEach(vertex => {
            let hovered = !this.dragState && element === vertex;
            let selected = this.selection.includes(vertex);

            vertex.drawHighlight(this.app.ctx, this.app.view, this.color, hovered, selected);
            vertex.draw(this.app.ctx, this.app.view);
        });

        // Draw tool indicators
        if (this.dragState && (this.dragState.button === 2 || this.app.tool === Tools.MOVE || this.app.tool === Tools.CAPTURE)) {
            // Draw drag start indicator
            this.app.ctx.beginPath();
            this.app.ctx.moveTo(this.dragState.x, this.dragState.y - 8);
            this.app.ctx.lineTo(this.dragState.x, this.dragState.y + 8);
            this.app.ctx.moveTo(this.dragState.x - 8, this.dragState.y);
            this.app.ctx.lineTo(this.dragState.x + 8, this.dragState.y);
            this.app.ctx.strokeStyle = "white";
            this.app.ctx.globalAlpha = 0.1;
            this.app.ctx.lineWidth = 2;
            this.app.ctx.setLineDash([]);
            this.app.ctx.stroke();
        }
        else if (this.app.tool === Tools.DRAW && this.app.hoverPos) {
            let drawingLoop = this.dragState?.drawFromVertex && this.app.ctrlKey;
            let pos = gridEnabled ? this.app.transform(this.snapToGrid(this.app.locate(this.app.hoverPos))) : this.app.hoverPos;
            // Draw vertex preview
            this.app.ctx.fillStyle = this.color;
            this.app.ctx.strokeStyle = this.color;
            this.app.ctx.globalAlpha = 0.7;
            this.app.ctx.lineWidth = 2;
            this.app.ctx.setLineDash([]);
            if (drawingLoop) {
                // Draw diamond at the loop's control point
                this.app.ctx.beginPath();
                this.app.ctx.moveTo(pos.x, pos.y + 8);
                this.app.ctx.lineTo(pos.x + 8, pos.y);
                this.app.ctx.lineTo(pos.x, pos.y - 8);
                this.app.ctx.lineTo(pos.x - 8, pos.y);
                this.app.ctx.closePath();
                this.app.ctx.fill();
            } else if (element instanceof Vertex) {
                // Draw dot in the center to indicate that the vertex will be reused
                pos = this.app.transform(element);
                this.app.ctx.beginPath();
                this.app.ctx.ellipse(pos.x, pos.y, 5, 5, 0, 0, 2 * Math.PI);
                this.app.ctx.fill();
            } else if (element instanceof Edge && element.v1 && element.v2 && !element.isLoop()) {
                // Draw both dot and outline snapped to the edge to indicate that the edge will be split
                let p0 = new Vector2(element.v1);
                let p1 = new Vector2(element.v2);
                let hoverWorldPos = this.app.locate(this.app.hoverPos);
                pos = this.app.transform(element.cp
                    ? nearestOnQuadraticCurve(p0, element.cp, p1, hoverWorldPos)[0]
                    : nearestOnLineSegment(p0, p1, hoverWorldPos)[0]);
                this.app.ctx.beginPath();
                this.app.ctx.ellipse(pos.x, pos.y, 5, 5, 0, 0, 2 * Math.PI);
                this.app.ctx.fill();
                this.app.ctx.beginPath();
                this.app.ctx.ellipse(pos.x, pos.y, 10 * this.app.view.zoom, 10 * this.app.view.zoom, 0, 0, 2 * Math.PI);
                this.app.ctx.stroke();
            } else {
                // Draw vertex outline to indicate that a new vertex will be created
                this.app.ctx.beginPath();
                this.app.ctx.ellipse(pos.x, pos.y, 10 * this.app.view.zoom, 10 * this.app.view.zoom, 0, 0, 2 * Math.PI);
                this.app.ctx.stroke();
            }
            // Draw edge preview, if applicable
            if (this.dragState?.drawFromVertex) {
                this.app.ctx.beginPath();
                let start = this.app.transform(this.dragState.drawFromVertex);
                if (drawingLoop) {
                    // Draw loop preview
                    let radius = 0.5 * Math.hypot(pos.x - start.x, pos.y - start.y);
                    this.app.ctx.ellipse(0.5 * (pos.x + start.x), 0.5 * (pos.y + start.y), radius, radius, 0, 0, 2 * Math.PI);
                } else {
                    // Draw straight edge preview
                    this.app.ctx.moveTo(start.x, start.y);
                    this.app.ctx.lineTo(pos.x, pos.y);
                }
                this.app.ctx.setLineDash([5, 5]);
                this.app.ctx.stroke();
            }
        }
        else if (this.dragState && this.dragState.elements.length === 0 && this.app.hoverPos) {
            // Draw the selection box.
            // Rather than use rect(), put each side of the box in its own
            // subpath so we can lock the line dash to the start and end
            // corners as the box is dragged out.
            this.app.ctx.beginPath();
            this.app.ctx.moveTo(this.dragState.x, this.dragState.y);
            this.app.ctx.lineTo(this.app.hoverPos.x, this.dragState.y);
            this.app.ctx.moveTo(this.dragState.x, this.dragState.y);
            this.app.ctx.lineTo(this.dragState.x, this.app.hoverPos.y);
            this.app.ctx.moveTo(this.app.hoverPos.x, this.app.hoverPos.y);
            this.app.ctx.lineTo(this.dragState.x, this.app.hoverPos.y);
            this.app.ctx.moveTo(this.app.hoverPos.x, this.app.hoverPos.y);
            this.app.ctx.lineTo(this.app.hoverPos.x, this.dragState.y);
            this.app.ctx.strokeStyle = this.color;
            this.app.ctx.globalAlpha = 0.5;
            this.app.ctx.lineWidth = 2;
            this.app.ctx.setLineDash([5, 5]);
            this.app.ctx.stroke();
        }

        // Capture box
        if (this.app.tool === Tools.CAPTURE && this.captureArea != null) {
            const rect = this.captureArea.transformed(this.app.view);
            const cx = Math.round(rect.cx), cy = Math.round(rect.cy);
            this.app.ctx.fillStyle = Color.ORANGE;
            this.app.ctx.strokeStyle = Color.ORANGE;
            this.app.ctx.lineWidth = 2;
            this.app.ctx.setLineDash([]);
            this.app.ctx.beginPath();
            this.app.ctx.rect(rect.x, rect.y, rect.w, rect.h);
            this.app.ctx.globalAlpha = 0.2;
            this.app.ctx.fill();
            // Resize handles
            this.app.ctx.rect(rect.x - 6, rect.y - 6, 12, 12);
            this.app.ctx.rect(rect.xw - 6, rect.y - 6, 12, 12);
            this.app.ctx.rect(rect.xw - 6, rect.yh - 6, 12, 12);
            this.app.ctx.rect(rect.x - 6, rect.yh - 6, 12, 12);
            if (rect.w > 2 * config.resizeProximityPixels) {
                this.app.ctx.rect(cx - 6, rect.y - 6, 12, 12);
                this.app.ctx.rect(cx - 6, rect.yh - 6, 12, 12);
            }
            if (rect.h > 2 * config.resizeProximityPixels) {
                this.app.ctx.rect(rect.xw - 6, cy - 6, 12, 12);
                this.app.ctx.rect(rect.x - 6, cy - 6, 12, 12);
            }
            this.app.ctx.globalAlpha = 0.7;
            this.app.ctx.stroke();
            // Indicator for hovering over a box resize handle
            if (this.dragState?.resizeBoxRegion ?? resizeBoxRegion != null) {
                this.app.ctx.beginPath();
                switch (this.dragState?.resizeBoxRegion ?? resizeBoxRegion) {
                    case BoxRegion.NEGATIVE_Y: this.app.ctx.rect(cx - 6, rect.y - 6, 12, 12); break;
                    case BoxRegion.POSITIVE_X: this.app.ctx.rect(rect.xw - 6, cy - 6, 12, 12); break;
                    case BoxRegion.POSITIVE_Y: this.app.ctx.rect(cx - 6, rect.yh - 6, 12, 12); break;
                    case BoxRegion.NEGATIVE_X: this.app.ctx.rect(rect.x - 6, cy - 6, 12, 12); break;
                    case BoxRegion.NEGATIVE_X_NEGATIVE_Y: this.app.ctx.rect(rect.x - 6, rect.y - 6, 12, 12); break;
                    case BoxRegion.POSITIVE_X_NEGATIVE_Y: this.app.ctx.rect(rect.xw - 6, rect.y - 6, 12, 12); break;
                    case BoxRegion.POSITIVE_X_POSITIVE_Y: this.app.ctx.rect(rect.xw - 6, rect.yh - 6, 12, 12); break;
                    case BoxRegion.NEGATIVE_X_POSITIVE_Y: this.app.ctx.rect(rect.x - 6, rect.yh - 6, 12, 12); break;
                    default: break;
                }
                this.app.ctx.globalAlpha = this.dragState?.resizeBoxRegion != null ? 0.7 : 0.5;
                this.app.ctx.fill();
            }
        }
    }

    handleHoverMove(): boolean {
        // TODO: Can return false if the hovered object has not changed
        return true;
    }

    handleDragStart(event: ApperDragEvent): boolean {
        if (event.button === 0 || event.button === 2) {
            let canSelect = event.button !== 2 && this.app.tool !== Tools.MOVE && this.app.tool !== Tools.CAPTURE;
            let element = canSelect ? this.elementAtCursor() : null;
            let drawFromVertex: Vertex | null = null;

            let prevVertices = this.vertices;
            let prevEdges = this.edges;
            let prevSelection = this.selection;

            // TODO: Ideally no vertices or edges should be created or deleted when a drag starts
            if (this.app.tool === Tools.DRAW && event.button === 0) {
                if (element instanceof Vertex) {
                    this.edges = this.edges.slice();
                }
                else if (element instanceof Edge && !element.isLoop()) {
                    // FIXME: We are intentionally altering the "prev" state
                    // FIXME: here by not copying the vertices/edges arrays,
                    // FIXME: since otherwise it's possible to leave dangling
                    // FIXME: edges lying around. This wouldn't be a problem if
                    // FIXME: the TODO above is followed.
                    element = this.splitEdgeAt(element, this.app.locate(event));
                }
                else {
                    this.vertices = this.vertices.slice();
                    this.edges = this.edges.slice();
                    let placed = new Vertex(this.snapToGrid(this.app.locate(event)));
                    this.vertices.push(placed);
                    element = placed;
                }
                drawFromVertex = element;
            }
            else if (this.app.tool === Tools.ERASE && event.button === 0) {
                if (element) {
                    this.vertices = this.vertices.slice();
                    this.edges = this.edges.slice();
                    this.selection = this.selection.slice();
                    if (!this.selection.includes(element)) {
                        this.selection = [element];
                    }
                    this.deleteSelection();
                    element = null;
                }
            }

            if (!element) {
                if (canSelect && !this.app.shiftKey) {
                    this.selection = [];
                }
            } else if (this.app.shiftKey) {
                this.selection = this.selection.slice();
                if (this.selection.includes(element)) {
                    this.selection.splice(this.selection.indexOf(element), 1);
                } else {
                    this.selection.push(element);
                }
            } else if (!this.selection.includes(element)) {
                this.selection = [element];
            }

            let elements = this.app.shiftKey ? [] : this.selection.map(item => ({
                element: item.copy(),
                index: item instanceof Vertex ? this.vertices.indexOf(item) : this.edges.indexOf(item),
            }));

            this.dragState = {
                button: event.button,
                x: event.x,
                y: event.y,
                view: this.app.view.copy(),
                elements,
                prevVertices,
                prevEdges,
                prevSelection,
                drawFromVertex,
                captureArea: this.captureArea,
                resizeBoxRegion: this.getResizeBoxRegion(),
            };

            return true;
        }

        return false;
    }

    handleDragMove(event: ApperDragEvent): boolean {
        if (!this.dragState) {
            return false;
        }

        let dx = event.x - this.dragState.x;
        let dy = event.y - this.dragState.y;
        let revertX = Math.abs(dx) <= config.revertProximityPixels;
        let revertY = Math.abs(dy) <= config.revertProximityPixels;
        let revert = revertX && revertY;

        if (this.dragState.button === 2 || this.app.tool === Tools.MOVE || (this.app.tool === Tools.CAPTURE && this.dragState.resizeBoxRegion && this.dragState.resizeBoxRegion & BoxRegion.EXTERNAL)) {
            this.app.view.center.set(revert ? this.dragState.view.center : this.dragState.view.center.sub(dx / this.app.view.zoom, dy / this.app.view.zoom));
        }
        else if (this.app.tool === Tools.CAPTURE && this.dragState.captureArea && this.dragState.resizeBoxRegion) {
            let l = this.dragState.captureArea.x;
            let r = this.dragState.captureArea.xw;
            let t = this.dragState.captureArea.y;
            let b = this.dragState.captureArea.yh;
            if (!revertY) {
                if (this.dragState.resizeBoxRegion & BoxRegion.NEGATIVE_Y) t += dy / this.app.view.zoom;
                if (this.dragState.resizeBoxRegion & BoxRegion.POSITIVE_Y) b += dy / this.app.view.zoom;
            }
            if (!revertX) {
                if (this.dragState.resizeBoxRegion & BoxRegion.POSITIVE_X) r += dx / this.app.view.zoom;
                if (this.dragState.resizeBoxRegion & BoxRegion.NEGATIVE_X) l += dx / this.app.view.zoom;
            }
            if (t > b) {
                // Flip the resize box vertically
                this.dragState.resizeBoxRegion ^= BoxRegion.ALL_Y;
                this.dragState.captureArea.y = this.dragState.captureArea.yh;
                this.dragState.captureArea.h = -this.dragState.captureArea.h;
            }
            if (l > r) {
                // Flip the resize box horizontally
                this.dragState.resizeBoxRegion ^= BoxRegion.ALL_X;
                this.dragState.captureArea.x = this.dragState.captureArea.xw;
                this.dragState.captureArea.w = -this.dragState.captureArea.w;
            }
            this.captureArea = new Rect(Math.min(l, r), Math.min(t, b), Math.abs(r - l), Math.abs(b - t));
        }
        else {
            for (let { element, index } of this.dragState.elements) {
                let vertex, edge;
                if (element instanceof Vertex && (vertex = this.vertices[index])) {
                    if (this.app.tool !== Tools.DRAW || !this.dragState.drawFromVertex) {
                        let p = revert ? new Vector2(element) : this.snapToGrid(new Vector2(element).add(dx / this.app.view.zoom, dy / this.app.view.zoom));
                        vertex.x = p.x;
                        vertex.y = p.y;
                    }
                } else if (element instanceof Edge && (edge = this.edges[index])) {
                    if (this.dragState.elements.length === 1) {
                        if (!edge.cp) {
                            edge.cp = new Vector2();
                        }
                        edge.cp.set(revert ? element.cp ?? this.app.locate(this.dragState) : this.snapToGrid((element.cp ?? this.app.locate(this.dragState)).add(dx / this.app.view.zoom, dy / this.app.view.zoom)));

                        if (!edge.isLoop()) {
                            this.app.ctx.lineWidth = config.straightenCurveRadius * 2;
                            this.app.ctx.setLineDash([]);
                            this.app.ctx.beginPath();
                            this.app.ctx.moveTo(this.app.transformX(edge.v1.x), this.app.transformY(edge.v1.y));
                            this.app.ctx.lineTo(this.app.transformX(edge.v2.x), this.app.transformY(edge.v2.y));
                            if (this.app.ctx.isPointInStroke(this.app.transformX(edge.cp.x) * this.app.scale, this.app.transformY(edge.cp.y) * this.app.scale)) {
                                edge.cp = null;
                            }
                        }
                    } else if (edge.cp && element.cp) {
                        edge.cp.set(revert ? element.cp : this.snapToGrid(element.cp.add(dx / this.app.view.zoom, dy / this.app.view.zoom)));
                    }
                }
            }
        }

        return true;
    }

    handleDragFinish(event: ApperDragEvent): boolean {
        if (!this.dragState) {
            return false;
        }

        let finalPos = this.app.hoverPos || new Vector2(event);
        let dx = finalPos.x - this.dragState.x;
        let dy = finalPos.y - this.dragState.y;
        let revertX = Math.abs(dx) <= config.revertProximityPixels;
        let revertY = Math.abs(dy) <= config.revertProximityPixels;
        let revert = revertX && revertY;

        let element = this.dragState.button === 2 || this.app.tool === Tools.MOVE || this.app.tool === Tools.CAPTURE ? null : this.elementAtCursor();

        if (this.app.tool === Tools.DRAW) {
            if (this.dragState.drawFromVertex && this.dragState.drawFromVertex !== element) {
                if (this.app.ctrlKey) {
                    let loop = new Edge({v1: this.dragState.drawFromVertex, cp: this.snapToGrid(this.app.locate(finalPos))});
                    this.edges.push(loop);
                    this.selection = [loop];
                } else {
                    if (element instanceof Vertex) {
                        this.edges.push(new Edge({v1: this.dragState.drawFromVertex, v2: element}));
                        this.selection = [element];
                    } else if (element instanceof Edge && !element.isLoop()) {
                        let pos = this.app.locate(finalPos);
                        let v2 = this.splitEdgeAt(element, pos);
                        this.edges.push(new Edge({v1: this.dragState.drawFromVertex, v2}));
                    } else {
                        let pos = this.snapToGrid(this.app.locate(finalPos));
                        // Prevent creating duplicate vertices in the same position (e.g. when grid snapping is enabled)
                        let v2 = this.vertices.findLast(vertex => pos.equals(vertex));
                        if (!v2) {
                            v2 = new Vertex(pos);
                            this.vertices.push(v2);
                        }
                        this.edges.push(new Edge({v1: this.dragState.drawFromVertex, v2}));
                        this.selection = [v2];
                    }
                }
            }
        }
        else if (this.app.tool === Tools.CAPTURE && this.captureArea && this.dragState.resizeBoxRegion) {
            this.captureArea = this.captureArea.normalized();
            if (this.captureArea.w < 1) {
                this.captureArea.w = 1;
                if (this.dragState.resizeBoxRegion & BoxRegion.NEGATIVE_X) {
                    this.captureArea.x -= 1;
                }
            }
            if (this.captureArea.h < 1) {
                this.captureArea.h = 1;
                if (this.dragState.resizeBoxRegion & BoxRegion.NEGATIVE_Y) {
                    this.captureArea.y -= 1;
                }
            }
        }
        else if (this.dragState.button !== 2 && this.app.tool !== Tools.MOVE && !this.dragState.elements.length) {
            if (!this.app.shiftKey) {
                this.selection = [];
            }
            if (!revert) {
                let selectBox = new Rect(this.dragState.x, this.dragState.y, dx, dy).located(this.app.view).normalized();

                let toSelect: (Vertex | Edge)[] = this.vertices.filter(vertex => {
                    // Check if the selectBox intersects the bounding box of the vertex
                    return selectBox.intersects(new Rect(vertex.x - vertex.r, vertex.y - vertex.r, 2 * vertex.r, 2 * vertex.r));
                });
                toSelect.push(...this.edges.filter(edge => {
                    if (!edge.v1 || !edge.v2) {
                        return false;
                    }
                    // If one endpoint is contained, it is guaranteed that the selection box intersects the edge
                    if (selectBox.contains(edge.v1) || selectBox.contains(edge.v2)) {
                        return true;
                    }
                    else if (edge.cp && edge.v1 !== edge.v2) { // Curved edge
                        // Check if the selection box intersects the curve
                        let minX = Math.min(edge.v1.x, edge.cp.x, edge.v2.x);
                        let maxX = Math.max(edge.v1.x, edge.cp.x, edge.v2.x);
                        let minY = Math.min(edge.v1.y, edge.cp.y, edge.v2.y);
                        let maxY = Math.max(edge.v1.y, edge.cp.y, edge.v2.y);
                        // If the curve's bounding box doesn't intersect, we can skip further checks
                        if (!selectBox.intersects(new Rect(minX, minY, maxX - minX, maxY - minY))) {
                            return false;
                        }
                        let v1 = new Vector2(edge.v1);
                        let v2 = new Vector2(edge.v2);
                        for (let t = 0; t <= 1; t += config.curveSamplingInterval) {
                            if (selectBox.contains(quadraticCurve(t, v1, edge.cp, v2))) {
                                return true;
                            }
                        }
                        return false;
                    }
                    else if (edge.cp && edge.v1 === edge.v2) { // Edge loop
                        // Check if the selection box intersects the loop
                        let center = edge.cp.add(edge.v1).mul(0.5);
                        let radius = 0.5 * Math.hypot(edge.cp.x - edge.v1.x, edge.cp.y - edge.v1.y);
                        // If the loop's bounding box doesn't intersect, we can skip further checks
                        if (!selectBox.intersects(new Rect(center.x - radius, center.y - radius, 2 * radius, 2 * radius))) {
                            return false;
                        }
                        let distX = Math.max(Math.abs(center.x - selectBox.cx) - 0.5 * selectBox.w, 0);
                        let distY = Math.max(Math.abs(center.y - selectBox.cy) - 0.5 * selectBox.h, 0);
                        return distX * distX + distY * distY <= radius * radius && (
                            Math.hypot(selectBox.x - center.x, selectBox.y - center.y) >= radius
                            || Math.hypot(selectBox.xw - center.x, selectBox.y - center.y) >= radius
                            || Math.hypot(selectBox.xw - center.x, selectBox.yh - center.y) >= radius
                            || Math.hypot(selectBox.x - center.x, selectBox.yh - center.y) >= radius
                        );
                    }
                    else { // Straight edge
                        // Check if the selection box intersects the line
                        return linesIntersect(edge.v1, edge.v2, selectBox.xy, selectBox.xwy)
                            || linesIntersect(edge.v1, edge.v2, selectBox.xwy, selectBox.xwyh)
                            || linesIntersect(edge.v1, edge.v2, selectBox.xwyh, selectBox.xyh)
                            || linesIntersect(edge.v1, edge.v2, selectBox.xyh, selectBox.xy);
                    }
                }));
                // Ensure we don't end up with any duplicate elements
                this.selection.push(...toSelect.filter(element => !this.selection.includes(element)));
            }

            if (this.app.tool === Tools.ERASE) {
                this.deleteSelection();
            }
        }

        this.dragState = null;
        return true;
    }

    handleDragCancel(event: ApperDragEvent): boolean {
        if (!this.dragState) {
            return false;
        }

        for (let { element, index } of this.dragState.elements) {
            let vertex, edge;
            if (element instanceof Vertex && (vertex = this.vertices[index])) {
                if (this.app.tool !== Tools.DRAW || !this.dragState.drawFromVertex) {
                    vertex.x = element.x;
                    vertex.y = element.y;
                }
            } else if (element instanceof Edge && (edge = this.edges[index])) {
                edge.cp = element.cp;
            }
        }

        this.app.view.center.set(this.dragState.view.center);
        this.app.view.zoom = this.dragState.view.zoom;
        this.vertices = this.dragState.prevVertices;
        this.edges = this.dragState.prevEdges;
        this.selection = this.dragState.prevSelection;
        this.captureArea = this.dragState.captureArea;

        this.dragState = null;
        return true;
    }

    handleWheel(event: ApperWheelEvent): boolean {
        if (event.dy === 0) {
            return false;
        }
        this.app.view.changeZoom(-event.dy * config.scrollZoomMultiplier, this.app.hoverPos || undefined);
        return true;
    }

    handleKeyDown(event: ApperKeyEvent): boolean {
        // TODO: better
        switch (event.key.toLowerCase()) {
            case "v":
                this.app.tool = Tools.SELECT;
                return true;
            case "m":
                this.app.tool = Tools.MOVE;
                return true;
            case "d":
                this.app.tool = Tools.DRAW;
                return true;
            case "x":
                this.app.tool = Tools.ERASE;
                return true;
            case "s":
                this.app.tool = this.app.ctrlKey ? Tools.SAVE : Tools.STYLE;
                return true;
            case "g":
                this.app.tool = Tools.GRID;
                return true;
            case "o":
                if (this.app.ctrlKey) {
                    this.app.tool = Tools.LOAD;
                    return true;
                }
                return false;
            case "h":
                this.app.tool = Tools.HELP;
                return true;
            case "a":
                if (this.app.ctrlKey) {
                    if (this.app.shiftKey) {
                        this.deselectAll();
                    } else {
                        this.selectAll();
                    }
                    return true;
                }
                return false;
            case "escape":
                this.deselectAll();
                return true;
            case "backspace":
            case "delete":
                return this.deleteSelection();
            case ".":
                if (!this.dragState) {
                    this.centerView(this.selection.length > 0 ? this.selection : this.allElements());
                }
                return true;
            case "+":
            case "=":
                this.app.view.changeZoom(config.keyZoomAmount);
                return true;
            case "-":
            case "_":
                this.app.view.changeZoom(-config.keyZoomAmount);
                return true;
            case "0":
                this.app.view.zoom = 1;
                return true;
            default:
                return false;
        }
    }

    snapToGrid(pos: Vector2Like): Vector2 {
        if (this.grid_enableGrid.checked) {
            let xStep = this.grid_gridStepX.value;
            let yStep = this.grid_gridStepY.value;
            return new Vector2(Math.round(pos.x / xStep) * xStep, Math.round(pos.y / yStep) * yStep);
        } else {
            return new Vector2(pos);
        }
    }

    splitEdgeAt(edge: Edge, cursorPos: Vector2): Vertex {
        if (!edge.v1 || !edge.v2) {
            throw new Error("Edge to split is missing vertices!");
        }
        let newVertex = new Vertex(cursorPos);
        this.vertices.push(newVertex);

        let other: Edge;
        {
            // Surely there is an easier way to do this in TypeScript...
            let { cp, ...omitCp } = edge;
            let otherData: EdgeDescriptor = { ...omitCp, v1: newVertex, v2: edge.v2 };
            if (cp) {
                otherData.cp = cp;
            }
            other = new Edge(otherData);
        }

        let p0 = new Vector2(edge.v1);
        let p1 = new Vector2(edge.v2);
        if (edge.cp) {
            // Find closest point on curve
            let cp = edge.cp.copy();
            let [pointNearest, tNearest] = nearestOnQuadraticCurve(p0, cp, p1, cursorPos);
            newVertex.x = pointNearest.x;
            newVertex.y = pointNearest.y;
            edge.cp = new Vector2(tNearest * cp.x + (1 - tNearest) * p0.x, tNearest * cp.y + (1 - tNearest) * p0.y);
            other.cp = new Vector2(tNearest * p1.x + (1 - tNearest) * cp.x, tNearest * p1.y + (1 - tNearest) * cp.y);
        } else {
            // Calculate closest point on line segment
            let pointNearest = nearestOnLineSegment(p0, p1, cursorPos)[0];
            newVertex.x = pointNearest.x;
            newVertex.y = pointNearest.y;
        }
        // Split edge at the new vertex
        edge.v2 = newVertex;
        this.edges.push(other);
        return newVertex;
    }

    elementAt(screenPos: Vector2, includeEdges: boolean = true): Vertex | Edge | null {
        if (screenPos.isNaN()) {
            return null;
        }

        for (let i = this.vertices.length - 1; i >= 0; i--) {
            let vertex = this.vertices[i]!;
            let selected = this.selection.includes(vertex);
            if (vertex.contains(this.app.ctx, this.app.view, screenPos, selected)) {
                return vertex;
            }
        }

        if (includeEdges) {
            for (let i = this.edges.length - 1; i >= 0; i--) {
                let edge = this.edges[i]!;
                let selected = this.selection.includes(edge);
                let showControls = selected && this.selection.length === 1;
                if (edge.contains(this.app.ctx, this.app.view, screenPos, selected, showControls)) {
                    return edge;
                }
            }
        }

        return null;
    }

    elementAtCursor(): Vertex | Edge | null {
        return this.app.hoverPos && (this.elementAt(this.app.hoverPos) || (
            this.grid_enableGrid.checked
                ? this.elementAt(this.app.transform(this.snapToGrid(this.app.locate(this.app.hoverPos))), false)
                : null
        ));
    }

    selectAll(): void {
        this.selection = this.allElements();
    }

    deselectAll(): void {
        this.selection = [];
    }

    deleteSelection(): boolean {
        if (this.selection.length === 0) {
            return false;
        }

        this.selection.forEach(selected => {
            if (selected instanceof Vertex) {
                this.vertices.splice(this.vertices.indexOf(selected), 1);
                this.edges = this.edges.filter(edge => edge.v1 !== selected && edge.v2 !== selected);
            } else if (this.edges.includes(selected)) {
                this.edges.splice(this.edges.indexOf(selected), 1);
            }
        });
        this.selection = [];

        return true;
    }

    getBoundingBox(elements: (Vertex | Edge)[]): Rect | null {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        elements.forEach(element => {
            let margin = element.margin();

            if (element instanceof Vertex) {
                minX = Math.min(minX, element.x - margin);
                minY = Math.min(minY, element.y - margin);
                maxX = Math.max(maxX, element.x + margin);
                maxY = Math.max(maxY, element.y + margin);
            }
            else if (element instanceof Edge) {
                if (!element.cp) {
                    // Straight edge
                    minX = Math.min(minX, element.v1.x - margin, element.v2.x - margin);
                    minY = Math.min(minY, element.v1.y - margin, element.v2.y - margin);
                    maxX = Math.max(maxX, element.v1.x + margin, element.v2.x + margin);
                    maxY = Math.max(maxY, element.v1.y + margin, element.v2.y + margin);
                }
                else if (element.v1 !== element.v2) {
                    // Curved edge
                    if (element.cp.x < Math.min(element.v1.x, element.v2.x) || element.cp.x > Math.max(element.v1.x, element.v2.x)) {
                        let vertexX = quadraticCurveVertexX(element.v1, element.cp, element.v2);
                        minX = Math.min(minX, vertexX - margin);
                        maxX = Math.max(maxX, vertexX + margin);
                    }
                    if (element.cp.y < Math.min(element.v1.y, element.v2.y) || element.cp.y > Math.max(element.v1.y, element.v2.y)) {
                        let vertexY = quadraticCurveVertexY(element.v1, element.cp, element.v2);
                        minY = Math.min(minY, vertexY - margin);
                        maxY = Math.max(maxY, vertexY + margin);
                    }
                }
                else {
                    // Edge loop
                    let center = element.cp.add(element.v1).mul(0.5);
                    let radius = 0.5 * Math.hypot(element.cp.x - element.v1.x, element.cp.y - element.v1.y) + margin;
                    minX = Math.min(minX, center.x - radius);
                    minY = Math.min(minY, center.y - radius);
                    maxX = Math.max(maxX, center.x + radius);
                    maxY = Math.max(maxY, center.y + radius);
                }
            }
        });

        if (!isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) {
            // Usually in this case the elements array is empty, so there is no
            // bounding box.
            return null;
        }

        minX = Math.floor(minX);
        minY = Math.floor(minY);
        maxX = Math.ceil(maxX);
        maxY = Math.ceil(maxY);

        return new Rect(minX, minY, maxX - minX, maxY - minY);
    }

    centerView(elements: (Vertex | Edge)[]): void {
        let bounds = this.getBoundingBox(elements);
        this.app.view.center.set(bounds ? bounds.center : 0);

        this.app.redraw();
    }

    getResizeBoxRegion(): BoxRegion | null {
        if (this.captureArea === null) return null;

        let area = this.captureArea.transformed(this.app.view);
        let broadArea = new Rect(
            area.x - config.resizeProximityPixels,
            area.y - config.resizeProximityPixels,
            area.w + 2 * config.resizeProximityPixels,
            area.h + 2 * config.resizeProximityPixels,
        );

        if (this.app.hoverPos && broadArea.contains(this.app.hoverPos)) {
            let de = Math.abs(area.xw - this.app.hoverPos.x);
            let dw = Math.abs(area.x - this.app.hoverPos.x);
            let ds = Math.abs(area.yh - this.app.hoverPos.y);
            let dn = Math.abs(area.y - this.app.hoverPos.y);
            let region = BoxRegion.NONE;
            if (de <= config.resizeProximityPixels && de < dw) {
                region |= BoxRegion.POSITIVE_X;
            }
            if (dw <= config.resizeProximityPixels && dw < de) {
                region |= BoxRegion.NEGATIVE_X;
            }
            if (ds <= config.resizeProximityPixels && ds < dn) {
                region |= BoxRegion.POSITIVE_Y;
            }
            if (dn <= config.resizeProximityPixels && dn < ds) {
                region |= BoxRegion.NEGATIVE_Y;
            }
            return region === BoxRegion.NONE ? BoxRegion.INTERNAL_ALL : region;
        }
        else {
            return BoxRegion.EXTERNAL;
        }
    }

    loadFromURL(url: string): void {
        this.app.title = "Loading...";

        let fullURL = url.startsWith("examples") ? `${import.meta.env.BASE_URL}${url}.json` : url;

        fetch(fullURL)
            .then(response => response.json(), error => {
                if (error instanceof TypeError) {
                    error.message = "The graph URL could not be accessed.";
                }
                throw error;
            })
            .then(data => {
                let searchParams = new URLSearchParams(window.location.search)
                searchParams.set("src", url);
                window.history.pushState(null, "", window.location.pathname + "?" + searchParams.toString());
                this.loadFromData(data);
                this.app.showMessage("Successfully loaded the graph.", 3);
            })
            .catch(error => {
                if (error instanceof SyntaxError) {
                    error.message = "The graph at this URL could not be read.";
                }
                let message = error.message || "An error occurred while loading the graph.";
                this.app.showError(message);
                this.app.title = this.app.defaultTitle();
                console.error(error);
            });
    }

    loadFromFile(file: File): void {
        this.app.title = "Loading...";

        let reader = new FileReader();
        reader.addEventListener("loadend", () => {
            if (reader.error) {
                this.app.showError("The selected file could not be opened.");
                this.app.title = this.app.defaultTitle();
                console.error(reader.error);
            } else {
                try {
                    if (reader.result === null) {
                        throw new Error("reader.result is somehow null!");
                    }
                    let data = JSON.parse(reader.result as string);
                    this.loadFromData(data);
                    this.app.showMessage("Successfully loaded the graph.", 3);
                } catch (error) {
                    this.app.showError("An error occurred while loading the graph.");
                    this.app.title = this.app.defaultTitle();
                    console.error(error);
                }
            }
        }, { once: true });
        reader.readAsText(file);
    }

    loadFromData(data: unknown): void {
        let graph = graphSchema.parse(data);
        let version = Math.max(0, graph.version || 0);

        this.app.title = graph.title || this.app.defaultTitle();

        this.app.view.cx = graph.view?.x ?? 0;
        this.app.view.cy = graph.view?.y ?? 0;
        this.app.view.zoom = graph.view?.zoom ?? 1;

        this.grid_showAxes.checked = !!graph.settings?.enableAxes;
        this.grid_enableGrid.checked = !!graph.settings?.enableGrid;
        this.grid_gridStepX.value = graph.settings?.gridStepX ?? config.defaults.grid.stepX;
        this.grid_gridStepY.value = graph.settings?.gridStepY ?? config.defaults.grid.stepY;

        this.vertices = graph.vertices ? graph.vertices.map(vertex => new Vertex({
            ...vertex,
            shape: typeof vertex.shape === "number" ? getVertexShapeByID(vertex.shape) : undefined,
        })) : [];
        this.edges = graph.edges ? graph.edges.map(edge => {
            let v1 = this.vertices[edge.v1];
            let v2 = this.vertices[edge.v2];
            if (!v1 || !v2) {
                throw new Error(`Invalid vertex reference for edge! v1=${edge.v1}, v2=${edge.v2}`);
            }
            let { cp, ...omitCp } = edge;
            let edgeData: EdgeDescriptor = { ...omitCp, v1, v2 };
            if (cp) {
                edgeData.cp = new Vector2(cp[0], cp[1]);
            }
            return new Edge(edgeData);
        }) : [];

        this.app.redraw();
    }

    getGraphData(): string {
        let vertices = this.vertices.map(vertex => ({
            x: vertex.x,
            y: vertex.y,
            r: vertex.r === config.defaults.vertex.radius ? undefined : vertex.r,
            fill: vertex.fill === config.defaults.vertex.color ? undefined : vertex.fill,
            stroke: vertex.stroke === config.defaults.vertex.outlineColor ? undefined : vertex.stroke,
            lineWidth: vertex.lineWidth === config.defaults.vertex.outlineWidth ? undefined : vertex.lineWidth,
            lineDash: !vertex.lineDash.length ? undefined : vertex.lineDash.slice(),
            shape: vertex.shape.id === 0 ? undefined : vertex.shape.id,
        }));

        let edges = this.edges.map(edge => ({
            v1: edge.v1 && this.vertices.indexOf(edge.v1),
            v2: edge.v2 && (this.vertices.indexOf(edge.v2)),
            cp: edge.cp === null ? undefined : [edge.cp.x, edge.cp.y],
            stroke: edge.stroke === config.defaults.edge.color ? undefined : edge.stroke,
            lineWidth: edge.lineWidth === config.defaults.edge.width ? undefined : edge.lineWidth,
            lineDash: !edge.lineDash.length ? undefined : edge.lineDash.slice(),
            directed: !edge.directed ? undefined : edge.directed,
            arrowAngle: edge.arrowAngle === config.defaults.edge.arrowAngle ? undefined : edge.arrowAngle,
            arrowLength: edge.arrowLength === config.defaults.edge.arrowLength ? undefined : edge.arrowLength,
        }));

        return JSON.stringify({
            version: config.currentVersion,
            title: this.app.title,
            view: {
                x: this.app.view.cx === 0 ? undefined : this.app.view.cx,
                y: this.app.view.cy === 0 ? undefined : this.app.view.cy,
                zoom: this.app.view.zoom === 1 ? undefined : this.app.view.zoom,
            },
            settings: {
                enableAxes: this.grid_showAxes.checked || undefined,
                enableGrid: this.grid_enableGrid.checked || undefined,
                gridStepX: this.grid_gridStepX.value === config.defaults.grid.stepX ? undefined : this.grid_gridStepX.value,
                gridStepY: this.grid_gridStepY.value === config.defaults.grid.stepY ? undefined : this.grid_gridStepY.value,
            },
            vertices,
            edges,
        });
    }
}
