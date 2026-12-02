"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  GripVertical,
  History,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useLang } from "@/components/LanguageProvider";
import { ModalDialog } from "@/components/ModalDialog";
import {
  PeriodOption,
  ScopeFilterValue,
  ScopeSelector,
  buildScopeQueryParams,
} from "@/components/ScopeSelector";
import { StatusBadge } from "@/components/StatusBadge";
import { FeedbackMessage, ToastBanner } from "@/components/ToastBanner";
import {
  exportMembersToExcel,
  exportMembersToPDF,
} from "@/lib/export-reports";
import {
  formatDateDisplay,
  formatTaka,
  fromPaisa,
  getCurrentMonthISO,
  getTodayISO,
  toPaisa,
} from "@/lib/money";

interface MemberRow {
  id: string;
  fullName: string;
  phone: string | null;
  joiningDate: string;
  status: "ACTIVE" | "INACTIVE";
  sortOrder: number;
  initialBalance: number;
  previousMonthCarry: number;
  totalDeposited: number;
  totalDailySpent: number;
  unpaidFinesInScope?: number;
  totalExpense?: number;
  totalFines: number;
  totalFinesPaid: number;
  outstandingFines: number;
  availableBalance: number;
}

interface DropIndicator {
  left: number;
  top: number;
  width: number;
}

function moveItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

type BalanceFilter =
  | "ALL"
  | "DUE"
  | "AVAILABLE"
  | "SETTLED"
  | "FINE_DUE"
  | "HAS_CARRY"
  | "HAS_DEPOSITS"
  | "SELECTED";

type MemberSortOption =
  | "CUSTOM"
  | "NAME_ASC"
  | "BALANCE_DESC"
  | "BALANCE_ASC"
  | "EXPENSE_DESC"
  | "DEPOSIT_DESC"
  | "FINE_DESC";

export default function MembersPage() {
  const { lang, bi } = useLang();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [periods, setPeriods] = useState<PeriodOption[]>([]);
  const [scopeLabel, setScopeLabel] = useState("All Time");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>("ALL");
  const [sortBy, setSortBy] = useState<MemberSortOption>("CUSTOM");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>({
    mode: "all",
    periodId: "",
    month: getCurrentMonthISO(),
  });
  const [exportingPdf, setExportingPdf] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [initialBalance, setInitialBalance] = useState("0");
  const [previousMonthCarry, setPreviousMonthCarry] = useState("0");
  const [saving, setSaving] = useState(false);

  // Bulk Previous Month Carry modal
  const [carryModalOpen, setCarryModalOpen] = useState(false);
  const [carryInputs, setCarryInputs] = useState<Record<string, string>>({});
  const [savingCarry, setSavingCarry] = useState(false);

  // Checkmark selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const lastSelectedIdxRef = useRef<number | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  // Delete confirmation
  const [deletingMember, setDeletingMember] = useState<MemberRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Drag-and-drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragTranslateY, setDragTranslateY] = useState(0);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);

  // Keyboard grab-move-drop state
  const [kbGrabbedId, setKbGrabbedId] = useState<string | null>(null);
  const kbOriginalOrderRef = useRef<MemberRow[] | null>(null);

  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());
  const handleRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const tableRef = useRef<HTMLTableElement | null>(null);

  const dragMetaRef = useRef<{
    pointerId: number;
    dragIndex: number;
    dragId: string;
    startClientY: number;
    startScrollY: number;
    lastClientY: number;
    dropSlot: number;
    rafId: number | null;
    lastFrameTime: number;
  } | null>(null);

  const canReorder =
    search.trim() === "" &&
    statusFilter === "ALL" &&
    balanceFilter === "ALL" &&
    sortBy === "CUSTOM";

  const announce = useCallback((message: string) => {
    setLiveAnnouncement("");
    requestAnimationFrame(() => {
      setLiveAnnouncement(message);
    });
  }, []);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildScopeQueryParams(scopeFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/members?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to load members." });
        return;
      }
      setMembers(json.members || []);
      if (Array.isArray(json.periods)) setPeriods(json.periods);
      if (json.scope?.label) setScopeLabel(json.scope.label);
    } catch {
      setFeedback({ type: "error", text: "Network error while loading members." });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, scopeFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMembers();
    }, 150);
    return () => clearTimeout(t);
  }, [loadMembers]);

  const persistOrder = useCallback(
    async (nextMembers: MemberRow[], previousMembers: MemberRow[], movedName: string, newPos: number) => {
      setSavingOrder(true);
      try {
        const res = await fetch("/api/members/reorder", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderedIds: nextMembers.map((m) => m.id) }),
        });
        const json = await res.json();
        if (!res.ok) {
          setMembers(previousMembers);
          setFeedback({
            type: "error",
            text: json.error || "Failed to save member order.",
          });
          return;
        }
        announce(`Moved ${movedName} to position ${newPos} of ${nextMembers.length}.`);
      } catch {
        setMembers(previousMembers);
        setFeedback({ type: "error", text: "Network error while saving member order." });
      } finally {
        setSavingOrder(false);
      }
    },
    [announce]
  );

  // Compute drop slot and indicator position from layout rects
  const updateDropTarget = useCallback(
    (clientY: number) => {
      const meta = dragMetaRef.current;
      if (!meta || members.length === 0) return;

      const rowRects: Array<{ index: number; top: number; bottom: number; mid: number; left: number; width: number }> = [];
      for (let i = 0; i < members.length; i++) {
        const el = rowRefs.current.get(members[i].id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        // Remove the dragged row's active translate from its measured rect
        const currentShift = i === meta.dragIndex ? (clientY - meta.startClientY) + (window.scrollY - meta.startScrollY) : 0;
        const top = r.top - currentShift;
        const bottom = r.bottom - currentShift;
        rowRects.push({
          index: i,
          top,
          bottom,
          mid: (top + bottom) / 2,
          left: r.left,
          width: r.width,
        });
      }

      if (rowRects.length === 0) return;

      let slot = rowRects.length;
      for (let i = 0; i < rowRects.length; i++) {
        if (clientY < rowRects[i].mid) {
          slot = i;
          break;
        }
      }

      meta.dropSlot = slot;

      // Skip no-op marker when dropping into the item's own slot
      if (slot === meta.dragIndex || slot === meta.dragIndex + 1) {
        setDropIndicator(null);
        return;
      }

      const tableRect = tableRef.current?.getBoundingClientRect();
      const left = tableRect ? tableRect.left + 8 : rowRects[0].left;
      const width = tableRect ? Math.max(120, tableRect.width - 16) : rowRects[0].width;

      let indicatorY: number;
      if (slot === 0) {
        indicatorY = rowRects[0].top;
      } else if (slot >= rowRects.length) {
        indicatorY = rowRects[rowRects.length - 1].bottom;
      } else {
        indicatorY = (rowRects[slot - 1].bottom + rowRects[slot].top) / 2;
      }

      setDropIndicator({ left, top: indicatorY - 1.5, width });
    },
    [members]
  );

  const cleanupDrag = useCallback(() => {
    const meta = dragMetaRef.current;
    if (meta?.rafId !== null && meta?.rafId !== undefined) {
      cancelAnimationFrame(meta.rafId);
    }
    dragMetaRef.current = null;
    document.documentElement.classList.remove("is-dragging-member");
    setDraggingId(null);
    setDragTranslateY(0);
    setDropIndicator(null);
  }, []);

  // Cancel active pointer drag on Escape
  useEffect(() => {
    if (!draggingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cleanupDrag();
        announce("Member reorder cancelled.");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draggingId, cleanupDrag, announce]);

  // Auto-scroll loop while dragging near top/bottom viewport edge
  const startAutoScrollLoop = useCallback(() => {
    const step = (now: number) => {
      const meta = dragMetaRef.current;
      if (!meta) return;

      const dt = Math.min(48, now - meta.lastFrameTime);
      meta.lastFrameTime = now;

      const edgeZone = 90;
      const vh = window.innerHeight;
      let speed = 0;

      if (meta.lastClientY < edgeZone) {
        const ratio = Math.min(1.5, (edgeZone - meta.lastClientY) / edgeZone);
        speed = -ratio * 14;
      } else if (meta.lastClientY > vh - edgeZone) {
        const ratio = Math.min(1.5, (meta.lastClientY - (vh - edgeZone)) / edgeZone);
        speed = ratio * 14;
      }

      if (speed !== 0) {
        const beforeY = window.scrollY;
        window.scrollBy(0, (speed * dt) / 16);
        if (window.scrollY !== beforeY) {
          const shift =
            meta.lastClientY - meta.startClientY + (window.scrollY - meta.startScrollY);
          setDragTranslateY(shift);
          updateDropTarget(meta.lastClientY);
        }
      }

      meta.rafId = requestAnimationFrame(step);
    };

    if (dragMetaRef.current) {
      dragMetaRef.current.lastFrameTime = performance.now();
      dragMetaRef.current.rafId = requestAnimationFrame(step);
    }
  }, [updateDropTarget]);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    member: MemberRow,
    index: number
  ) => {
    if (!canReorder || e.button !== 0 || dragMetaRef.current) return;
    e.preventDefault();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    setKbGrabbedId(null);
    kbOriginalOrderRef.current = null;

    dragMetaRef.current = {
      pointerId: e.pointerId,
      dragIndex: index,
      dragId: member.id,
      startClientY: e.clientY,
      startScrollY: window.scrollY,
      lastClientY: e.clientY,
      dropSlot: index,
      rafId: null,
      lastFrameTime: performance.now(),
    };

    document.documentElement.classList.add("is-dragging-member");
    setDraggingId(member.id);
    setDragTranslateY(0);
    setDropIndicator(null);
    startAutoScrollLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || e.pointerId !== meta.pointerId) return;

    meta.lastClientY = e.clientY;
    const shift = e.clientY - meta.startClientY + (window.scrollY - meta.startScrollY);
    setDragTranslateY(shift);
    updateDropTarget(e.clientY);
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const meta = dragMetaRef.current;
    if (!meta || e.pointerId !== meta.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const { dragIndex, dropSlot } = meta;
    cleanupDrag();

    if (cancelled) {
      announce("Member reorder cancelled.");
      return;
    }

    if (dropSlot === dragIndex || dropSlot === dragIndex + 1) {
      return;
    }

    const targetIndex = dropSlot > dragIndex ? dropSlot - 1 : dropSlot;
    const prev = members;
    const next = moveItem(members, dragIndex, targetIndex);
    const moved = next[targetIndex];
    setMembers(next);
    void persistOrder(next, prev, moved.fullName, targetIndex + 1);
  };

  // Explicit single-step move (buttons & keyboard)
  const moveByStep = (index: number, delta: -1 | 1, refocusHandle = false) => {
    if (!canReorder) return;
    const target = index + delta;
    if (target < 0 || target >= members.length) return;

    const prev = members;
    const next = moveItem(members, index, target);
    const moved = next[target];
    setMembers(next);
    void persistOrder(next, prev, moved.fullName, target + 1);

    requestAnimationFrame(() => {
      rowRefs.current.get(moved.id)?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
      if (refocusHandle) {
        handleRefs.current.get(moved.id)?.focus({ preventScroll: true });
      }
    });
  };

  // Keyboard grab-move-drop on drag handle
  const handleDragKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    member: MemberRow,
    index: number
  ) => {
    if (!canReorder) return;

    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (kbGrabbedId === member.id) {
        setKbGrabbedId(null);
        kbOriginalOrderRef.current = null;
        announce(`Dropped ${member.fullName} at position ${index + 1} of ${members.length}.`);
      } else {
        setKbGrabbedId(member.id);
        kbOriginalOrderRef.current = members;
        announce(
          `Grabbed ${member.fullName} at position ${index + 1} of ${members.length}. Use Up and Down arrow keys to move, Space to drop, or Escape to cancel.`
        );
      }
      return;
    }

    if (kbGrabbedId !== member.id) return;

    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveByStep(index, -1, true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveByStep(index, 1, true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      const orig = kbOriginalOrderRef.current;
      setKbGrabbedId(null);
      kbOriginalOrderRef.current = null;
      if (orig) {
        const origIdx = orig.findIndex((m) => m.id === member.id);
        setMembers(orig);
        void persistOrder(orig, members, member.fullName, origIdx + 1);
      }
      announce(`Cancelled moving ${member.fullName}. Restored original position.`);
    }
  };

  const openAddModal = () => {
    setEditingMember(null);
    setFullName("");
    setPhone("");
    setJoiningDate(getTodayISO());
    setStatus("ACTIVE");
    setInitialBalance("0");
    setPreviousMonthCarry("0");
    setModalOpen(true);
  };

  const openEditModal = (m: MemberRow) => {
    setEditingMember(m);
    setFullName(m.fullName);
    setPhone(m.phone ?? "");
    setJoiningDate(m.joiningDate);
    setStatus(m.status);
    setInitialBalance(String(m.initialBalance));
    setPreviousMonthCarry(String(m.previousMonthCarry));
    setModalOpen(true);
  };

  const openCarryModal = () => {
    const map: Record<string, string> = {};
    for (const m of members) {
      map[m.id] = m.previousMonthCarry === 0 ? "" : String(m.previousMonthCarry);
    }
    setCarryInputs(map);
    setCarryModalOpen(true);
  };

  const handleSaveBulkCarry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCarry(true);
    setFeedback(null);
    try {
      const entries: Array<{ memberId: string; previousMonthCarry: number }> = [];
      for (const m of members) {
        const raw = (carryInputs[m.id] ?? "").trim();
        const num = raw === "" ? 0 : Number(raw);
        if (!Number.isFinite(num)) {
          setFeedback({
            type: "error",
            text: `Enter a valid number (+ or -) for ${m.fullName}.`,
          });
          return;
        }
        entries.push({
          memberId: m.id,
          previousMonthCarry: Math.round(num * 100) / 100,
        });
      }
      const res = await fetch("/api/members/carry", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to save previous month carry balances.",
        });
        return;
      }
      setCarryModalOpen(false);
      setFeedback({
        type: "success",
        text: `Updated Previous Month Carry for ${json.count} members. All balances recalculated.`,
      });
      await loadMembers();
    } finally {
      setSavingCarry(false);
    }
  };

  const carryTotals = (() => {
    let plusPaisa = 0;
    let minusPaisa = 0;
    for (const m of members) {
      const num = Number((carryInputs[m.id] ?? "").trim() || 0);
      if (!Number.isFinite(num)) continue;
      const p = toPaisa(num);
      if (p > 0) plusPaisa += p;
      else if (p < 0) minusPaisa += p;
    }
    return {
      plus: fromPaisa(plusPaisa),
      minus: fromPaisa(minusPaisa),
      net: fromPaisa(plusPaisa + minusPaisa),
    };
  })();

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        fullName,
        phone,
        joiningDate,
        status,
        initialBalance: Number(initialBalance || 0),
        previousMonthCarry: Number(previousMonthCarry || 0),
      };
      const url = editingMember ? `/api/members/${editingMember.id}` : "/api/members";
      const method = editingMember ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Failed to save member." });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "success",
        text: editingMember
          ? `Updated member "${fullName}".`
          : `Added new member "${fullName}".`,
      });
      await loadMembers();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (m: MemberRow) => {
    const nextStatus = m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const res = await fetch(`/api/members/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error || "Failed to update status." });
      return;
    }
    setFeedback({
      type: "success",
      text: `${m.fullName} marked as ${nextStatus === "ACTIVE" ? "Active" : "Inactive"}.`,
    });
    await loadMembers();
  };

  const handleDeleteConfirm = async () => {
    if (!deletingMember) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/members/${deletingMember.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setDeletingMember(null);
        setFeedback({ type: "error", text: json.error || "Cannot delete member." });
        return;
      }
      setDeletingMember(null);
      setFeedback({
        type: "success",
        text: `Removed member "${deletingMember.fullName}".`,
      });
      await loadMembers();
    } finally {
      setDeleting(false);
    }
  };

  const displayedMembers = useMemo(() => {
    const filtered = members.filter((m) => {
      if (balanceFilter === "DUE") return m.availableBalance < 0;
      if (balanceFilter === "AVAILABLE") return m.availableBalance > 0;
      if (balanceFilter === "SETTLED") return m.availableBalance === 0;
      if (balanceFilter === "FINE_DUE") return m.outstandingFines > 0;
      if (balanceFilter === "HAS_CARRY") return m.previousMonthCarry !== 0;
      if (balanceFilter === "HAS_DEPOSITS") return m.totalDeposited !== 0;
      if (balanceFilter === "SELECTED") return selectedIds.has(m.id);
      return true;
    });

    if (sortBy === "CUSTOM") return filtered;

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === "NAME_ASC") return a.fullName.localeCompare(b.fullName, "bn");
      if (sortBy === "BALANCE_DESC") return b.availableBalance - a.availableBalance;
      if (sortBy === "BALANCE_ASC") return a.availableBalance - b.availableBalance;
      if (sortBy === "EXPENSE_DESC") {
        return (b.totalExpense ?? b.totalDailySpent) - (a.totalExpense ?? a.totalDailySpent);
      }
      if (sortBy === "DEPOSIT_DESC") return b.totalDeposited - a.totalDeposited;
      if (sortBy === "FINE_DESC") return b.outstandingFines - a.outstandingFines;
      return 0;
    });
    return sorted;
  }, [members, balanceFilter, sortBy, selectedIds]);

  const activeCount = displayedMembers.filter((m) => m.status === "ACTIVE").length;

  const hasActiveFilters =
    search.trim() !== "" ||
    statusFilter !== "ALL" ||
    balanceFilter !== "ALL" ||
    sortBy !== "CUSTOM" ||
    scopeFilter.mode !== "all";

  const resetAllFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setBalanceFilter("ALL");
    setSortBy("CUSTOM");
    setScopeFilter({ mode: "all", periodId: "", month: getCurrentMonthISO() });
  };

  // Keep selectedIds synced with currently visible members
  const visibleSelectedMembers = useMemo(
    () => displayedMembers.filter((m) => selectedIds.has(m.id)),
    [displayedMembers, selectedIds]
  );

  const allVisibleSelected =
    displayedMembers.length > 0 &&
    visibleSelectedMembers.length === displayedMembers.length;
  const someVisibleSelected =
    visibleSelectedMembers.length > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayedMembers.map((m) => m.id)));
    }
    lastSelectedIdxRef.current = null;
  };

  const toggleSelectRow = (
    memberId: string,
    index: number,
    shiftKey: boolean
  ) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastSelectedIdxRef.current !== null) {
        const start = Math.min(lastSelectedIdxRef.current, index);
        const end = Math.max(lastSelectedIdxRef.current, index);
        const shouldCheck = !prev.has(memberId);
        for (let i = start; i <= end; i++) {
          const id = displayedMembers[i]?.id;
          if (!id) continue;
          if (shouldCheck) next.add(id);
          else next.delete(id);
        }
      } else {
        if (next.has(memberId)) next.delete(memberId);
        else next.add(memberId);
      }
      return next;
    });
    lastSelectedIdxRef.current = index;
  };

  const computeTotals = (rows: MemberRow[]) => {
    let carryPaisa = 0;
    let depPaisa = 0;
    let spentPaisa = 0;
    let finePaisa = 0;
    let balPaisa = 0;
    for (const m of rows) {
      carryPaisa += toPaisa(m.previousMonthCarry);
      depPaisa += toPaisa(m.totalDeposited);
      spentPaisa += toPaisa(m.totalExpense ?? m.totalDailySpent);
      finePaisa += toPaisa(m.outstandingFines);
      balPaisa += toPaisa(m.availableBalance);
    }
    return {
      carry: fromPaisa(carryPaisa),
      deposited: fromPaisa(depPaisa),
      spent: fromPaisa(spentPaisa),
      fineDue: fromPaisa(finePaisa),
      balance: fromPaisa(balPaisa),
    };
  };

  const selectedTotals = useMemo(
    () => computeTotals(visibleSelectedMembers),
    [visibleSelectedMembers]
  );

  const displayedTotals = useMemo(
    () => computeTotals(displayedMembers),
    [displayedMembers]
  );

  const exportRows =
    visibleSelectedMembers.length > 0 ? visibleSelectedMembers : displayedMembers;

  const buildFilterSummary = () => {
    const parts: string[] = [];
    if (visibleSelectedMembers.length > 0) {
      parts.push(`Selected (${visibleSelectedMembers.length})`);
    }
    if (statusFilter !== "ALL") parts.push(`Status: ${statusFilter}`);
    if (balanceFilter !== "ALL") parts.push(`Filter: ${balanceFilter.replace("_", " ")}`);
    if (search.trim()) parts.push(`Search: "${search.trim()}"`);
    return parts.length > 0 ? parts.join(" · ") : "All Members";
  };

  const handleExportPDF = async () => {
    if (exportRows.length === 0) return;
    setExportingPdf(true);
    setFeedback(null);
    try {
      await exportMembersToPDF(exportRows, {
        scopeLabel,
        filterSummary: buildFilterSummary(),
        lang,
      });
      setFeedback({
        type: "success",
        text: bi(
          `Exported Bangla-supported PDF (${exportRows.length} member${exportRows.length === 1 ? "" : "s"}).`,
          `PDF ডাউনলোড সম্পন্ন হয়েছে (${exportRows.length} জন সদস্য)।`
        ),
      });
    } catch {
      setFeedback({
        type: "error",
        text: bi("Failed to generate PDF report.", "PDF তৈরি করা যায়নি।"),
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    if (exportRows.length === 0) return;
    exportMembersToExcel(exportRows, {
      scopeLabel,
      filterSummary: buildFilterSummary(),
      lang,
    });
    setFeedback({
      type: "success",
      text: bi(
        `Exported Excel workbook (${exportRows.length} member${exportRows.length === 1 ? "" : "s"}).`,
        `Excel ডাউনলোড সম্পন্ন হয়েছে (${exportRows.length} জন সদস্য)।`
      ),
    });
  };

  const handleBulkStatus = async (nextStatus: "ACTIVE" | "INACTIVE") => {
    if (visibleSelectedMembers.length === 0) return;
    setBulkUpdating(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/members/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberIds: visibleSelectedMembers.map((m) => m.id),
          status: nextStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || "Failed to update selected members.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Marked ${json.count} selected member${json.count === 1 ? "" : "s"} as ${nextStatus === "ACTIVE" ? "Active" : "Inactive"}.`,
      });
      setSelectedIds(new Set());
      await loadMembers();
    } finally {
      setBulkUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Screen-reader live region for reorder announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Visual Drop Indicator Line during pointer drag */}
      {dropIndicator && (
        <div
          aria-hidden="true"
          className="drop-indicator-line"
          style={{
            left: `${dropIndicator.left}px`,
            top: `${dropIndicator.top}px`,
            width: `${dropIndicator.width}px`,
          }}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {bi("Members", "সদস্যবৃন্দ")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {bi(
              "Drag the handle to sort members in your preferred register order. This order applies across Daily Expenses, Dashboard, and Reports.",
              "ড্র্যাগ করে সদস্যদের সিরিয়াল সাজান, ফিল্টার করুন এবং বাংলা PDF বা Excel-এ ডাউনলোড করুন।"
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={exportRows.length === 0 || exportingPdf}
            className="btn btn-secondary btn-sm"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>
              {exportingPdf
                ? bi("Exporting PDF...", "PDF তৈরি হচ্ছে...")
                : visibleSelectedMembers.length > 0
                  ? bi(
                      `Export Selected (${visibleSelectedMembers.length}) PDF`,
                      `সিলেক্টেড (${visibleSelectedMembers.length}) PDF`
                    )
                  : bi("Export PDF", "PDF ডাউনলোড")}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exportRows.length === 0}
            className="btn btn-secondary btn-sm"
          >
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            <span>
              {visibleSelectedMembers.length > 0
                ? bi(
                    `Export Selected (${visibleSelectedMembers.length}) Excel`,
                    `সিলেক্টেড (${visibleSelectedMembers.length}) Excel`
                  )
                : bi("Export Excel", "Excel ডাউনলোড")}
            </span>
          </button>
          <button
            type="button"
            onClick={openCarryModal}
            disabled={members.length === 0}
            className="btn btn-secondary btn-sm"
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Prev. Month Carry", "আগের মাসের জের")}</span>
          </button>
          <button type="button" onClick={openAddModal} className="btn btn-primary btn-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{bi("Add Member", "নতুন সদস্য")}</span>
          </button>
        </div>
      </div>

      <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {/* Search & Multi-Filter Bar */}
      <search>
        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ScopeSelector
              value={scopeFilter}
              onChange={setScopeFilter}
              periods={periods}
              label={bi("Period", "সময়কাল")}
            />
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-xs font-semibold px-3 py-2 rounded-lg whitespace-nowrap"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
              >
                {bi(
                  `${activeCount} Active / ${displayedMembers.length} Shown (of ${members.length})`,
                  `${activeCount} সক্রিয় / ${displayedMembers.length} জন প্রদর্শিত (মোট ${members.length})`
                )}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="btn btn-ghost btn-sm"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>{bi("Reset", "রিসেট")}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
                aria-hidden="true"
              />
              <label htmlFor="member-search" className="sr-only">
                {bi("Search members by name or phone", "নাম বা ফোন দিয়ে সদস্য খুঁজুন")}
              </label>
              <input
                id="member-search"
                type="search"
                placeholder={bi(
                  "Search name (বাংলা / Eng) or phone...",
                  "সদস্যের নাম বা ফোন খুঁজুন..."
                )}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full !pl-10 !min-h-[42px] text-sm"
              />
            </div>

            <select
              id="member-status-filter"
              aria-label={bi("Filter by member status", "সদস্যের অবস্থা ফিল্টার")}
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
              }
              className="!min-h-[42px] text-sm"
            >
              <option value="ALL">{bi("All Statuses", "সব অবস্থা")}</option>
              <option value="ACTIVE">{bi("Active Only", "শুধু সক্রিয়")}</option>
              <option value="INACTIVE">{bi("Inactive Only", "শুধু নিষ্ক্রিয়")}</option>
            </select>

            <select
              id="member-balance-filter"
              aria-label={bi("Filter by balance or financial status", "ব্যালেন্স ও বকেয়া ফিল্টার")}
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)}
              className="!min-h-[42px] text-sm"
            >
              <option value="ALL">{bi("All Balances & Dues", "সব ব্যালেন্স ও বকেয়া")}</option>
              <option value="DUE">{bi("Due Only (− Balance)", "শুধু বাকি (− ব্যালেন্স)")}</option>
              <option value="AVAILABLE">{bi("Available Credit (+ Balance)", "শুধু জমা আছে (+ ব্যালেন্স)")}</option>
              <option value="SETTLED">{bi("Settled (৳0 Balance)", "সমান (৳০ ব্যালেন্স)")}</option>
              <option value="FINE_DUE">{bi("Has Unpaid Fine", "অপরিশোধিত জরিমানা আছে")}</option>
              <option value="HAS_CARRY">{bi("Has Prev. Month Carry", "আগের মাসের জের আছে")}</option>
              <option value="HAS_DEPOSITS">{bi("Has Deposits", "টাকা জমা আছে")}</option>
              <option value="SELECTED">{bi("Selected Checkmarks Only", "শুধু সিলেক্ট করা সদস্য")}</option>
            </select>

            <select
              id="member-sort-by"
              aria-label={bi("Sort members by", "সদস্য সাজানোর ক্রম")}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MemberSortOption)}
              className="!min-h-[42px] text-sm"
            >
              <option value="CUSTOM">{bi("Sort: Register Order (Draggable)", "ক্রম: রেজিস্টার সিরিয়াল (ড্র্যাগ)")}</option>
              <option value="NAME_ASC">{bi("Sort: Name (A → Z / অ → ঞ)", "ক্রম: নাম অনুযায়ী")}</option>
              <option value="BALANCE_DESC">{bi("Sort: Balance (High → Low)", "ক্রম: ব্যালেন্স (বেশি → কম)")}</option>
              <option value="BALANCE_ASC">{bi("Sort: Balance (Most Due First)", "ক্রম: সবচেয়ে বেশি বাকি আগে")}</option>
              <option value="EXPENSE_DESC">{bi("Sort: Total Expense (High → Low)", "ক্রম: মোট খরচ (বেশি → কম)")}</option>
              <option value="DEPOSIT_DESC">{bi("Sort: Deposited (High → Low)", "ক্রম: মোট জমা (বেশি → কম)")}</option>
              <option value="FINE_DESC">{bi("Sort: Fine Due (High → Low)", "ক্রম: বাকি জরিমানা (বেশি → কম)")}</option>
            </select>
          </div>
        </div>
      </search>

      {/* Selected Members Summary & Bulk Actions Bar */}
      {visibleSelectedMembers.length > 0 && (
        <div
          role="region"
          aria-label={bi("Selected members actions and totals", "সিলেক্ট করা সদস্যদের অ্যাকশন ও যোগফল")}
          className="card p-4 border-2 space-y-3"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-sm" style={{ color: "var(--accent-text)" }}>
              <CheckSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {bi(
                  `${visibleSelectedMembers.length} member${visibleSelectedMembers.length === 1 ? "" : "s"} selected`,
                  `${visibleSelectedMembers.length} জন সদস্য সিলেক্ট করা হয়েছে`
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPDF}
                className="btn btn-secondary btn-sm"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{exportingPdf ? bi("Exporting...", "তৈরি হচ্ছে...") : "PDF"}</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="btn btn-secondary btn-sm"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                disabled={bulkUpdating}
                onClick={() => handleBulkStatus("ACTIVE")}
                className="btn btn-primary btn-sm"
              >
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{bi("Mark Active", "সক্রিয় করুন")}</span>
              </button>
              <button
                type="button"
                disabled={bulkUpdating}
                onClick={() => handleBulkStatus("INACTIVE")}
                className="btn btn-secondary btn-sm"
              >
                <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{bi("Mark Inactive", "নিষ্ক্রিয় করুন")}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="btn btn-ghost btn-sm"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{bi("Clear", "মুছুন")}</span>
              </button>
            </div>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t text-xs"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div>
              <span style={{ color: "var(--text-secondary)" }}>{bi("Prev. Carry:", "আগের জের:")} </span>
              <strong className="tabular-nums">
                {formatTaka(selectedTotals.carry, { showSign: true })}
              </strong>
            </div>
            <div>
              <span style={{ color: "var(--text-secondary)" }}>{bi("Deposited:", "মোট জমা:")} </span>
              <strong className="tabular-nums">{formatTaka(selectedTotals.deposited)}</strong>
            </div>
            <div>
              <span style={{ color: "var(--text-secondary)" }}>{bi("Total Expense:", "মোট খরচ:")} </span>
              <strong className="tabular-nums">{formatTaka(selectedTotals.spent)}</strong>
            </div>
            <div>
              <span style={{ color: "var(--text-secondary)" }}>{bi("Available:", "ব্যালেন্স:")} </span>
              <strong
                className="tabular-nums"
                style={{
                  color:
                    selectedTotals.balance < 0 ? "var(--danger)" : "var(--accent-text)",
                }}
              >
                {formatTaka(selectedTotals.balance)}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Reorder Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1" style={{ color: "var(--text-secondary)" }}>
        <span>
          {canReorder
            ? bi(
                "Tip: Use checkboxes to select members (Shift+Click for a range), or drag the grip handle to reorder.",
                "টিপস: চেকবক্স দিয়ে সদস্য সিলেক্ট করুন (Shift+Click দিয়ে একাধিক), অথবা ড্র্যাগ হ্যান্ডেল ধরে সিরিয়াল সাজান।"
              )
            : bi(
                "Clear search and filters to enable drag-and-drop reordering.",
                "ড্র্যাগ করে সিরিয়াল সাজাতে সার্চ ও ফিল্টার রিসেট করুন।"
              )}
        </span>
        {savingOrder && (
          <span className="font-semibold" style={{ color: "var(--accent-text)" }}>
            {bi("Saving order...", "ক্রম সংরক্ষণ হচ্ছে...")}
          </span>
        )}
      </div>

      {/* Members Table */}
      <div className="table-wrapper" role="region" aria-label="Members directory" tabIndex={0}>
        <table ref={tableRef} className="data-table">
          <thead>
            <tr>
              <th scope="col" className="w-12 text-center !px-2">
                <label className="inline-flex items-center justify-center p-2 cursor-pointer">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label={
                      allVisibleSelected
                        ? "Deselect all members"
                        : "Select all visible members"
                    }
                    className="!min-h-0 w-4 h-4 cursor-pointer"
                    style={{ accentColor: "var(--accent)" }}
                  />
                </label>
              </th>
              <th scope="col" className="w-28">{bi("Order", "ক্রম")}</th>
              <th scope="col">{bi("Member", "সদস্য")}</th>
              <th scope="col">{bi("Joined", "যোগদান")}</th>
              <th scope="col">{bi("Status", "অবস্থা")}</th>
              <th scope="col" className="text-right">{bi("Prev. Carry", "আগের জের")}</th>
              <th scope="col" className="text-right">{bi("Deposited", "মোট জমা")}</th>
              <th scope="col" className="text-right">{bi("Total Expense", "মোট খরচ")}</th>
              <th scope="col" className="text-right">{bi("Available Balance", "বর্তমান ব্যালেন্স")}</th>
              <th scope="col" className="text-right">{bi("Actions", "অ্যাকশন")}</th>
            </tr>
          </thead>
          <tbody>
            {displayedMembers.length === 0 ? (
              <tr>
                <td colSpan={10} className="text-center py-10" style={{ color: "var(--text-secondary)" }}>
                  {loading
                    ? bi("Loading members...", "সদস্য তালিকা লোড হচ্ছে...")
                    : bi("No members match your filter.", "ফিল্টার অনুযায়ী কোনো সদস্য পাওয়া যায়নি।")}
                </td>
              </tr>
            ) : (
              displayedMembers.map((m, idx) => {
                const isDragging = draggingId === m.id;
                const isKbGrabbed = kbGrabbedId === m.id;
                const isSelected = selectedIds.has(m.id);
                return (
                  <tr
                    key={m.id}
                    ref={(el) => {
                      if (el) rowRefs.current.set(m.id, el);
                      else rowRefs.current.delete(m.id);
                    }}
                    className={
                      isDragging
                        ? "member-row-dragging"
                        : isKbGrabbed
                          ? "member-row-grabbed"
                          : undefined
                    }
                    style={{
                      ...(isDragging
                        ? { transform: `translateY(${dragTranslateY}px) scale(1.01)` }
                        : {}),
                      ...(!isDragging && isSelected
                        ? { backgroundColor: "var(--accent-soft)" }
                        : {}),
                    }}
                  >
                    <td className="text-center !px-2">
                      <label className="inline-flex items-center justify-center p-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          onClick={(e) => toggleSelectRow(m.id, idx, e.shiftKey)}
                          aria-label={`Select ${m.fullName}`}
                          className="!min-h-0 w-4 h-4 cursor-pointer"
                          style={{ accentColor: "var(--accent)" }}
                        />
                      </label>
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canReorder ? (
                          <button
                            ref={(el) => {
                              if (el) handleRefs.current.set(m.id, el);
                              else handleRefs.current.delete(m.id);
                            }}
                            type="button"
                            className="drag-handle"
                            aria-label={`Reorder ${m.fullName}, currently position ${idx + 1} of ${members.length}`}
                            aria-pressed={isKbGrabbed}
                            onPointerDown={(e) => handlePointerDown(e, m, idx)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={(e) => finishPointerDrag(e, false)}
                            onPointerCancel={(e) => finishPointerDrag(e, true)}
                            onKeyDown={(e) => handleDragKeyDown(e, m, idx)}
                            onBlur={() => {
                              if (kbGrabbedId === m.id) {
                                setKbGrabbedId(null);
                                kbOriginalOrderRef.current = null;
                              }
                            }}
                          >
                            <GripVertical className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : null}

                        <span
                          className="text-xs font-bold tabular-nums min-w-[1.75rem] text-center"
                          style={{ color: "var(--text-muted)" }}
                        >
                          #{idx + 1}
                        </span>

                        {canReorder && (
                          <div className="inline-flex flex-col">
                            <button
                              type="button"
                              disabled={idx === 0 || savingOrder}
                              onClick={() => moveByStep(idx, -1)}
                              aria-label={`Move ${m.fullName} up`}
                              className="p-0.5 rounded hover:opacity-80 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === members.length - 1 || savingOrder}
                              onClick={() => moveByStep(idx, 1)}
                              aria-label={`Move ${m.fullName} down`}
                              className="p-0.5 rounded hover:opacity-80 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <th scope="row">
                      <div>
                        <Link
                          href={`/members/${m.id}`}
                          className="font-bold hover:underline inline-flex items-center gap-1"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <span>{m.fullName}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                        {m.phone && (
                          <div
                            className="text-xs flex items-center gap-1 mt-0.5 font-normal"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            <span>{m.phone}</span>
                          </div>
                        )}
                      </div>
                    </th>
                    <td className="whitespace-nowrap">{formatDateDisplay(m.joiningDate)}</td>
                    <td>
                      <StatusBadge
                        variant={m.status === "ACTIVE" ? "active" : "inactive"}
                        label={
                          m.status === "ACTIVE"
                            ? bi("Active", "সক্রিয়")
                            : bi("Inactive", "নিষ্ক্রিয়")
                        }
                      />
                    </td>
                    <td className="text-right tabular-nums">
                      <span
                        className={m.previousMonthCarry !== 0 ? "font-semibold" : ""}
                        style={{
                          color:
                            m.previousMonthCarry < 0
                              ? "var(--danger)"
                              : m.previousMonthCarry > 0
                                ? "var(--accent-text)"
                                : "var(--text-muted)",
                        }}
                      >
                        {formatTaka(m.previousMonthCarry, { showSign: true })}
                      </span>
                    </td>
                    <td className="text-right tabular-nums">{formatTaka(m.totalDeposited)}</td>
                    <td className="text-right tabular-nums">
                      <div>{formatTaka(m.totalExpense ?? m.totalDailySpent)}</div>
                      {(m.unpaidFinesInScope ?? 0) > 0 && (
                        <div className="text-[11px]" style={{ color: "var(--danger)" }}>
                          {bi("incl.", "জরিমানাসহ")} {formatTaka(m.unpaidFinesInScope ?? 0)} {bi("fine", "")}
                        </div>
                      )}
                    </td>
                    <td className="text-right font-bold tabular-nums">
                      <span
                        style={{
                          color:
                            m.availableBalance < 0
                              ? "var(--danger)"
                              : "var(--accent-text)",
                        }}
                      >
                        {formatTaka(m.availableBalance)}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/members/${m.id}`}
                          className="btn btn-secondary btn-sm"
                        >
                          {bi("Ledger", "হিসাব")}
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="btn btn-ghost btn-sm !px-2"
                          aria-label={`Edit ${m.fullName}`}
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(m)}
                          className="btn btn-ghost btn-sm !px-2"
                          aria-label={
                            m.status === "ACTIVE"
                              ? `Deactivate ${m.fullName}`
                              : `Activate ${m.fullName}`
                          }
                          title={m.status === "ACTIVE" ? "Deactivate" : "Activate"}
                        >
                          {m.status === "ACTIVE" ? (
                            <UserMinus className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <UserCheck className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMember(m)}
                          className="btn btn-ghost btn-sm !px-2"
                          style={{ color: "var(--danger)" }}
                          aria-label={`Remove ${m.fullName}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {displayedMembers.length > 0 && (
            <tfoot>
              <tr>
                <th scope="row" colSpan={5}>
                  {bi(
                    `Total (${displayedMembers.length} member${displayedMembers.length === 1 ? "" : "s"})`,
                    `মোট (${displayedMembers.length} জন সদস্য)`
                  )}
                </th>
                <td
                  className="text-right tabular-nums"
                  style={{
                    color:
                      displayedTotals.carry < 0
                        ? "var(--danger)"
                        : displayedTotals.carry > 0
                          ? "var(--accent-text)"
                          : undefined,
                  }}
                >
                  {formatTaka(displayedTotals.carry, { showSign: true })}
                </td>
                <td className="text-right tabular-nums" style={{ color: "var(--accent-text)" }}>
                  {formatTaka(displayedTotals.deposited)}
                </td>
                <td className="text-right tabular-nums">
                  {formatTaka(displayedTotals.spent)}
                </td>
                <td
                  className="text-right tabular-nums"
                  style={{
                    color:
                      displayedTotals.balance < 0
                        ? "var(--danger)"
                        : "var(--accent-text)",
                  }}
                >
                  {formatTaka(displayedTotals.balance)}
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Add / Edit Member Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingMember
            ? bi("Edit Member", "সদস্যের তথ্য সম্পাদনা")
            : bi("Add New Member", "নতুন সদস্য যোগ করুন")
        }
        description={bi(
          "Maintain accurate member profiles for mess ledger tracking.",
          "সঠিক মেস হিসাবের জন্য সদস্যের তথ্য সংরক্ষণ করুন।"
        )}
      >
        <form onSubmit={handleSaveMember} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="member-fullname" className="block text-sm font-semibold">
              {bi("Full Name", "সম্পূর্ণ নাম")} <span aria-hidden="true">*</span>
            </label>
            <input
              id="member-fullname"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={bi("e.g., Mahi Alam", "যেমন: মাহি আলম")}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="member-phone" className="block text-sm font-semibold">
              {bi("Phone Number (optional)", "ফোন নম্বর (ঐচ্ছিক)")}
            </label>
            <input
              id="member-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={bi("e.g., 01711-000000", "যেমন: 01711-000000")}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="member-joining-date" className="block text-sm font-semibold">
                {bi("Joining Date", "যোগদানের তারিখ")} <span aria-hidden="true">*</span>
              </label>
              <input
                id="member-joining-date"
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-status" className="block text-sm font-semibold">
                {bi("Status", "অবস্থা")}
              </label>
              <select
                id="member-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                className="w-full"
              >
                <option value="ACTIVE">{bi("Active", "সক্রিয়")}</option>
                <option value="INACTIVE">{bi("Inactive", "নিষ্ক্রিয়")}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="member-prev-carry" className="block text-sm font-semibold">
                {bi("Previous Month Carry (৳)", "আগের মাসের জের (৳)")}
              </label>
              <input
                id="member-prev-carry"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={previousMonthCarry}
                onChange={(e) => setPreviousMonthCarry(e.target.value)}
                placeholder={bi("e.g., 500 or -300", "যেমন: 500 বা -300")}
                className="w-full tabular-nums"
              />
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {bi(
                  "Positive (+) = last month advance · Negative (−) = last month due.",
                  "প্লাস (+) = আগের মাসের জমা · মাইনাস (−) = আগের মাসের বাকি।"
                )}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-initial-balance" className="block text-sm font-semibold">
                {bi("Initial Balance (৳, optional)", "প্রারম্ভিক ব্যালেন্স (৳, ঐচ্ছিক)")}
              </label>
              <input
                id="member-initial-balance"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full tabular-nums"
              />
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {bi("Opening credit when joining.", "যোগদানের সময়ের প্রারম্ভিক জমা।")}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn btn-secondary"
            >
              {bi("Cancel", "বাতিল")}
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving
                ? bi("Saving...", "সংরক্ষণ হচ্ছে...")
                : editingMember
                  ? bi("Save Changes", "পরিবর্তন সংরক্ষণ")
                  : bi("Add Member", "সদস্য যোগ করুন")}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Bulk Previous Month Carry Modal */}
      <ModalDialog
        open={carryModalOpen}
        onClose={() => setCarryModalOpen(false)}
        title={bi(
          "Previous Month Carry-Forward (আগের মাসের হিসাব)",
          "আগের মাসের হিসাব / জের (প্লাস ও মাইনাস)"
        )}
        description={bi(
          "Enter positive (+) for advance balance or negative (−) for due from last month. Leave blank for ৳0.",
          "আগের মাসের পাওনা/জমা থাকলে প্লাস (+) এবং বাকি থাকলে মাইনাস (−) লিখুন। ফাঁকা রাখলে ৳০ ধরা হবে।"
        )}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveBulkCarry} className="space-y-4">
          <div
            className="grid grid-cols-3 gap-2 p-3 rounded-xl border text-center text-xs"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-default)",
            }}
          >
            <div>
              <div style={{ color: "var(--text-secondary)" }}>{bi("Total Plus (+)", "মোট প্লাস (+)")}</div>
              <div className="text-sm font-extrabold tabular-nums" style={{ color: "var(--accent-text)" }}>
                {formatTaka(carryTotals.plus, { showSign: true })}
              </div>
            </div>
            <div>
              <div style={{ color: "var(--text-secondary)" }}>{bi("Total Minus (−)", "মোট মাইনাস (−)")}</div>
              <div className="text-sm font-extrabold tabular-nums" style={{ color: "var(--danger)" }}>
                {formatTaka(carryTotals.minus)}
              </div>
            </div>
            <div>
              <div style={{ color: "var(--text-secondary)" }}>{bi("Net Carry", "নিট জের")}</div>
              <div className="text-sm font-extrabold tabular-nums">
                {formatTaka(carryTotals.net, { showSign: true })}
              </div>
            </div>
          </div>

          <div className="max-h-[50vh] overflow-y-auto pr-1 space-y-2">
            {members.map((m, idx) => {
              const inputId = `carry-bulk-${m.id}`;
              const val = carryInputs[m.id] ?? "";
              const numVal = Number(val || 0);
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor:
                      numVal < 0
                        ? "var(--danger-border)"
                        : numVal > 0
                          ? "var(--accent)"
                          : "var(--border-default)",
                  }}
                >
                  <label htmlFor={inputId} className="text-sm font-semibold truncate flex-1">
                    <span className="text-xs mr-2 tabular-nums" style={{ color: "var(--text-muted)" }}>
                      #{idx + 1}
                    </span>
                    {m.fullName}
                  </label>
                  <div className="relative w-36 shrink-0">
                    <span
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold pointer-events-none"
                      style={{ color: "var(--text-secondary)" }}
                      aria-hidden="true"
                    >
                      ৳
                    </span>
                    <input
                      id={inputId}
                      type="number"
                      step="0.01"
                      placeholder="0"
                      value={val}
                      onChange={(e) =>
                        setCarryInputs((prev) => ({
                          ...prev,
                          [m.id]: e.target.value,
                        }))
                      }
                      className="w-full !pl-7 !min-h-[38px] !py-1.5 text-sm font-semibold tabular-nums"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCarryModalOpen(false)}
              className="btn btn-secondary"
            >
              {bi("Cancel", "বাতিল")}
            </button>
            <button type="submit" disabled={savingCarry} className="btn btn-primary">
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>
                {savingCarry
                  ? bi("Saving...", "সংরক্ষণ হচ্ছে...")
                  : bi("Save All Carry Balances", "সব জের সংরক্ষণ করুন")}
              </span>
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deletingMember)}
        onClose={() => setDeletingMember(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        title={bi("Remove Member?", "সদস্য মুছে ফেলবেন?")}
        message={
          deletingMember
            ? bi(
                `Remove "${deletingMember.fullName}" permanently? Note: members with existing financial records cannot be deleted — deactivate them instead to preserve mess history.`,
                `"${deletingMember.fullName}"-কে স্থায়ীভাবে মুছে ফেলতে চান? বিঃদ্রঃ যাদের আর্থিক লেনদেন আছে তাদের মুছা যাবে না — ইতিহাস রাখতে নিষ্ক্রিয় করে দিন।`
              )
            : ""
        }
        confirmLabel={bi("Remove Member", "সদস্য মুছুন")}
      />
    </div>
  );
}
