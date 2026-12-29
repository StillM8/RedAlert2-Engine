// Test-only shell adapter: retain the real ScoreScreen's HtmlView component
// and props, rendering it with ReactDOM in an asset-free browser fixture.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { HtmlView } from "@/gui/jsx/HtmlView";
import type { JsxElement } from "@/gui/jsx/jsx";

export function makeScoreRenderer(container: HTMLElement) {
    const root = createRoot(container);
    function find(element: JsxElement | unknown): JsxElement | undefined {
        if (!element || typeof element !== "object") return;
        const node = element as JsxElement;
        if (!node.isJsxElement) return;
        if (node.type === HtmlView) return node;
        const children = Array.isArray(node.props.children) ? node.props.children : [node.props.children];
        for (const child of children) {
            const result = find(child);
            if (result) return result;
        }
    }
    return { render(element: JsxElement) {
        const view = find(element);
        if (!view?.props?.component) throw new Error("ScoreScreen did not render its HtmlView");
        flushSync(() => root.render(React.createElement(view.props.component, view.props.props)));
        return [{}];
    } };
}
