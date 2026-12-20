import * as cpu from "./cpu.js";
import * as folder from "./folder.js";

const sectorSize = 512;
const fileHeaderSize = 64;
const headersPerSector = sectorSize / fileHeaderSize;
const maxNameLength = 36;
const channelDataOffset = 0x1E;
const channelDataSize = 130;
const channelNameOffset = 20;
const channelPositionOffset = 2;
const channelEofOffset = 6;
const channelKeyOffset = 72;
const channelDriveOffset = 74;
const channelDirectoryOffset = 76;
const channelOpenOffset = 78;
const channelFileIdOffset = 82;
const qdosChannelMask = 0x00FFFFFE;
const qdosPollMaskOffset = 0x30;
const qdosPdbTableOffset = 0x100;
const qdosPdbTableEntries = 16;
const qdosPdbFileCountOffset = 0x22;
const qdosChannelDriveIdOffset = 0x1D;
const qdosFileChannelListOffset = 0x140;
const qdosReleaseHeapVector = 0xC2;
const qdosUnlinkVector = 0xD4;
const qdosChannelLinkOffset = 0x18;
const qdosChannelAccessOffset = 0x1C;
const qdosPdbDriveNumberOffset = 0x14;
const qdosHeapAllocCall = 0x18;
const qdosLinkFileDriverCall = 0x22;
const guestCallShortLimit = 20000;
const guestCallMediumLimit = 200000;
const romInitOpcode = 0xAAA0;
const originalRomInitOpcode = 0x0C93;
const winTrampolineAddr = 0x1C000;
const winOpcodeBase = 0xAAA1;
const flpTrampolineAddr = 0x1C010;
const flpOpcodeBase = 0xAAA6;
const driverEntryCount = 5;
const driverLinkSize = 38;
const qdosFileLength = 0;
const qdosFileAccess = 4;
const qdosFileType = 5;
const qdosFileData = 6;
const qdosFileExtra = 10;
const qdosFileName = 14;
const qdosFileUpdate = 52;
const folderFlushDelayMs = 200;
const folderRootId = 1;
const fileVersion = 0x38;
const fileIdOffset = 0x3A;
const fileBackupDate = 0x3C;
const directoryType = 0xFF;
const mediumNameSize = 10;
const flpUpdateCountOffset = 0x10;
const winNameLengthOffset = 0x04;
const winNameOffset = 0x06;
const winNameSize = 20;
const winUpdateCheckOffset = 0x1C;
/** SuperBASIC DIR prints the medium sector counts as signed words. */
const qdosMaxSectorCount = 0x7FFF;
const winSectorsPerClusterOffset = 0x22;
const winClusterCountOffset = 0x2A;
const winFreeClusterCountOffset = 0x2C;
const winMapSectorCountOffset = 0x2E;
const winMapCountOffset = 0x30;
const winFirstFreeClusterOffset = 0x32;
const winRootClusterOffset = 0x34;
const winRootLengthOffset = 0x36;
const winFatOffset = 0x40;
const winMinSectorsPerCluster = 4;
const winSectorsPerClusterStep = 0x10000;
/** Sectors of the largest new hard disk whose counts QDOS reports exactly. */
export const maxReportedSectors = qdosMaxSectorCount - qdosMaxSectorCount % winMinSectorsPerCluster;
const flpHeaderIdOffset = 2;
const flpMediumNameOffset = 4;
const flpRandomOffset = 0x0E;
const flpFreeSectorsOffset = 20;
const flpGoodSectorsOffset = 0x16;
const flpTotalSectorsOffset = 24;
const flpSectorsPerTrackOffset = 26;
const flpSectorsPerClusterOffset = 28;
const flpCylindersOffset = 0x1E;
const flpSectorsPerBlockOffset = 32;
const flpRootDirSectorsOffset = 34;
const flpRootDirBytesOffset = 36;
const flpInterleaveOffset = 38;
const flpTrackMapOffset = 40;
const flpTrackMapSize = 36;
const flpSpareOffset = 0x4C;
const flpFileMapOffset = 96;
const flpFileMapSlotSize = 3;
const flpFileMapFree = 0xFD;
const flpFileMapFreeSlot = 0xFDFFFF;
const flpFileMapBlockBits = 12;
const flpFileMapBlockMask = (1 << flpFileMapBlockBits) - 1;
const flpFileMapFirstSpecialId = 0xF80;
const flpSubdirectoryIdBit = 0x800;
const flpMapFileSlot = 0xF80000;
const flpBlankCylinders = 80;
const flpBlankSides = 2;
const flpBlankSectorsPerGroup = 3;
const qerrBf = -5;
const qerrNo = -6;
const qerrNf = -7;
const qerrEx = -8;
const qerrIu = -9;
const qerrEof = -10;
const qerrDf = -11;
const qerrBn = -12;
const qerrBp = -15;
const qerrBm = -16;
const qerrOv = -18;
const qerrNi = -19;
const qerrRo = -20;
const openDelete = -1;
const openOld = 0;
const openShare = 1;
const openNew = 2;
const openOverwrite = 3;
const openDirectory = 4;
const defaultDdTrackMap = Uint8Array.of(
    0, 3, 6, 0x80, 0x83, 0x86, 1, 4,
    7, 0x81, 0x84, 0x87, 2, 5, 8, 0x82,
    0x85, 0x88, 0, 6, 12, 1, 7, 13,
    2, 8, 14, 3, 9, 15, 4, 10,
    16, 5, 11, 17,
);
const defaultHdTrackMap = Uint8Array.of(
    0, 2, 4, 6, 8, 10, 12, 14, 16, 0x80, 0x82, 0x84,
    0x86, 0x88, 0x8A, 0x8C, 0x8E, 0x90, 1, 3, 5, 7, 9, 11,
    13, 15, 17, 0x81, 0x83, 0x85, 0x87, 0x89, 0x8B, 0x8D, 0x8F, 0x91,
);
/** The byte of an IO.SBYTE, passed on as a one-byte write. */
const oneByte = new Uint8Array(1);

let opcodeHooksReady = false;

/**
 * @typedef {import("./cpu.js").Cpu} Cpu
 * @typedef {import("./cpu.js").CpuBus} CpuBus
 */

/**
 * `file` is the QLWA first cluster or the QL5A/QL5B file-map id; `entry` is
 * the header index inside `parent`, or -1 for the root directory itself.
 * A channel's `updated` is the QDOS time of its last write, which becomes the
 * file's update date when it closes, or -1. On a hard disk, `cursor` keeps
 * the last cluster its transfers reached while `cursorCuts` matches the
 * drive's `chainCuts`.
 *
 * @typedef {{parent: number, file: number, entry: number}} FileId
 * @typedef {{
 *   file: FileId,
 *   key: number,
 *   isDirectory: boolean,
 *   position: number,
 *   eof: number,
 *   updated: number,
 *   cursor: {cluster: number, index: number},
 *   cursorCuts: number,
 * }} Channel
 */

/**
 * One mounted drive. `floppy` selects the QL5A/QL5B file map over the QLWA
 * cluster chain. Both layouts accept guest writes; unused geometry stays zero.
 * A floppy's `fileMap` takes a file id and block number, packed as
 * `id << flpFileMapBlockBits | block`, to the block's first logical sector.
 * `chainCuts` counts hard disk cluster chains cut short, which sends every
 * channel's cursor back to its file's first cluster. `folder` is a host
 * directory standing in for a QLWA image, or null when `image` is a real one.
 *
 * One file or directory in that host folder. Its bytes, including the 64-byte
 * header, live in the drive image at `base` for `capacity` bytes. `length` is
 * the QDOS stored length. `name` is the host component.
 *
 * @typedef {{
 *   id: number,
 *   parentId: number,
 *   entry: number,
 *   name: string,
 *   isDirectory: boolean,
 *   listed: boolean,
 *   hiddenEntries: boolean,
 *   onDisk: boolean,
 *   dirty: boolean,
 *   seenPass: number,
 *   readPass: number,
 *   base: number,
 *   capacity: number,
 *   length: number,
 *   mtimeMs: number,
 *   headerMeta: import("./folder.js").MetaFields | undefined,
 * }} FolderNode
 *
 * A host change that still has to be written: remove a path, make a directory,
 * or move `path` to `to`.
 *
 * @typedef {{op: string, path: string, to: string}} FolderJob
 *
 * `block` holds the host request for the current driver call. Retries share
 * a `pass` so they only fetch each directory or file once. The `journal`
 * runs before dirty file bytes and QL.META.
 *
 * @typedef {{
 *   store: import("./folder.js").HostStore,
 *   nodes: Map<number, FolderNode>,
 *   nextId: number,
 *   used: number,
 *   meta: import("./folder.js").MetaText,
 *   metaBefore: Map<string, import("./folder.js").MetaFields | undefined>,
 *   metaSeen: boolean,
 *   metaMtimeMs: number,
 *   block: {kind: "read" | "list", node: FolderNode} | {kind: "flush"} | null,
 *   waitingCpu: Cpu | null,
 *   fail: number,
 *   journal: FolderJob[],
 *   timer: number,
 *   flushing: boolean,
 *   writeError: string | null,
 *   flushWait: (function(string | null): void)[],
 *   medium: Uint8Array,
 *   pass: number,
 * }} FolderDrive
 *
 * @typedef {{
 *   floppy: boolean,
 *   driver: string,
 *   trampolineAddr: number,
 *   opcodeBase: number,
 *   image: Uint8Array,
 *   name: string,
 *   inserted: boolean,
 *   modified: boolean,
 *   generation: number,
 *   driverReady: boolean,
 *   readCount: number,
 *   writeCount: number,
 *   channels: Map<number, Channel>,
 *   chainCuts: number,
 *   totalSectors: number,
 *   sectorsPerCluster: number,
 *   rootFile: number,
 *   clusterCount: number,
 *   doubleDensity: boolean,
 *   sectorsPerTrack: number,
 *   sectorsPerBlock: number,
 *   interleave: number,
 *   fatSectors: number,
 *   rootLength: number,
 *   fileMap: Map<number, number>,
 *   folder: FolderDrive | null,
 * }} State
 */

/**
 * The WIN1_ and FLP1_ drive states, and the address of the QDOS ROM
 * initialization hook their host drivers share.
 *
 * @typedef {{romInitAddr: number, win: State, flp: State}} Disks
 */

/**
 * Create both empty drives and initialize their shared host pseudo-ops.
 *
 * @returns {Disks}
 */
export function create() {
    ensureOpcodeHooks();
    return {
        romInitAddr: -1,
        win: createDrive(false, "WIN", winTrampolineAddr, winOpcodeBase),
        flp: createDrive(true, "FLP", flpTrampolineAddr, flpOpcodeBase),
    };
}

/**
 * Dispatch a host pseudo-op using the disk state owned by the executing machine.
 *
 * @param {Disks} disks
 * @param {Cpu} c
 * @param {CpuBus} bus
 * @param {number} opcode
 */
export function executeOpcode(disks, c, bus, opcode) {
    if (opcode === romInitOpcode) {
        romInit(disks, c, bus);
        return;
    }
    let state = disks.win;
    if (opcode >= flpOpcodeBase) {
        state = disks.flp;
    }
    const drive = state.folder;
    const savedD0 = c.reg[0];
    // A folder operation may need several directories and then a file.
    // Retry the same call after each reply, even for synchronous stores.
    for (;;) {
        if (drive !== null && drive.fail !== 0) {
            c.reg[0] = drive.fail;
            drive.fail = 0;
            break;
        }
        switch (opcode - state.opcodeBase) {
        case 0:
            driverIo(state, c, bus);
            break;
        case 1:
            c.reg[0] = openChannel(state, c, bus);
            break;
        case 2:
            driverClose(state, c, bus);
            break;
        case 3:
            break;
        case 4:
            c.reg[0] = qerrNi;
            break;
        default:
            return;
        }
        if (drive === null || drive.block === null) {
            break;
        }
        c.reg[0] = savedD0;
        satisfyFolderBlock(state, drive, c);
        if (c.hostWait) {
            return;
        }
    }
    if (drive !== null) {
        drive.pass += 1;
    }
    returnFromDriver(c, bus);
}

/**
 * Find and patch the QDOS ROM initialization hook without rejecting unknown ROMs.
 *
 * @param {Disks} disks
 * @param {Uint8Array} mem
 */
export function patchRom(disks, mem) {
    disks.romInitAddr = -1;
    for (let addr = 0x4A00; addr + 6 <= 0xC000; addr += 2) {
        if (cpu.readPointerWord(mem, addr) === originalRomInitOpcode && cpu.readPointerWord(mem, addr + 2) === 0x4AFB) {
            disks.romInitAddr = addr;
            break;
        }
    }
    if (disks.romInitAddr < 0) {
        for (let addr = 0; addr + 6 <= 0xC000; addr += 2) {
            if (
                cpu.readPointerWord(mem, addr) === originalRomInitOpcode &&
                cpu.readPointerWord(mem, addr + 2) === 0x4AFB &&
                cpu.readPointerWord(mem, addr + 4) === 1
            ) {
                disks.romInitAddr = addr;
                break;
            }
        }
    }
    prepareReset(disks, mem);
}

/**
 * Drop open channels and re-apply the host-driver trampolines for the next boot.
 *
 * @param {Disks} disks
 * @param {Uint8Array} mem
 */
export function prepareReset(disks, mem) {
    if (disks.romInitAddr >= 0) {
        cpu.writePointerWord(mem, disks.romInitAddr, romInitOpcode);
    }
    for (const state of [disks.win, disks.flp]) {
        if (state.folder !== null) {
            cancelFolderWait(state.folder);
            flushFolder(state, function () {});
        }
        state.channels.clear();
        state.driverReady = false;
        for (let i = 0; i < driverEntryCount; i += 1) {
            cpu.writePointerWord(mem, state.trampolineAddr + i * 2, state.opcodeBase + i);
        }
    }
}

/**
 * Mount an empty, formatted QL5A (720 KiB DD) or QL5B (1440 KiB HD) floppy,
 * laid out as SMSQ/E's formatter does: the map in the first groups, the root
 * directory in the next group, and every other group free.
 *
 * @param {State} state
 * @param {boolean} highDensity
 * @param {string} name
 */
export function insertBlankFloppy(state, highDensity, name) {
    let sectorsPerTrack = 9;
    let formatId = 0x3541;
    let skew = 5;
    let mapGroups = 1;
    let trackMap = defaultDdTrackMap;
    if (highDensity) {
        sectorsPerTrack = 18;
        formatId = 0x3542;
        skew = 2;
        mapGroups = 2;
        trackMap = defaultHdTrackMap;
    }
    const sectorsPerCylinder = sectorsPerTrack * flpBlankSides;
    const totalSectors = sectorsPerCylinder * flpBlankCylinders;
    const groups = totalSectors / flpBlankSectorsPerGroup;
    const image = new Uint8Array(totalSectors * sectorSize);
    image.set([0x51, 0x4C]);
    cpu.writePointerWord(image, flpHeaderIdOffset, formatId);
    image.fill(0x20, flpMediumNameOffset, flpMediumNameOffset + mediumNameSize);
    cpu.writePointerWord(image, flpRandomOffset, Math.floor(Math.random() * 0x10000));
    cpu.writePointerWord(image, flpFreeSectorsOffset, totalSectors - (mapGroups + 1) * flpBlankSectorsPerGroup);
    cpu.writePointerWord(image, flpGoodSectorsOffset, totalSectors);
    cpu.writePointerWord(image, flpTotalSectorsOffset, totalSectors);
    cpu.writePointerWord(image, flpSectorsPerTrackOffset, sectorsPerTrack);
    cpu.writePointerWord(image, flpSectorsPerClusterOffset, sectorsPerCylinder);
    cpu.writePointerWord(image, flpCylindersOffset, flpBlankCylinders);
    cpu.writePointerWord(image, flpSectorsPerBlockOffset, flpBlankSectorsPerGroup);
    cpu.writePointerWord(image, flpRootDirBytesOffset, fileHeaderSize);
    cpu.writePointerWord(image, flpInterleaveOffset, skew);
    image.set(trackMap, flpTrackMapOffset);
    image.fill(0xFF, flpSpareOffset, flpFileMapOffset);
    mount(state, image, name);
    // The map sectors are scattered by the track map, so write them logically.
    const mapEnd = mapGroups * flpBlankSectorsPerGroup * sectorSize;
    for (let offset = flpFileMapOffset; offset < mapEnd; offset += 1) {
        state.image[mapByteOffset(state, offset)] = 0xFF;
    }
    for (let slot = 0; slot < groups; slot += 1) {
        let value = flpFileMapFreeSlot;
        if (slot < mapGroups) {
            value = flpMapFileSlot | slot;
        } else if (slot === mapGroups) {
            value = 0;
        }
        writeMapSlot(state, slot, value);
    }
    readGeometry(state);
}

/**
 * Mount an empty, formatted QLWA hard disk of `totalSectors` 512-byte sectors,
 * laid out as SMSQ/E's formatter does: the map in the first groups, the root
 * directory in the next group, and every other group on one free chain. A
 * container has no physical geometry, so interleave, track and cylinder fields
 * stay zero.
 *
 * @param {State} state
 * @param {number} totalSectors
 * @param {string} name
 */
export function insertBlankHardDisk(state, totalSectors, name) {
    const sectorsPerCluster = Math.max(Math.floor(totalSectors / winSectorsPerClusterStep) + 1, winMinSectorsPerCluster);
    const clusters = Math.floor(totalSectors / sectorsPerCluster);
    const mapSectors = Math.floor((winFatOffset - 1 + clusters * 2) / sectorSize) + 1;
    const mapClusters = Math.floor((mapSectors - 1) / sectorsPerCluster) + 1;
    const root = mapClusters;
    const firstFree = root + 1;
    const image = new Uint8Array(totalSectors * sectorSize);
    image.set([0x51, 0x4C, 0x57, 0x41]);
    cpu.writePointerWord(image, winNameLengthOffset, 0);
    image.fill(0x20, winNameOffset, winNameOffset + winNameSize);
    cpu.writePointerWord(image, winUpdateCheckOffset, Math.floor(Math.random() * 0x10000));
    cpu.writePointerWord(image, winSectorsPerClusterOffset, sectorsPerCluster);
    cpu.writePointerWord(image, winClusterCountOffset, clusters);
    cpu.writePointerWord(image, winFreeClusterCountOffset, clusters - firstFree);
    cpu.writePointerWord(image, winMapSectorCountOffset, mapSectors);
    cpu.writePointerWord(image, winMapCountOffset, 1);
    cpu.writePointerWord(image, winFirstFreeClusterOffset, firstFree);
    cpu.writePointerWord(image, winRootClusterOffset, root);
    cpu.writePointerLong(image, winRootLengthOffset, fileHeaderSize);
    for (let cluster = 0; cluster + 1 < mapClusters; cluster += 1) {
        cpu.writePointerWord(image, winFatOffset + cluster * 2, cluster + 1);
    }
    for (let cluster = firstFree; cluster + 1 < clusters; cluster += 1) {
        cpu.writePointerWord(image, winFatOffset + cluster * 2, cluster + 1);
    }
    mount(state, image, name);
}

/**
 * Validate and insert an image of the drive's format.
 *
 * @param {State} state
 * @param {ArrayBuffer | Uint8Array} bytes
 * @param {string} name
 * @returns {string | null}
 */
export function insert(state, bytes, name) {
    let source = bytes;
    if (!(source instanceof Uint8Array)) {
        source = new Uint8Array(source);
    }
    let validate = validateWinImage;
    if (state.floppy) {
        validate = validateFlpImage;
    }
    const error = validate(source);
    if (error !== null) {
        return error;
    }
    mount(state, source.slice(), name);
    return null;
}

/**
 * Mount a valid image that the drive now owns, closing its old channels.
 *
 * @param {State} state
 * @param {Uint8Array} image
 * @param {string} name
 */
function mount(state, image, name) {
    discardFolder(state);
    state.image = image;
    state.name = name;
    state.inserted = true;
    state.modified = false;
    state.generation += 1;
    state.channels.clear();
    readGeometry(state);
}

/**
 * Copy the mounted image for download and clear the modified flag.
 *
 * @param {State} state
 * @returns {{name: string, bytes: Uint8Array} | null}
 */
export function save(state) {
    if (!state.inserted || state.folder !== null) {
        return null;
    }
    state.modified = false;
    return {name: state.name, bytes: state.image.slice()};
}

/**
 * Unmount the image and invalidate open channels.
 *
 * @param {State} state
 */
export function eject(state) {
    discardFolder(state);
    state.image = new Uint8Array(0);
    state.name = "";
    state.inserted = false;
    state.modified = false;
    state.generation += 1;
    state.channels.clear();
    state.totalSectors = 0;
    state.sectorsPerCluster = 0;
    state.rootFile = 0;
    state.clusterCount = 0;
    state.doubleDensity = false;
    state.sectorsPerTrack = 0;
    state.sectorsPerBlock = 0;
    state.interleave = 0;
    state.fatSectors = 0;
    state.rootLength = 0;
    state.fileMap.clear();
}

/**
 * @param {boolean} floppy
 * @param {string} driver
 * @param {number} trampolineAddr
 * @param {number} opcodeBase
 * @returns {State}
 */
function createDrive(floppy, driver, trampolineAddr, opcodeBase) {
    /** @type {State} */
    const state = {
        floppy,
        driver,
        trampolineAddr,
        opcodeBase,
        image: new Uint8Array(0),
        name: "",
        inserted: false,
        modified: false,
        generation: 1,
        driverReady: false,
        readCount: 0,
        writeCount: 0,
        channels: new Map(),
        chainCuts: 0,
        totalSectors: 0,
        sectorsPerCluster: 0,
        rootFile: 0,
        clusterCount: 0,
        doubleDensity: false,
        sectorsPerTrack: 0,
        sectorsPerBlock: 0,
        interleave: 0,
        fatSectors: 0,
        rootLength: 0,
        fileMap: new Map(),
        folder: null,
    };
    return state;
}

/**
 * Route the ROM-init and both drivers' host opcodes in the shared CPU opcode
 * table to `executeHostOpcode`, once for all drives.
 */
function ensureOpcodeHooks() {
    if (opcodeHooksReady) {
        return;
    }
    cpu.setOpcode(romInitOpcode, executeHostOpcode);
    for (const opcodeBase of [winOpcodeBase, flpOpcodeBase]) {
        for (let entry = 0; entry < driverEntryCount; entry += 1) {
            cpu.setOpcode(opcodeBase + entry, executeHostOpcode);
        }
    }
    opcodeHooksReady = true;
}

/**
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function executeHostOpcode(c, bus) {
    bus.executeHostOpcode(c, c.code);
}

/**
 * Link both host drivers, then finish the ROM instruction that was patched.
 *
 * @param {Disks} disks
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function romInit(disks, c, bus) {
    if (disks.romInitAddr < 0) {
        return;
    }
    cpu.writePointerWord(bus.mem, disks.romInitAddr, originalRomInitOpcode);
    const saved = new Int32Array(c.reg);
    const pollMask = cpu.qdosSysvarBase(c, bus.mem) + qdosPollMaskOffset;
    const savedPollMask = cpu.readPointerWord(bus.mem, pollMask);
    bus.beforeMemoryWrite(pollMask, 2);
    cpu.writePointerWord(bus.mem, pollMask, 0);
    linkDriver(disks.win, c, bus);
    linkDriver(disks.flp, c, bus);
    bus.beforeMemoryWrite(pollMask, 2);
    cpu.writePointerWord(bus.mem, pollMask, savedPollMask);
    c.reg.set(saved);
    cpu.executeOpcode(c, bus, originalRomInitOpcode);
}

/**
 * Allocate a QDOS directory-driver link block pointing at the drive's
 * trampolines and hand it to the ROM.
 *
 * @param {State} state
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function linkDriver(state, c, bus) {
    c.reg[1] = 4 + driverLinkSize;
    c.reg[2] = 0;
    cpu.callTrap(c, bus, 1, qdosHeapAllocCall, guestCallMediumLimit);
    if (c.exception !== 0 || c.reg[0] !== 0) {
        return;
    }
    const base = c.reg[8] & qdosChannelMask;
    if (base < cpu.qdosUserRamBase || base + 4 + driverLinkSize > bus.mem.length) {
        return;
    }
    const link = base + 4;
    const t = state.trampolineAddr;
    bus.beforeMemoryWrite(link, driverLinkSize);
    bus.mem.fill(0, link, link + driverLinkSize);
    cpu.writePointerLong(bus.mem, link, t);
    cpu.writePointerLong(bus.mem, link + 4, t + 2);
    cpu.writePointerLong(bus.mem, link + 8, t + 4);
    cpu.writePointerLong(bus.mem, link + 12, t + 6);
    cpu.writePointerLong(bus.mem, link + 24, t + 8);
    cpu.writePointerLong(bus.mem, link + 28, 36);
    writeQdosName(bus.mem, link + 32, state.driver, state.driver.length);
    cpu.callTrap(c, bus, 1, qdosLinkFileDriverCall, guestCallShortLimit);
    state.driverReady = c.exception === 0 && c.reg[0] === 0;
}

/**
 * Open, create, or delete a file for the channel block in A0 and return the
 * QDOS status for D0.
 *
 * @param {State} state
 * @param {Cpu} c
 * @param {CpuBus} bus
 * @returns {number}
 */
function openChannel(state, c, bus) {
    if (!state.inserted) {
        return qerrNf;
    }
    const channelBase = c.reg[8] & qdosChannelMask;
    const data = channelBase + channelDataOffset;
    if (data < cpu.qdosUserRamBase || data + channelDataSize > bus.mem.length) {
        return qerrOv;
    }
    const pdb = c.reg[9] & qdosChannelMask;
    if (pdb < cpu.qdosUserRamBase || pdb + qdosPdbDriveNumberOffset >= bus.mem.length || bus.mem[pdb + qdosPdbDriveNumberOffset] !== 1) {
        return qerrNf;
    }
    let name = readQdosName(bus.mem, data + channelNameOffset, maxNameLength);
    let key = cpu.asI8(bus.mem[channelBase + qdosChannelAccessOffset]);
    if (name === "" && (key === openOld || key === openShare)) {
        key = openDirectory;
    }
    if (name === null || (key !== openDelete && (key < openOld || key > openDirectory))) {
        return qerrBp;
    }
    if (name === "" && (key === openNew || key === openOverwrite)) {
        return qerrBn;
    }
    if (key === openDirectory && name.endsWith("_")) {
        name = name.slice(0, -1);
    }
    const drive = state.folder;
    const result = findFile(state, name, key === openDirectory);
    if (drive !== null && drive.block !== null) {
        return 0;
    }
    let file = result.file;
    if (key === openDelete) {
        return deleteFile(state, file);
    }
    if (file !== null && key === openNew) {
        return qerrEx;
    }
    if (key === openDirectory) {
        file = file ?? result.parent;
    } else if (file === null) {
        if (key !== openNew && key !== openOverwrite) {
            return qerrNf;
        }
        const created = createFile(state, result.parent, name, bus.readHwLongClock());
        if (typeof created === "number") {
            return created;
        }
        file = created;
    }
    const header = fileHeader(state, file);
    const isDirectory = file.entry < 0 || (header >= 0 && state.image[header + qdosFileType] === directoryType);
    if (key === openDirectory) {
        // As in SMSQ/E, the channel then names the directory actually opened.
        if (folderBlockIfStale(state, file.file)) {
            return 0;
        }
        let nameLength = 0;
        if (header >= 0) {
            nameLength = Math.min(cpu.readPointerWord(state.image, header + qdosFileName), maxNameLength);
        }
        bus.beforeMemoryWrite(data + channelNameOffset, 2);
        cpu.writePointerWord(bus.mem, data + channelNameOffset, nameLength);
    }
    let updated = -1;
    if (key === openOverwrite && !isDirectory) {
        truncateFile(state, file, fileHeaderSize);
        updated = bus.readHwLongClock();
    } else if (drive !== null && !isDirectory) {
        const node = drive.nodes.get(file.file);
        if (node === undefined) {
            return qerrNf;
        }
        if (!node.dirty && node.readPass !== drive.pass && !folderNodeOpen(state, node.id)) {
            if (node.length - fileHeaderSize > folder.maxFileBytes) {
                return qerrOv;
            }
            drive.block = {kind: "read", node};
            return 0;
        }
    }
    const channel = {
        file,
        key,
        isDirectory,
        position: fileHeaderSize,
        eof: fileLength(state, file) + fileHeaderSize,
        updated,
        cursor: {cluster: file.file, index: 0},
        cursorCuts: state.chainCuts,
    };
    state.channels.set(channelBase, channel);
    bus.beforeMemoryWrite(data, channelDataSize);
    cpu.writePointerLong(bus.mem, data + channelPositionOffset, channel.position);
    cpu.writePointerLong(bus.mem, data + channelEofOffset, channel.eof);
    cpu.writePointerWord(bus.mem, data + channelKeyOffset, key);
    cpu.writePointerWord(bus.mem, data + channelDriveOffset, 0);
    cpu.writePointerWord(bus.mem, data + channelDirectoryOffset, Number(isDirectory));
    cpu.writePointerWord(bus.mem, data + channelOpenOffset, 1);
    cpu.writePointerLong(bus.mem, data + channelFileIdOffset, file.file);
    return 0;
}

/**
 * Close a channel: forget it, give a file written through it its update date,
 * mark its channel block closed, lower the drive's open-file count in its
 * physical definition block, and finish through the ROM's own close routines.
 *
 * @param {State} state
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function driverClose(state, c, bus) {
    const channelBase = c.reg[8] & qdosChannelMask;
    const channel = state.channels.get(channelBase);
    if (channel !== undefined && channel.updated !== -1) {
        const header = fileHeader(state, channel.file);
        if (header >= 0) {
            cpu.writePointerLong(state.image, header + qdosFileUpdate, channel.updated);
            markHeaderModified(state, header);
        }
        channel.updated = -1;
    }
    const drive = state.folder;
    if (drive !== null && channel !== undefined && (drive.flushing || folderHostWorkLeft(drive))) {
        drive.block = {kind: "flush"};
        return;
    }
    state.channels.delete(channelBase);
    const data = channelBase + channelDataOffset;
    bus.beforeMemoryWrite(data, channelDataSize);
    cpu.writePointerWord(bus.mem, data + channelOpenOffset, 0);
    cpu.writePointerLong(bus.mem, data + channelFileIdOffset, 0);
    // The ROM keeps the drive's slot in the physical definition table in the
    // channel block, and its open-file count in the definition block.
    const sysvars = cpu.qdosSysvarBase(c, bus.mem);
    const driveId = bus.mem[channelBase + qdosChannelDriveIdOffset];
    let pdb = 0;
    if (driveId < qdosPdbTableEntries) {
        pdb = cpu.readPointerLong(bus.mem, sysvars + qdosPdbTableOffset + driveId * 4);
    }
    const count = pdb + qdosPdbFileCountOffset;
    if (pdb >= cpu.qdosUserRamBase && count < bus.mem.length && bus.mem[count] > 0) {
        bus.beforeMemoryWrite(count, 1);
        bus.mem[count] -= 1;
    }
    // As a QDOS close does: UT.UNLNK takes the channel off the file channel
    // list, and MM.RECHP releases its block.
    const savedA0 = c.reg[8];
    c.reg[8] = channelBase + qdosChannelLinkOffset;
    c.reg[9] = sysvars + qdosFileChannelListOffset;
    const unlink = cpu.readPointerWord(bus.mem, qdosUnlinkVector);
    if (unlink !== 0) {
        cpu.callSubroutine(c, bus, unlink, guestCallShortLimit);
    }
    c.reg[8] = savedA0;
    const releaseHeap = cpu.readPointerWord(bus.mem, qdosReleaseHeapVector);
    if (releaseHeap !== 0) {
        cpu.callSubroutine(c, bus, releaseHeap, guestCallShortLimit);
    }
}

/**
 * Run one QDOS TRAP #3 operation, keyed by D0, on the channel at A0, write the
 * channel's position and end of file back to its block, and return to the
 * guest. A stale channel, or one on an ejected medium, is not open.
 *
 * @param {State} state
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function driverIo(state, c, bus) {
    const channelBase = c.reg[8] & qdosChannelMask;
    const channel = state.channels.get(channelBase);
    if (channel === undefined) {
        c.reg[0] = qerrNo;
        return;
    }
    const op = cpu.asI8(c.reg[0] & 0xFF);
    c.reg[0] = 0;
    switch (op) {
    case 0:
        if (channel.position >= channel.eof) {
            c.reg[0] = qerrEof;
        }
        break;
    case 1:
        state.readCount += 1;
        if (channel.position >= channel.eof) {
            c.reg[0] = qerrEof;
            break;
        }
        const value = readFileByte(state, channel);
        if (value < 0) {
            c.reg[0] = qerrBm;
        } else {
            c.reg[1] = (c.reg[1] & ~0xFF) | value;
            channel.position += 1;
        }
        break;
    case 2:
        state.readCount += 1;
        transferRead(state, channel, c, bus, true, c.reg[2] & 0xFFFF);
        break;
    case 3:
        state.readCount += 1;
        transferRead(state, channel, c, bus, false, c.reg[2] & 0xFFFF);
        break;
    case 5:
        if (!channelWritable(channel)) {
            c.reg[0] = qerrRo;
        } else {
            channel.updated = bus.readHwLongClock();
            oneByte[0] = c.reg[1];
            c.reg[0] = writeFileBytes(state, channel, oneByte, 0, 1);
        }
        break;
    case 7:
        transferWrite(state, channel, c, bus, c.reg[2] & 0xFFFF, true);
        break;
    case 0x40:
    case 0x41:
        break;
    case 0x42:
    case 0x43:
        let position = c.reg[1];
        if (op === 0x43) {
            position += channel.position - fileHeaderSize;
        }
        const lastPosition = Math.max(channel.eof - fileHeaderSize, 0);
        if (position > lastPosition) {
            c.reg[0] = qerrEof;
        }
        position = Math.min(Math.max(position, 0), lastPosition);
        channel.position = position + fileHeaderSize;
        c.reg[1] = position;
        break;
    case 0x45:
        mediumInfo(state, c, bus);
        break;
    case 0x46:
        setFileHeader(state, channel, c, bus);
        if (c.reg[0] === 0) {
            channel.updated = bus.readHwLongClock();
        }
        break;
    case 0x47:
        state.readCount += 1;
        readFileHeader(state, channel, c, bus);
        break;
    case 0x48:
        state.readCount += 1;
        transferRead(state, channel, c, bus, false, Math.max(c.reg[2], 0));
        break;
    case 0x49:
        transferWrite(state, channel, c, bus, Math.max(c.reg[2], 0), false);
        break;
    case 0x4A:
        c.reg[0] = renameFile(state, channel, c, bus);
        break;
    case 0x4B:
        if (!channelWritable(channel)) {
            c.reg[0] = qerrRo;
        } else {
            channel.updated = bus.readHwLongClock();
            c.reg[0] = truncateFile(state, channel.file, channel.position);
            if (c.reg[0] === 0) {
                channel.eof = channel.position;
            }
        }
        break;
    case 0x4C:
        fileDate(state, channel, c, bus);
        break;
    case 0x4D:
        c.reg[0] = makeDirectory(state, channel);
        break;
    case 0x4E:
        fileVersionOp(state, channel, c);
        break;
    case 0x4F:
        extendedInfo(state, c, bus);
        break;
    default:
        c.reg[0] = qerrBp;
        break;
    }
    if (state.folder !== null && state.folder.block !== null) {
        return;
    }
    const data = channelBase + channelDataOffset;
    bus.beforeMemoryWrite(data, channelDataSize);
    cpu.writePointerLong(bus.mem, data + channelPositionOffset, channel.position);
    cpu.writePointerLong(bus.mem, data + channelEofOffset, channel.eof);
    // FS.MKDIR and FS.RENAME can change what the channel holds.
    cpu.writePointerWord(bus.mem, data + channelDirectoryOffset, Number(channel.isDirectory));
    cpu.writePointerLong(bus.mem, data + channelFileIdOffset, channel.file.file);
}

/**
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function returnFromDriver(c, bus) {
    cpu.executeOpcode(c, bus, 0x4E75);
}

/**
 * FS.RENAME: give the channel's file the name at A1, which starts with this
 * drive's name as SMSQ/E requires, moving its entry to the directory the new
 * name belongs to. Directories keep their names, since their files' names
 * carry them. Returns 0 or a QDOS error code.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 * @param {CpuBus} bus
 * @returns {number}
 */
function renameFile(state, channel, c, bus) {
    if (!channelWritable(channel)) {
        return qerrRo;
    }
    const header = fileHeader(state, channel.file);
    if (header < 0 || state.image[header + qdosFileType] === directoryType) {
        return qerrIu;
    }
    const address = c.reg[9] & 0xFFFFFF;
    const drive = state.driver + "1_";
    const given = readQdosName(bus.mem, address, drive.length + maxNameLength);
    if (given === null || given.length <= drive.length || given.slice(0, drive.length).toUpperCase() !== drive) {
        return qerrBn;
    }
    const name = given.slice(drive.length);
    const {file, parent: target} = findFile(state, name, false);
    if (file !== null) {
        return qerrEx;
    }
    if (state.folder !== null && state.folder.block !== null) {
        return 0;
    }
    const local = folderLocalName(state, target, name);
    if (typeof local === "number") {
        return local;
    }
    const old = channel.file;
    if (target.file !== old.parent) {
        const moved = moveEntry(state, old, target);
        if (moved === null) {
            return qerrDf;
        }
        for (const other of state.channels.values()) {
            if (other.file.parent === old.parent && other.file.entry === old.entry) {
                other.file = moved;
            }
        }
    }
    writeHeaderName(state.image, fileHeader(state, channel.file), name);
    moveFolderNode(state, channel.file, local);
    markModified(state);
    return 0;
}

/**
 * FS.MKDIR: turn the channel's empty file into a directory, and move the
 * files beside it whose names start with its name and `_` into it, as SMSQ/E
 * does. Nothing changes when one of those files is open.
 *
 * @param {State} state
 * @param {Channel} channel
 * @returns {number}
 */
function makeDirectory(state, channel) {
    if (!channelWritable(channel)) {
        return qerrRo;
    }
    const header = fileHeader(state, channel.file);
    if (
        header < 0 ||
        state.image[header + qdosFileType] !== 0 ||
        storedFileLength(state, channel.file) !== fileHeaderSize
    ) {
        return qerrIu;
    }
    const name = readHeaderName(state.image, header);
    const {parent} = findFile(state, name, true);
    if (state.folder !== null && state.folder.block !== null) {
        return 0;
    }
    if (parent.file !== channel.file.parent) {
        return qerrBm;
    }
    const prefix = name.toUpperCase() + "_";
    const moving = [];
    const entries = Math.floor(storedFileLength(state, parent) / fileHeaderSize);
    const cursor = {cluster: parent.file, index: 0};
    for (let entry = 1; entry < entries; entry += 1) {
        const entryHeader = directoryHeader(state, parent, entry, cursor);
        if (entryHeader < 0 || cpu.readPointerLong(state.image, entryHeader + qdosFileLength) === 0) {
            continue;
        }
        const childName = readHeaderName(state.image, entryHeader);
        if (!childName.toUpperCase().startsWith(prefix)) {
            continue;
        }
        const file = {parent: parent.file, file: directoryEntryId(state, parent, entry, entryHeader), entry};
        if (fileIsOpen(state, file)) {
            return qerrIu;
        }
        // The browser moves individual files by copying their contents.
        if (state.folder !== null) {
            if (state.image[entryHeader + qdosFileType] === directoryType) {
                return qerrNi;
            }
            if (storedFileLength(state, file) - fileHeaderSize > folder.maxFileBytes) {
                return qerrOv;
            }
        }
        const local = folderLocalName(state, channel.file, childName);
        if (typeof local === "number") {
            return local;
        }
        moving.push({file, local});
    }
    const drive = state.folder;
    if (drive !== null) {
        const node = drive.nodes.get(channel.file.file);
        if (node === undefined) {
            return qerrNf;
        }
        const path = folderHostPath(state, node);
        node.isDirectory = true;
        node.listed = true;
        node.dirty = false;
        drive.journal.push({op: "remove", path, to: ""});
        drive.journal.push({op: "mkdir", path, to: ""});
        editFolderMeta(drive, path, undefined);
    }
    state.image[header + qdosFileType] = directoryType;
    channel.isDirectory = true;
    markModified(state);
    for (const {file, local} of moving) {
        const moved = moveEntry(state, file, channel.file);
        if (moved === null) {
            return qerrDf;
        }
        moveFolderNode(state, moved, local);
    }
    channel.eof = storedFileLength(state, channel.file);
    return 0;
}

/**
 * Move directory entry `file` into directory `target`, keeping its header and
 * data, and return its new id, or null when `target` cannot take it; the entry
 * then stays where it was. A QL5A/QL5B file's id depends on its directory, so
 * its map slots move to the new id.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {FileId} target
 * @returns {FileId | null}
 */
function moveEntry(state, file, target) {
    const oldHeader = fileHeader(state, file);
    if (oldHeader < 0) {
        return null;
    }
    const entry = freeDirectoryEntry(state, target);
    let fileId = file.file;
    if (state.floppy) {
        if (target.entry < 0) {
            if (entry >= flpSubdirectoryIdBit) {
                return null;
            }
            fileId = entry;
        } else if (file.parent === state.rootFile) {
            const firstSector = state.fileMap.get(file.file << flpFileMapBlockBits);
            if (firstSector === undefined) {
                return null;
            }
            fileId = flpSubdirectoryIdBit | Math.floor(firstSector / state.sectorsPerBlock);
        }
        if (!floppyFileIdValid(fileId)) {
            return null;
        }
    }
    const newHeader = reserveDirectoryHeader(state, target, entry);
    if (newHeader < 0 || (fileId !== file.file && !retagFloppyFile(state, file.file, fileId))) {
        return null;
    }
    state.image.copyWithin(newHeader, oldHeader, oldHeader + fileHeaderSize);
    state.image.fill(0, oldHeader, oldHeader + fileHeaderSize);
    if (state.floppy) {
        let storedId = 0;
        if (target.entry >= 0) {
            storedId = fileId + 1;
        }
        cpu.writePointerWord(state.image, newHeader + fileIdOffset, storedId);
    }
    markModified(state);
    return {parent: target.file, file: fileId, entry};
}

/**
 * Give every QL5A/QL5B map slot of `oldId` to `newId`, first freeing slots a
 * cleared entry may have left for `newId`, so they cannot shadow its blocks.
 *
 * @param {State} state
 * @param {number} oldId
 * @param {number} newId
 * @returns {boolean}
 */
function retagFloppyFile(state, oldId, newId) {
    if (!releaseFloppyBlocks(state, newId, 0)) {
        return false;
    }
    const slotCount = mapSlotCount(state);
    for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
        const slot = readMapSlot(state, slotIndex);
        if (slot < 0 || (slot >>> 16) === flpFileMapFree || (slot >>> flpFileMapBlockBits) !== oldId) {
            continue;
        }
        const value = (newId << flpFileMapBlockBits) | (slot & flpFileMapBlockMask);
        writeMapSlot(state, slotIndex, value);
        const sector = state.fileMap.get(slot);
        state.fileMap.delete(slot);
        if (sector !== undefined) {
            state.fileMap.set(value, sector);
        }
    }
    markModified(state);
    return true;
}

/**
 * @param {Uint8Array} image
 * @returns {string | null}
 */
function validateWinImage(image) {
    if (image.length < sectorSize || image.length % sectorSize !== 0) {
        return "Not a QLWA .win image (size must be a non-zero multiple of 512 bytes).";
    }
    if (image[0] !== 0x51 || image[1] !== 0x4C || image[2] !== 0x57 || image[3] !== 0x41) {
        return "Not a QLWA .win image (missing QLWA signature).";
    }
    const sectorsPerCluster = cpu.readPointerWord(image, winSectorsPerClusterOffset);
    const clusterCount = cpu.readPointerWord(image, winClusterCountOffset);
    const mapSectors = cpu.readPointerWord(image, winMapSectorCountOffset);
    const rootCluster = cpu.readPointerWord(image, winRootClusterOffset);
    const expectedBytes = sectorsPerCluster * clusterCount * sectorSize;
    if (
        sectorsPerCluster === 0 || clusterCount === 0 || mapSectors === 0 ||
        rootCluster >= clusterCount || expectedBytes > image.length ||
        winFatOffset + clusterCount * 2 > mapSectors * sectorSize
    ) {
        return "Invalid or truncated QLWA disk geometry.";
    }
    return null;
}

/**
 * @param {Uint8Array} image
 * @returns {string | null}
 */
function validateFlpImage(image) {
    if (image.length < sectorSize || image.length % sectorSize !== 0) {
        return "Not a QL floppy .img (size must be a non-zero multiple of 512 bytes).";
    }
    const id = cpu.readPointerWord(image, flpHeaderIdOffset);
    if (image[0] !== 0x51 || image[1] !== 0x4C || (id !== 0x3541 && id !== 0x3542)) {
        return "Not a QL floppy .img (missing QL5A/QL5B signature).";
    }
    const totalSectors = cpu.readPointerWord(image, flpTotalSectorsOffset);
    const sectorsPerTrack = cpu.readPointerWord(image, flpSectorsPerTrackOffset);
    const sectorsPerCluster = cpu.readPointerWord(image, flpSectorsPerClusterOffset);
    const sectorsPerBlock = cpu.readPointerWord(image, flpSectorsPerBlockOffset);
    const interleave = cpu.asI16(cpu.readPointerWord(image, flpInterleaveOffset));
    if (
        totalSectors <= 0 ||
        sectorsPerTrack <= 0 ||
        sectorsPerCluster <= 0 ||
        sectorsPerCluster > flpTrackMapSize ||
        sectorsPerBlock <= 0 ||
        interleave <= 0 ||
        totalSectors * sectorSize > image.length
    ) {
        return "Invalid or truncated QL floppy geometry.";
    }
    return null;
}

/**
 * Take the drive layout from the image header: QLWA cluster geometry, or the
 * QL5A/QL5B sector geometry, map size and file index. A bad floppy track map
 * is replaced by the default.
 *
 * @param {State} state
 */
function readGeometry(state) {
    const image = state.image;
    state.fileMap.clear();
    if (!state.floppy) {
        state.sectorsPerCluster = cpu.readPointerWord(image, winSectorsPerClusterOffset);
        state.clusterCount = cpu.readPointerWord(image, winClusterCountOffset);
        state.rootFile = cpu.readPointerWord(image, winRootClusterOffset);
        state.totalSectors = state.clusterCount * state.sectorsPerCluster;
        return;
    }
    state.doubleDensity = cpu.readPointerWord(image, flpHeaderIdOffset) === 0x3541;
    state.totalSectors = cpu.readPointerWord(image, flpTotalSectorsOffset);
    state.sectorsPerTrack = cpu.readPointerWord(image, flpSectorsPerTrackOffset);
    state.sectorsPerCluster = cpu.readPointerWord(image, flpSectorsPerClusterOffset);
    state.sectorsPerBlock = cpu.readPointerWord(image, flpSectorsPerBlockOffset);
    state.interleave = cpu.asI16(cpu.readPointerWord(image, flpInterleaveOffset));
    state.rootFile = 0;
    const fatBytes = flpFileMapSlotSize * Math.floor(state.totalSectors / state.sectorsPerBlock) + flpFileMapOffset;
    let fatSectors = Math.floor((fatBytes + sectorSize - 1) / sectorSize);
    if (!state.doubleDensity) {
        fatSectors *= 2;
    }
    state.fatSectors = fatSectors;
    state.rootLength =
        cpu.readPointerWord(image, flpRootDirSectorsOffset) * sectorSize +
        cpu.readPointerWord(image, flpRootDirBytesOffset);
    if (fixLogical(image.subarray(flpTrackMapOffset, flpTrackMapOffset + flpTrackMapSize), state.doubleDensity)) {
        state.modified = true;
    }
    const slotCount = mapSlotCount(state);
    for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
        const slot = readMapSlot(state, slotIndex);
        if (slot < 0 || (slot >>> 16) === flpFileMapFree) {
            continue;
        }
        if (!state.fileMap.has(slot)) {
            state.fileMap.set(slot, slotIndex * state.sectorsPerBlock);
        }
    }
}

/**
 * Replace a track map that does not name every sector once with the default.
 *
 * @param {Uint8Array} trackMap
 * @param {boolean} doubleDensity
 * @returns {boolean} Whether the mounted image changed.
 */
function fixLogical(trackMap, doubleDensity) {
    let sectorsPerTrack = 18;
    let logicalMap = defaultHdTrackMap;
    if (doubleDensity) {
        sectorsPerTrack = 9;
        logicalMap = defaultDdTrackMap;
    }
    const count = sectorsPerTrack * 2;
    const used = new Uint8Array(flpTrackMapSize);
    for (let i = 0; i < count; i += 1) {
        let x = trackMap[i] & 127;
        if (x < sectorsPerTrack) {
            if ((trackMap[i] & 0x80) !== 0) {
                x += sectorsPerTrack;
            }
            if (used[x] === 0) {
                used[x] = 1;
                continue;
            }
        }
        trackMap.set(logicalMap);
        return true;
    }
    return false;
}

/**
 * Find an exact match and, on a miss, the deepest directory whose NAME_
 * prefix the name carries. Creation and rename use that directory.
 *
 * @param {State} state
 * @param {string} name
 * @param {boolean} directoriesOnly
 * @returns {{file: FileId | null, parent: FileId}}
 */
function findFile(state, name, directoriesOnly) {
    const root = {parent: 0, file: state.rootFile, entry: -1};
    const wanted = name.toUpperCase();
    let parent = root;
    let longest = 0;
    const seen = new Set();
    /**
     * Follow matching prefixes only. Stop loops through damaged directory trees.
     *
     * @param {FileId} directory
     * @returns {FileId | null}
     */
    function search(directory) {
        if (seen.has(directory.file) || folderBlockIfStale(state, directory.file)) {
            return null;
        }
        seen.add(directory.file);
        const entries = Math.floor(storedFileLength(state, directory) / fileHeaderSize);
        const cursor = {cluster: directory.file, index: 0};
        for (let entry = 1; entry < entries; entry += 1) {
            const header = directoryHeader(state, directory, entry, cursor);
            if (header < 0 || cpu.readPointerLong(state.image, header + qdosFileLength) === 0) {
                continue;
            }
            const isDirectory = state.image[header + qdosFileType] === directoryType;
            if (directoriesOnly && !isDirectory) {
                continue;
            }
            const entryName = readHeaderName(state.image, header).toUpperCase();
            if (entryName !== wanted && !(isDirectory && wanted.startsWith(entryName + "_"))) {
                continue;
            }
            const file = {parent: directory.file, file: directoryEntryId(state, directory, entry, header), entry};
            if (entryName === wanted) {
                return file;
            }
            if (entryName.length > longest) {
                parent = file;
                longest = entryName.length;
            }
            const found = search(file);
            if (found !== null || (state.folder !== null && state.folder.block !== null)) {
                return found;
            }
        }
        return null;
    }
    let file = null;
    if (wanted !== "") {
        file = search(root);
    }
    return {file, parent};
}

/**
 * Create an empty file in its parent directory. WIN1 uses a cluster or a
 * host node as the file id. Floppy ids depend on the directory slot.
 *
 * @param {State} state
 * @param {FileId} parent
 * @param {string} name
 * @param {number} now
 * @returns {FileId | number}
 */
function createFile(state, parent, name, now) {
    if (state.floppy) {
        return createFloppyFile(state, parent, name, now) ?? qerrDf;
    }
    const drive = state.folder;
    const entry = freeDirectoryEntry(state, parent);
    let id;
    let data;
    if (drive === null) {
        id = allocateCluster(state);
        if (id < 0) {
            return qerrDf;
        }
        data = clusterSectorOffset(state, id, 0);
    } else {
        const local = folderLocalName(state, parent, name);
        if (typeof local === "number") {
            return local;
        }
        id = drive.nextId;
        if (id > 0xFFFF) {
            return qerrDf;
        }
        const node = blankFolderNode(id, parent.file, local, false);
        if (!growFolderNode(state, node, fileHeaderSize)) {
            return qerrDf;
        }
        node.entry = entry;
        node.dirty = true;
        drive.nodes.set(id, node);
        drive.nextId += 1;
        data = node.base;
    }
    const header = reserveDirectoryHeader(state, parent, entry);
    if (header < 0 || data < 0) {
        if (drive === null) {
            releaseChain(state, id);
        } else {
            drive.nodes.delete(id);
        }
        return qerrDf;
    }
    writeNewFileHeader(state, header, data, name, now);
    cpu.writePointerWord(state.image, header + fileIdOffset, id);
    markHeaderModified(state, header);
    return {parent: parent.file, file: id, entry};
}

/**
 * Delete a file, or an empty directory, that no channel has open; the root
 * and missing files are not found.
 *
 * @param {State} state
 * @param {FileId | null} file
 * @returns {number}
 */
function deleteFile(state, file) {
    if (file === null || file.entry < 0) {
        return qerrNf;
    }
    if (folderBlockIfStale(state, file.file)) {
        return 0;
    }
    const header = fileHeader(state, file);
    if (
        header < 0 ||
        (state.image[header + qdosFileType] === directoryType && !directoryIsEmpty(state, file)) ||
        fileIsOpen(state, file)
    ) {
        return qerrIu;
    }
    if (state.folder !== null) {
        const node = state.folder.nodes.get(file.file);
        if (node === undefined) {
            return qerrBm;
        }
        const path = folderHostPath(state, node);
        state.folder.nodes.delete(node.id);
        editFolderMeta(state.folder, path, undefined);
        state.folder.journal.push({op: "remove", path, to: ""});
    } else if (state.floppy) {
        if (!releaseFloppyBlocks(state, file.file, 0)) {
            return qerrBm;
        }
    } else {
        releaseChain(state, file.file);
    }
    state.image.fill(0, header, header + fileHeaderSize);
    markModified(state);
    return 0;
}

/**
 * Whether a channel has `file` open, or a file directly inside it. Such a
 * channel would lose its file when `file` moves, as a floppy directory moved
 * out of the root takes a new id.
 *
 * @param {State} state
 * @param {FileId} file
 * @returns {boolean}
 */
function fileIsOpen(state, file) {
    for (const channel of state.channels.values()) {
        const same = channel.file.parent === file.parent && channel.file.entry === file.entry;
        if (same || channel.file.parent === file.file) {
            return true;
        }
    }
    return false;
}

/**
 * @param {State} state
 * @param {FileId} directory
 * @returns {boolean}
 */
function directoryIsEmpty(state, directory) {
    if (state.folder?.nodes.get(directory.file)?.hiddenEntries) {
        return false;
    }
    const entries = Math.floor(storedFileLength(state, directory) / fileHeaderSize);
    const cursor = {cluster: directory.file, index: 0};
    for (let entry = 1; entry < entries; entry += 1) {
        const header = directoryHeader(state, directory, entry, cursor);
        if (header >= 0 && cpu.readPointerLong(state.image, header + qdosFileLength) !== 0) {
            return false;
        }
    }
    return true;
}

/**
 * Cut a file at `position`, counted from the start of the header and never
 * inside it, and release the blocks past it; returns 0 or a QDOS error code.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {number} position
 * @returns {number}
 */
function truncateFile(state, file, position) {
    const length = Math.max(position, fileHeaderSize);
    if (state.folder !== null) {
        const node = state.folder.nodes.get(file.file);
        if (node === undefined) {
            return qerrBm;
        }
        if (length < node.length) {
            const end = node.base + Math.min(node.length, node.capacity);
            state.image.fill(0, node.base + length, end);
        }
        node.dirty = !node.isDirectory;
        setStoredLength(state, file, length);
        return 0;
    }
    if (state.floppy) {
        const tailBlock = Math.ceil(length / (state.sectorsPerBlock * sectorSize));
        if (!releaseFloppyBlocks(state, file.file, tailBlock)) {
            return qerrBm;
        }
        setStoredLength(state, file, length);
        return 0;
    }
    const keepClusters = Math.max(Math.ceil(position / (state.sectorsPerCluster * sectorSize)), 1);
    let cluster = file.file;
    for (let i = 1; i < keepClusters; i += 1) {
        cluster = nextCluster(state, cluster);
        if (cluster <= 0) {
            break;
        }
    }
    if (cluster > 0) {
        const tail = nextCluster(state, cluster);
        cpu.writePointerWord(state.image, winFatOffset + cluster * 2, 0);
        if (tail > 0) {
            releaseChain(state, tail);
        }
    }
    setStoredLength(state, file, length);
    return 0;
}

/**
 * Put a cluster chain at the head of the free list, stopping at a damaged
 * or looping link.
 *
 * @param {State} state
 * @param {number} first
 */
function releaseChain(state, first) {
    const chain = [];
    let cluster = first;
    const seen = new Set();
    while (cluster > 0 && cluster < state.clusterCount && !seen.has(cluster)) {
        seen.add(cluster);
        chain.push(cluster);
        cluster = nextCluster(state, cluster);
    }
    if (chain.length === 0) {
        return;
    }
    state.chainCuts += 1;
    const freeCount = cpu.readPointerWord(state.image, winFreeClusterCountOffset);
    cpu.writePointerWord(state.image, winFatOffset + chain[chain.length - 1] * 2, cpu.readPointerWord(state.image, winFirstFreeClusterOffset));
    cpu.writePointerWord(state.image, winFirstFreeClusterOffset, chain[0]);
    cpu.writePointerWord(state.image, winFreeClusterCountOffset, Math.min(freeCount + chain.length, 0xFFFF));
    markModified(state);
}

/**
 * Create a QL5A/QL5B file. A root entry's position is its implicit id, as in
 * SMSQ/E; elsewhere the id is `0x800` plus the group holding block 0, stored
 * plus one at `hdr_flid`, so it cannot clash with ids in other directories.
 * Block 0 and any directory growth are claimed before the new length and
 * header are published, and released again when either cannot be.
 *
 * @param {State} state
 * @param {FileId} parent
 * @param {string} name
 * @param {number} now
 * @returns {FileId | null}
 */
function createFloppyFile(state, parent, name, now) {
    const blockBytes = state.sectorsPerBlock * sectorSize;
    if (blockBytes <= 0) {
        return null;
    }
    const oldLength = storedFileLength(state, parent);
    const entry = freeDirectoryEntry(state, parent);
    let fileId = entry;
    let slot = -1;
    if (parent.entry >= 0) {
        slot = findFreeFloppySlot(state, firstFloppyDataBlock(state));
        if (slot < 0) {
            return null;
        }
        fileId = flpSubdirectoryIdBit | slot;
    } else if (entry >= flpSubdirectoryIdBit) {
        return null;
    }
    // Slots left for an id whose entry was cleared elsewhere would shadow its blocks.
    if (!floppyFileIdValid(fileId) || !releaseFloppyBlocks(state, fileId, 0)) {
        return null;
    }
    let claimed = false;
    if (slot >= 0) {
        claimed = claimFloppySlot(state, slot, fileId, 0);
    } else {
        claimed = allocateFloppyBlock(state, fileId, 0);
    }
    if (!claimed) {
        return null;
    }
    const created = {parent: parent.file, file: fileId, entry};
    const newLength = Math.max(oldLength, (entry + 1) * fileHeaderSize);
    let header = -1;
    let data = -1;
    if (ensureFloppyCapacity(state, parent, newLength)) {
        header = directoryHeader(state, parent, entry, null);
        data = fileSectorOffset(state, created, 0, null);
    }
    if (header < 0 || data < 0) {
        if (newLength > oldLength) {
            releaseFloppyBlocks(state, parent.file, Math.ceil(oldLength / blockBytes));
        }
        releaseFloppyBlocks(state, fileId, 0);
        return null;
    }
    if (newLength > oldLength) {
        setStoredLength(state, parent, newLength);
    }
    writeNewFileHeader(state, header, data, name, now);
    if (parent.entry >= 0) {
        cpu.writePointerWord(state.image, header + fileIdOffset, fileId + 1);
    }
    markModified(state);
    return created;
}

/**
 * File id of directory entry `entry`, whose header is at `header`. QLWA stores
 * the first cluster. QL5A/QL5B root entries use their position; entries in
 * subdirectories store the map id plus one, as SMSQ/E does.
 *
 * @param {State} state
 * @param {FileId} directory
 * @param {number} entry
 * @param {number} header
 * @returns {number}
 */
function directoryEntryId(state, directory, entry, header) {
    const stored = cpu.readPointerWord(state.image, header + fileIdOffset);
    if (!state.floppy) {
        return stored;
    }
    if (directory.entry < 0) {
        return entry;
    }
    return stored - 1;
}

/**
 * Free every map slot of `fileId` from `firstBlock` on, as `0xFDFFFF`.
 *
 * @param {State} state
 * @param {number} fileId
 * @param {number} firstBlock
 * @returns {boolean}
 */
function releaseFloppyBlocks(state, fileId, firstBlock) {
    const released = [];
    const slotCount = mapSlotCount(state);
    for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
        const slot = readMapSlot(state, slotIndex);
        if (slot < 0 || (slot >>> 16) === flpFileMapFree) {
            continue;
        }
        if ((slot >>> flpFileMapBlockBits) === fileId && (slot & flpFileMapBlockMask) >= firstBlock) {
            released.push({slotIndex, slot});
        }
    }
    if (released.length === 0) {
        return true;
    }
    const free = cpu.readPointerWord(state.image, flpFreeSectorsOffset) + released.length * state.sectorsPerBlock;
    if (free > 0xFFFF) {
        return false;
    }
    for (const item of released) {
        writeMapSlot(state, item.slotIndex, flpFileMapFreeSlot);
        state.fileMap.delete(item.slot);
    }
    cpu.writePointerWord(state.image, flpFreeSectorsOffset, free);
    markModified(state);
    return true;
}

/**
 * The file byte at the channel position, or -1 when its sector is not mapped.
 *
 * @param {State} state
 * @param {Channel} channel
 * @returns {number}
 */
function readFileByte(state, channel) {
    const position = channel.position;
    const base = fileSectorOffset(state, channel.file, Math.floor(position / sectorSize), channelCursor(state, channel));
    if (base < 0) {
        return -1;
    }
    return state.image[base + position % sectorSize];
}

/**
 * Copy file bytes to guest memory at A1 for IO.FLINE (`line`, which stops
 * after a line feed), IO.FSTRG, and FS.LOAD. D0 gets the status, D1 the count
 * and A1 the address after the last byte.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 * @param {CpuBus} bus
 * @param {boolean} line
 * @param {number} requested
 */
function transferRead(state, channel, c, bus, line, requested) {
    let address = c.reg[9] & 0xFFFFFF;
    let count = 0;
    let status = 0;
    let lineEnded = false;
    const cursor = channelCursor(state, channel);
    while (count < requested) {
        if (channel.position >= channel.eof) {
            status = qerrEof;
            break;
        }
        if (address < cpu.qdosUserRamBase || address >= bus.mem.length) {
            status = qerrBp;
            break;
        }
        const base = fileSectorOffset(state, channel.file, Math.floor(channel.position / sectorSize), cursor);
        if (base < 0) {
            status = qerrBm;
            break;
        }
        const offset = channel.position % sectorSize;
        const start = base + offset;
        let take = Math.min(
            requested - count,
            channel.eof - channel.position,
            bus.mem.length - address,
            sectorSize - offset,
        );
        if (line) {
            for (let i = 0; i < take; i += 1) {
                if (state.image[start + i] === 10) {
                    take = i + 1;
                    break;
                }
            }
        }
        bus.beforeMemoryWrite(address, take);
        bus.mem.set(state.image.subarray(start, start + take), address);
        address += take;
        channel.position += take;
        count += take;
        if (line && state.image[start + take - 1] === 10) {
            lineEnded = true;
            break;
        }
    }
    if (!line && count > 0) {
        status = 0;
    } else if (line && status === 0 && !lineEnded) {
        // The buffer filled before the line feed.
        status = qerrBf;
    }
    c.reg[0] = status;
    c.reg[1] = count;
    c.reg[9] = address;
}

/**
 * Copy guest bytes at A1 into the file for IO.SSTRG (`wordCount`, which also
 * reports the count in D1) and FS.SAVE; A1 ends past them. As with the ROM's
 * Microdrive driver, they can come from anywhere, the ROMs included.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 * @param {CpuBus} bus
 * @param {number} requested
 * @param {boolean} wordCount
 */
function transferWrite(state, channel, c, bus, requested, wordCount) {
    if (wordCount) {
        c.reg[1] = 0;
    }
    if (!channelWritable(channel)) {
        c.reg[0] = qerrRo;
        return;
    }
    const address = c.reg[9] & 0xFFFFFF;
    if (requested > Math.max(bus.mem.length - address, 0)) {
        c.reg[0] = qerrBp;
        return;
    }
    if (requested > 0) {
        channel.updated = bus.readHwLongClock();
    }
    const start = channel.position;
    c.reg[0] = writeFileBytes(state, channel, bus.mem, address, requested);
    const sent = channel.position - start;
    if (wordCount) {
        c.reg[1] = sent;
    }
    c.reg[9] = address + sent;
}

/**
 * Write bytes at the channel position, growing the file and moving its end as
 * needed; returns 0 or a QDOS error code.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Uint8Array} source
 * @param {number} sourceOffset
 * @param {number} count
 * @returns {number}
 */
function writeFileBytes(state, channel, source, sourceOffset, count) {
    if (count === 0) {
        return 0;
    }
    if (channel.position > 0x7FFFFFFF - count || !ensureFileCapacity(state, channel.file, channel.position + count)) {
        return qerrDf;
    }
    let status = 0;
    const cursor = channelCursor(state, channel);
    for (let i = 0; i < count;) {
        const base = fileSectorOffset(state, channel.file, Math.floor(channel.position / sectorSize), cursor);
        if (base < 0) {
            status = qerrBm;
            break;
        }
        const offset = channel.position % sectorSize;
        const take = Math.min(count - i, sectorSize - offset);
        state.image.set(source.subarray(sourceOffset + i, sourceOffset + i + take), base + offset);
        channel.position += take;
        i += take;
    }
    if (channel.position > channel.eof) {
        channel.eof = channel.position;
        setStoredLength(state, channel.file, channel.eof);
    }
    if (state.folder !== null) {
        const node = state.folder.nodes.get(channel.file.file);
        if (node !== undefined) {
            node.dirty = true;
        }
    }
    markModified(state);
    return status;
}

/**
 * The channel's place in its file's cluster chain, back at the first cluster
 * when a chain has been cut since.
 *
 * @param {State} state
 * @param {Channel} channel
 * @returns {{cluster: number, index: number}}
 */
function channelCursor(state, channel) {
    if (channel.cursorCuts !== state.chainCuts) {
        channel.cursor.cluster = channel.file.file;
        channel.cursor.index = 0;
        channel.cursorCuts = state.chainCuts;
    }
    return channel.cursor;
}

/**
 * Grow a file's cluster chain or floppy blocks to hold `byteLength` bytes;
 * false when the medium is full or the chain is damaged.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {number} byteLength
 * @returns {boolean}
 */
function ensureFileCapacity(state, file, byteLength) {
    if (state.folder !== null) {
        const node = state.folder.nodes.get(file.file);
        if (node === undefined) {
            return false;
        }
        return growFolderNode(state, node, byteLength);
    }
    if (state.floppy) {
        return ensureFloppyCapacity(state, file, byteLength);
    }
    const clusterBytes = state.sectorsPerCluster * sectorSize;
    const neededClusters = Math.max(Math.ceil(byteLength / clusterBytes), 1);
    // The chain already holds the file's stored length.
    if (neededClusters <= Math.ceil(storedFileLength(state, file) / clusterBytes)) {
        return true;
    }
    let cluster = file.file;
    const seen = new Set();
    for (let count = 1; count < neededClusters; count += 1) {
        if (seen.has(cluster)) {
            return false;
        }
        seen.add(cluster);
        const next = nextCluster(state, cluster);
        if (next < 0) {
            return false;
        }
        if (next > 0) {
            cluster = next;
            continue;
        }
        const allocated = allocateCluster(state);
        if (allocated < 0) {
            return false;
        }
        cpu.writePointerWord(state.image, winFatOffset + cluster * 2, allocated);
        markModified(state);
        cluster = allocated;
    }
    return true;
}

/**
 * Take the first cluster off the free list as a one-cluster chain, or -1 when
 * the disk is full.
 *
 * @param {State} state
 * @returns {number}
 */
function allocateCluster(state) {
    const freeCount = cpu.readPointerWord(state.image, winFreeClusterCountOffset);
    const cluster = cpu.readPointerWord(state.image, winFirstFreeClusterOffset);
    if (freeCount === 0 || cluster <= 0 || cluster >= state.clusterCount) {
        return -1;
    }
    const next = nextCluster(state, cluster);
    if (next < 0) {
        return -1;
    }
    cpu.writePointerWord(state.image, winFirstFreeClusterOffset, next);
    cpu.writePointerWord(state.image, winFreeClusterCountOffset, freeCount - 1);
    cpu.writePointerWord(state.image, winFatOffset + cluster * 2, 0);
    markModified(state);
    return cluster;
}

/**
 * Record a file's length, 64-byte header included, in its directory entry,
 * or for the root directory in the medium header.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {number} length
 */
function setStoredLength(state, file, length) {
    const node = state.folder?.nodes.get(file.file);
    if (node !== undefined) {
        node.length = length;
    }
    if (file.entry >= 0) {
        const header = fileHeader(state, file);
        if (header >= 0) {
            cpu.writePointerLong(state.image, header + qdosFileLength, length);
        }
    } else if (state.floppy) {
        cpu.writePointerWord(state.image, flpRootDirSectorsOffset, Math.floor(length / sectorSize));
        cpu.writePointerWord(state.image, flpRootDirBytesOffset, length % sectorSize);
        state.rootLength = length;
    } else if (state.folder === null) {
        cpu.writePointerLong(state.image, winRootLengthOffset, length);
    }
    markModified(state);
}

/**
 * Map every block that a `byteLength`-byte file needs. Blocks below the stored
 * length are already mapped, so only its last block and new ones are checked.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {number} byteLength
 * @returns {boolean}
 */
function ensureFloppyCapacity(state, file, byteLength) {
    const blockBytes = state.sectorsPerBlock * sectorSize;
    if (blockBytes <= 0 || !floppyFileIdValid(file.file)) {
        return false;
    }
    const needed = Math.max(Math.ceil(byteLength / blockBytes), 1);
    for (let block = Math.floor(storedFileLength(state, file) / blockBytes); block < needed; block += 1) {
        if (state.fileMap.has((file.file << flpFileMapBlockBits) | block)) {
            continue;
        }
        if (!allocateFloppyBlock(state, file.file, block)) {
            return false;
        }
    }
    return true;
}

/**
 * Map `block` of `fileId` to a free group. Like SMSQ/E, the search starts after
 * the file's previous block, or after cylinder 0 for block 0.
 *
 * @param {State} state
 * @param {number} fileId
 * @param {number} block
 * @returns {boolean}
 */
function allocateFloppyBlock(state, fileId, block) {
    let start = firstFloppyDataBlock(state);
    if (block > 0) {
        const previous = state.fileMap.get(((fileId << flpFileMapBlockBits) | block) - 1);
        if (previous !== undefined) {
            start = previous / state.sectorsPerBlock + 1;
        }
    }
    const slot = findFreeFloppySlot(state, start);
    if (slot < 0) {
        return false;
    }
    return claimFloppySlot(state, slot, fileId, block);
}

/**
 * First free map slot from `start` on, wrapping round to slot 0, or -1.
 *
 * @param {State} state
 * @param {number} start
 * @returns {number}
 */
function findFreeFloppySlot(state, start) {
    const slotCount = mapSlotCount(state);
    for (let i = 0; i < slotCount; i += 1) {
        const slotIndex = (start + i) % slotCount;
        const offset = mapByteOffset(state, flpFileMapOffset + slotIndex * flpFileMapSlotSize);
        if (offset >= 0 && state.image[offset] === flpFileMapFree) {
            return slotIndex;
        }
    }
    return -1;
}

/**
 * Usable QL5A/QL5B map slots: one per block, limited by the map sectors and
 * rounded down to an even count.
 *
 * @param {State} state
 * @returns {number}
 */
function mapSlotCount(state) {
    if (state.sectorsPerBlock <= 0) {
        return 0;
    }
    const byteCount = state.fatSectors * sectorSize - flpFileMapOffset;
    if (byteCount <= 0) {
        return 0;
    }
    const slotCount = Math.min(
        Math.floor(state.totalSectors / state.sectorsPerBlock),
        Math.floor(byteCount / flpFileMapSlotSize),
    );
    return slotCount - slotCount % 2;
}

/**
 * Give free map slot `slotIndex` to `block` of `fileId`. A block that is
 * already mapped keeps its slot: remounting keeps the first slot for a block,
 * so a second one would change what the file reads after a download.
 *
 * @param {State} state
 * @param {number} slotIndex
 * @param {number} fileId
 * @param {number} block
 * @returns {boolean}
 */
function claimFloppySlot(state, slotIndex, fileId, block) {
    const value = (fileId << flpFileMapBlockBits) | block;
    if (state.fileMap.has(value)) {
        return true;
    }
    const free = cpu.readPointerWord(state.image, flpFreeSectorsOffset);
    if (!floppyFileIdValid(fileId) || block > flpFileMapBlockMask || free < state.sectorsPerBlock) {
        return false;
    }
    const current = readMapSlot(state, slotIndex);
    if (current < 0 || (current >>> 16) !== flpFileMapFree || !writeMapSlot(state, slotIndex, value)) {
        return false;
    }
    state.fileMap.set(value, slotIndex * state.sectorsPerBlock);
    cpu.writePointerWord(state.image, flpFreeSectorsOffset, free - state.sectorsPerBlock);
    markModified(state);
    return true;
}

/**
 * The 24-bit map slot, or -1 when one of its bytes lies outside the image.
 *
 * @param {State} state
 * @param {number} slotIndex
 * @returns {number}
 */
function readMapSlot(state, slotIndex) {
    let value = 0;
    for (let i = 0; i < flpFileMapSlotSize; i += 1) {
        const offset = mapByteOffset(state, flpFileMapOffset + slotIndex * flpFileMapSlotSize + i);
        if (offset < 0) {
            return -1;
        }
        value = (value << 8) | state.image[offset];
    }
    return value;
}

/**
 * Write all three bytes of a map slot, which may span two sectors, or none
 * when one of them lies outside the image.
 *
 * @param {State} state
 * @param {number} slotIndex
 * @param {number} value
 * @returns {boolean}
 */
function writeMapSlot(state, slotIndex, value) {
    const offsets = [];
    for (let i = 0; i < flpFileMapSlotSize; i += 1) {
        const offset = mapByteOffset(state, flpFileMapOffset + slotIndex * flpFileMapSlotSize + i);
        if (offset < 0) {
            return false;
        }
        offsets.push(offset);
    }
    for (let i = 0; i < offsets.length; i += 1) {
        state.image[offsets[i]] = (value >> ((flpFileMapSlotSize - 1 - i) * 8)) & 0xFF;
    }
    return true;
}

/**
 * Image offset of file-map byte `offset`; the map fills logical sectors from 0.
 *
 * @param {State} state
 * @param {number} offset
 * @returns {number}
 */
function mapByteOffset(state, offset) {
    const base = logicalSectorOffset(state, Math.floor(offset / sectorSize));
    if (base < 0) {
        return -1;
    }
    return base + offset % sectorSize;
}

/**
 * Report whether `fileId` can own map slots. From `0xF80` a slot's first byte
 * would read as the map (`0xF8`), free (`0xFD`), bad (`0xFE`) or `0xFF` marker.
 *
 * @param {number} fileId
 * @returns {boolean}
 */
function floppyFileIdValid(fileId) {
    return fileId >= 0 && fileId < flpFileMapFirstSpecialId;
}

/**
 * FS.MDINF: copy the medium name from the image to A1, and return the free
 * sectors in the high word of D1 and the total in the low word, both capped at
 * 32767.
 *
 * @param {State} state
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function mediumInfo(state, c, bus) {
    const address = c.reg[9] & 0xFFFFFF;
    if (address < cpu.qdosUserRamBase || address + mediumNameSize > bus.mem.length) {
        c.reg[0] = qerrBp;
        return;
    }
    let medium;
    if (state.folder !== null) {
        medium = state.folder.medium;
        c.reg[1] = (maxReportedSectors << 16) | maxReportedSectors;
    } else {
        let offset = winNameOffset;
        if (state.floppy) {
            offset = flpMediumNameOffset;
        }
        medium = state.image.subarray(offset, offset + mediumNameSize);
        const drive = info(state);
        c.reg[1] = (drive.freeSectors << 16) | drive.totalSectors;
    }
    bus.beforeMemoryWrite(address, mediumNameSize);
    bus.mem.set(medium, address);
    c.reg[9] = address + mediumNameSize;
}

/**
 * User-visible drive status. Sector counts are the ones QDOS reports for the
 * medium, both capped at 32767. The counters grow with each guest read or
 * write, so a change since the last look means the drive was busy.
 *
 * @typedef {{
 *   inserted: boolean,
 *   name: string,
 *   modified: boolean,
 *   driverReady: boolean,
 *   generation: number,
 *   freeSectors: number,
 *   totalSectors: number,
 *   readCount: number,
 *   writeCount: number,
 *   folder: boolean,
 *   writeError: string | null,
 * }} DriveInfo
 */

/**
 * @param {State} state
 * @returns {DriveInfo}
 */
export function info(state) {
    let free = 0;
    let total = 0;
    const hosted = state.folder !== null;
    if (state.inserted && !hosted) {
        free = Math.min(freeSectors(state), qdosMaxSectorCount);
        total = Math.min(state.totalSectors, qdosMaxSectorCount);
    }
    return {
        inserted: state.inserted,
        name: state.name,
        modified: state.modified,
        driverReady: state.driverReady,
        generation: state.generation,
        freeSectors: free,
        totalSectors: total,
        readCount: state.readCount,
        writeCount: state.writeCount,
        folder: hosted,
        writeError: state.folder?.writeError ?? null,
    };
}

/**
 * FS.HEADR: copy the first D2 bytes of the file header to A1, at least 4 and
 * an even count, with the length field giving the file's current length.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function readFileHeader(state, channel, c, bus) {
    const count = Math.min(Math.max(c.reg[2] & 0xFFFE, 4), fileHeaderSize);
    const address = c.reg[9] & 0xFFFFFF;
    if (address < cpu.qdosUserRamBase || address + count > bus.mem.length) {
        c.reg[0] = qerrBp;
        return;
    }
    const result = new Uint8Array(fileHeaderSize);
    const header = fileHeader(state, channel.file);
    if (header < 0) {
        result[qdosFileType] = directoryType;
    } else {
        result.set(state.image.subarray(header, header + fileHeaderSize));
    }
    cpu.writePointerLong(result, 0, fileLength(state, channel.file));
    bus.beforeMemoryWrite(address, count);
    bus.mem.set(result.subarray(0, count), address);
    c.reg[1] = count;
    c.reg[9] = address + count;
}

/**
 * A file's data length, without the 64-byte header.
 *
 * @param {State} state
 * @param {FileId} file
 * @returns {number}
 */
function fileLength(state, file) {
    return Math.max(storedFileLength(state, file) - fileHeaderSize, 0);
}

/**
 * The length a directory entry records for a file, or the medium records for
 * the root directory; it counts the 64-byte file header.
 *
 * @param {State} state
 * @param {FileId} file
 * @returns {number}
 */
function storedFileLength(state, file) {
    if (state.folder !== null) {
        const node = state.folder.nodes.get(file.file);
        if (node === undefined) {
            return 0;
        }
        return node.length;
    }
    if (file.entry < 0) {
        if (state.floppy) {
            return state.rootLength;
        }
        return cpu.readPointerLong(state.image, winRootLengthOffset);
    }
    const header = fileHeader(state, file);
    if (header < 0) {
        return 0;
    }
    return cpu.readPointerLong(state.image, header + qdosFileLength);
}

/**
 * FS.HEADS: take header bytes 4-13 (access, type, dataspace, and extra
 * information) from guest memory; the length and name stay the file system's.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function setFileHeader(state, channel, c, bus) {
    if (!channelWritable(channel)) {
        c.reg[0] = qerrRo;
        return;
    }
    const header = fileHeader(state, channel.file);
    const address = c.reg[9] & 0xFFFFFF;
    if (header < 0 || address + 14 > bus.mem.length) {
        c.reg[0] = qerrBp;
        return;
    }
    state.image.set(bus.mem.subarray(address + 4, address + 14), header + 4);
    c.reg[1] = (c.reg[1] & ~0xFFFF) | 14;
    markHeaderModified(state, header);
}

/**
 * FS.DATE: a zero low byte in D2 picks the update date, otherwise the backup
 * date. D1 negative reads it, 0 sets it to now, and any other value sets it;
 * D1 returns the date in effect.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function fileDate(state, channel, c, bus) {
    const header = fileHeader(state, channel.file);
    if (header < 0) {
        c.reg[0] = qerrBp;
        return;
    }
    let offset = fileBackupDate;
    if ((c.reg[2] & 0xFF) === 0) {
        offset = qdosFileUpdate;
    }
    if (c.reg[1] < 0) {
        c.reg[1] = cpu.readPointerLong(state.image, header + offset) | 0;
        return;
    }
    if (!channelWritable(channel)) {
        c.reg[0] = qerrRo;
        return;
    }
    let date = c.reg[1];
    if (date === 0) {
        date = bus.readHwLongClock();
    }
    if (offset === qdosFileUpdate) {
        // A date set here stays when the channel closes.
        channel.updated = -1;
    }
    cpu.writePointerLong(state.image, header + offset, date);
    c.reg[1] = date;
    markHeaderModified(state, header);
}

/**
 * FS.VERS: D1 of 0 reads the version, negative increments it, and positive sets
 * it; D1 returns the version in effect.
 *
 * @param {State} state
 * @param {Channel} channel
 * @param {Cpu} c
 */
function fileVersionOp(state, channel, c) {
    const header = fileHeader(state, channel.file);
    if (header < 0) {
        c.reg[0] = qerrBp;
        return;
    }
    let version = cpu.asI16(cpu.readPointerWord(state.image, header + fileVersion));
    if (c.reg[1] === 0) {
        c.reg[1] = version;
        return;
    }
    if (!channelWritable(channel)) {
        c.reg[0] = qerrRo;
        return;
    }
    if (c.reg[1] < 0) {
        version += 1;
    } else {
        version = c.reg[1];
    }
    cpu.writePointerWord(state.image, header + fileVersion, version);
    c.reg[1] = cpu.asI16(version & 0xFFFF);
    markHeaderModified(state, header);
}

/**
 * Image offset of a file's header in its directory, or -1 for the root
 * directory, which has none.
 *
 * @param {State} state
 * @param {FileId} file
 * @returns {number}
 */
function fileHeader(state, file) {
    if (file.entry < 0) {
        return -1;
    }
    return directoryHeader(state, {parent: 0, file: file.parent, entry: -1}, file.entry, null);
}

/**
 * @param {Channel} channel
 * @returns {boolean}
 */
function channelWritable(channel) {
    return !channel.isDirectory && channel.key !== openShare;
}

/**
 * FS.XINF: fill the 64-byte block at A1 with the image's file name as the
 * medium name, the driver name, drive number, allocation unit, total and free
 * KiB, and header size; unused fields stay 0xFF.
 *
 * @param {State} state
 * @param {Cpu} c
 * @param {CpuBus} bus
 */
function extendedInfo(state, c, bus) {
    const address = c.reg[9] & 0xFFFFFF;
    if (address < cpu.qdosUserRamBase || address + 64 > bus.mem.length) {
        c.reg[0] = qerrBp;
        return;
    }
    bus.beforeMemoryWrite(address, 64);
    bus.mem.fill(0xFF, address, address + 64);
    writeQdosName(bus.mem, address, state.name, 20);
    writeQdosName(bus.mem, address + 22, state.driver, state.driver.length);
    bus.mem[address + 28] = 1;
    bus.mem[address + 29] = 0;
    let allocationBytes = sectorSize;
    let total = maxReportedSectors;
    let free = maxReportedSectors;
    if (state.folder === null) {
        total = state.totalSectors;
        free = freeSectors(state);
        if (!state.floppy) {
            allocationBytes = state.sectorsPerCluster * sectorSize;
        }
    }
    cpu.writePointerWord(bus.mem, address + 30, allocationBytes);
    cpu.writePointerLong(bus.mem, address + 32, total / 2);
    cpu.writePointerLong(bus.mem, address + 36, free / 2);
    cpu.writePointerLong(bus.mem, address + 40, fileHeaderSize);
}

/**
 * @param {State} state
 * @returns {number}
 */
function freeSectors(state) {
    if (state.floppy) {
        return cpu.readPointerWord(state.image, flpFreeSectorsOffset);
    }
    return cpu.readPointerWord(state.image, winFreeClusterCountOffset) * state.sectorsPerCluster;
}

/**
 * Record only the header the guest changed. Rebuilding QL.META from all
 * cached headers could undo a host edit in a directory last read earlier.
 *
 * @param {State} state
 * @param {number} header
 */
function markHeaderModified(state, header) {
    markModified(state);
    const drive = state.folder;
    if (drive === null) {
        return;
    }
    const image = state.image;
    const node = drive.nodes.get(cpu.readPointerWord(image, header + fileIdOffset));
    if (node === undefined || node.isDirectory) {
        return;
    }
    const date = cpu.readPointerLong(image, header + qdosFileUpdate) | 0;
    const backup = cpu.readPointerLong(image, header + fileBackupDate) | 0;
    /** @type {import("./folder.js").MetaFields} */
    const fields = {
        type: image[header + qdosFileType],
        access: image[header + qdosFileAccess],
        data: cpu.readPointerLong(image, header + qdosFileData) | 0,
        extra: cpu.readPointerLong(image, header + qdosFileExtra) | 0,
        ver: cpu.asI16(cpu.readPointerWord(image, header + fileVersion)),
        date,
        backup,
    };
    if (folder.qdosTimeMatches(date, node.mtimeMs)) {
        fields.date = null;
    }
    if (backup === date) {
        fields.backup = null;
    }
    editFolderMeta(drive, folderHostPath(state, node), fields, node);
}

/**
 * Mark the medium changed: flag it for saving, count the write for the
 * activity light, and bump the update counter in its header, as SMSQ/E does.
 *
 * @param {State} state
 */
function markModified(state) {
    state.modified = true;
    state.writeCount += 1;
    if (state.folder !== null) {
        scheduleFolderFlush(state);
        return;
    }
    let offset = winUpdateCheckOffset;
    if (state.floppy) {
        offset = flpUpdateCountOffset;
    }
    cpu.writePointerLong(state.image, offset, (cpu.readPointerLong(state.image, offset) + 1) >>> 0);
}

/**
 * The QDOS string at `offset`, or null when it is longer than `maxLength` or
 * runs past the end of `bytes`.
 *
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @param {number} maxLength
 * @returns {string | null}
 */
function readQdosName(bytes, offset, maxLength) {
    if (offset < 0 || offset + 2 > bytes.length) {
        return null;
    }
    const length = cpu.readPointerWord(bytes, offset);
    if (length > maxLength || offset + 2 + length > bytes.length) {
        return null;
    }
    let name = "";
    for (let i = 0; i < length; i += 1) {
        name += String.fromCharCode(bytes[offset + 2 + i]);
    }
    return name;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} header
 * @returns {string}
 */
function readHeaderName(bytes, header) {
    const length = Math.min(cpu.readPointerWord(bytes, header + qdosFileName), maxNameLength);
    let name = "";
    for (let i = 0; i < length; i += 1) {
        name += String.fromCharCode(bytes[header + qdosFileName + 2 + i]);
    }
    return name;
}

/**
 * First empty entry after the directory's own header slot or, when every
 * entry is in use, the next one past the end, which is at least 1.
 *
 * @param {State} state
 * @param {FileId} parent
 * @returns {number}
 */
function freeDirectoryEntry(state, parent) {
    const entries = Math.floor(storedFileLength(state, parent) / fileHeaderSize);
    const cursor = {cluster: parent.file, index: 0};
    for (let entry = 1; entry < entries; entry += 1) {
        const header = directoryHeader(state, parent, entry, cursor);
        if (header >= 0 && cpu.readPointerLong(state.image, header + qdosFileLength) === 0) {
            return entry;
        }
    }
    return Math.max(entries, 1);
}

/**
 * Grow the directory if needed and return the slot's offset, or -1 on failure.
 *
 * @param {State} state
 * @param {FileId} parent
 * @param {number} entry
 * @returns {number}
 */
function reserveDirectoryHeader(state, parent, entry) {
    const length = (entry + 1) * fileHeaderSize;
    if (length > storedFileLength(state, parent)) {
        if (!ensureFileCapacity(state, parent, length)) {
            return -1;
        }
        setStoredLength(state, parent, length);
    }
    return directoryHeader(state, parent, entry, null);
}

/**
 * Image offset of a directory's `entry`th header, or -1. A scan passes a
 * `cursor` as for `fileSectorOffset`.
 *
 * @param {State} state
 * @param {FileId} directory
 * @param {number} entry
 * @param {{cluster: number, index: number} | null} cursor
 * @returns {number}
 */
function directoryHeader(state, directory, entry, cursor) {
    const base = fileSectorOffset(state, directory, Math.floor(entry / headersPerSector), cursor);
    if (base < 0) {
        return -1;
    }
    return base + entry % headersPerSector * fileHeaderSize;
}

/**
 * Image offset of the `sector`th 512-byte sector of a file, or -1. On a hard
 * disk, a `cursor` keeps the last cluster found, so a sequential transfer
 * follows the cluster chain on from there rather than from the file start.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {number} sector
 * @param {{cluster: number, index: number} | null} cursor
 * @returns {number}
 */
function fileSectorOffset(state, file, sector, cursor) {
    if (sector < 0) {
        return -1;
    }
    if (state.folder !== null) {
        return folderSectorOffset(state, file.file, sector);
    }
    if (!state.floppy) {
        const index = Math.floor(sector / state.sectorsPerCluster);
        if (index >= state.clusterCount) {
            return -1;
        }
        let first = file.file;
        let links = index;
        if (cursor !== null && cursor.index <= index) {
            first = cursor.cluster;
            links -= cursor.index;
        }
        const cluster = walkChain(state, first, links);
        if (cluster < 0) {
            return -1;
        }
        if (cursor !== null) {
            cursor.cluster = cluster;
            cursor.index = index;
        }
        return clusterSectorOffset(state, cluster, sector % state.sectorsPerCluster);
    }
    const block = Math.floor(sector / state.sectorsPerBlock);
    if (file.file < 0 || file.file > flpFileMapBlockMask || block > flpFileMapBlockMask) {
        return -1;
    }
    const want = (file.file << flpFileMapBlockBits) | block;
    const firstSector = state.fileMap.get(want);
    if (firstSector === undefined) {
        return -1;
    }
    return logicalSectorOffset(state, firstSector + sector % state.sectorsPerBlock);
}

/**
 * Image offset of a floppy logical sector after track-map and interleave mapping.
 *
 * @param {State} state
 * @param {number} sector
 * @returns {number}
 */
function logicalSectorOffset(state, sector) {
    if (sector < 0 || sector >= state.totalSectors) {
        return -1;
    }
    const entry = state.image[flpTrackMapOffset + sector % state.sectorsPerCluster];
    const track = Math.floor(sector / state.sectorsPerCluster);
    const trackSector = entry & 0x7F;
    const side = entry >> 7;
    if (trackSector >= state.sectorsPerTrack) {
        return -1;
    }
    const physicalSector = (track * state.interleave + trackSector) % state.sectorsPerTrack;
    const index = track * state.sectorsPerCluster + physicalSector + side * state.sectorsPerTrack;
    if (index < 0 || index >= state.totalSectors) {
        return -1;
    }
    const offset = index * sectorSize;
    if (offset + sectorSize > state.image.length) {
        return -1;
    }
    return offset;
}

/**
 * @param {State} state
 * @param {number} cluster
 * @param {number} sector
 * @returns {number}
 */
function clusterSectorOffset(state, cluster, sector) {
    if (cluster < 0 || cluster >= state.clusterCount || sector < 0 || sector >= state.sectorsPerCluster) {
        return -1;
    }
    const offset = (cluster * state.sectorsPerCluster + sector) * sectorSize;
    if (offset + sectorSize > state.image.length) {
        return -1;
    }
    return offset;
}

/**
 * @param {State} state
 * @param {number} first
 * @param {number} links
 * @returns {number}
 */
function walkChain(state, first, links) {
    let cluster = first;
    if (cluster <= 0 || cluster >= state.clusterCount || links < 0 || links >= state.clusterCount) {
        return -1;
    }
    for (let i = 0; i < links; i += 1) {
        cluster = nextCluster(state, cluster);
        if (cluster <= 0) {
            return -1;
        }
    }
    return cluster;
}

/**
 * The next cluster of a QLWA chain: 0 ends the chain, and -1 marks a link
 * outside the medium.
 *
 * @param {State} state
 * @param {number} cluster
 * @returns {number}
 */
function nextCluster(state, cluster) {
    if (cluster < 0 || cluster >= state.clusterCount) {
        return -1;
    }
    const next = cpu.readPointerWord(state.image, winFatOffset + cluster * 2);
    if (next >= state.clusterCount) {
        return -1;
    }
    return next;
}

/**
 * Clear a new file's directory entry and data header, then name and date it.
 * The caller writes the file id where the format needs one.
 *
 * @param {State} state
 * @param {number} header
 * @param {number} data
 * @param {string} name
 * @param {number} now
 */
function writeNewFileHeader(state, header, data, name, now) {
    state.image.fill(0, header, header + fileHeaderSize);
    state.image.fill(0, data, data + fileHeaderSize);
    cpu.writePointerLong(state.image, header + qdosFileLength, fileHeaderSize);
    writeHeaderName(state.image, header, name);
    cpu.writePointerLong(state.image, header + qdosFileUpdate, now);
    cpu.writePointerLong(state.image, header + fileBackupDate, now);
}

/**
 * Replace the name field of the header at `header`, cut to its 36 characters.
 *
 * @param {Uint8Array} bytes
 * @param {number} header
 * @param {string} name
 */
function writeHeaderName(bytes, header, name) {
    bytes.fill(0, header + qdosFileName, header + qdosFileName + 2 + maxNameLength);
    writeQdosName(bytes, header + qdosFileName, name, maxNameLength);
}

/**
 * Store `name` as a QDOS string at `offset`, cut to `maxLength` characters.
 *
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @param {string} name
 * @param {number} maxLength
 */
function writeQdosName(bytes, offset, name, maxLength) {
    const length = Math.min(name.length, maxLength);
    cpu.writePointerWord(bytes, offset, length);
    for (let i = 0; i < length; i += 1) {
        bytes[offset + 2 + i] = name.charCodeAt(i);
    }
}

/**
 * First allocation block past cylinder 0, which keeps the map;
 * `sectorsPerCluster` holds sectors per cylinder on a floppy.
 *
 * @param {State} state
 * @returns {number}
 */
function firstFloppyDataBlock(state) {
    return Math.floor(state.sectorsPerCluster / state.sectorsPerBlock);
}

/**
 * Mount WIN1_ from a host folder. The folder is read before the current
 * medium is replaced, so a failed read leaves that medium in place. A folder
 * that is already mounted is written back first; if that write fails it stays.
 *
 * @param {State} state
 * @param {import("./folder.js").HostStore} store
 * @param {string} name
 * @param {function(string | null): void} onDone
 */
export function mountFolder(state, store, name, onDone) {
    const generation = state.generation;
    readFolderSnapshot(store, function (err, metaBytes, metaMtime, entries) {
        if (err !== null || entries === null) {
            onDone(err ?? "Could not list the folder.");
            return;
        }
        // The guest could still write to the old folder during the listing.
        flushFolder(state, function (writeError) {
            if (writeError === null && generation === state.generation) {
                installFolder(state, store, name, metaBytes, metaMtime, entries);
            }
            onDone(writeError);
        });
    });
}

/**
 * Drain all batches before notifying callers, including Eject. A guest
 * write during a flush belongs to the following batch.
 *
 * @param {State} state
 * @param {function(string | null): void} onDone
 */
export function flushFolder(state, onDone) {
    const drive = state.folder;
    if (drive === null) {
        onDone(null);
        return;
    }
    if (drive.timer !== 0) {
        clearTimeout(drive.timer);
        drive.timer = 0;
    }
    if (drive.flushing) {
        drive.flushWait.push(onDone);
        return;
    }
    if (!folderHostWorkLeft(drive)) {
        onDone(null);
        return;
    }
    drive.flushing = true;
    /**
     * @param {string | null} err
     */
    const finish = function (err) {
        // A file written again while its previous bytes were still in flight
        // is dirty once more. Drain that batch before anyone unmounts.
        if (err === null && state.folder === drive && folderHostWorkLeft(drive)) {
            runFolderFlush(state, drive, finish);
            return;
        }
        drive.flushing = false;
        drive.writeError = err;
        if (state.folder === drive && err === null) {
            state.modified = false;
        }
        const waiting = drive.flushWait;
        drive.flushWait = [];
        onDone(err);
        for (const callback of waiting) {
            callback(err);
        }
    };
    runFolderFlush(state, drive, finish);
}

/**
 * Write a mounted folder back, then eject it. An image ejects immediately.
 * A failed write leaves the folder mounted.
 *
 * @param {State} state
 * @param {function(string | null): void} onDone
 */
export function release(state, onDone) {
    const generation = state.generation;
    flushFolder(state, function (err) {
        if (err === null && state.generation === generation) {
            eject(state);
        }
        onDone(err);
    });
}

/**
 * Keep the host path in sync with a rename or MAKE_DIR. A new file
 * that has not been flushed yet only needs a write at its final name.
 *
 * @param {State} state
 * @param {FileId} file
 * @param {string} local
 */
function moveFolderNode(state, file, local) {
    const drive = state.folder;
    const node = drive?.nodes.get(file.file);
    if (drive === null || node === undefined) {
        return;
    }
    const from = folderHostPath(state, node);
    node.parentId = file.parent;
    node.entry = file.entry;
    node.name = local;
    const to = folderHostPath(state, node);
    const fields = drive.meta.map.get(from);
    editFolderMeta(drive, from, undefined);
    // Clear a stale destination row even when the source has no metadata.
    editFolderMeta(drive, to, fields);
    if (node.onDisk) {
        drive.journal.push({op: "move", path: from, to});
    }
}

/**
 * Keep the original fields for the first edit to each path. Field records
 * are replaced as a whole, so the saved values stay valid until writeback.
 *
 * @param {FolderDrive} drive
 * @param {string} path
 * @param {import("./folder.js").MetaFields | undefined} fields
 * @param {FolderNode} [node] The header edited by the guest, if any.
 */
function editFolderMeta(drive, path, fields, node) {
    let previous = drive.meta.map.get(path);
    if (node !== undefined) {
        // A root refresh can load newer metadata while this file is open.
        previous = node.headerMeta;
        node.headerMeta = fields;
    }
    if (previous === fields) {
        return;
    }
    if (!drive.metaBefore.has(path)) {
        drive.metaBefore.set(path, previous);
    }
    folder.setMeta(drive.meta, path, fields);
}

/**
 * Read QL.META and the root listing before either result is used.
 *
 * @param {import("./folder.js").HostStore} store
 * @param {function(string | null, Uint8Array | null, number, import("./folder.js").HostEntry[] | null): void} onDone
 */
function readFolderSnapshot(store, onDone) {
    store.read(folder.metaName, function (err, bytes, mtime) {
        if (err !== null) {
            onDone(err, null, 0, null);
            return;
        }
        store.list("", function (listError, entries) {
            onDone(listError, bytes, mtime, entries);
        });
    });
}

/**
 * Install a folder that has already been read. The previous medium is dropped
 * only after that read has succeeded.
 *
 * @param {State} state
 * @param {import("./folder.js").HostStore} store
 * @param {string} name
 * @param {Uint8Array | null} metaBytes
 * @param {number} metaMtime
 * @param {import("./folder.js").HostEntry[]} entries
 */
function installFolder(state, store, name, metaBytes, metaMtime, entries) {
    eject(state);
    state.image = new Uint8Array(sectorSize * 8);
    state.name = name;
    state.inserted = true;
    state.rootFile = folderRootId;
    state.chainCuts = 0;
    const medium = new Uint8Array(mediumNameSize);
    medium.fill(0x20);
    const label = name.slice(0, mediumNameSize);
    for (let i = 0; i < label.length; i += 1) {
        const code = label.charCodeAt(i);
        if (code > 0 && code < 256) {
            medium[i] = code;
        }
    }
    /** @type {FolderDrive} */
    const drive = {
        store,
        nodes: new Map(),
        nextId: folderRootId + 1,
        used: 0,
        meta: folder.parseMeta(folder.decodeText(metaBytes)),
        metaBefore: new Map(),
        metaSeen: metaBytes !== null,
        metaMtimeMs: metaMtime,
        block: null,
        waitingCpu: null,
        fail: 0,
        journal: [],
        timer: 0,
        flushing: false,
        writeError: null,
        flushWait: [],
        medium,
        pass: 1,
    };
    state.folder = drive;
    const root = blankFolderNode(folderRootId, 0, "", true);
    drive.nodes.set(root.id, root);
    applyFolderList(state, root, entries);
    drive.pass += 1;
}

/**
 * @param {number} id
 * @param {number} parentId
 * @param {string} name
 * @param {boolean} isDirectory
 * @returns {FolderNode}
 */
function blankFolderNode(id, parentId, name, isDirectory) {
    return {
        id,
        parentId,
        entry: -1,
        name,
        isDirectory,
        listed: false,
        hiddenEntries: false,
        onDisk: false,
        dirty: false,
        seenPass: 0,
        readPass: 0,
        base: 0,
        capacity: 0,
        length: fileHeaderSize,
        mtimeMs: 0,
        headerMeta: undefined,
    };
}

/**
 * Drop the folder record. An in-flight write keeps the store it already captured.
 *
 * @param {State} state
 */
function discardFolder(state) {
    const drive = state.folder;
    if (drive === null) {
        return;
    }
    if (drive.timer !== 0) {
        clearTimeout(drive.timer);
        drive.timer = 0;
    }
    cancelFolderWait(drive);
    state.folder = null;
}

/**
 * Journal entries, header text, or file bytes a flush has not yet copied.
 * Directory nodes are not written as payloads, so a dirty directory is not
 * a reason to start another flush.
 *
 * @param {FolderDrive} drive
 * @returns {boolean}
 */
function folderHostWorkLeft(drive) {
    if (drive.journal.length !== 0 || drive.metaBefore.size !== 0) {
        return true;
    }
    for (const node of drive.nodes.values()) {
        if (node.dirty && !node.isDirectory) {
            return true;
        }
    }
    return false;
}

/**
 * Ask the open to list `nodeId` when its directory is missing or stale.
 * True when the caller should stop and honour `block`.
 *
 * @param {State} state
 * @param {number} nodeId
 * @returns {boolean}
 */
function folderBlockIfStale(state, nodeId) {
    const drive = state.folder;
    if (drive === null) {
        return false;
    }
    if (drive.block !== null) {
        return true;
    }
    const node = drive.nodes.get(nodeId);
    if (node === undefined || !node.isDirectory) {
        return false;
    }
    if (node.listed && (node.seenPass === drive.pass || drive.flushing || folderHostWorkLeft(drive))) {
        return false;
    }
    drive.block = {kind: "list", node};
    return true;
}

/**
 * Complete one request before retrying the driver opcode. The request itself
 * identifies the wait, so a late reply after reset or eject has no effect.
 *
 * @param {State} state
 * @param {FolderDrive} drive
 * @param {Cpu} c
 */
function satisfyFolderBlock(state, drive, c) {
    const block = drive.block;
    if (block === null) {
        return;
    }
    const finish = function (/** @type {number} */ error) {
        if (drive.block === block) {
            cancelFolderWait(drive);
            drive.fail = error;
        }
    };
    if (block.kind === "flush") {
        flushFolder(state, function (err) {
            if (err !== null) {
                finish(qerrDf);
                return;
            }
            finish(0);
        });
    } else if (block.kind === "list") {
        drive.store.list(folderHostPath(state, block.node), function (err, entries) {
            if (drive.block !== block) {
                return;
            }
            if (err !== null || entries === null) {
                finish(qerrDf);
                return;
            }
            acceptFolderList(state, block.node, entries, finish);
        });
    } else {
        drive.store.read(folderHostPath(state, block.node), function (err, bytes, mtime) {
            if (drive.block !== block) {
                return;
            }
            if (err !== null) {
                finish(qerrDf);
            } else if (bytes === null) {
                finish(qerrNf);
            } else {
                finish(applyFolderRead(state, block.node, bytes, mtime));
            }
        });
    }
    if (drive.block === block) {
        drive.waitingCpu = c;
        c.hostWait = true;
        c.pc = c.currentInstructionPc;
    }
}

/** @param {FolderDrive} drive */
function cancelFolderWait(drive) {
    drive.block = null;
    drive.fail = 0;
    if (drive.waitingCpu !== null) {
        drive.waitingCpu.hostWait = false;
        drive.waitingCpu = null;
    }
}

/**
 * Take a root listing's QL.META when its modification time moved, then rebuild
 * the directory. A guest header edit keeps the copy already in memory.
 *
 * @param {State} state
 * @param {FolderNode} node
 * @param {import("./folder.js").HostEntry[]} entries
 * @param {function(number): void} onDone
 */
function acceptFolderList(state, node, entries, onDone) {
    const drive = state.folder;
    if (drive === null) {
        return;
    }
    const block = drive.block;
    /** @type {import("./folder.js").HostEntry | null} */
    let metaHit = null;
    if (node.id === folderRootId) {
        for (let i = 0; i < entries.length; i += 1) {
            if (entries[i].kind === "file" && entries[i].name.toUpperCase() === folder.metaName) {
                metaHit = entries[i];
                break;
            }
        }
    }
    if (metaHit !== null && drive.metaBefore.size === 0 && metaHit.mtimeMs !== drive.metaMtimeMs) {
        drive.store.read(folder.metaName, function (err, bytes, mtime) {
            if (drive.block !== block) {
                return;
            }
            if (err !== null) {
                onDone(qerrDf);
                return;
            }
            drive.meta = folder.parseMeta(folder.decodeText(bytes));
            drive.metaSeen = bytes !== null;
            drive.metaMtimeMs = mtime;
            applyFolderList(state, node, entries);
            onDone(0);
        });
        return;
    }
    if (node.id === folderRootId && metaHit === null && drive.metaSeen && drive.metaBefore.size === 0) {
        drive.meta = folder.parseMeta("");
        drive.metaSeen = false;
        drive.metaMtimeMs = 0;
    }
    applyFolderList(state, node, entries);
    onDone(0);
}

/**
 * Rebuild one directory from a host listing. Names that cannot be QDOS names
 * are skipped. Two host names that fold together become the first in sorted order.
 *
 * @param {State} state
 * @param {FolderNode} dirNode
 * @param {import("./folder.js").HostEntry[]} entries
 */
function applyFolderList(state, dirNode, entries) {
    const drive = state.folder;
    if (drive === null) {
        return;
    }
    entries.sort(compareFolderName);
    /** @type {Map<string, FolderNode>} */
    const existing = new Map();
    for (const child of drive.nodes.values()) {
        if (child.parentId === dirNode.id) {
            existing.set(child.name.toUpperCase(), child);
        }
    }
    const parentQdos = folderQdosName(state, dirNode);
    /** @type {Set<string>} */
    const seen = new Set();
    /** @type {FolderNode[]} */
    const kept = [];
    for (const entry of entries) {
        if (!hostComponentOk(entry.name)) {
            continue;
        }
        const folded = entry.name.toUpperCase();
        if (seen.has(folded)) {
            continue;
        }
        if (dirNode.id === folderRootId && folded === folder.metaName) {
            continue;
        }
        let qdos = entry.name;
        if (parentQdos !== "") {
            qdos = parentQdos + "_" + entry.name;
        }
        if (qdos.length > maxNameLength) {
            continue;
        }
        const previous = existing.get(folded);
        if (previous !== undefined && folderNodeOpen(state, previous.id)) {
            seen.add(folded);
            kept.push(previous);
            continue;
        }
        let child = previous;
        if (child === undefined) {
            if (drive.nextId > 0xFFFF) {
                continue;
            }
            const id = drive.nextId;
            drive.nextId += 1;
            child = blankFolderNode(id, dirNode.id, entry.name, entry.kind === "directory");
            drive.nodes.set(id, child);
        }
        child.onDisk = true;
        child.name = entry.name;
        child.mtimeMs = entry.mtimeMs;
        child.isDirectory = entry.kind === "directory";
        // A listing only needs the length. Allocate space on the first read
        // or write, so even a very large unrelated host file costs no payload.
        if (!child.isDirectory) {
            child.listed = false;
            child.length = Math.min(fileHeaderSize + entry.size, 0x7FFFFFFF);
        } else if (!child.listed) {
            child.length = fileHeaderSize;
        }
        seen.add(folded);
        kept.push(child);
    }
    for (const child of existing.values()) {
        if (seen.has(child.name.toUpperCase())) {
            continue;
        }
        if (folderNodeOpen(state, child.id)) {
            kept.push(child);
            continue;
        }
        drive.nodes.delete(child.id);
    }
    dirNode.hiddenEntries = seen.size < entries.length;
    // Only missing files held open were appended out of order.
    if (kept.length > seen.size) {
        kept.sort(compareFolderName);
    }
    rebuildFolderDirectory(state, dirNode, kept);
    dirNode.listed = true;
    dirNode.seenPass = drive.pass;
}

/**
 * Copy the requested payload and refresh its directory entry.
 *
 * @param {State} state
 * @param {FolderNode} node
 * @param {Uint8Array} bytes
 * @param {number} mtimeMs
 * @returns {number}
 */
function applyFolderRead(state, node, bytes, mtimeMs) {
    const drive = state.folder;
    const length = fileHeaderSize + bytes.length;
    if (drive === null || !growFolderNode(state, node, length)) {
        return qerrDf;
    }
    state.image.set(bytes, node.base + fileHeaderSize);
    node.length = length;
    node.readPass = drive.pass;
    node.mtimeMs = mtimeMs;
    const header = fileHeader(state, {parent: node.parentId, file: node.id, entry: node.entry});
    if (header < 0) {
        return qerrBm;
    }
    fillFolderEntry(state, header, node, readHeaderName(state.image, header));
    return 0;
}

/**
 * Write a directory's headers, entry 0 for itself and then each child.
 *
 * @param {State} state
 * @param {FolderNode} dirNode
 * @param {FolderNode[]} children
 */
function rebuildFolderDirectory(state, dirNode, children) {
    const length = (children.length + 1) * fileHeaderSize;
    if (!growFolderNode(state, dirNode, length)) {
        return;
    }
    state.image.fill(0, dirNode.base, dirNode.base + length);
    dirNode.length = length;
    const qdos = folderQdosName(state, dirNode);
    fillFolderEntry(state, dirNode.base, dirNode, qdos);
    for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        child.parentId = dirNode.id;
        child.entry = i + 1;
        let childQdos = child.name;
        if (qdos !== "") {
            childQdos = qdos + "_" + child.name;
        }
        fillFolderEntry(state, dirNode.base + child.entry * fileHeaderSize, child, childQdos);
    }
    // Sorting can change an open channel's slot without changing its file.
    for (const channel of state.channels.values()) {
        if (channel.file.parent === dirNode.id) {
            const child = state.folder?.nodes.get(channel.file.file);
            if (child !== undefined) {
                channel.file.entry = child.entry;
            }
        }
    }
    if (dirNode.entry < 0) {
        return;
    }
    const parentHeader = fileHeader(state, {parent: dirNode.parentId, file: dirNode.id, entry: dirNode.entry});
    if (parentHeader >= 0) {
        cpu.writePointerLong(state.image, parentHeader + qdosFileLength, length);
    }
}

/**
 * @param {State} state
 * @param {number} header
 * @param {FolderNode} node
 * @param {string} qdosName
 */
function fillFolderEntry(state, header, node, qdosName) {
    state.image.fill(0, header, header + fileHeaderSize);
    cpu.writePointerLong(state.image, header + qdosFileLength, node.length);
    writeHeaderName(state.image, header, qdosName);
    cpu.writePointerWord(state.image, header + fileIdOffset, node.id);
    let date = folder.qdosTime(node.mtimeMs);
    let backup = date;
    if (node.isDirectory) {
        state.image[header + qdosFileType] = directoryType;
    } else {
        if (!folderNodeOpen(state, node.id)) {
            node.headerMeta = state.folder?.meta.map.get(folderHostPath(state, node));
        }
        const fields = node.headerMeta;
        if (fields !== undefined) {
            state.image[header + qdosFileAccess] = fields.access;
            state.image[header + qdosFileType] = fields.type;
            cpu.writePointerLong(state.image, header + qdosFileData, fields.data);
            cpu.writePointerLong(state.image, header + qdosFileExtra, fields.extra);
            cpu.writePointerWord(state.image, header + fileVersion, fields.ver);
            date = fields.date ?? date;
            backup = fields.backup ?? date;
        }
    }
    cpu.writePointerLong(state.image, header + qdosFileUpdate, date);
    cpu.writePointerLong(state.image, header + fileBackupDate, backup);
}

/**
 * Replay the journal, then dirty payloads, then QL.META. Bytes are copied
 * before the write so a later guest store cannot change what is in flight.
 *
 * @param {State} state
 * @param {FolderDrive} drive
 * @param {function(string | null): void} onDone
 */
function runFolderFlush(state, drive, onDone) {
    const pending = drive.journal;
    drive.journal = [];
    /** @type {{node: FolderNode, path: string, bytes: Uint8Array}[]} */
    const dirty = [];
    for (const node of drive.nodes.values()) {
        if (!node.dirty || node.isDirectory) {
            continue;
        }
        dirty.push({
            node,
            path: folderHostPath(state, node),
            bytes: state.image.slice(node.base + fileHeaderSize, node.base + node.length),
        });
        node.dirty = false;
        node.onDisk = true;
    }
    /** @type {import("./folder.js").MetaChange[]} */
    const changes = [];
    for (const [path, before] of drive.metaBefore) {
        changes.push({path, before, after: drive.meta.map.get(path)});
    }
    drive.metaBefore.clear();
    let cursor = 0;
    let fileIndex = 0;
    /**
     * @param {string} err
     */
    const fail = function (err) {
        const left = pending.slice(cursor);
        drive.journal = left.concat(drive.journal);
        for (let i = fileIndex; i < dirty.length; i += 1) {
            dirty[i].node.dirty = true;
        }
        // Retry against the original host values, including paths the
        // guest edited again while this batch was in flight.
        for (const change of changes) {
            drive.metaBefore.set(change.path, change.before);
        }
        onDone(err);
    };
    const stepMeta = function () {
        if (changes.length === 0) {
            onDone(null);
            return;
        }
        folder.saveMeta(drive.store, changes, function (err, merged, present) {
            if (err !== null || merged === null) {
                fail(err ?? "Could not save QL.META.");
                return;
            }
            // The next batch may already have newer guest values.
            for (const path of drive.metaBefore.keys()) {
                folder.setMeta(merged, path, drive.meta.map.get(path));
            }
            drive.meta = merged;
            drive.metaSeen = present;
            drive.metaMtimeMs = 0;
            onDone(null);
        });
    };
    const stepFiles = function () {
        if (fileIndex >= dirty.length) {
            stepMeta();
            return;
        }
        const item = dirty[fileIndex];
        drive.store.write(item.path, item.bytes, function (err) {
            if (err !== null) {
                fail(err);
                return;
            }
            fileIndex += 1;
            stepFiles();
        });
    };
    const stepJournal = function () {
        if (cursor >= pending.length) {
            stepFiles();
            return;
        }
        const job = pending[cursor];
        runFolderJob(drive.store, job, function (err) {
            if (err !== null) {
                fail(err);
                return;
            }
            cursor += 1;
            stepJournal();
        });
    };
    stepJournal();
}

/**
 * @param {import("./folder.js").HostStore} store
 * @param {FolderJob} job
 * @param {function(string | null): void} onDone
 */
function runFolderJob(store, job, onDone) {
    if (job.op === "remove") {
        store.remove(job.path, onDone);
        return;
    }
    if (job.op === "mkdir") {
        store.mkdir(job.path, onDone);
        return;
    }
    store.move(job.path, job.to, onDone);
}

/**
 * @param {State} state
 */
function scheduleFolderFlush(state) {
    const drive = state.folder;
    if (drive === null || drive.flushing) {
        return;
    }
    if (drive.timer !== 0) {
        clearTimeout(drive.timer);
    }
    drive.timer = setTimeout(function () {
        if (state.folder !== drive) {
            return;
        }
        drive.timer = 0;
        flushFolder(state, function () {});
    }, folderFlushDelayMs);
}

/**
 * @param {State} state
 * @param {number} nodeId
 * @param {number} sector
 * @returns {number}
 */
function folderSectorOffset(state, nodeId, sector) {
    const node = state.folder?.nodes.get(nodeId);
    if (node === undefined) {
        return -1;
    }
    const offset = sector * sectorSize;
    if (offset < 0 || offset >= node.capacity) {
        return -1;
    }
    return node.base + offset;
}

/**
 * @param {State} state
 * @param {number} bytes
 */
function ensureFolderImage(state, bytes) {
    if (state.image.length >= bytes) {
        return;
    }
    let size = state.image.length;
    if (size < sectorSize * 8) {
        size = sectorSize * 8;
    }
    while (size < bytes) {
        size *= 2;
    }
    const next = new Uint8Array(size);
    next.set(state.image);
    state.image = next;
}

/**
 * Grow a node's arena, in place when it is the last region, otherwise by
 * leaving the old region behind.
 *
 * @param {State} state
 * @param {FolderNode} node
 * @param {number} byteLength
 * @returns {boolean}
 */
function growFolderNode(state, node, byteLength) {
    const drive = state.folder;
    if (drive === null || byteLength > folder.maxFileBytes + fileHeaderSize) {
        return false;
    }
    const need = Math.ceil(byteLength / sectorSize) * sectorSize;
    if (need <= node.capacity) {
        return true;
    }
    let base = node.base;
    if (base + node.capacity !== drive.used) {
        base = drive.used;
    }
    drive.used = base + need;
    ensureFolderImage(state, drive.used);
    if (base !== node.base && node.capacity > 0) {
        const copy = Math.min(node.length, node.capacity);
        state.image.copyWithin(base, node.base, node.base + copy);
    }
    node.base = base;
    node.capacity = need;
    return true;
}

/**
 * The host path of a node, with `/` between directory components.
 *
 * @param {State} state
 * @param {FolderNode} node
 * @returns {string}
 */
function folderHostPath(state, node) {
    const drive = state.folder;
    if (drive === null || node.parentId === 0) {
        return "";
    }
    /** @type {string[]} */
    const names = [];
    let current = node;
    for (let guard = 0; current.parentId !== 0 && guard < 40; guard += 1) {
        names.push(current.name);
        const parent = drive.nodes.get(current.parentId);
        if (parent === undefined) {
            break;
        }
        current = parent;
    }
    return names.reverse().join("/");
}

/**
 * The QDOS name stored for a node. The root's name is empty.
 *
 * @param {State} state
 * @param {FolderNode} node
 * @returns {string}
 */
function folderQdosName(state, node) {
    if (node.parentId === 0) {
        return "";
    }
    const header = fileHeader(state, {parent: node.parentId, file: node.id, entry: node.entry});
    if (header < 0) {
        return node.name;
    }
    return readHeaderName(state.image, header);
}

/**
 * Strip the matched directory prefix for a host folder, rejecting invalid
 * components and the reserved metadata name before changing the directory.
 *
 * @param {State} state
 * @param {FileId} parent
 * @param {string} name
 * @returns {string | number}
 */
function folderLocalName(state, parent, name) {
    if (state.folder === null) {
        return name;
    }
    if (parent.entry >= 0) {
        const header = fileHeader(state, parent);
        if (header < 0) {
            return qerrBm;
        }
        name = name.slice(readHeaderName(state.image, header).length + 1);
    } else if (name.toUpperCase() === folder.metaName) {
        return qerrIu;
    }
    if (!hostComponentOk(name)) {
        return qerrBn;
    }
    return name;
}

/**
 * A single host component: Latin-1, not empty, and not `.`, `..`, or a slash.
 *
 * @param {string} name
 * @returns {boolean}
 */
function hostComponentOk(name) {
    if (name === "" || name === "." || name === "..") {
        return false;
    }
    for (let i = 0; i < name.length; i += 1) {
        const code = name.charCodeAt(i);
        if (code === 0 || code === 0x2F || code > 255) {
            return false;
        }
    }
    return true;
}

/**
 * @param {State} state
 * @param {number} nodeId
 * @returns {boolean}
 */
function folderNodeOpen(state, nodeId) {
    for (const channel of state.channels.values()) {
        if (channel.file.file === nodeId) {
            return true;
        }
    }
    return false;
}

/**
 * @param {{name: string}} a
 * @param {{name: string}} b
 * @returns {number}
 */
function compareFolderName(a, b) {
    const left = a.name.toUpperCase();
    const right = b.name.toUpperCase();
    if (left < right) {
        return -1;
    }
    if (left > right) {
        return 1;
    }
    if (a.name < b.name) {
        return -1;
    }
    if (a.name > b.name) {
        return 1;
    }
    return 0;
}
