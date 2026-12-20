/**
 * A host folder mounted as WIN1_, and the QL.META text file that holds the
 * QDOS header fields a host file cannot store. Browser promises stay in this
 * module; the drive calls back.
 */

/** Root file the guest never sees. Its text lists only files that need header fields. */
export const metaName = "QL.META";

/** Bound a single guest file to the size of the largest new WIN1 image. */
export const maxFileBytes = 16 * 1024 * 1024;

/** QDOS seconds are counted from 1961-01-01, 283996800 seconds before Unix. */
export const qdosEpochSeconds = 283996800;

const metaHeader = [
    "# QL.META — QDOS fields this folder cannot store in the files themselves.",
    "# Paths are host-relative, with / between directories. Quote a path that",
    "# contains a space, a quote, or a leading #. \\\\ and \\\" escape inside quotes.",
    "# type is the type byte. data is the long at header offset 6 (dataspace for",
    "# an executable). extra is the long at offset 10.",
    "",
];

/**
 * One QDOS header's fields that are not the file's bytes. `date` and `backup`
 * are QDOS seconds, or null when they should follow the host modification time.
 *
 * @typedef {{
 *   type: number,
 *   data: number,
 *   extra: number,
 *   access: number,
 *   ver: number,
 *   date: number | null,
 *   backup: number | null,
 * }} MetaFields
 */

/**
 * Comment and blank lines kept from QL.META, and the last fields for each path.
 *
 * @typedef {{
 *   lines: string[],
 *   map: Map<string, MetaFields>,
 * }} MetaText
 *
 * @typedef {{path: string, before: MetaFields | undefined, after: MetaFields | undefined}} MetaChange
 */

/**
 * A name returned by a directory listing.
 *
 * @typedef {{
 *   kind: "file" | "directory",
 *   name: string,
 *   size: number,
 *   mtimeMs: number,
 * }} HostEntry
 */

/**
 * Callback access to one host folder. Paths are relative, with `/` between
 * directories, and `""` is the folder itself. A missing file is a null read,
 * not an error. `mtimeMs` is the host modification time, or 0 when it is unknown.
 *
 * @typedef {{
 *   list: function(string, function(string | null, HostEntry[] | null): void): void,
 *   read: function(string, function(string | null, Uint8Array | null, number): void): void,
 *   write: function(string, Uint8Array, function(string | null): void): void,
 *   remove: function(string, function(string | null): void): void,
 *   mkdir: function(string, function(string | null): void): void,
 *   move: function(string, string, function(string | null): void): void,
 * }} HostStore
 */

/**
 * Explain why a folder cannot be chosen here, or return "" when it can.
 * Chrome leaves the picker out of pages that are not secure, so that is
 * checked first.
 *
 * @returns {string}
 */
export function availability() {
    if (typeof window === "undefined") {
        return "Choosing a folder needs a browser page.";
    }
    if (!window.isSecureContext) {
        return "Choosing a folder needs a page served over https:// or from localhost.";
    }
    if (window.showDirectoryPicker === undefined) {
        return "This browser cannot mount a folder; use Chrome, Edge, or Opera.";
    }
    return "";
}

/**
 * Ask the user for a readable and writable folder. This must run from a click.
 * A closed chooser reports neither an error nor a handle.
 *
 * @param {function(string | null, FileSystemDirectoryHandle | null): void} onDone
 */
export function pick(onDone) {
    const choose = window.showDirectoryPicker;
    if (choose === undefined) {
        onDone("This browser cannot mount a folder; use Chrome, Edge, or Opera.", null);
        return;
    }
    choose.call(window, {mode: "readwrite"}).then(
        function (dir) {
            onDone(null, dir);
        },
        function (ex) {
            if (ex instanceof Error && ex.name === "AbortError") {
                onDone(null, null);
                return;
            }
            onDone(browserError("Could not choose a folder", ex), null);
        },
    );
}

/**
 * Take a directory from a drop, when the browser can hand one over. A file
 * drop and a browser without the call report neither an error nor a handle.
 *
 * @param {DataTransferItem | undefined} item
 * @param {function(string | null, FileSystemDirectoryHandle | null): void} onDone
 */
export function directoryFromDrop(item, onDone) {
    if (item === undefined || item.kind !== "file" || item.getAsFileSystemHandle === undefined) {
        onDone(null, null);
        return;
    }
    item.getAsFileSystemHandle().then(
        function (handle) {
            if (handle !== null && handle.kind === "directory") {
                onDone(null, /** @type {FileSystemDirectoryHandle} */ (handle));
                return;
            }
            onDone(null, null);
        },
        function (ex) {
            onDone(browserError("Could not use the dropped folder", ex), null);
        },
    );
}

/**
 * Host-folder operations on a directory handle the user has granted.
 *
 * @param {FileSystemDirectoryHandle} root
 * @returns {HostStore}
 */
export function browserStore(root) {
    return {
        list: listDirectory.bind(null, root),
        read: readFile.bind(null, root),
        write: writeFile.bind(null, root),
        remove: removePath.bind(null, root),
        mkdir: makeDirectory.bind(null, root),
        move: movePath.bind(null, root),
    };
}

/**
 * QDOS time for a host modification time in milliseconds, or 0 when unknown.
 *
 * @param {number} mtimeMs
 * @returns {number}
 */
export function qdosTime(mtimeMs) {
    if (mtimeMs <= 0) {
        return 0;
    }
    return (Math.floor(mtimeMs / 1000) + qdosEpochSeconds) | 0;
}

/**
 * Whether a header date is the host modification time, within two seconds.
 *
 * @param {number} headerDate
 * @param {number} mtimeMs
 * @returns {boolean}
 */
export function qdosTimeMatches(headerDate, mtimeMs) {
    const delta = (headerDate | 0) - qdosTime(mtimeMs);
    return delta >= -2 && delta <= 2;
}

/**
 * Only explicit QDOS fields need a row in QL.META.
 *
 * @param {string} path
 * @param {MetaFields | undefined} fields
 * @returns {string | null}
 */
export function metaLine(path, fields) {
    if (fields === undefined) {
        return null;
    }
    /** @type {string[]} */
    const parts = [];
    if (fields.type !== 0) {
        parts.push("type=" + String(fields.type));
    }
    if (fields.data !== 0) {
        parts.push("data=" + String(fields.data | 0));
    }
    if (fields.extra !== 0) {
        parts.push("extra=" + String(fields.extra | 0));
    }
    if (fields.access !== 0) {
        parts.push("access=" + String(fields.access));
    }
    if (fields.ver !== 0) {
        parts.push("ver=" + String(fields.ver | 0));
    }
    if (fields.date !== null) {
        parts.push("date=" + String(fields.date | 0));
    }
    if (fields.backup !== null) {
        parts.push("backup=" + String(fields.backup | 0));
    }
    if (parts.length === 0) {
        return null;
    }
    return quotePath(path) + " " + parts.join(" ");
}

/**
 * Read QL.META text. Comment and blank lines are kept. The last line for a
 * path wins. A line that is not a comment and not an entry is kept as a
 * comment line so a later rewrite does not drop it.
 *
 * @param {string} text
 * @returns {MetaText}
 */
export function parseMeta(text) {
    /** @type {string[]} */
    const lines = [];
    /** @type {Map<string, MetaFields>} */
    const map = new Map();
    const raw = text.split(/\r?\n/);
    for (let i = 0; i < raw.length; i += 1) {
        const line = raw[i];
        if (i === raw.length - 1 && line === "") {
            continue;
        }
        const trimmed = line.replace(/^[ \t]+/, "");
        if (trimmed === "" || trimmed.startsWith("#")) {
            lines.push(line);
            continue;
        }
        const entry = parseMetaEntry(trimmed);
        if (entry === null) {
            lines.push(line);
            continue;
        }
        map.set(entry.path, entry.fields);
    }
    return {lines, map};
}

/**
 * An absent field record removes the row, as for a delete or the old
 * name of a renamed file.
 *
 * @param {MetaText} meta
 * @param {string} path
 * @param {MetaFields | undefined} fields
 */
export function setMeta(meta, path, fields) {
    if (fields === undefined) {
        meta.map.delete(path);
    } else {
        meta.map.set(path, fields);
    }
}

/**
 * Merge a batch of guest edits into a fresh QL.META. Compare canonical
 * rows so a change in whitespace or field order cannot cause a conflict.
 * Check the entire batch before writing or removing anything.
 *
 * @param {HostStore} store
 * @param {MetaChange[]} changes
 * @param {function(string | null, MetaText | null, boolean): void} onDone
 */
export function saveMeta(store, changes, onDone) {
    store.read(metaName, function (err, bytes) {
        if (err !== null) {
            onDone(err, null, false);
            return;
        }
        const latest = parseMeta(decodeText(bytes));
        let changed = false;
        for (const {path, before, after} of changes) {
            const original = metaLine(path, before);
            const guest = metaLine(path, after);
            const host = metaLine(path, latest.map.get(path));
            if (guest === original || host === guest) {
                continue;
            }
            if (host !== original) {
                let action = "remove the entry";
                if (guest !== null) {
                    action = "set the entry to " + guest;
                }
                onDone("QL.META conflict for " + path + ". To keep the QL edit, " + action + " and retry.", null, false);
                return;
            }
            setMeta(latest, path, after);
            changed = true;
        }
        if (!changed) {
            onDone(null, latest, bytes !== null);
            return;
        }
        const output = metaBytes(latest);
        const done = function (/** @type {string | null} */ writeError) {
            onDone(writeError, latest, output.length !== 0);
        };
        if (output.length === 0) {
            store.remove(metaName, done);
        } else {
            store.write(metaName, output, done);
        }
    });
}

/**
 * Serialize the current metadata in host path order. Remove an empty
 * generated file, but keep the user's comments and unrecognized lines.
 *
 * @param {MetaText} meta
 * @returns {Uint8Array}
 */
export function metaBytes(meta) {
    const paths = [...meta.map.keys()].sort();
    const entries = [];
    for (const path of paths) {
        const line = metaLine(path, meta.map.get(path));
        if (line !== null) {
            entries.push(line);
        }
    }
    if (entries.length === 0) {
        if (meta.lines.length === 0 || meta.lines.join("\n") === metaHeader.join("\n")) {
            return new Uint8Array(0);
        }
        return encodeText(meta.lines.join("\n") + "\n");
    }
    return encodeText(serializeMeta(meta.lines, entries));
}

/**
 * Write QL.META text. `lines` are the kept comments and blanks. `entries` are
 * the file lines, already without defaults. A file that had no comments gains
 * the standard header.
 *
 * @param {string[]} lines
 * @param {string[]} entries
 * @returns {string}
 */
export function serializeMeta(lines, entries) {
    if (lines.length === 0) {
        lines = metaHeader;
    }
    if (lines[lines.length - 1] !== "") {
        lines = lines.concat("");
    }
    return lines.concat(entries, "").join("\n");
}

/**
 * Decode QL.META bytes as UTF-8.
 *
 * @param {Uint8Array | null} bytes
 * @returns {string}
 */
export function decodeText(bytes) {
    if (bytes === null) {
        return "";
    }
    return new TextDecoder().decode(bytes);
}

/**
 * Encode QL.META text as UTF-8.
 *
 * @param {string} text
 * @returns {Uint8Array}
 */
export function encodeText(text) {
    return new TextEncoder().encode(text);
}

/**
 * List one directory, one name at a time. File sizes and modification times
 * come from the file. A directory has no modification time here.
 *
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {function(string | null, HostEntry[] | null): void} onDone
 */
function listDirectory(root, path, onDone) {
    resolveDirectory(root, path, function (err, dir) {
        if (err !== null || dir === null) {
            onDone(err, null);
            return;
        }
        /** @type {HostEntry[]} */
        const entries = [];
        const iterator = dir.entries();
        const pull = function () {
            iterator.next().then(
                function (step) {
                    if (step.done) {
                        onDone(null, entries);
                        return;
                    }
                    const name = step.value[0];
                    const handle = step.value[1];
                    if (handle.kind === "directory") {
                        entries.push({kind: "directory", name, size: 0, mtimeMs: 0});
                        pull();
                        return;
                    }
                    const fileHandle = /** @type {FileSystemFileHandle} */ (handle);
                    fileHandle.getFile().then(
                        function (file) {
                            entries.push({
                                kind: "file",
                                name,
                                size: file.size,
                                mtimeMs: file.lastModified,
                            });
                            pull();
                        },
                        function (ex) {
                            onDone(browserError("Could not read " + name, ex), null);
                        },
                    );
                },
                function (ex) {
                    onDone(browserError("Could not list the folder", ex), null);
                },
            );
        };
        pull();
    });
}

/**
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {function(string | null, Uint8Array | null, number): void} onDone
 */
function readFile(root, path, onDone) {
    resolveFile(root, path, false, function (err, handle) {
        if (err !== null) {
            if (err === missingFile) {
                onDone(null, null, 0);
                return;
            }
            onDone(err, null, 0);
            return;
        }
        if (handle === null) {
            onDone(null, null, 0);
            return;
        }
        handle.getFile().then(
            function (file) {
                if (file.size > maxFileBytes) {
                    onDone("File too large: " + path, null, 0);
                    return;
                }
                file.arrayBuffer().then(
                    function (buf) {
                        onDone(null, new Uint8Array(buf), file.lastModified);
                    },
                    function (ex) {
                        onDone(browserError("Could not read " + path, ex), null, 0);
                    },
                );
            },
            function (ex) {
                onDone(browserError("Could not read " + path, ex), null, 0);
            },
        );
    });
}

/**
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {Uint8Array} bytes
 * @param {function(string | null): void} onDone
 */
function writeFile(root, path, bytes, onDone) {
    resolveFile(root, path, true, function (err, handle) {
        if (err !== null || handle === null) {
            onDone(err ?? "Could not write " + path + ".");
            return;
        }
        handle.createWritable().then(function (writable) {
            return writable.write(bytes.slice()).then(function () {
                return writable.close();
            });
        }).then(
            function () {
                onDone(null);
            },
            function (ex) {
                onDone(browserError("Could not write " + path, ex));
            },
        );
    });
}

/**
 * Remove a file or an empty directory. A name that is already gone is success.
 *
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {function(string | null): void} onDone
 */
function removePath(root, path, onDone) {
    const split = splitPath(path);
    if (split === null) {
        onDone("Could not remove " + path + ".");
        return;
    }
    resolveDirectory(root, split.dir, function (err, dir) {
        if (err === missingFile) {
            onDone(null);
            return;
        }
        if (err !== null || dir === null) {
            onDone(err);
            return;
        }
        dir.removeEntry(split.name).then(
            function () {
                onDone(null);
            },
            function (ex) {
                if (isMissing(ex)) {
                    onDone(null);
                    return;
                }
                onDone(browserError("Could not remove " + path, ex));
            },
        );
    });
}

/**
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {function(string | null): void} onDone
 */
function makeDirectory(root, path, onDone) {
    const split = splitPath(path);
    if (split === null) {
        onDone("Could not create " + path + ".");
        return;
    }
    resolveDirectory(root, split.dir, function (err, dir) {
        if (err !== null || dir === null) {
            onDone(err);
            return;
        }
        dir.getDirectoryHandle(split.name, {create: true}).then(
            function () {
                onDone(null);
            },
            function (ex) {
                onDone(browserError("Could not create " + path, ex));
            },
        );
    });
}

/**
 * Local folder handles need not implement move(). Copy a file to an
 * unused name and remove the source only after the new file is closed.
 *
 * @param {FileSystemDirectoryHandle} root
 * @param {string} from
 * @param {string} to
 * @param {function(string | null): void} onDone
 */
function movePath(root, from, to, onDone) {
    resolveFile(root, to, false, function (err) {
        if (err !== missingFile) {
            onDone(err ?? "File already exists: " + to);
            return;
        }
        readFile(root, from, function (readError, bytes) {
            if (readError !== null || bytes === null) {
                onDone(readError ?? "Could not read " + from + ".");
                return;
            }
            writeFile(root, to, bytes, function (writeError) {
                if (writeError !== null) {
                    onDone(writeError);
                    return;
                }
                removePath(root, from, onDone);
            });
        });
    });
}

/**
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {function(string | null, FileSystemDirectoryHandle | null): void} onDone
 */
function resolveDirectory(root, path, onDone) {
    const parts = pathParts(path);
    const step = function (/** @type {FileSystemDirectoryHandle} */ dir, /** @type {number} */ index) {
        if (index >= parts.length) {
            onDone(null, dir);
            return;
        }
        dir.getDirectoryHandle(parts[index]).then(
            function (next) {
                step(next, index + 1);
            },
            function (ex) {
                if (isMissing(ex)) {
                    onDone(missingFile, null);
                    return;
                }
                onDone(browserError("Could not open " + path, ex), null);
            },
        );
    };
    step(root, 0);
}

/**
 * @param {FileSystemDirectoryHandle} root
 * @param {string} path
 * @param {boolean} create
 * @param {function(string | null, FileSystemFileHandle | null): void} onDone
 */
function resolveFile(root, path, create, onDone) {
    const split = splitPath(path);
    if (split === null) {
        onDone("Could not open " + path + ".", null);
        return;
    }
    resolveDirectory(root, split.dir, function (err, dir) {
        if (err !== null || dir === null) {
            onDone(err, null);
            return;
        }
        dir.getFileHandle(split.name, {create}).then(
            function (handle) {
                onDone(null, handle);
            },
            function (ex) {
                if (isMissing(ex)) {
                    onDone(missingFile, null);
                    return;
                }
                onDone(browserError("Could not open " + path, ex), null);
            },
        );
    });
}

const missingFile = "missing";

/**
 * The directory and the last component of `path`, or null for the root.
 *
 * @param {string} path
 * @returns {{dir: string, name: string} | null}
 */
function splitPath(path) {
    if (path === "") {
        return null;
    }
    const slash = path.lastIndexOf("/");
    return {dir: path.substring(0, slash), name: path.slice(slash + 1)};
}

/**
 * @param {string} path
 * @returns {string[]}
 */
function pathParts(path) {
    if (path === "") {
        return [];
    }
    return path.split("/");
}

/**
 * @param {string} path
 * @returns {string}
 */
function quotePath(path) {
    if (path !== "" && !path.startsWith("#") && !/[ \t"\\=]/.test(path)) {
        return path;
    }
    return "\"" + path.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"") + "\"";
}

/**
 * @param {string} line
 * @returns {{path: string, fields: MetaFields} | null}
 */
function parseMetaEntry(line) {
    let path = "";
    let index = 0;
    if (line.startsWith("\"")) {
        const quoted = readQuoted(line, 1);
        if (quoted === null) {
            return null;
        }
        path = quoted.value;
        index = quoted.next;
    } else {
        const space = line.indexOf(" ");
        if (space < 0) {
            path = line;
            index = line.length;
        } else {
            path = line.slice(0, space);
            index = space;
        }
    }
    if (path === "") {
        return null;
    }
    /** @type {MetaFields} */
    const fields = {type: 0, data: 0, extra: 0, access: 0, ver: 0, date: null, backup: null};
    for (const token of line.slice(index).split(" ")) {
        if (token === "") {
            continue;
        }
        const match = /^([a-z]+)=(-?\d+)$/.exec(token);
        if (match === null || !assignMeta(fields, match[1], Number(match[2]))) {
            return null;
        }
    }
    return {path, fields};
}

/**
 * @param {MetaFields} fields
 * @param {string} key
 * @param {number} value
 * @returns {boolean}
 */
function assignMeta(fields, key, value) {
    switch (key) {
    case "type":
    case "access":
        if (value < 0 || value > 255) {
            return false;
        }
        break;
    case "ver":
        if (value < -0x8000 || value > 0x7FFF) {
            return false;
        }
        break;
    case "data":
    case "extra":
    case "date":
    case "backup":
        if (value < -0x80000000 || value > 0x7FFFFFFF) {
            return false;
        }
        break;
    default:
        return false;
    }
    fields[key] = value;
    return true;
}

/**
 * @param {string} line
 * @param {number} start
 * @returns {{value: string, next: number} | null}
 */
function readQuoted(line, start) {
    let value = "";
    for (let i = start; i < line.length; i += 1) {
        const ch = line.charAt(i);
        if (ch === "\\") {
            i += 1;
            if (i >= line.length) {
                return null;
            }
            value += line.charAt(i);
            continue;
        }
        if (ch === "\"") {
            return {value, next: i + 1};
        }
        value += ch;
    }
    return null;
}

/**
 * @param {unknown} ex
 * @returns {boolean}
 */
function isMissing(ex) {
    return ex instanceof Error && ex.name === "NotFoundError";
}

/**
 * @param {string} action
 * @param {unknown} ex
 * @returns {string}
 */
function browserError(action, ex) {
    if (!(ex instanceof Error) || ex.message === "") {
        return action + ".";
    }
    let message = ex.message;
    if (!message.endsWith(".")) {
        message += ".";
    }
    return action + ". " + message;
}
