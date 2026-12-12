import bcModSDK from "bondage-club-mod-sdk";

const mod = bcModSDK.registerMod({
    name: "BCActivityLogger",
    fullName: "BC Activity Logger",
    version: "1.0.0",
});

type LoggedItem = {
    group: string;
    name: string;
    description: string;
    kind: "item" | "clothing";
    data: string;
};
type AppearanceSnapshot = Map<string, LoggedItem>;
type Change = { before?: LoggedItem; after?: LoggedItem };

const snapshots = new Map<number, AppearanceSnapshot>();
let receivingUpdate = 0;
let joiningRoom = false;
let roomGeneration = 0;

const style = document.createElement("style");
style.textContent = `
	#bclog-open { position: fixed; bottom: 12px; left: 12px; z-index: 10000;
		font-size: 24px; cursor: pointer; }
	#bclog-dialog { box-sizing: border-box; width: 90vw; max-width: none; height: 85vh;
		max-height: none; padding: 0; border: 2px solid #55465a; border-radius: 8px;
		background: #fff; color: #222; font: 16px sans-serif; user-select: text; }
	#bclog-dialog:not([open]) { display: none; }
	#bclog-dialog[open] { display: block; }
	#bclog-dialog::backdrop { background: rgba(0, 0, 0, .65); }
	#bclog-header { display: flex; align-items: center; justify-content: space-between;
		padding: 12px 20px; border-bottom: 1px solid #ccc; }
	#bclog-header h2 { margin: 0; font-size: 22px; }
	#bclog-close { font-size: 28px; line-height: 1; cursor: pointer; }
	#bclog-entries { height: calc(100% - 65px); overflow: auto; padding: 0 20px; }
	#bclog-entries details { padding: 12px 0; border-bottom: 1px solid #ddd; }
	#bclog-entries summary { cursor: pointer; }
	#bclog-entries pre { white-space: pre-wrap; overflow-wrap: anywhere; }
`;
document.head.append(style);

const openButton = document.createElement("button");
openButton.id = "bclog-open";
openButton.type = "button";
openButton.textContent = "🪵";
openButton.title = "Open room activity log";
openButton.setAttribute("aria-label", openButton.title);
openButton.hidden = true;

const dialog = document.createElement("dialog");
dialog.id = "bclog-dialog";
dialog.setAttribute("aria-labelledby", "bclog-title");
dialog.innerHTML = `<div id="bclog-header"><h2 id="bclog-title">Room activity log</h2><button id="bclog-close" type="button" aria-label="Close activity log">×</button></div><div id="bclog-entries"><p id="bclog-empty">No item or clothing changes recorded in this room yet.</p></div>`;
document.body.append(openButton, dialog);
const entries = dialog.querySelector<HTMLDivElement>("#bclog-entries")!;
const empty = dialog.querySelector<HTMLParagraphElement>("#bclog-empty")!;
const closeButton = dialog.querySelector<HTMLButtonElement>("#bclog-close")!;
openButton.addEventListener("click", () => dialog.showModal());
closeButton.addEventListener("click", () => dialog.close());
dialog.addEventListener("keydown", (event) => event.stopPropagation());
dialog.addEventListener("keyup", (event) => event.stopPropagation());
openButton.addEventListener("keydown", (event) => event.stopPropagation());
openButton.addEventListener("keyup", (event) => event.stopPropagation());

function snapshot(character: Character): AppearanceSnapshot {
    const result: AppearanceSnapshot = new Map();
    for (const item of character.Appearance) {
        const group = item.Asset.Group;
        if (group.Category !== "Item" && !group.Clothing && !group.Underwear)
            continue;
        const bundle = ServerAppearanceBundle([item])[0];
        result.set(group.Name, {
            group: group.Name,
            name: item.Asset.Name,
            description: item.Asset.Description || item.Asset.Name,
            kind: group.Category === "Item" ? "item" : "clothing",
            data: JSON.stringify(bundle, null, 2),
        });
    }
    return result;
}

function seed(character: Character): void {
    if (character.MemberNumber != null) {
        snapshots.set(character.MemberNumber, snapshot(character));
    }
}

function describeMember(memberNumber: number): string {
    const character = ChatRoomCharacter.find(
        (c) => c.MemberNumber === memberNumber,
    );
    return character
        ? `${character.Name} (#${memberNumber})`
        : `#${memberNumber}`;
}

function record(character: Character, source: number, group?: string): void {
    const memberNumber = character.MemberNumber;
    if (memberNumber == null) return;
    const previous = snapshots.get(memberNumber);
    const current = snapshot(character);
    if (!previous) {
        snapshots.set(memberNumber, current);
        return;
    }
    const groups = group
        ? [group]
        : Array.from(
              new Set([
                  ...Array.from(previous.keys()),
                  ...Array.from(current.keys()),
              ]),
          );
    const changes: Change[] = [];
    for (const key of groups) {
        const before = previous.get(key);
        const after = current.get(key);
        if (before?.data !== after?.data) changes.push({ before, after });
        if (after) previous.set(key, after);
        else previous.delete(key);
    }
    if (!changes.length) return;

    const counts = {
        itemAdded: 0,
        itemRemoved: 0,
        clothingAdded: 0,
        clothingRemoved: 0,
        modified: 0,
    };
    for (const { before, after } of changes) {
        if (before && after && before.name === after.name) {
            counts.modified++;
        } else {
            if (before)
                counts[
                    before.kind === "item" ? "itemRemoved" : "clothingRemoved"
                ]++;
            if (after)
                counts[after.kind === "item" ? "itemAdded" : "clothingAdded"]++;
        }
    }
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = `${new Date().toLocaleTimeString()} — ${describeMember(source)} → ${describeMember(memberNumber)}: items +${counts.itemAdded}/−${counts.itemRemoved}, clothing +${counts.clothingAdded}/−${counts.clothingRemoved}${counts.modified ? `, ${counts.modified} modified` : ""}`;
    details.append(summary);
    for (const { before, after } of changes) {
        const detail = document.createElement("pre");
        const label = (item: LoggedItem) =>
            `${item.description} (${item.group}/${item.name})`;
        detail.textContent = [
            before
                ? `Before: ${label(before)}\n${before.data}`
                : "Before: none",
            after ? `After: ${label(after)}\n${after.data}` : "After: none",
        ].join("\n");
        details.append(detail);
    }
    empty.hidden = true;
    entries.prepend(details);
}

function updateVisibility(): void {
    const visible = !!ChatRoomData && CurrentScreen === "ChatRoom";
    openButton.hidden = !visible;
    if (!visible && dialog.open) dialog.close();
}

function resetLog(): void {
    roomGeneration++;
    joiningRoom = false;
    snapshots.clear();
    entries.replaceChildren(empty);
    empty.hidden = false;
}

mod.hookFunction("ChatRoomRun", 0, (args, next) => {
    if (!joiningRoom && ChatRoomData) {
        for (const character of ChatRoomCharacter) {
            if (
                character.MemberNumber != null &&
                !snapshots.has(character.MemberNumber)
            )
                seed(character);
        }
    }
    updateVisibility();
    return next(args);
});

mod.hookFunction("ChatRoomSync", 0, (args, next) => {
    if (
        ChatRoomData ||
        !args[0] ||
        typeof args[0].SourceMemberNumber !== "number"
    )
        return next(args);
    resetLog();
    joiningRoom = true;
    const generation = roomGeneration;
    const result = next(args);
    // The game returns a promise here, although older bc-stubs declare this function as void.
    Promise.resolve(result).then(
        () => {
            if (generation !== roomGeneration) return;
            joiningRoom = false;
            if (ChatRoomData) {
                for (const character of ChatRoomCharacter) {
                    if (
                        character.MemberNumber != null &&
                        !snapshots.has(character.MemberNumber)
                    )
                        seed(character);
                }
            }
        },
        (error: unknown) => {
            if (generation !== roomGeneration) return;
            joiningRoom = false;
            console.error(
                "BC Activity Logger: room initialization failed",
                error,
            );
        },
    );
    return result;
});

mod.hookFunction("CommonSetScreen", 0, (args, next) => {
    const result = next(args);
    updateVisibility();
    return result;
});

mod.hookFunction("ChatRoomLeave", 0, (args, next) => {
    const result = next(args);
    resetLog();
    updateVisibility();
    return result;
});

mod.hookFunction("ChatRoomSyncMemberJoin", 0, (args, next) => {
    const result = next(args);
    const character = ChatRoomCharacter.find(
        (c) => c.MemberNumber === args[0]?.Character?.MemberNumber,
    );
    if (ChatRoomData && character) seed(character);
    return result;
});

mod.hookFunction("ChatRoomSyncMemberLeave", 0, (args, next) => {
    const result = next(args);
    if (args[0]) snapshots.delete(args[0].SourceMemberNumber);
    return result;
});

mod.hookFunction("ChatRoomSyncCharacter", 0, (args, next) => {
    const number = args[0]?.Character?.MemberNumber;
    const hadCharacter = ChatRoomCharacter.some(
        (c) => c.MemberNumber === number,
    );
    const before = ChatRoomCharacter.find((c) => c.MemberNumber === number);
    if (ChatRoomData && before && number != null && !snapshots.has(number))
        seed(before);
    receivingUpdate++;
    let result: ReturnType<typeof next>;
    try {
        result = next(args);
    } finally {
        receivingUpdate--;
    }
    const character = ChatRoomCharacter.find((c) => c.MemberNumber === number);
    if (
        ChatRoomData &&
        character &&
        typeof args[0]?.SourceMemberNumber === "number"
    ) {
        if (hadCharacter) record(character, args[0].SourceMemberNumber);
        else seed(character);
    }
    return result;
});

mod.hookFunction("ChatRoomSyncSingle", 0, (args, next) => {
    const number = args[0]?.Character?.MemberNumber;
    const before = ChatRoomCharacter.find((c) => c.MemberNumber === number);
    if (ChatRoomData && before && number != null && !snapshots.has(number))
        seed(before);
    receivingUpdate++;
    let result: ReturnType<typeof next>;
    try {
        result = next(args);
    } finally {
        receivingUpdate--;
    }
    const character = ChatRoomCharacter.find((c) => c.MemberNumber === number);
    if (
        ChatRoomData &&
        character &&
        typeof args[0]?.SourceMemberNumber === "number"
    )
        record(character, args[0].SourceMemberNumber);
    return result;
});

mod.hookFunction("ChatRoomSyncItem", 0, (args, next) => {
    const number = args[0]?.Item?.Target;
    const before = ChatRoomCharacter.find((c) => c.MemberNumber === number);
    if (ChatRoomData && before && number != null && !snapshots.has(number))
        seed(before);
    receivingUpdate++;
    let result: ReturnType<typeof next>;
    try {
        result = next(args);
    } finally {
        receivingUpdate--;
    }
    const character = ChatRoomCharacter.find((c) => c.MemberNumber === number);
    if (
        ChatRoomData &&
        character &&
        typeof args[0]?.Source === "number" &&
        typeof args[0]?.Item?.Group === "string"
    )
        record(character, args[0].Source);
    return result;
});

mod.hookFunction("ChatRoomCharacterItemUpdate", 0, (args, next) => {
    const [character, requestedGroup] = args;
    const group = requestedGroup ?? character.FocusGroup?.Name;
    const shouldRecord =
        !receivingUpdate &&
        !!ChatRoomData &&
        ServerPlayerIsInChatRoom() &&
        (character.IsPlayer() || character.IsOnline()) &&
        !!group;
    const result = next(args);
    if (shouldRecord) record(character, Player.MemberNumber, group);
    return result;
});

mod.hookFunction("ChatRoomCharacterUpdate", 0, (args, next) => {
    const shouldRecord =
        !receivingUpdate &&
        !!ChatRoomData &&
        ServerPlayerIsInChatRoom() &&
        ChatRoomAllowCharacterUpdate;
    const result = next(args);
    if (shouldRecord) record(args[0], Player.MemberNumber);
    return result;
});

if (ChatRoomData) {
    for (const character of ChatRoomCharacter) seed(character);
}
updateVisibility();
