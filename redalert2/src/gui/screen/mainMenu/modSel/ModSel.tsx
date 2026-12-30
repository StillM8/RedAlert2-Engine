import React, { useRef, useEffect } from "react";
import { List, ListItem } from "@/gui/component/List";
import { ModDetailsPane } from "@/gui/screen/mainMenu/modSel/ModDetailsPane";
import { ModStatus } from "./ModStatus";
import type { ModCompatibilityScan, ModScanReference } from "./ModCompatibilityInventory";
interface Mod {
    id: string;
    name: string;
    supported: boolean;
    status: any;
    meta: any;
}
interface ModSelProps {
    strings: any;
    mods: Mod[] | null;
    activeMod: Mod | null;
    selectedMod: Mod | null;
    compatibilityScan?: ModCompatibilityScan | null;
    onSelectMod: (mod: Mod, doubleClick?: boolean) => void;
}

const statusOf = (support: ModCompatibilityScan["featureUsage"][number]["support"]): "complete" | "partial" | "unsupported" | "unregistered" => {
    if (!support) return "unregistered";
    if (support.implemented && support.parserImplemented && support.runtimeImplemented) return "complete";
    if (support.parserImplemented) return "partial";
    return "unsupported";
};

const statusLabels = {
    complete: "GUI:ModScanComplete",
    partial: "GUI:ModScanPartial",
    unsupported: "GUI:ModScanUnsupported",
    unregistered: "GUI:ModScanUnregistered",
};

const reasonLabels = {
    unreadable: "GUI:ModScanUnreadable",
    limit: "GUI:ModScanLimit",
    ambiguous: "GUI:ModScanAmbiguous",
};

function locationText(reference: ModScanReference): string {
    return `${reference.source}:${reference.line} [${reference.section}] ${reference.key}`;
}

function limitedList(items: string[], strings: any): React.ReactNode {
    const limit = 30;
    return <>
        <ul>{items.slice(0, limit).map((item, index) => <li key={index}>{item}</li>)}</ul>
        {items.length > limit && <div>{strings.get("GUI:ModScanMore")}: {items.length - limit}</div>}
    </>;
}

const renderScanSummary = (scan: ModCompatibilityScan, strings: any): React.ReactElement => {
    if (!scan.available) return <div className="mod-scan mod-scan-empty">{strings.get("GUI:ModScanUnavailable")}</div>;
    const counts = { complete: 0, partial: 0, unsupported: 0, unregistered: 0 };
    for (const usage of scan.featureUsage) counts[statusOf(usage.support)]++;
    const unresolved = scan.featureUsage.filter(usage => statusOf(usage.support) !== "complete");
    return <section className="mod-scan">
        <h3 className="mod-scan-title">{strings.get("GUI:ModScanTitle")}</h3>
        <p>{strings.get("GUI:ModScanScope")}</p>
        {!scan.recursive && <p>{strings.get("GUI:ModScanRootOnly")}</p>}
        {scan.inventoryIncomplete && <p>{strings.get("GUI:ModScanIncomplete")}</p>}
        <ul className="mod-scan-list">
            {Object.entries(counts).map(([status, count]) => <li key={status}>{strings.get(statusLabels[status as keyof typeof statusLabels])}: {count}</li>)}
            <li>{strings.get("GUI:ModScanUnknownKeys")}: {scan.unclassifiedKeys}</li>
            <li>{strings.get("GUI:ModScanSources")}: {scan.sources.length}</li>
        </ul>
        {!scan.sources.length && <p>{strings.get("GUI:ModScanNoLooseInis")}</p>}
        <details><summary>{strings.get("GUI:ModScanEvidence")} ({unresolved.length})</summary>
            <ul className="mod-scan-features">{unresolved.map(usage =>
                <li key={usage.featureId}>
                    <strong>{usage.featureId}</strong> · {strings.get(statusLabels[statusOf(usage.support)])} ({usage.occurrences})
                    {usage.support && <div>{usage.support.description}</div>}
                    {usage.support?.notes && <div className="mod-scan-note">{usage.support.notes}</div>}
                    {usage.references.map((reference, index) => <div className="mod-scan-reference" key={index}>{locationText(reference)}</div>)}
                    {usage.occurrences > usage.references.length && <div>{strings.get("GUI:ModScanMore")}: {usage.occurrences - usage.references.length}</div>}
                </li>)}</ul>
        </details>
        <details><summary>{strings.get("GUI:ModScanUnknownExamples")}</summary>
            <p>{strings.get("GUI:ModScanUnknownNote")}</p>
            {limitedList(scan.unclassifiedExamples.map(ref => locationText(ref) + " (" + ref.occurrences + ")"), strings)}
        </details>
        {!!scan.sources.length && <details><summary>{strings.get("GUI:ModScanSources")} ({scan.sources.length})</summary>
            {limitedList(scan.sources, strings)}</details>}
        {!!scan.unreadSources.length && <details open><summary>{strings.get("GUI:ModScanSkipped")} ({scan.unreadSources.length})</summary>
            {limitedList(scan.unreadSources.map(({path, reason}) => path + " — " + strings.get(reasonLabels[reason])), strings)}</details>}
        <p className="mod-scan-note">{strings.get("GUI:ModScanMixNote")}</p>
        {!!scan.archiveFiles.length && <details><summary>{strings.get("GUI:ModScanArchives")} ({scan.archiveFiles.length})</summary>
            {limitedList(scan.archiveFiles, strings)}</details>}
        {!!scan.nativeFiles.length && <details open><summary>{strings.get("GUI:ModScanNativeFiles")} ({scan.nativeFiles.length})</summary>
            <p>{strings.get("GUI:ModScanNativeNote")}</p>{limitedList(scan.nativeFiles, strings)}</details>}
    </section>;
};

// Only the selection row is a keyboard action. Loading remains the separate
// original-shell action (or the existing pointer double-click shortcut).
export const ModSelectionRow: React.FC<{
    mod: Mod;
    strings: any;
    selected: boolean;
    active: boolean;
    innerRef?: React.Ref<HTMLDivElement>;
    onSelectMod: ModSelProps["onSelectMod"];
}> = ({mod, strings, selected, active, innerRef, onSelectMod}) => (
    <ListItem
        selected={selected}
        innerRef={innerRef}
        role="button"
        aria-pressed={selected}
        tabIndex={0}
        onClick={() => onSelectMod(mod)}
        onDoubleClick={() => onSelectMod(mod, true)}
        onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            if (!event.repeat) onSelectMod(mod);
        }}
        style={{display: "flex"}}
    >
        <div className="mod-name">
            {(active ? "✔ " : "") + mod.name +
                (mod.supported ? "" : ` (${strings.get("GUI:ModUnsupported").toUpperCase()})`)}
        </div>
    </ListItem>
);

export const ModSel: React.FC<ModSelProps> = ({ strings, mods, activeMod, selectedMod, compatibilityScan, onSelectMod, }) => {
    const selectedRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        selectedRef.current?.scrollIntoView();
    }, []);
    return React.createElement("div", { className: "mod-sel-form" }, React.createElement(List, { title: strings.get("GUI:SelectMod"), className: "mod-list" }, mods
        ? mods.map((mod) => {
            const isSelected = mod.id === selectedMod?.id;
            return React.createElement(ModSelectionRow, {
                key: mod.id, mod, strings,
                selected: isSelected,
                active: mod.id === activeMod?.id,
                innerRef: isSelected ? selectedRef : null,
                onSelectMod,
            });
        })
        : React.createElement(ListItem, { style: { textAlign: "center" } }, strings.get("GUI:LoadingEx"))), selectedMod &&
        React.createElement("div", { className: "mod-details-column" },
            React.createElement(ModDetailsPane, {
                modLoaded: activeMod?.id === selectedMod.id,
                modStatus: selectedMod.status,
                modDetails: selectedMod.meta,
                strings: strings,
            }),
            compatibilityScan ? renderScanSummary(compatibilityScan, strings) :
                selectedMod.status !== ModStatus.NotInstalled && !selectedMod.id.startsWith("builtin:") &&
                React.createElement("div", { className: "mod-scan" }, strings.get("GUI:LoadingEx"))));
};
