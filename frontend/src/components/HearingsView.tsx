import React, { useState, useEffect, useRef, useMemo } from "react";
import gsap from "gsap";
import { api } from "../services/api";
import toast from "react-hot-toast";
import {
  Gavel,
  Plus,
  Clock,
  Video,
  MapPin,
  X,
  User,
  Filter,
  FileText,
  ArrowUpRight,
  CalendarPlus,
  Phone,
  Edit2,
  AlertTriangle,
  Calendar as CalendarIcon,
} from "lucide-react";
import { ClientSelect } from "./ClientSelect";
import { StyledSelect, type StyledSelectOption } from "./StyledSelect";

const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";

interface HearingsViewProps {
  darkMode: boolean;
  onNavigateToClients?: (clientId?: string, clientName?: string) => void;
}

const HEARING_TYPE_OPTIONS: StyledSelectOption[] = [
  {
    value: "PRESENTIAL",
    label: "Presencial",
    subtitle: "Fórum / Juizado / Vara física",
    icon: <MapPin size={14} className="text-emerald-400" />,
    badgeClass: "bg-emerald-500/15 text-emerald-400",
  },
  {
    value: "VIRTUAL",
    label: "Virtual / Online",
    subtitle: "Videoconferência judicial (Zoom / Teams / Balcão)",
    icon: <Video size={14} className="text-blue-400" />,
    badgeClass: "bg-blue-500/15 text-blue-400",
  },
];

function getSaoPauloDateParts(dateValue: string | Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  dayKey: string;
} {
  const d = new Date(dateValue);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour,
    minute: map.minute,
    dayKey: `${map.year}-${map.month}-${map.day}`,
  };
}

function toDatetimeLocalInSaoPaulo(dateValue: string | Date): string {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  const p = getSaoPauloDateParts(d);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function datetimeLocalToSaoPauloIso(localValue: string): string {
  if (!localValue) return "";
  const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/i.test(localValue);
  if (hasOffset) {
    return new Date(localValue).toISOString();
  }
  const normalized = localValue.length === 16 ? `${localValue}:00` : localValue;
  return new Date(`${normalized}-03:00`).toISOString();
}

function formatHearingDateTime(
  dateValue: string | Date,
  dateStyle: "short" | "full" = "short",
): string {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    dateStyle,
    timeStyle: "short",
  });
}

function formatTimeOnly(dateValue: string | Date): string {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCurrentWeekDaysData(items: any[]) {
  const nowParts = getSaoPauloDateParts(new Date());
  const todayKey = nowParts.dayKey;

  const utcNow = new Date(
    Date.UTC(
      Number(nowParts.year),
      Number(nowParts.month) - 1,
      Number(nowParts.day),
      12,
      0,
      0,
    ),
  );

  const rawMonthYear = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    month: "long",
    year: "numeric",
  }).format(utcNow);
  const monthYearLabel =
    rawMonthYear.charAt(0).toUpperCase() + rawMonthYear.slice(1);

  const dayOfWeek = utcNow.getUTCDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(utcNow);
  monday.setUTCDate(utcNow.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const startFormatted = monday.toLocaleDateString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  });
  const endFormatted = sunday.toLocaleDateString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  });

  const days: Array<{
    dayKey: string;
    headingTitle: string;
    dateShort: string;
    isToday: boolean;
    hearings: any[];
  }> = [];

  for (let i = 0; i < 7; i++) {
    const utcDay = new Date(monday);
    utcDay.setUTCDate(monday.getUTCDate() + i);
    const dayKey = utcDay.toISOString().slice(0, 10);

    const rawWeekday = utcDay.toLocaleDateString("pt-BR", {
      timeZone: SAO_PAULO_TIMEZONE,
      weekday: "long",
    });
    const headingTitle =
      rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);

    const dateShort = utcDay.toLocaleDateString("pt-BR", {
      timeZone: SAO_PAULO_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
    });

    const dayHearings = items.filter(
      (h) => h?.date && getSaoPauloDateParts(h.date).dayKey === dayKey,
    );

    days.push({
      dayKey,
      headingTitle,
      dateShort,
      isToday: dayKey === todayKey,
      hearings: dayHearings,
    });
  }

  return {
    monthYearLabel,
    rangeLabel: `${startFormatted} – ${endFormatted}`,
    days,
  };
}

function formatPhoneBr(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;

  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);

  if (rest.length <= 4) {
    return `(${ddd}) ${rest}`;
  }
  if (rest.length <= 8) {
    return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  }
  return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

export const HearingsView: React.FC<HearingsViewProps> = ({
  darkMode,
  onNavigateToClients,
}) => {
  const [hearings, setHearings] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClosingCreate, setIsClosingCreate] = useState(false);
  const [editingHearingId, setEditingHearingId] = useState<string | null>(null);

  const [isWeeklyModalOpen, setIsWeeklyModalOpen] = useState(false);
  const [isClosingWeekly, setIsClosingWeekly] = useState(false);

  const [selectedHearing, setSelectedHearing] = useState<any>(null);
  const [isClosingDetails, setIsClosingDetails] = useState(false);

  const [hearingDeleteTarget, setHearingDeleteTarget] = useState<any>(null);
  const [isClosingDelete, setIsClosingDelete] = useState(false);

  const createBackdropRef = useRef<HTMLDivElement | null>(null);
  const createModalRef = useRef<HTMLDivElement | null>(null);
  const weeklyBackdropRef = useRef<HTMLDivElement | null>(null);
  const weeklyModalRef = useRef<HTMLDivElement | null>(null);
  const detailsBackdropRef = useRef<HTMLDivElement | null>(null);
  const detailsModalRef = useRef<HTMLDivElement | null>(null);
  const deleteBackdropRef = useRef<HTMLDivElement | null>(null);
  const deleteModalRef = useRef<HTMLDivElement | null>(null);

  const [typeFilter, setTypeFilter] = useState("ALL");

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState("PRESENTIAL");
  const [caseNumber, setCaseNumber] = useState("");
  const [locationOrCourt, setLocationOrCourt] = useState("");
  const [notes, setNotes] = useState("");
  const [clientId, setClientId] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const animateModalOpen = (
    backdropEl: HTMLDivElement | null,
    cardEl: HTMLDivElement | null,
  ) => {
    if (!cardEl) return gsap.context(() => {});

    return gsap.context(() => {
      if (backdropEl) {
        gsap.fromTo(
          backdropEl,
          { opacity: 0 },
          { opacity: 1, duration: 0.28, ease: "power2.out" },
        );
      }

      gsap.fromTo(
        cardEl,
        {
          opacity: 0,
          y: 24,
          scale: 0.93,
          rotateX: 14,
          transformPerspective: 1000,
          transformOrigin: "50% 55%",
        },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          rotateX: 0,
          duration: 0.44,
          ease: "power3.out",
        },
      );
    }, cardEl);
  };

  const animateModalClose = (
    backdropEl: HTMLDivElement | null,
    cardEl: HTMLDivElement | null,
    onDone: () => void,
  ) => {
    if (!cardEl) {
      onDone();
      return;
    }

    if (backdropEl) {
      gsap.to(backdropEl, {
        opacity: 0,
        duration: 0.24,
        ease: "power2.in",
      });
    }

    gsap.to(cardEl, {
      opacity: 0,
      y: 18,
      scale: 0.94,
      rotateX: -10,
      transformPerspective: 1000,
      duration: 0.26,
      ease: "power2.in",
      onComplete: onDone,
    });
  };

  useEffect(() => {
    if (!isModalOpen) return;
    setIsClosingCreate(false);
    const ctx = animateModalOpen(
      createBackdropRef.current,
      createModalRef.current,
    );
    return () => ctx.revert();
  }, [isModalOpen]);

  useEffect(() => {
    if (!isWeeklyModalOpen) return;
    setIsClosingWeekly(false);
    const ctx = animateModalOpen(
      weeklyBackdropRef.current,
      weeklyModalRef.current,
    );
    return () => ctx.revert();
  }, [isWeeklyModalOpen]);

  useEffect(() => {
    if (!selectedHearing) return;
    setIsClosingDetails(false);
    const ctx = animateModalOpen(
      detailsBackdropRef.current,
      detailsModalRef.current,
    );
    return () => ctx.revert();
  }, [selectedHearing]);

  useEffect(() => {
    if (!hearingDeleteTarget) return;
    setIsClosingDelete(false);
    const ctx = animateModalOpen(
      deleteBackdropRef.current,
      deleteModalRef.current,
    );
    return () => ctx.revert();
  }, [hearingDeleteTarget]);

  const closeCreateModal = (onComplete?: () => void) => {
    if (!isModalOpen || isClosingCreate) return;
    setIsClosingCreate(true);
    animateModalClose(createBackdropRef.current, createModalRef.current, () => {
      setIsModalOpen(false);
      setIsClosingCreate(false);
      onComplete?.();
    });
  };

  const closeWeeklyModal = (onComplete?: () => void) => {
    if (!isWeeklyModalOpen || isClosingWeekly) return;
    setIsClosingWeekly(true);
    animateModalClose(weeklyBackdropRef.current, weeklyModalRef.current, () => {
      setIsWeeklyModalOpen(false);
      setIsClosingWeekly(false);
      onComplete?.();
    });
  };

  const closeDetailsModal = (onComplete?: () => void) => {
    if (!selectedHearing || isClosingDetails) return;
    setIsClosingDetails(true);
    animateModalClose(
      detailsBackdropRef.current,
      detailsModalRef.current,
      () => {
        setSelectedHearing(null);
        setIsClosingDetails(false);
        onComplete?.();
      },
    );
  };

  const closeDeleteModal = (onComplete?: () => void) => {
    if (!hearingDeleteTarget || isClosingDelete) return;
    setIsClosingDelete(true);
    animateModalClose(deleteBackdropRef.current, deleteModalRef.current, () => {
      setHearingDeleteTarget(null);
      setIsClosingDelete(false);
      onComplete?.();
    });
  };

  const loadData = async () => {
    try {
      const [hearingsRes, clientsRes] = await Promise.all([
        api.get("/hearings"),
        api.get("/clients"),
      ]);
      setHearings(Array.isArray(hearingsRes.data) ? hearingsRes.data : []);
      setClients(Array.isArray(clientsRes.data) ? clientsRes.data : []);
    } catch (error) {
      console.error("Erro ao carregar audiências:", error);
      toast.error("Erro ao carregar audiências.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoToClient = (hearing: any) => {
    const targetClientId = hearing.clientId || hearing.client?.id;
    const targetClientName = hearing.client?.name;

    if (targetClientId || targetClientName) {
      try {
        sessionStorage.setItem(
          "pepita:selectedClient",
          JSON.stringify({
            id: targetClientId || null,
            name: targetClientName || "",
          }),
        );
      } catch {
        // Ignora erro de storage em ambientes restritos
      }
    }

    if (onNavigateToClients) {
      onNavigateToClients(targetClientId, targetClientName);
      return;
    }

    window.dispatchEvent(
      new CustomEvent("pepita:navigate", {
        detail: {
          tab: "clients",
          clientId: targetClientId,
          clientName: targetClientName,
        },
      }),
    );

    toast(
      targetClientName
        ? `Abrindo carteira de clientes para ${targetClientName}...`
        : "Abrindo carteira de clientes...",
    );
  };

  const resetForm = () => {
    setEditingHearingId(null);
    setTitle("");
    setDate("");
    setType("PRESENTIAL");
    setCaseNumber("");
    setLocationOrCourt("");
    setNotes("");
    setClientId("");
  };

  const handleOpenEditModal = (hearing: any) => {
    setEditingHearingId(hearing.id);
    setTitle(hearing.title || "");
    setDate(hearing.date ? toDatetimeLocalInSaoPaulo(hearing.date) : "");
    setType(hearing.type || "PRESENTIAL");
    setCaseNumber(hearing.caseNumber || hearing.processNumber || "");
    setLocationOrCourt(hearing.location || hearing.court || "");
    setNotes(hearing.notes || "");
    setClientId(hearing.clientId || hearing.client?.id || "");
    setIsModalOpen(true);
  };

  const handleSaveHearing = async (e: React.FormEvent) => {
    e.preventDefault();
    const isoDate = date ? datetimeLocalToSaoPauloIso(date) : date;
    const payload = {
      title,
      date: isoDate,
      type,
      caseNumber: caseNumber.trim() || null,
      location: locationOrCourt.trim() || null,
      notes,
      clientId: clientId || null,
    };

    const matchedClient = clientId
      ? clients.find((c) => String(c.id) === String(clientId)) || null
      : null;

    try {
      const isEditing = Boolean(editingHearingId);

      if (editingHearingId) {
        const res = await api.patch(`/hearings/${editingHearingId}`, payload);
        const serverData =
          res?.data && typeof res.data === "object" ? res.data : {};
        const resolvedClientId =
          serverData.clientId !== undefined
            ? serverData.clientId
            : clientId || null;
        const resolvedClient = resolvedClientId
          ? serverData.client ||
            matchedClient ||
            clients.find((c) => String(c.id) === String(resolvedClientId)) ||
            null
          : null;

        const updatedRecord = {
          ...serverData,
          id: editingHearingId,
          title: serverData.title ?? title,
          date: serverData.date ?? isoDate,
          type: serverData.type ?? type,
          caseNumber:
            serverData.caseNumber !== undefined
              ? serverData.caseNumber
              : payload.caseNumber,
          location:
            serverData.location !== undefined
              ? serverData.location
              : payload.location,
          notes: serverData.notes ?? notes,
          clientId: resolvedClientId,
          client: resolvedClient,
        };

        setHearings((prev) =>
          prev.map((item) =>
            String(item.id) === String(editingHearingId)
              ? { ...item, ...updatedRecord }
              : item,
          ),
        );

        setSelectedHearing((prev: any) =>
          prev && String(prev.id) === String(editingHearingId)
            ? { ...prev, ...updatedRecord }
            : prev,
        );
      } else {
        const res = await api.post("/hearings", payload);
        const serverData =
          res?.data && typeof res.data === "object" ? res.data : {};
        const resolvedClientId =
          serverData.clientId !== undefined
            ? serverData.clientId
            : clientId || null;
        const resolvedClient = resolvedClientId
          ? serverData.client ||
            matchedClient ||
            clients.find((c) => String(c.id) === String(resolvedClientId)) ||
            null
          : null;

        const createdRecord = {
          ...serverData,
          id: serverData.id || `temp-${Date.now()}`,
          title: serverData.title ?? title,
          date: serverData.date ?? isoDate,
          type: serverData.type ?? type,
          caseNumber:
            serverData.caseNumber !== undefined
              ? serverData.caseNumber
              : payload.caseNumber,
          location:
            serverData.location !== undefined
              ? serverData.location
              : payload.location,
          notes: serverData.notes ?? notes,
          clientId: resolvedClientId,
          client: resolvedClient,
        };

        setHearings((prev) => [createdRecord, ...prev]);
      }

      resetForm();
      closeCreateModal(() => {
        toast.success(
          isEditing
            ? "Audiência atualizada com sucesso!"
            : "Audiência agendada com sucesso!",
        );
        loadData();
      });
    } catch (error) {
      console.error("Erro ao salvar audiência:", error);
      toast.error("Erro ao salvar audiência.");
    }
  };

  const executeDeleteHearing = async (target: any) => {
    if (!target) return;
    try {
      await api.delete(`/hearings/${target.id}`);
      toast.success("Audiência excluída com sucesso!");
      loadData();
    } catch (error) {
      console.error("Erro ao excluir audiência:", error);
      toast.error("Erro ao excluir audiência.");
    }
  };

  const confirmDeleteHearing = () => {
    const target = hearingDeleteTarget;
    if (!target) return;
    closeDeleteModal(() => {
      executeDeleteHearing(target);
    });
  };

  const handleUpdateNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHearing) return;
    try {
      await api.patch(`/hearings/${selectedHearing.id}`, {
        notes: selectedHearing.notes,
      });

      closeDetailsModal(() => {
        toast.success("Anotações da audiência salvas!");
        loadData();
      });
    } catch (error) {
      console.error("Erro ao salvar anotações da audiência:", error);
      toast.error("Erro ao salvar anotações.");
    }
  };

  const filteredHearings = useMemo(() => {
    return hearings
      .filter((h) => {
        if (typeFilter === "ALL") return true;
        return h.type === typeFilter;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [hearings, typeFilter]);

  const currentWeekSchedule = useMemo(
    () => getCurrentWeekDaysData(filteredHearings),
    [filteredHearings],
  );

  const totalWeekHearings = useMemo(
    () =>
      currentWeekSchedule.days.reduce(
        (acc, day) => acc + day.hearings.length,
        0,
      ),
    [currentWeekSchedule],
  );

  const fieldClass = `w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all ${
    darkMode
      ? "bg-[#110d1b]/90 border-purple-400/15 text-slate-100 focus:border-purple-400/60 shadow-[inset_0_2px_8px_rgba(0,0,0,0.4)]"
      : "bg-white/90 border-purple-200/90 text-slate-800 focus:border-purple-400 shadow-[inset_0_2px_6px_rgba(88,28,135,0.05)]"
  }`;

  const closeBtnClass = `flex items-center justify-center w-8 h-8 rounded-xl border transition-colors disabled:opacity-50 shrink-0 ${
    darkMode
      ? "bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10"
      : "bg-purple-50 border-purple-200/70 text-slate-500 hover:text-slate-800 hover:bg-purple-100"
  }`;

  const modalCardBaseClass = `w-full max-w-lg p-4 sm:p-6 rounded-3xl border relative overflow-hidden max-h-[90vh] overflow-y-auto transition-colors ${
    darkMode
      ? "bg-gradient-to-b from-[#231b36] via-[#181226] to-[#120e1c] border-purple-400/25 text-slate-100 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85),0_0_45px_-12px_rgba(139,92,246,0.28),inset_0_1px_0_rgba(255,255,255,0.12)]"
      : "bg-gradient-to-b from-white via-[#fcfaff] to-[#f4efff] border-purple-200/90 text-slate-800 shadow-[0_25px_65px_-15px_rgba(76,29,149,0.25),0_0_40px_-12px_rgba(124,58,237,0.2),inset_0_1px_0_rgba(255,255,255,0.92)]"
  }`;

  return (
    <div className="space-y-5 sm:space-y-6 overflow-x-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h3
            className={`text-lg sm:text-xl font-bold ${darkMode ? "text-slate-100" : "text-slate-800"}`}
          >
            Gestão de Audiências
          </h3>
          <p
            className={`text-xs sm:text-sm mt-0.5 ${darkMode ? "text-purple-300/60" : "text-purple-600/70"}`}
          >
            Acompanhamento de audiências presenciais e virtuais com registro de
            atas e anotações.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsWeeklyModalOpen(true)}
            className={`justify-center flex items-center gap-2 px-4 py-2.5 rounded-xl border font-semibold transition-all text-sm cursor-pointer ${
              darkMode
                ? "bg-[#191426] border-purple-400/25 text-purple-200 hover:bg-purple-500/15 hover:border-purple-400/45"
                : "bg-white border-purple-200 text-purple-800 hover:bg-purple-50 shadow-sm"
            }`}
          >
            <CalendarIcon size={17} className="text-purple-400" />
            <span>Visão Semanal</span>
          </button>

          <button
            type="button"
            onClick={() => {
              resetForm();
              setIsModalOpen(true);
            }}
            className="justify-center flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold shadow-lg shadow-purple-500/25 hover:opacity-90 transition-all text-sm cursor-pointer"
          >
            <Plus size={18} />
            <span>Nova Audiência</span>
          </button>
        </div>
      </div>

      {/* BARRA DE FILTROS */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold shrink-0 ${
            darkMode
              ? "bg-[#161221]/80 border-[#2a2238] text-purple-300"
              : "bg-white border-purple-100 text-purple-700 shadow-sm"
          }`}
        >
          <Filter size={14} />
          <span>Filtrar por:</span>
        </div>

        <button
          type="button"
          onClick={() => setTypeFilter("ALL")}
          className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all border shrink-0 cursor-pointer ${
            typeFilter === "ALL"
              ? "bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-500/20"
              : darkMode
                ? "bg-[#161221]/50 border-[#2a2238] text-slate-400 hover:bg-[#1f192b]"
                : "bg-white border-purple-100 text-slate-600 hover:bg-purple-50"
          }`}
        >
          Todas ({hearings.length})
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter("PRESENTIAL")}
          className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 shrink-0 cursor-pointer ${
            typeFilter === "PRESENTIAL"
              ? "bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-500/20"
              : darkMode
                ? "bg-[#161221]/50 border-[#2a2238] text-slate-400 hover:bg-[#1f192b]"
                : "bg-white border-purple-100 text-slate-600 hover:bg-purple-50"
          }`}
        >
          <MapPin size={12} />
          Presenciais
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter("VIRTUAL")}
          className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 shrink-0 cursor-pointer ${
            typeFilter === "VIRTUAL"
              ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
              : darkMode
                ? "bg-[#161221]/50 border-[#2a2238] text-slate-400 hover:bg-[#1f192b]"
                : "bg-white border-purple-100 text-slate-600 hover:bg-purple-50"
          }`}
        >
          <Video size={12} />
          Virtual / Online
        </button>
      </div>

      {loading ? (
        <p className="text-center py-20 text-slate-400">
          Carregando audiências...
        </p>
      ) : filteredHearings.length === 0 ? (
        <div
          className={`text-center py-16 sm:py-20 px-4 rounded-2xl border border-dashed ${
            darkMode
              ? "border-purple-900/40 text-slate-500"
              : "border-purple-200 text-slate-400"
          }`}
        >
          <Gavel
            size={44}
            className="mx-auto mb-3 opacity-40 text-purple-400"
          />
          <p className="text-sm">
            Nenhuma audiência encontrada com esse filtro.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filteredHearings.map((hearing) => {
            const isVirtual = hearing.type === "VIRTUAL";
            return (
              <div
                key={hearing.id}
                onClick={() => setSelectedHearing(hearing)}
                className={`group/card p-4 sm:p-6 rounded-2xl border transition-all duration-300 cursor-pointer flex flex-col justify-between relative min-w-0 ${
                  darkMode
                    ? "bg-[#161221]/80 border-[#2a2238] hover:border-purple-500/50 shadow-lg shadow-purple-950/20 hover:shadow-purple-900/40"
                    : "bg-white border-purple-100 hover:border-purple-300 shadow-md shadow-purple-100/50 hover:shadow-lg"
                }`}
              >
                <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover/card:opacity-100 transition-opacity duration-200">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditModal(hearing);
                    }}
                    title="Editar audiência"
                    aria-label="Editar audiência"
                    className={`w-7 h-7 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                      darkMode
                        ? "bg-[#1c162b]/95 border-purple-500/25 text-purple-300 hover:bg-purple-500/20 hover:border-purple-400/50 hover:text-purple-200"
                        : "bg-white/95 border-purple-200/80 text-purple-700 hover:bg-purple-50 hover:border-purple-300 shadow-sm"
                    }`}
                  >
                    <Edit2 size={13} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHearingDeleteTarget(hearing);
                    }}
                    title="Excluir audiência"
                    aria-label="Excluir audiência"
                    className={`w-7 h-7 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                      darkMode
                        ? "bg-[#1c162b]/95 border-rose-500/25 text-rose-400 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-300"
                        : "bg-white/95 border-rose-200/80 text-rose-500 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 shadow-sm"
                    }`}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="min-w-0 pr-14 sm:pr-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:pr-14">
                    <span
                      className={`text-[11px] px-2.5 sm:px-3 py-1 rounded-full font-semibold flex items-center gap-1.5 border shadow-sm max-w-full ${
                        isVirtual
                          ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                          : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      }`}
                    >
                      {isVirtual ? (
                        <Video size={13} className="shrink-0" />
                      ) : (
                        <MapPin size={13} className="shrink-0" />
                      )}
                      <span className="truncate">
                        {isVirtual
                          ? "Audiência Virtual"
                          : "Audiência Presencial"}
                      </span>
                    </span>
                  </div>

                  <h4
                    className={`font-bold text-base sm:text-lg mb-2 break-words group-hover/card:text-purple-400 transition-colors ${
                      darkMode ? "text-slate-100" : "text-slate-800"
                    }`}
                  >
                    {hearing.title}
                  </h4>

                  {(hearing.caseNumber || hearing.processNumber) && (
                    <p className="text-xs opacity-75 mb-1.5 font-mono truncate">
                      Processo:{" "}
                      <strong>
                        {hearing.caseNumber || hearing.processNumber}
                      </strong>
                    </p>
                  )}

                  {hearing.location && (
                    <p className="text-xs opacity-75 mb-2.5 truncate">
                      Local / Vara: <strong>{hearing.location}</strong>
                    </p>
                  )}

                  {hearing.client && (
                    <div className="mb-3 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGoToClient(hearing);
                        }}
                        title="Ir para o cadastro do cliente"
                        className={`group/client w-full flex items-center justify-between gap-2 text-xs font-medium px-3 py-2 rounded-xl border transition-all cursor-pointer min-w-0 ${
                          darkMode
                            ? "text-purple-300/90 bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/20 hover:border-purple-400/40 hover:text-purple-200"
                            : "text-purple-800 bg-purple-50/80 border-purple-200/80 hover:bg-purple-100 hover:border-purple-300 hover:text-purple-950"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <User
                            size={14}
                            className="text-purple-400 shrink-0 group-hover/client:scale-110 transition-transform"
                          />
                          <span className="truncate">
                            Cliente:{" "}
                            <strong className="group-hover/client:underline">
                              {hearing.client.name}
                            </strong>
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-purple-400 opacity-80 sm:opacity-0 sm:group-hover/client:opacity-100 transition-opacity shrink-0">
                          <span>Ver</span>
                          <ArrowUpRight size={12} />
                        </span>
                      </button>
                    </div>
                  )}

                  {hearing.notes ? (
                    <p className="text-xs opacity-80 bg-purple-500/5 p-3 rounded-xl border border-purple-500/10 line-clamp-3 break-words">
                      <strong className="text-purple-400">Anotações:</strong>{" "}
                      {hearing.notes}
                    </p>
                  ) : (
                    <p className="text-xs opacity-40 italic flex items-center gap-1 mt-2">
                      <FileText size={12} className="shrink-0" />
                      <span>
                        Clique para registrar ata ou anotações da audiência...
                      </span>
                    </p>
                  )}
                </div>

                <div className="mt-5 sm:mt-6 pt-4 border-t border-purple-500/10 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] sm:text-xs text-purple-400/90 font-mono font-medium flex items-center gap-1 bg-purple-500/5 px-2.5 py-1 rounded-lg border border-purple-500/10 truncate">
                    <Clock size={12} className="shrink-0" />
                    <span className="truncate">
                      {formatHearingDateTime(hearing.date, "short")}
                    </span>
                  </span>
                  <span className="text-purple-400 font-semibold group-hover/card:translate-x-1 transition-transform inline-flex items-center gap-1 shrink-0">
                    Ver / Anotar &rarr;
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL SIMPLES DE VISÃO SEMANAL (APENAS SEMANA ATUAL POR DIAS) */}
      {isWeeklyModalOpen && (
        <div
          ref={weeklyBackdropRef}
          onClick={() => closeWeeklyModal()}
          style={{ perspective: "1000px" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md"
        >
          <div
            ref={weeklyModalRef}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-3xl p-4 sm:p-6 rounded-3xl border relative overflow-hidden max-h-[90vh] overflow-y-auto transition-colors ${
              darkMode
                ? "bg-gradient-to-b from-[#231b36] via-[#181226] to-[#120e1c] border-purple-400/25 text-slate-100 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85),0_0_45px_-12px_rgba(139,92,246,0.28),inset_0_1px_0_rgba(255,255,255,0.12)]"
                : "bg-gradient-to-b from-white via-[#fcfaff] to-[#f4efff] border-purple-200/90 text-slate-800 shadow-[0_25px_65px_-15px_rgba(76,29,149,0.25),0_0_40px_-12px_rgba(124,58,237,0.2),inset_0_1px_0_rgba(255,255,255,0.92)]"
            }`}
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-36 rounded-full bg-gradient-to-r from-purple-500/25 via-indigo-500/25 to-fuchsia-500/20 blur-2xl" />

            <div className="relative z-10 flex items-start justify-between gap-3 pb-4 mb-5 border-b border-purple-500/15">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0 ${
                    darkMode
                      ? "bg-gradient-to-br from-purple-500/25 to-indigo-600/20 border-purple-400/30 text-purple-300 shadow-[0_10px_20px_-6px_rgba(139,92,246,0.45)]"
                      : "bg-gradient-to-br from-purple-500/15 to-indigo-500/10 border-purple-300/80 text-purple-700"
                  }`}
                >
                  <Gavel size={20} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-purple-400">
                      Semana Atual • {currentWeekSchedule.monthYearLabel}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        darkMode
                          ? "bg-purple-500/20 text-purple-200 border border-purple-400/30"
                          : "bg-purple-100 text-purple-800"
                      }`}
                    >
                      {totalWeekHearings}{" "}
                      {totalWeekHearings === 1 ? "audiência" : "audiências"}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight font-mono mt-0.5 bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                    {currentWeekSchedule.rangeLabel}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => closeWeeklyModal()}
                disabled={isClosingWeekly}
                className={closeBtnClass}
                aria-label="Fechar visão semanal de audiências"
              >
                <X size={16} />
              </button>
            </div>

            <div className="relative z-10 space-y-5">
              {currentWeekSchedule.days.map((daySec, idx) => (
                <React.Fragment key={daySec.dayKey}>
                  {idx > 0 && (
                    <hr
                      className={`border-0 h-px ${
                        darkMode ? "bg-purple-400/20" : "bg-purple-200/80"
                      }`}
                    />
                  )}

                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h1
                        className={`text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-2 ${
                          darkMode ? "text-purple-200" : "text-purple-900"
                        }`}
                      >
                        <span>{daySec.headingTitle}</span>
                        <span className="text-xs font-mono font-semibold opacity-70">
                          ({daySec.dateShort})
                        </span>
                        {daySec.isToday && (
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-400/30">
                            Hoje
                          </span>
                        )}
                      </h1>
                      <span className="text-[11px] font-semibold opacity-60">
                        {daySec.hearings.length}{" "}
                        {daySec.hearings.length === 1
                          ? "audiência"
                          : "audiências"}
                      </span>
                    </div>

                    {daySec.hearings.length === 0 ? (
                      <p className="text-xs opacity-55 italic py-1">
                        Nenhuma audiência marcada para este dia.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {daySec.hearings.map((h) => {
                          const isVirtual = h.type === "VIRTUAL";
                          return (
                            <div
                              key={h.id}
                              onClick={() => {
                                closeWeeklyModal(() => setSelectedHearing(h));
                              }}
                              className={`p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                                darkMode
                                  ? "bg-[#1a142b]/90 border-purple-400/15 hover:border-purple-400/50 hover:bg-[#211836]"
                                  : "bg-white border-purple-100 hover:border-purple-300 hover:shadow-md shadow-xs"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <h4
                                    className={`font-bold text-sm sm:text-base break-words ${
                                      darkMode
                                        ? "text-slate-100"
                                        : "text-slate-800"
                                    }`}
                                  >
                                    {h.title}
                                  </h4>

                                  {(h.caseNumber || h.processNumber) && (
                                    <p className="text-xs opacity-75 font-mono truncate">
                                      Processo:{" "}
                                      <strong>
                                        {h.caseNumber || h.processNumber}
                                      </strong>
                                    </p>
                                  )}

                                  {h.client?.name && (
                                    <p className="text-xs opacity-80 flex items-center gap-1.5">
                                      <User
                                        size={13}
                                        className="text-purple-400 shrink-0"
                                      />
                                      <span className="truncate">
                                        Cliente:{" "}
                                        <strong>{h.client.name}</strong>
                                      </span>
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                  <span
                                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 border ${
                                      isVirtual
                                        ? darkMode
                                          ? "bg-blue-500/15 text-blue-300 border-blue-500/25"
                                          : "bg-blue-50 text-blue-700 border-blue-200"
                                        : darkMode
                                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/25"
                                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    }`}
                                  >
                                    {isVirtual ? (
                                      <Video size={11} />
                                    ) : (
                                      <MapPin size={11} />
                                    )}
                                    {isVirtual ? "Virtual" : "Presencial"}
                                  </span>

                                  <span
                                    className={`text-lg sm:text-xl font-mono font-extrabold tracking-tight flex items-center gap-1.5 ${
                                      darkMode
                                        ? "text-purple-200"
                                        : "text-purple-900"
                                    }`}
                                  >
                                    <Clock
                                      size={17}
                                      className="text-purple-400 shrink-0"
                                    />
                                    <span>{formatTimeOnly(h.date)}</span>
                                  </span>
                                </div>
                              </div>

                              {h.notes && (
                                <p className="text-xs opacity-75 mt-2.5 p-2.5 rounded-xl bg-purple-500/5 border border-purple-500/10 break-words">
                                  <strong className="text-purple-400">
                                    Anotações:
                                  </strong>{" "}
                                  {h.notes}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3D DE CONFIRMAÇÃO PARA EXCLUIR AUDIÊNCIA */}
      {hearingDeleteTarget && (
        <div
          ref={deleteBackdropRef}
          onClick={() => closeDeleteModal()}
          style={{ perspective: "1000px" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
        >
          <div
            ref={deleteModalRef}
            onClick={(e) => e.stopPropagation()}
            className={`${modalCardBaseClass} max-w-md`}
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-36 rounded-full bg-gradient-to-r from-rose-500/20 via-red-500/20 to-purple-500/15 blur-2xl" />

            <button
              type="button"
              onClick={() => closeDeleteModal()}
              disabled={isClosingDelete}
              className={`relative z-10 top-0.5 right-0.5 ml-auto ${closeBtnClass}`}
            >
              <X size={16} />
            </button>

            <div className="relative z-10 flex flex-col items-center text-center mt-1">
              <div
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center mb-4 border ${
                  darkMode
                    ? "bg-gradient-to-br from-rose-500/25 to-red-600/15 border-rose-400/30 text-rose-300 shadow-[0_12px_24px_-6px_rgba(244,63,94,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]"
                    : "bg-gradient-to-br from-rose-500/15 to-red-500/10 border-rose-300/70 text-rose-600 shadow-[0_12px_24px_-6px_rgba(244,63,94,0.3),inset_0_1px_0_rgba(255,255,255,0.85)]"
                }`}
              >
                <AlertTriangle size={24} />
              </div>

              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-rose-400 mb-1">
                Ação Irreversível
              </span>

              <h3 className="text-lg sm:text-xl font-extrabold tracking-tight">
                Excluir Audiência?
              </h3>

              <p className="text-xs sm:text-sm opacity-75 mt-2 max-w-sm leading-relaxed">
                Esta ação removerá permanentemente a audiência selecionada do
                sistema.
              </p>

              <div
                className={`w-full mt-4 p-3.5 rounded-2xl border text-left ${
                  darkMode
                    ? "bg-[#110d1b]/90 border-purple-400/15 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)]"
                    : "bg-white/90 border-purple-100 shadow-[inset_0_2px_6px_rgba(88,28,135,0.06)]"
                }`}
              >
                <p className="text-sm font-bold truncate">
                  {hearingDeleteTarget.title}
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 mt-2 text-[11px] opacity-80">
                  <span className="truncate">
                    Cliente:{" "}
                    {hearingDeleteTarget.client?.name || "Não informado"}
                  </span>
                  {hearingDeleteTarget.date && (
                    <span className="font-mono text-rose-400 shrink-0">
                      {formatHearingDateTime(hearingDeleteTarget.date, "short")}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-3 mt-5 sm:mt-6">
              <button
                type="button"
                onClick={() => closeDeleteModal()}
                disabled={isClosingDelete}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all disabled:opacity-50 ${
                  darkMode
                    ? "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                    : "bg-purple-50/70 border-purple-200/80 text-slate-700 hover:bg-purple-100"
                }`}
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={confirmDeleteHearing}
                disabled={isClosingDelete}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-rose-600 via-red-600 to-pink-600 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-[0_10px_25px_-5px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.25)]"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3D DE CRIAR / EDITAR AUDIÊNCIA */}
      {isModalOpen && (
        <div
          ref={createBackdropRef}
          onClick={() => closeCreateModal()}
          style={{ perspective: "1000px" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
        >
          <div
            ref={createModalRef}
            onClick={(e) => e.stopPropagation()}
            className={modalCardBaseClass}
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-36 rounded-full bg-gradient-to-r from-purple-500/25 via-indigo-500/25 to-fuchsia-500/20 blur-2xl" />

            <div className="relative z-10 flex items-start justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div
                  className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center border shrink-0 ${
                    darkMode
                      ? "bg-gradient-to-br from-purple-500/25 to-indigo-600/20 border-purple-400/30 text-purple-300 shadow-[0_10px_20px_-6px_rgba(139,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]"
                      : "bg-gradient-to-br from-purple-500/15 to-indigo-500/10 border-purple-300/80 text-purple-700 shadow-[0_10px_20px_-6px_rgba(124,58,237,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]"
                  }`}
                >
                  {editingHearingId ? (
                    <Edit2 size={19} />
                  ) : (
                    <CalendarPlus size={20} />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-purple-400 truncate">
                    {editingHearingId
                      ? "Atualização de Audiência"
                      : "Nova Audiência"}
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight truncate bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                    {editingHearingId
                      ? "Editar Audiência"
                      : "Agendar Nova Audiência"}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => closeCreateModal()}
                disabled={isClosingCreate}
                className={closeBtnClass}
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSaveHearing}
              className="relative z-10 space-y-3.5 sm:space-y-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                  Título / Tipo de Audiência *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Audiência de Conciliação / Instrução e Julgamento"
                  className={fieldClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                    Modalidade
                  </label>
                  <StyledSelect
                    value={type}
                    onChange={setType}
                    options={HEARING_TYPE_OPTIONS}
                    darkMode={darkMode}
                    headerTitle="Modalidade"
                    headerIcon={<Gavel size={13} />}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                    Data e Hora *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={fieldClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                  Número do Processo (Opcional)
                </label>
                <input
                  type="text"
                  value={caseNumber}
                  onChange={(e) => setCaseNumber(e.target.value)}
                  placeholder="Ex: 0000000-00.0000.0.00.0000"
                  className={`${fieldClass} font-mono`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                    Cliente Vinculado
                  </label>
                  <ClientSelect
                    value={clientId}
                    onChange={setClientId}
                    clients={clients}
                    darkMode={darkMode}
                    placeholder="Selecionar cliente"
                    emptyOptionLabel="Nenhum cliente vinculado"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                    Vara / Fórum / Sala Virtual
                  </label>
                  <input
                    type="text"
                    value={locationOrCourt}
                    onChange={(e) => setLocationOrCourt(e.target.value)}
                    placeholder="Ex: 2ª Vara Cível ou Link Zoom"
                    className={fieldClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                  Observações / Testemunhas / Pauta
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detalhes importantes para a audiência..."
                  className={`${fieldClass} resize-none`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-purple-500/15">
                <button
                  type="button"
                  onClick={() => closeCreateModal()}
                  disabled={isClosingCreate}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all disabled:opacity-50 ${
                    darkMode
                      ? "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                      : "bg-purple-50/70 border-purple-200/80 text-slate-700 hover:bg-purple-100"
                  }`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isClosingCreate}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-[0_10px_25px_-5px_rgba(124,58,237,0.55),inset_0_1px_0_rgba(255,255,255,0.3)]"
                >
                  {editingHearingId ? "Salvar Alterações" : "Agendar Audiência"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3D DE DETALHES / ANOTAÇÕES DA AUDIÊNCIA */}
      {selectedHearing && (
        <div
          ref={detailsBackdropRef}
          onClick={() => closeDetailsModal()}
          style={{ perspective: "1000px" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
        >
          <div
            ref={detailsModalRef}
            onClick={(e) => e.stopPropagation()}
            className={modalCardBaseClass}
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-36 rounded-full bg-gradient-to-r from-purple-500/25 via-indigo-500/25 to-fuchsia-500/20 blur-2xl" />

            <div className="relative z-10 flex items-start justify-between gap-2.5 sm:gap-3 mb-4">
              <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                <div
                  className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center border shrink-0 mt-0.5 ${
                    darkMode
                      ? "bg-gradient-to-br from-purple-500/25 to-indigo-600/20 border-purple-400/30 text-purple-300 shadow-[0_10px_20px_-6px_rgba(139,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]"
                      : "bg-gradient-to-br from-purple-500/15 to-indigo-500/10 border-purple-300/80 text-purple-700 shadow-[0_10px_20px_-6px_rgba(124,58,237,0.28),inset_0_1px_0_rgba(255,255,255,0.85)]"
                  }`}
                >
                  <Gavel size={20} />
                </div>

                <div className="min-w-0">
                  <span
                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider border mb-1.5 inline-block ${
                      selectedHearing.type === "VIRTUAL"
                        ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    }`}
                  >
                    {selectedHearing.type === "VIRTUAL"
                      ? "Virtual / Online"
                      : "Presencial"}
                  </span>

                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight break-words bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                    {selectedHearing.title}
                  </h3>

                  <p className="text-xs text-purple-400 mt-1 flex items-center gap-1.5 font-mono">
                    <Clock size={13} className="shrink-0" />
                    <span className="truncate">
                      {formatHearingDateTime(selectedHearing.date, "full")}
                    </span>
                  </p>

                  {(selectedHearing.caseNumber ||
                    selectedHearing.processNumber) && (
                    <p className="text-xs opacity-75 mt-1 font-mono truncate">
                      Processo:{" "}
                      <strong>
                        {selectedHearing.caseNumber ||
                          selectedHearing.processNumber}
                      </strong>
                    </p>
                  )}

                  {selectedHearing.location && (
                    <p className="text-xs opacity-75 mt-1 truncate">
                      Local / Vara: <strong>{selectedHearing.location}</strong>
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => closeDetailsModal()}
                disabled={isClosingDetails}
                className={closeBtnClass}
              >
                <X size={16} />
              </button>
            </div>

            {selectedHearing.client && (
              <div className="relative z-10 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedHearing;
                    closeDetailsModal(() => handleGoToClient(target));
                  }}
                  title="Ir para o cadastro do cliente"
                  className={`group/client w-full flex items-center justify-between gap-2 text-xs px-3.5 py-2.5 rounded-2xl border transition-all cursor-pointer min-w-0 ${
                    darkMode
                      ? "bg-[#110d1b]/90 border-purple-400/20 text-slate-200 hover:border-purple-400/50 hover:bg-purple-500/15 shadow-[inset_0_2px_8px_rgba(0,0,0,0.4)]"
                      : "bg-white/90 border-purple-200/80 text-slate-700 hover:border-purple-400 hover:bg-purple-50 shadow-[inset_0_2px_6px_rgba(88,28,135,0.05)]"
                  }`}
                >
                  <span className="flex flex-col gap-1.5 min-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <User size={15} className="text-purple-400 shrink-0" />
                      <span className="truncate">
                        Cliente:{" "}
                        <strong className="group-hover/client:underline">
                          {selectedHearing.client.name}
                        </strong>
                      </span>
                    </span>

                    {selectedHearing.client.phone && (
                      <span className="flex items-center gap-2 min-w-0 text-[11px] opacity-80">
                        <Phone size={13} className="text-purple-400 shrink-0" />
                        <span className="font-mono truncate">
                          {formatPhoneBr(selectedHearing.client.phone)}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-400 shrink-0">
                    <span>Ver cliente</span>
                    <ArrowUpRight size={13} />
                  </span>
                </button>
              </div>
            )}

            <form
              onSubmit={handleUpdateNotes}
              className="relative z-10 space-y-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                  Anotações / Ata da Audiência
                </label>
                <textarea
                  rows={5}
                  value={selectedHearing.notes || ""}
                  onChange={(e) =>
                    setSelectedHearing({
                      ...selectedHearing,
                      notes: e.target.value,
                    })
                  }
                  placeholder="Registre aqui o que ficou decidido na audiência, acordos, prazos ou testemunhas..."
                  className={`${fieldClass} resize-none`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-purple-500/15">
                <button
                  type="button"
                  onClick={() => closeDetailsModal()}
                  disabled={isClosingDetails}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all disabled:opacity-50 ${
                    darkMode
                      ? "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                      : "bg-purple-50/70 border-purple-200/80 text-slate-700 hover:bg-purple-100"
                  }`}
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={isClosingDetails}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-[0_10px_25px_-5px_rgba(124,58,237,0.55),inset_0_1px_0_rgba(255,255,255,0.3)]"
                >
                  Salvar Anotações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
