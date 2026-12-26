"use client";

import type { MemoryChanges } from "@lifeline/database";
import {
  addDays,
  type Bar,
  type CardStack,
  clampZoom,
  DEFAULT_ZOOM,
  dateToX,
  daysBetween,
  formatLocalDate,
  intervalEnd,
  isLocalDate,
  type LocalDate,
  layoutBars,
  layoutCards,
  type Memory,
  type MemoryType,
  memoryDates,
  memoryTitle,
  moveMemory,
  parseLocalDate,
  resizeMemory,
  type Scale,
  shiftMemory,
  ticksBetween,
  timelineRange,
  visible,
  xToDate,
} from "@lifeline/shared";
import { Icon, type IconName, Sticker } from "@lifeline/ui";
import {
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { PhotoCard } from "./memory-photo";
import { useTimeline } from "./timeline-store";
import { scrollBehavior } from "./use-media";

const CARD_WIDTH = 150;
const ROW_HEIGHT = 186;
const LANE_HEIGHT = 30;
const TOP = 16;
/** The line, its marks and their names. */
const AXIS_HEIGHT = 50;
/** Room for the floating tools. */
const BOTTOM = 72;
/** The board redraws once per this many pixels of scrolling, not on every one. */
const STEP = 400;
const DRAG_THRESHOLD = 4;
const EDGE = 60;
/** Where "today" is when the board opens. The future needs less room than the past. */
const TODAY_AT = 0.72;
const DRAG_TYPE = "application/x-lifeline-memory-type";

type Dates = Pick<Memory, "startDate" | "endDate">;
type DragMode = "move" | "start" | "end";

interface Drag {
  memory: Memory;
  mode: DragMode;
  /** How far it was dragged, including what the board scrolled meanwhile. */
  dx: number;
  dates: Dates;
}

/** An estimate is enough: names only need to not run into each other. */
const barLabelWidth = (memory: Memory) =>
  memory.type === "period" ? Math.min(memoryTitle(memory).length * 9 + 26, 260) : 0;

export function TimelineBoard({
  memories,
  allMemories,
  birthday,
  today,
  onPatch,
  children,
}: {
  /** What is shown, after filtering. */
  memories: Memory[];
  /** What decides where the timeline starts and ends, so filtering does not move it. */
  allMemories: Memory[];
  birthday: LocalDate | null;
  today: LocalDate;
  onPatch: (memory: Memory, changes: MemoryChanges & Dates) => void;
  /** Search and filters, shown above the board. */
  children?: ReactNode;
}) {
  const { pxPerDay, setZoom, selection, select, startNew, target } = useTimeline();
  const board = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [windowLeft, setWindowLeft] = useState(0);
  const [heading, setHeading] = useState("");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dropDate, setDropDate] = useState<LocalDate | null>(null);

  const { start, end } = useMemo(
    () => timelineRange(allMemories, today, birthday),
    [allMemories, today, birthday],
  );
  const scale: Scale = useMemo(() => ({ start, pxPerDay }), [start, pxPerDay]);
  const width = (daysBetween(start, end) + 1) * pxPerDay;

  // ---- Layout -------------------------------------------------------------

  const bars = useMemo(
    () => layoutBars(memories, scale, today, barLabelWidth),
    [memories, scale, today],
  );
  const lanes = bars.reduce((count, bar) => Math.max(count, bar.lane + 1), 0);
  const free = size.height - TOP - AXIS_HEIGHT - lanes * LANE_HEIGHT - BOTTOM;
  const rowsPerSide = Math.min(3, Math.max(1, Math.floor(free / 2 / ROW_HEIGHT)));
  const stacks = useMemo(
    () => layoutCards(memories, scale, rowsPerSide * 2, CARD_WIDTH),
    [memories, scale, rowsPerSide],
  );
  const axisY = TOP + rowsPerSide * ROW_HEIGHT;
  const lanesY = axisY + AXIS_HEIGHT;
  const belowY = lanesY + lanes * LANE_HEIGHT + 12;
  const height = Math.max(size.height, belowY + rowsPerSide * ROW_HEIGHT + BOTTOM);

  const left = windowLeft - STEP;
  const right = windowLeft + size.width + STEP * 2;
  const shownStacks = visible(stacks, left, right, () => CARD_WIDTH / 2);
  const shownBars = bars.filter(
    (bar) =>
      (bar.x + Math.max(bar.width, barLabelWidth(bar.memory)) >= left && bar.x <= right) ||
      bar.memory.id === drag?.memory.id,
  );
  const ticks = useMemo(() => {
    const clampDate = (date: LocalDate) => (date < start ? start : date > end ? end : date);
    return ticksBetween(
      clampDate(xToDate(left, scale)),
      clampDate(xToDate(right, scale)),
      pxPerDay,
    );
  }, [left, right, scale, start, end, pxPerDay]);

  // ---- Scrolling and zooming ----------------------------------------------

  // The day at a point of the board. It stays there when the zoom or the first
  // day of the timeline changes.
  const anchor = useRef<{ day: number; px: number } | null>(null);
  const startDay = daysBetween(parseLocalDate("1970-01-01"), start);

  const readScroll = useCallback(() => {
    const element = board.current;
    if (!element) return;
    const { scrollLeft, clientWidth } = element;
    anchor.current = { day: startDay + scrollLeft / pxPerDay, px: 0 };
    setWindowLeft(Math.floor(scrollLeft / STEP) * STEP);
    const precision = pxPerDay > 1.4 ? "month" : "year";
    const name = (x: number) => formatLocalDate(xToDate(Math.max(0, x), scale), precision);
    const [from, to] = [name(scrollLeft), name(Math.min(scrollLeft + clientWidth, width) - 1)];
    setHeading(from === to ? from : `${from} — ${to}`);
  }, [pxPerDay, scale, startDay, width]);

  useLayoutEffect(() => {
    const element = board.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const isMeasured = size.width > 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `today` only matters the first time
  useLayoutEffect(() => {
    const element = board.current;
    if (!element || !isMeasured) return;
    if (anchor.current) {
      element.scrollLeft = (anchor.current.day - startDay) * pxPerDay - anchor.current.px;
    } else {
      element.scrollLeft = dateToX(today, scale) - element.clientWidth * TODAY_AT;
    }
    readScroll();
  }, [isMeasured, startDay, pxPerDay, readScroll]);

  const zoomTo = useCallback(
    (next: number, px?: number) => {
      const element = board.current;
      if (!element) return;
      const at = px ?? element.clientWidth / 2;
      anchor.current = { day: startDay + (element.scrollLeft + at) / pxPerDay, px: at };
      setZoom(next);
    },
    [pxPerDay, setZoom, startDay],
  );

  const scrollToDate = useCallback(
    (date: LocalDate, at = 0.5) => {
      const element = board.current;
      element?.scrollTo({
        left: dateToX(date, scale) - element.clientWidth * at,
        behavior: scrollBehavior(),
      });
    },
    [scale],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new request scrolls, not a new zoom
  useEffect(() => {
    if (target) scrollToDate(target.date);
  }, [target]);

  // The inspector takes room from the board, which may hide what was just chosen.
  const selectedId = selection?.kind === "memory" ? selection.id : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new selection or width scrolls
  useEffect(() => {
    const element = board.current;
    const memory = memories.find(({ id }) => id === selectedId);
    if (!element || !memory) return;
    const x = dateToX(memory.startDate, scale) - element.scrollLeft;
    const endX = dateToX(intervalEnd(memory, today), scale) - element.scrollLeft;
    const isShown = endX > CARD_WIDTH / 2 && x < element.clientWidth - CARD_WIDTH / 2;
    if (!isShown) scrollToDate(memory.startDate);
  }, [selectedId, size.width]);

  // React listens to wheel events passively, which cannot stop the page zooming.
  useEffect(() => {
    const element = board.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        // A pinch sends many small steps, a mouse wheel sends few large ones.
        const speed = Math.abs(event.deltaY) < 40 ? 0.012 : 0.002;
        const px = event.clientX - element.getBoundingClientRect().left;
        zoomTo(pxPerDay * Math.exp(-event.deltaY * speed), px);
      } else if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && !event.shiftKey) {
        event.preventDefault();
        element.scrollLeft += event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY;
      }
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [pxPerDay, zoomTo]);

  // ---- Dragging memories --------------------------------------------------

  /** A drag ends with a click on the same element, which must not open it. */
  const justDragged = useRef(false);
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  function beginDrag(event: PointerEvent, memory: Memory, mode: DragMode) {
    const element = board.current;
    // A finger scrolls the board. Dates can be changed in the form instead.
    if (!element || event.button !== 0 || event.pointerType === "touch") return;
    event.stopPropagation();
    justDragged.current = false;
    const startX = event.clientX;
    const startScroll = element.scrollLeft;
    let pointerX = startX;
    let current: Drag | null = null;
    let frame = 0;

    const originX =
      mode === "end"
        ? dateToX(intervalEnd(memory, today), scale) + pxPerDay / 2
        : dateToX(memory.startDate, scale) + pxPerDay / 2;

    const update = () => {
      const dx = pointerX - startX + element.scrollLeft - startScroll;
      if (!current && Math.abs(dx) < DRAG_THRESHOLD) return;
      const x = Math.min(width - 1, Math.max(0, originX + dx));
      const date = xToDate(x, scale);
      const dates =
        mode === "move" ? moveMemory(memory, date) : resizeMemory(memory, mode, date, today);
      current = { memory, mode, dx, dates };
      setDrag(current);
    };
    // Keeps scrolling while the pointer waits at the edge.
    const autoScroll = () => {
      const { left, right } = element.getBoundingClientRect();
      const push = Math.min(0, pointerX - left - EDGE) + Math.max(0, pointerX - right + EDGE);
      if (current && push !== 0) {
        element.scrollLeft += Math.max(-1, Math.min(1, push / EDGE)) * 16;
        update();
      }
      frame = requestAnimationFrame(autoScroll);
    };
    const onMove = (moved: globalThis.PointerEvent) => {
      pointerX = moved.clientX;
      update();
    };
    const finish = () => {
      stopDrag.current?.();
      if (!current) return;
      justDragged.current = true;
      const { dates } = current;
      if (dates.startDate !== memory.startDate || dates.endDate !== memory.endDate) {
        onPatch(memory, dates);
      }
    };
    const onKey = (key: globalThis.KeyboardEvent) => {
      if (key.key !== "Escape") return;
      justDragged.current = Boolean(current);
      stopDrag.current?.();
    };
    const cancel = () => stopDrag.current?.();
    stopDrag.current = () => {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", finish);
      removeEventListener("pointercancel", cancel);
      removeEventListener("keydown", onKey);
      stopDrag.current = null;
      setDrag(null);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", finish);
    addEventListener("pointercancel", cancel);
    addEventListener("keydown", onKey);
    frame = requestAnimationFrame(autoScroll);
  }

  function open(next: () => void) {
    if (!justDragged.current) next();
    justDragged.current = false;
  }

  /** Alt and an arrow move a memory by a day, or by a month or year if that is all we know. */
  function onMemoryKey(event: KeyboardEvent, memory: Memory) {
    if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    onPatch(memory, shiftMemory(memory, event.key === "ArrowLeft" ? -1 : 1));
  }

  /** Dragging the empty board moves along the timeline. */
  function beginPan(event: PointerEvent) {
    const element = board.current;
    if (!element || event.button !== 0 || event.pointerType !== "mouse") return;
    // A press on the scrollbar is not on the board.
    if (event.clientY > element.getBoundingClientRect().top + element.clientHeight) return;
    if ((event.target as HTMLElement).closest("button")) return;
    let last = event.clientX;
    const onMove = (moved: globalThis.PointerEvent) => {
      element.scrollLeft -= moved.clientX - last;
      last = moved.clientX;
    };
    const stop = () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", stop);
      removeEventListener("pointercancel", stop);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
  }

  // ---- Dropping new things ------------------------------------------------

  const dateAt = (clientX: number) => {
    const element = board.current;
    if (!element) return today;
    const x = clientX - element.getBoundingClientRect().left + element.scrollLeft;
    return xToDate(Math.min(width - 1, Math.max(0, x)), scale);
  };
  const middleDate = () => {
    const box = board.current?.getBoundingClientRect();
    return box ? dateAt(box.left + box.width / 2) : today;
  };

  function onDragOver(event: DragEvent) {
    const { types } = event.dataTransfer;
    if (!types.includes("Files") && !types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropDate(dateAt(event.clientX));
  }

  function onDrop(event: DragEvent) {
    if (!dropDate) return;
    event.preventDefault();
    setDropDate(null);
    const files = [...event.dataTransfer.files];
    const type = event.dataTransfer.getData(DRAG_TYPE) as MemoryType | "";
    startNew({
      date: dateAt(event.clientX),
      ...(files.length > 0 && { files }),
      ...(type && { type }),
    });
  }

  function onBoardKey(event: KeyboardEvent) {
    if (event.target !== board.current || event.ctrlKey || event.metaKey) return;
    if (event.key === "+" || event.key === "=") zoomTo(pxPerDay * 1.5);
    else if (event.key === "-") zoomTo(pxPerDay / 1.5);
    else if (event.key === "0") zoomTo(DEFAULT_ZOOM);
  }

  // ---- Drawing ------------------------------------------------------------

  const todayX = dateToX(today, scale) + pxPerDay / 2;
  const years = useMemo(() => {
    const first = Number(start.slice(0, 4));
    return Array.from({ length: Number(end.slice(0, 4)) - first + 1 }, (_, i) => `${first + i}`);
  }, [start, end]);

  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      <div className="flex min-h-14 flex-wrap items-center gap-2 px-10 pt-4 pb-1.5">
        <p className="mr-auto pr-4 font-hand text-[25px] leading-tight whitespace-nowrap">
          — {heading}
        </p>
        {children}
        <button
          type="button"
          onClick={() => scrollToDate(today, TODAY_AT)}
          className="h-11 cursor-pointer rounded-control border border-rule bg-sheet px-3 text-sm font-bold hover:border-ink-soft"
        >
          Today
        </button>
        <select
          aria-label="Go to year"
          value=""
          onChange={({ target }) => {
            if (isLocalDate(`${target.value}-07-01`)) {
              scrollToDate(parseLocalDate(`${target.value}-07-01`));
            }
          }}
          className="h-11 rounded-control border border-rule bg-sheet px-2 text-sm font-bold"
        >
          <option value="">Go to year</option>
          {years.map((year) => (
            <option key={year}>{year}</option>
          ))}
        </select>
      </div>
      <section
        ref={board}
        aria-label="Timeline"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable with the keyboard
        tabIndex={0}
        onScroll={readScroll}
        onPointerDown={beginPan}
        onKeyDown={onBoardKey}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest("button")) {
            startNew({ date: dateAt(event.clientX) });
          }
        }}
        onDragOver={onDragOver}
        onDragLeave={() => setDropDate(null)}
        onDrop={onDrop}
        className="relative flex-1 cursor-grab overflow-auto overscroll-x-contain outline-offset-[-2px] select-none active:cursor-grabbing"
      >
        <div className="relative" style={{ width, height }}>
          <div
            aria-hidden="true"
            className="absolute inset-x-0 border-t-[1.5px] border-ink"
            style={{ top: axisY }}
          />
          <div aria-hidden="true">
            {ticks.map(({ date, level, label }) => (
              <div
                key={`${level}-${date}`}
                className="absolute"
                style={{ left: dateToX(date, scale), top: axisY - TICK_HEIGHT[level] / 2 }}
              >
                <div
                  className={level === "year" ? "w-px bg-ink" : "w-px bg-ink-soft"}
                  style={{ height: TICK_HEIGHT[level] }}
                />
                <span className={`absolute top-full left-0 -translate-x-1/2 ${TICK_LABEL[level]}`}>
                  {label}
                </span>
              </div>
            ))}
          </div>
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-px border-l border-dashed border-ink-soft"
            style={{ left: todayX }}
          >
            <span className="absolute top-1 left-2 font-hand text-lg whitespace-nowrap">today</span>
          </div>
          <p
            className="pointer-events-none absolute flex items-center gap-2 font-hand text-xl whitespace-nowrap"
            style={{ left: todayX + 70, top: axisY - 34 }}
          >
            <Sticker name="heart" size={20} />
            more to come
          </p>

          {shownBars.map((bar) => (
            <BarView
              key={bar.memory.id}
              bar={bar}
              top={lanesY + bar.lane * LANE_HEIGHT}
              scale={scale}
              today={today}
              dates={drag?.memory.id === bar.memory.id ? drag.dates : undefined}
              isSelected={bar.memory.id === selectedId}
              onPointerDown={beginDrag}
              onKeyDown={onMemoryKey}
              onOpen={(memory) => open(() => select({ kind: "memory", id: memory.id }))}
            />
          ))}

          {shownStacks.map((stack) => (
            <StackView
              key={stack.memories[0]?.id}
              stack={stack}
              axisY={axisY}
              belowY={belowY}
              dx={drag?.mode === "move" && drag.memory.id === stack.memories[0]?.id ? drag.dx : 0}
              selectedId={selectedId}
              onPointerDown={beginDrag}
              onKeyDown={onMemoryKey}
              onOpen={(memory) => open(() => select({ kind: "memory", id: memory.id }))}
              onOpenStack={() => select({ kind: "stack", ids: stack.memories.map(({ id }) => id) })}
            />
          ))}

          {drag && (
            <Marker
              x={dateToX(drag.mode === "end" ? lastDay(drag, today) : drag.dates.startDate, scale)}
              axisY={axisY}
            >
              {memoryDates({ ...drag.memory, ...drag.dates })}
            </Marker>
          )}
          {dropDate && (
            <Marker x={dateToX(dropDate, scale)} axisY={axisY}>
              {formatLocalDate(dropDate)}
            </Marker>
          )}
        </div>
      </section>
      <Tools
        zoom={pxPerDay}
        onZoom={(factor) => zoomTo(factor === 0 ? DEFAULT_ZOOM : pxPerDay * factor)}
        onAdd={(type) => startNew({ date: middleDate(), type })}
      />
    </div>
  );
}

const TICK_HEIGHT = { year: 15, month: 9, day: 5 };
const TICK_LABEL = {
  year: "font-hand text-[22px] leading-tight",
  month: "mt-0.5 font-hand text-lg leading-tight",
  day: "mt-1 text-[11px] text-ink-soft",
};

const lastDay = (drag: Drag, today: LocalDate) =>
  intervalEnd({ startDate: drag.dates.startDate, endDate: drag.dates.endDate }, today);

/** A line with the date that something is about to land on. */
function Marker({ x, axisY, children }: { x: number; axisY: number; children: string }) {
  return (
    <div
      className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-ink"
      style={{ left: x }}
    >
      <span
        className="absolute left-0 -translate-x-1/2 rounded-control bg-ink px-2.5 py-1 text-sm font-bold whitespace-nowrap text-sheet"
        style={{ top: axisY - 14 }}
      >
        {children}
      </span>
    </div>
  );
}

interface ItemHandlers {
  onPointerDown: (event: PointerEvent, memory: Memory, mode: DragMode) => void;
  onKeyDown: (event: KeyboardEvent, memory: Memory) => void;
  onOpen: (memory: Memory) => void;
}

function BarView({
  bar: { memory, x, width },
  top,
  scale,
  today,
  dates,
  isSelected,
  onPointerDown,
  onKeyDown,
  onOpen,
}: ItemHandlers & {
  bar: Bar;
  top: number;
  scale: Scale;
  today: LocalDate;
  /** Where it is being dragged to. */
  dates?: Dates;
  isSelected: boolean;
}) {
  let [left, length] = [x, width];
  if (dates) {
    left = dateToX(dates.startDate, scale);
    const after = addDays(intervalEnd({ ...memory, ...dates }, today), 1);
    length = Math.max(dateToX(after, scale) - left, 4);
  }
  const isPeriod = memory.type === "period";
  const isOngoing = memory.endDate === null;
  const handle =
    "absolute inset-y-0 w-2.5 cursor-ew-resize before:absolute before:inset-y-1 before:left-1 before:w-px before:bg-current";
  return (
    <div className="group absolute z-[5] h-[24px]" style={{ left, top, width: length }}>
      <button
        type="button"
        onPointerDown={(event) => onPointerDown(event, memory, "move")}
        onKeyDown={(event) => onKeyDown(event, memory)}
        onClick={() => onOpen(memory)}
        aria-label={`${memoryTitle(memory)}, ${memoryDates(memory)}`}
        aria-pressed={isSelected}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        title={`${memoryTitle(memory)} · ${memoryDates(memory)}`}
        className={`absolute inset-0 cursor-grab border border-ink bg-wash aria-pressed:bg-ink aria-pressed:text-sheet ${
          isPeriod ? "" : "my-1.5"
        } ${isOngoing ? "rounded-l-control border-r-0 border-dashed" : "rounded-control"}`}
      >
        {isPeriod && (
          // Stays readable while a long bar scrolls past the left edge.
          <span className="sticky left-2 float-left max-w-[250px] truncate pl-2 text-left font-hand text-lg leading-[22px]">
            {memoryTitle(memory)}
          </span>
        )}
      </button>
      {length > 24 && (
        <>
          <span
            aria-hidden="true"
            data-handle="start"
            onPointerDown={(event) => onPointerDown(event, memory, "start")}
            className={`${handle} left-0 opacity-0 group-hover:opacity-100 ${isSelected ? "text-sheet opacity-100" : ""}`}
          />
          <span
            aria-hidden="true"
            data-handle="end"
            onPointerDown={(event) => onPointerDown(event, memory, "end")}
            className={`${handle} right-0 opacity-0 group-hover:opacity-100 ${isSelected ? "text-sheet opacity-100" : ""}`}
          />
        </>
      )}
    </div>
  );
}

function StackView({
  stack: { memories, x, row },
  axisY,
  belowY,
  dx,
  selectedId,
  onPointerDown,
  onKeyDown,
  onOpen,
  onOpenStack,
}: ItemHandlers & {
  stack: CardStack;
  axisY: number;
  belowY: number;
  dx: number;
  selectedId?: string;
  onOpenStack: () => void;
}) {
  const [memory] = memories;
  if (!memory) return null;
  const isAbove = row % 2 === 0;
  const depth = Math.floor(row / 2) * ROW_HEIGHT;
  const others = memories.length - 1;
  const isSelected = memories.some(({ id }) => id === selectedId);
  const edge = isAbove ? axisY - 16 - depth : belowY + depth;
  return (
    <>
      <span
        aria-hidden="true"
        className="absolute w-px bg-rule"
        style={
          isAbove
            ? { left: x, top: edge, height: axisY - edge }
            : { left: x, top: axisY, height: edge - axisY }
        }
      />
      <span
        aria-hidden="true"
        className="absolute size-[7px] -translate-1/2 rounded-full border border-ink bg-sheet"
        style={{ left: x, top: axisY + 0.75 }}
      />
      <div
        className={`absolute ${dx ? "z-10 opacity-90" : "z-[6]"}`}
        style={{
          left: x - CARD_WIDTH / 2,
          width: CARD_WIDTH,
          transform: dx ? `translateX(${dx}px)` : undefined,
          ...(isAbove ? { bottom: `calc(100% - ${edge}px)` } : { top: edge }),
        }}
      >
        <button
          type="button"
          onPointerDown={(event) => onPointerDown(event, memory, "move")}
          onKeyDown={(event) => onKeyDown(event, memory)}
          onClick={() => onOpen(memory)}
          aria-label={`${memoryTitle(memory)}, ${memoryDates(memory)}`}
          aria-pressed={isSelected}
          aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
          className="block w-full cursor-grab text-left aria-pressed:outline-2 aria-pressed:outline-offset-4 aria-pressed:outline-ink"
        >
          <PhotoCard memory={memory} isCompact />
        </button>
        {others > 0 && (
          <button
            type="button"
            onClick={onOpenStack}
            className="absolute -right-3 -bottom-2 h-8 min-w-8 cursor-pointer rounded-full bg-ink px-2 text-xs font-bold text-sheet"
          >
            +{others}
            <span className="sr-only"> more around {memoryDates(memory)}</span>
          </button>
        )}
      </div>
    </>
  );
}

const TOOLS: { type?: MemoryType; label: string; icon: IconName }[] = [
  { label: "Add memory", icon: "plus" },
  { type: "photo", label: "Add photograph", icon: "camera" },
  { type: "note", label: "Add note", icon: "pencil" },
  { type: "sticker", label: "Add sticker", icon: "star" },
];

/** Figma "Floating tools". Each of the first four can also be dragged onto a date. */
function Tools({
  zoom,
  onZoom,
  onAdd,
}: {
  zoom: number;
  /** Multiplies the zoom. 0 returns to 100%. */
  onZoom: (factor: number) => void;
  onAdd: (type?: MemoryType) => void;
}) {
  const button =
    "grid h-11 min-w-11 cursor-pointer place-items-center rounded-control hover:bg-wash";
  const percent = `${Math.round((zoom / DEFAULT_ZOOM) * 100)}%`;
  return (
    <div
      role="toolbar"
      aria-label="Timeline tools"
      className="absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center rounded-md border border-rule bg-sheet px-1 shadow-paper"
    >
      {TOOLS.map(({ type, label, icon }) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          title={`${label}. Drag it onto a date, or click.`}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(DRAG_TYPE, type ?? "event");
            event.dataTransfer.effectAllowed = "copy";
          }}
          onClick={() => onAdd(type)}
          className={button}
        >
          <Icon name={icon} />
        </button>
      ))}
      <span className="mx-1 h-6 border-l border-rule" />
      <button
        type="button"
        aria-label="Zoom out"
        disabled={clampZoom(zoom / 1.01) === zoom}
        onClick={() => onZoom(1 / 1.5)}
        className={button}
      >
        <Icon name="minus" />
      </button>
      <button
        type="button"
        aria-label={`Reset zoom, ${percent}`}
        title="Reset zoom"
        onClick={() => onZoom(0)}
        className={`${button} w-16 text-[13px]`}
      >
        {percent}
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        disabled={clampZoom(zoom * 1.01) === zoom}
        onClick={() => onZoom(1.5)}
        className={button}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}
