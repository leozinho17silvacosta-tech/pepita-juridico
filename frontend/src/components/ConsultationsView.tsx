import React, { useState, useEffect, useRef, useMemo } from "react";
import gsap from "gsap";
import { api } from "../services/api";
import toast from "react-hot-toast";
import {
  Calendar as CalendarIcon,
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
  Columns3,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { ClientSelect } from "./ClientSelect";
import { StyledSelect, type StyledSelectOption } from "./StyledSelect";

const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";

interface ConsultationsViewProps {
  darkMode: boolean;
  onNavigateToClients?: (clientId?: string, clientName?: string) => void;
}

interface WeekColumnItem {
  weekNumber: number;
  rangeLabel: string;
  startKey: string;
  endKey: string;
  isCurrentWeek: boolean;
  isPastWeek: boolean;
  items: any[];
}

const CONSULTATION_TYPE_OPTIONS: StyledSelectOption[] = [
  {
    value: "PRESENTIAL",
    label: "Presencial",
    subtitle: "Atendimento físico no escritório",
    icon: <MapPin size={14} className="text-emerald-400" />,
    badgeClass: "bg-emerald-500/15 text-emerald-400",
  },
  {
    value: "ONLINE",
    label: "Online / Remoto",
    subtitle: "Videochamada (Meet / Zoom / WhatsApp)",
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

function formatAppointmentDateTime(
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

function formatShortWeekdayAndTime(dateValue: string | Date): string {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  const weekday = d
    .toLocaleDateString("pt-BR", {
      timeZone: SAO_PAULO_TIMEZONE,
      weekday: "short",
    })
    .replace(".", "");
  const dayMonth = d.toLocaleDateString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  });
  const time = d.toLocaleTimeString("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${weekday}, ${dayMonth} • ${time}`;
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

function buildWeekDaysSections(startKey: string, items: any[]) {
  const [sy, sm, sd] = startKey.split("-").map(Number);
  const sections: Array<{
    dayKey: string;
    headingTitle: string;
    dateShort: string;
    appointments: any[];
  }> = [];

  for (let i = 0; i < 7; i++) {
    const utcDay = new Date(Date.UTC(sy, sm - 1, sd + i, 12, 0, 0));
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

    const dayApps = items.filter(
      (app) => app?.date && getSaoPauloDateParts(app.date).dayKey === dayKey,
    );

    sections.push({
      dayKey,
      headingTitle,
      dateShort,
      appointments: dayApps,
    });
  }

  return sections;
}

function getMonthWeeksData(monthOffset: number) {
  const nowParts = getSaoPauloDateParts(new Date());
  const baseYear = Number(nowParts.year);
  const baseMonthIndex = Number(nowParts.month) - 1;
  const todayKey = nowParts.dayKey;

  const targetDate = new Date(
    Date.UTC(baseYear, baseMonthIndex + monthOffset, 15, 12, 0, 0),
  );
  const yearNum = targetDate.getUTCFullYear();
  const monthIndex = targetDate.getUTCMonth();

  const rawMonthTitle = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TIMEZONE,
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(yearNum, monthIndex, 15, 12, 0, 0)));

  const monthTitle =
    rawMonthTitle.charAt(0).toUpperCase() + rawMonthTitle.slice(1);

  const firstDayOfMonth = new Date(Date.UTC(yearNum, monthIndex, 1, 12, 0, 0));
  const lastDayOfMonth = new Date(
    Date.UTC(yearNum, monthIndex + 1, 0, 12, 0, 0),
  );
  const monthEndKey = lastDayOfMonth.toISOString().slice(0, 10);

  const firstDayWeekday = firstDayOfMonth.getUTCDay();
  const diffToMonday = firstDayWeekday === 0 ? -6 : 1 - firstDayWeekday;
  const cursorMonday = new Date(firstDayOfMonth);
  cursorMonday.setUTCDate(cursorMonday.getUTCDate() + diffToMonday);

  const weeks: Array<{
    weekNumber: number;
    rangeLabel: string;
    startKey: string;
    endKey: string;
    isCurrentWeek: boolean;
    isPastWeek: boolean;
  }> = [];

  let weekCounter = 1;
  while (cursorMonday.toISOString().slice(0, 10) <= monthEndKey) {
    const start = new Date(cursorMonday);
    const end = new Date(cursorMonday);
    end.setUTCDate(start.getUTCDate() + 6);

    const startKey = start.toISOString().slice(0, 10);
    const endKey = end.toISOString().slice(0, 10);

    const startFormatted = start.toLocaleDateString("pt-BR", {
      timeZone: SAO_PAULO_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
    });
    const endFormatted = end.toLocaleDateString("pt-BR", {
      timeZone: SAO_PAULO_TIMEZONE,
      day: "2-digit",
      month: "2-digit",
    });

    weeks.push({
      weekNumber: weekCounter,
      rangeLabel: `${startFormatted} – ${endFormatted}`,
      startKey,
      endKey,
      isCurrentWeek: todayKey >= startKey && todayKey <= endKey,
      isPastWeek: todayKey > endKey,
    });

    weekCounter += 1;
    cursorMonday.setUTCDate(cursorMonday.getUTCDate() + 7);
  }

  return {
    monthTitle,
    weeks,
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

export const ConsultationsView: React.FC<ConsultationsViewProps> = ({
  darkMode,
  onNavigateToClients,
}) => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClosingCreate, setIsClosingCreate] = useState(false);
  const [editingAppointmentId, setEditingAppointmentId] = useState<
    string | null
  >(null);

  const [monthOffset, setMonthOffset] = useState(0);

  const [selectedWeekDetail, setSelectedWeekDetail] =
    useState<WeekColumnItem | null>(null);
  const [isClosingWeekDetail, setIsClosingWeekDetail] = useState(false);

  const [selectedAppointment, setSelectedAppointment] = useState<any>(null);
  const [isClosingDetails, setIsClosingDetails] = useState(false);

  const [appointmentDeleteTarget, setAppointmentDeleteTarget] =
    useState<any>(null);
  const [isClosingDelete, setIsClosingDelete] = useState(false);

  const createBackdropRef = useRef<HTMLDivElement | null>(null);
  const createModalRef = useRef<HTMLDivElement | null>(null);
  const weekDetailBackdropRef = useRef<HTMLDivElement | null>(null);
  const weekDetailModalRef = useRef<HTMLDivElement | null>(null);
  const detailsBackdropRef = useRef<HTMLDivElement | null>(null);
  const detailsModalRef = useRef<HTMLDivElement | null>(null);
  const deleteBackdropRef = useRef<HTMLDivElement | null>(null);
  const deleteModalRef = useRef<HTMLDivElement | null>(null);

  const [typeFilter, setTypeFilter] = useState("ALL");

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState("PRESENTIAL");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState("MODERATE");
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
    if (!selectedWeekDetail) return;
    setIsClosingWeekDetail(false);
    const ctx = animateModalOpen(
      weekDetailBackdropRef.current,
      weekDetailModalRef.current,
    );
    return () => ctx.revert();
  }, [selectedWeekDetail]);

  useEffect(() => {
    if (!selectedAppointment) return;
    setIsClosingDetails(false);
    const ctx = animateModalOpen(
      detailsBackdropRef.current,
      detailsModalRef.current,
    );
    return () => ctx.revert();
  }, [selectedAppointment]);

  useEffect(() => {
    if (!appointmentDeleteTarget) return;
    setIsClosingDelete(false);
    const ctx = animateModalOpen(
      deleteBackdropRef.current,
      deleteModalRef.current,
    );
    return () => ctx.revert();
  }, [appointmentDeleteTarget]);

  const closeCreateModal = (onComplete?: () => void) => {
    if (!isModalOpen || isClosingCreate) return;
    setIsClosingCreate(true);
    animateModalClose(createBackdropRef.current, createModalRef.current, () => {
      setIsModalOpen(false);
      setIsClosingCreate(false);
      onComplete?.();
    });
  };

  const closeWeekDetailModal = (onComplete?: () => void) => {
    if (!selectedWeekDetail || isClosingWeekDetail) return;
    setIsClosingWeekDetail(true);
    animateModalClose(
      weekDetailBackdropRef.current,
      weekDetailModalRef.current,
      () => {
        setSelectedWeekDetail(null);
        setIsClosingWeekDetail(false);
        onComplete?.();
      },
    );
  };

  const closeDetailsModal = (onComplete?: () => void) => {
    if (!selectedAppointment || isClosingDetails) return;
    setIsClosingDetails(true);
    animateModalClose(
      detailsBackdropRef.current,
      detailsModalRef.current,
      () => {
        setSelectedAppointment(null);
        setIsClosingDetails(false);
        onComplete?.();
      },
    );
  };

  const closeDeleteModal = (onComplete?: () => void) => {
    if (!appointmentDeleteTarget || isClosingDelete) return;
    setIsClosingDelete(true);
    animateModalClose(deleteBackdropRef.current, deleteModalRef.current, () => {
      setAppointmentDeleteTarget(null);
      setIsClosingDelete(false);
      onComplete?.();
    });
  };

  const loadData = async () => {
    try {
      const [appRes, clientsRes] = await Promise.all([
        api.get("/appointments"),
        api.get("/clients"),
      ]);
      setAppointments(appRes.data);
      setClients(clientsRes.data);
    } catch (error) {
      console.error("Erro ao carregar consultas:", error);
      toast.error("Erro ao carregar consultas.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoToClient = (appointment: any) => {
    const targetClientId = appointment.clientId || appointment.client?.id;
    const targetClientName = appointment.client?.name;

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
    setEditingAppointmentId(null);
    setTitle("");
    setDate("");
    setType("PRESENTIAL");
    setNotes("");
    setPriority("MODERATE");
    setClientId("");
  };

  const handleOpenCreateForWeek = (startKey: string) => {
    resetForm();
    setDate(`${startKey}T09:00`);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (app: any) => {
    setEditingAppointmentId(app.id);
    setTitle(app.title || "");
    setDate(app.date ? toDatetimeLocalInSaoPaulo(app.date) : "");
    setType(app.type || "PRESENTIAL");
    setNotes(app.notes || "");
    setPriority(app.priority || "MODERATE");
    setClientId(app.clientId || app.client?.id || "");
    setIsModalOpen(true);
  };

  const handleSaveAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    const isoDate = date ? datetimeLocalToSaoPauloIso(date) : date;
    const payload = {
      title,
      date: isoDate,
      type,
      notes,
      priority,
      clientId: clientId || null,
    };

    const matchedClient = clientId
      ? clients.find((c) => String(c.id) === String(clientId)) || null
      : null;

    try {
      const isEditing = Boolean(editingAppointmentId);
      let savedRecord: any;

      if (editingAppointmentId) {
        const res = await api.patch(
          `/appointments/${editingAppointmentId}`,
          payload,
        );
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

        savedRecord = {
          ...serverData,
          id: editingAppointmentId,
          title: serverData.title ?? title,
          date: serverData.date ?? isoDate,
          type: serverData.type ?? type,
          notes: serverData.notes ?? notes,
          priority: serverData.priority ?? priority,
          clientId: resolvedClientId,
          client: resolvedClient,
        };

        setAppointments((prev) =>
          prev.map((item) =>
            String(item.id) === String(editingAppointmentId)
              ? { ...item, ...savedRecord }
              : item,
          ),
        );

        setSelectedAppointment((prev: any) =>
          prev && String(prev.id) === String(editingAppointmentId)
            ? { ...prev, ...savedRecord }
            : prev,
        );
      } else {
        const res = await api.post("/appointments", payload);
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

        savedRecord = {
          ...serverData,
          id: serverData.id || `temp-${Date.now()}`,
          title: serverData.title ?? title,
          date: serverData.date ?? isoDate,
          type: serverData.type ?? type,
          notes: serverData.notes ?? notes,
          priority: serverData.priority ?? priority,
          clientId: resolvedClientId,
          client: resolvedClient,
        };

        setAppointments((prev) => [savedRecord, ...prev]);
      }

      resetForm();
      closeCreateModal(() => {
        toast.success(
          isEditing
            ? "Consulta atualizada com sucesso!"
            : "Consulta agendada com sucesso!",
        );
        loadData();
      });
    } catch (error) {
      console.error("Erro ao salvar consulta:", error);
      toast.error("Erro ao salvar consulta.");
    }
  };

  const executeDeleteAppointment = async (target: any) => {
    if (!target) return;
    try {
      await api.delete(`/appointments/${target.id}`);
      toast.success("Consulta excluída com sucesso!");
      loadData();
    } catch (error) {
      console.error("Erro ao excluir consulta:", error);
      toast.error("Erro ao excluir consulta.");
    }
  };

  const confirmDeleteAppointment = () => {
    const target = appointmentDeleteTarget;
    if (!target) return;
    closeDeleteModal(() => {
      executeDeleteAppointment(target);
    });
  };

  const handleUpdateNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAppointment) return;
    try {
      await api.patch(`/appointments/${selectedAppointment.id}`, {
        notes: selectedAppointment.notes,
      });

      closeDetailsModal(() => {
        toast.success("Anotações salvas com sucesso!");
        loadData();
      });
    } catch (error) {
      console.error("Erro ao atualizar notas:", error);
      toast.error("Erro ao salvar anotações.");
    }
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((app) => {
      if (typeFilter === "ALL") return true;
      return app.type === typeFilter;
    });
  }, [appointments, typeFilter]);

  const monthScheduleData = useMemo(() => {
    const { monthTitle, weeks } = getMonthWeeksData(monthOffset);
    const columns: WeekColumnItem[] = weeks.map((week) => {
      const items = filteredAppointments
        .filter((app) => {
          if (!app?.date) return false;
          const appDayKey = getSaoPauloDateParts(app.date).dayKey;
          return appDayKey >= week.startKey && appDayKey <= week.endKey;
        })
        .sort(
          (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
        );

      return {
        ...week,
        items,
      };
    });

    return { monthTitle, columns };
  }, [filteredAppointments, monthOffset]);

  const activeWeekDetailData = useMemo(() => {
    if (!selectedWeekDetail) return null;
    const updatedCol = monthScheduleData.columns.find(
      (c) => c.startKey === selectedWeekDetail.startKey,
    );
    return updatedCol || selectedWeekDetail;
  }, [monthScheduleData.columns, selectedWeekDetail]);

  const weekDaySections = useMemo(() => {
    if (!activeWeekDetailData) return [];
    return buildWeekDaysSections(
      activeWeekDetailData.startKey,
      activeWeekDetailData.items,
    );
  }, [activeWeekDetailData]);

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
            Gestão de Consultas & Atendimentos
          </h3>
          <p
            className={`text-xs sm:text-sm mt-0.5 ${darkMode ? "text-purple-300/60" : "text-purple-600/70"}`}
          >
            Agenda mensal em visão semanal para acompanhar e criar consultas
            presenciais ou online.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
          className="w-full sm:w-auto justify-center flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold shadow-lg shadow-purple-500/25 hover:opacity-90 transition-all text-sm shrink-0 cursor-pointer"
        >
          <Plus size={18} />
          <span>Nova Consulta</span>
        </button>
      </div>

      {/* BARRA DE FILTROS (TODAS, PRESENCIAL, ONLINE) */}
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
          Todas ({appointments.length})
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
          onClick={() => setTypeFilter("ONLINE")}
          className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all border flex items-center gap-1.5 shrink-0 cursor-pointer ${
            typeFilter === "ONLINE"
              ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
              : darkMode
                ? "bg-[#161221]/50 border-[#2a2238] text-slate-400 hover:bg-[#1f192b]"
                : "bg-white border-purple-100 text-slate-600 hover:bg-purple-50"
          }`}
        >
          <Video size={12} />
          Online / Remoto
        </button>
      </div>

      {/* AGENDA MENSAL EM VISÃO SEMANAL */}
      <div
        className={`rounded-3xl border p-4 sm:p-6 transition-colors ${
          darkMode
            ? "bg-gradient-to-b from-[#1a1429]/90 via-[#151021]/90 to-[#110d1b]/95 border-purple-400/20 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.75)]"
            : "bg-gradient-to-b from-white via-[#fcfaff] to-[#f6f1ff] border-purple-200/80 shadow-md shadow-purple-100/50"
        }`}
      >
        <div className="flex flex-col items-center text-center pb-4 mb-5 border-b border-purple-500/15">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-purple-400">
            <Columns3 size={12} />
            <span>Organização por Período</span>
          </span>
          <h4
            className={`text-base sm:text-lg font-extrabold mt-0.5 ${
              darkMode ? "text-slate-100" : "text-slate-800"
            }`}
          >
            Consultas por Semana
          </h4>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setMonthOffset((prev) => prev - 1)}
              title="Mês anterior"
              aria-label="Mês anterior"
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                darkMode
                  ? "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:border-purple-400/30"
                  : "bg-purple-50 border-purple-200/80 text-slate-700 hover:bg-purple-100"
              }`}
            >
              <ChevronLeft size={16} />
            </button>

            <span
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm sm:text-base font-extrabold tracking-tight border ${
                darkMode
                  ? "bg-purple-500/15 border-purple-400/30 text-purple-200"
                  : "bg-purple-50 border-purple-200 text-purple-900"
              }`}
            >
              <CalendarIcon size={15} className="text-purple-400" />
              <span>{monthScheduleData.monthTitle}</span>
            </span>

            <button
              type="button"
              onClick={() => setMonthOffset((prev) => prev + 1)}
              title="Próximo mês"
              aria-label="Próximo mês"
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                darkMode
                  ? "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:border-purple-400/30"
                  : "bg-purple-50 border-purple-200/80 text-slate-700 hover:bg-purple-100"
              }`}
            >
              <ChevronRight size={16} />
            </button>

            {monthOffset !== 0 && (
              <button
                type="button"
                onClick={() => setMonthOffset(0)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  darkMode
                    ? "bg-purple-500/15 border-purple-400/30 text-purple-200 hover:bg-purple-500/25"
                    : "bg-purple-100/80 border-purple-300 text-purple-800 hover:bg-purple-200/70"
                }`}
              >
                Mês Atual
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="text-center py-16 text-slate-400">
            Carregando consultas...
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {monthScheduleData.columns.map((col) => (
              <div
                key={col.startKey}
                onClick={() => setSelectedWeekDetail(col)}
                title={`Ver detalhes da Semana ${col.weekNumber}`}
                className={`rounded-2xl border p-4 flex flex-col min-h-[290px] max-h-[540px] cursor-pointer transition-all ${
                  col.isCurrentWeek
                    ? darkMode
                      ? "bg-gradient-to-b from-[#221938]/95 to-[#140f22]/95 border-purple-400/45 hover:border-purple-300/70 shadow-[0_12px_30px_-10px_rgba(139,92,246,0.35)]"
                      : "bg-gradient-to-b from-purple-50/95 to-white border-purple-300 hover:border-purple-400 shadow-sm"
                    : col.isPastWeek
                      ? darkMode
                        ? "bg-[#110d1b]/75 border-purple-400/10 hover:border-purple-400/30 opacity-85"
                        : "bg-slate-50/80 border-purple-100 hover:border-purple-300 opacity-90"
                      : darkMode
                        ? "bg-[#130f1e]/85 border-purple-400/15 hover:border-purple-400/40"
                        : "bg-white/95 border-purple-100 hover:border-purple-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2 pb-3 mb-3.5 border-b border-purple-500/15">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-purple-400">
                        Semana {col.weekNumber}
                      </span>
                      {col.isCurrentWeek && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-400/30">
                          Atual
                        </span>
                      )}
                      {col.isPastWeek && (
                        <span
                          className={`text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-md ${
                            darkMode
                              ? "bg-white/5 text-slate-400"
                              : "bg-slate-200/70 text-slate-500"
                          }`}
                        >
                          Encerrada
                        </span>
                      )}
                    </div>
                    <p className="font-mono font-extrabold text-sm sm:text-base mt-0.5 whitespace-nowrap">
                      {col.rangeLabel}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenCreateForWeek(col.startKey);
                      }}
                      title={`Agendar consulta na Semana ${col.weekNumber}`}
                      aria-label={`Agendar consulta na Semana ${col.weekNumber}`}
                      className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                        darkMode
                          ? "bg-white/5 border-white/10 text-purple-300 hover:bg-purple-500/20 hover:border-purple-400/40"
                          : "bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100"
                      }`}
                    >
                      <Plus size={13} />
                    </button>

                    <span
                      className={`text-xs font-extrabold px-2.5 py-1 rounded-xl ${
                        col.items.length > 0
                          ? darkMode
                            ? "bg-purple-500/25 text-purple-200 border border-purple-400/35"
                            : "bg-purple-100 text-purple-800 border border-purple-200"
                          : darkMode
                            ? "bg-white/5 text-slate-400 border border-white/10"
                            : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {col.items.length}
                    </span>
                  </div>
                </div>

                {col.items.length === 0 ? (
                  <div
                    className={`flex-1 rounded-xl border border-dashed flex flex-col items-center justify-center text-center p-5 ${
                      darkMode
                        ? "border-purple-500/15 bg-[#0e0a17]/50 text-slate-400"
                        : "border-purple-200/80 bg-purple-50/30 text-slate-500"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center mb-2 text-purple-400">
                      <CalendarIcon size={19} />
                    </div>
                    <p className="text-xs font-medium">
                      Nenhuma consulta nesta semana
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenCreateForWeek(col.startKey);
                      }}
                      className="mt-2.5 text-[11px] font-semibold text-purple-400 hover:underline cursor-pointer"
                    >
                      + Agendar nesta semana
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                    {col.items.map((app) => {
                      const isOnline = app.type === "ONLINE";
                      return (
                        <div
                          key={app.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAppointment(app);
                          }}
                          className={`group/item p-3.5 rounded-xl border cursor-pointer transition-all relative ${
                            darkMode
                              ? "bg-[#1c152e]/90 border-purple-400/15 hover:border-purple-400/50 hover:bg-[#221a38]"
                              : "bg-white border-purple-100 hover:border-purple-300 hover:shadow-md shadow-xs"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span
                              className={`text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                                darkMode ? "text-purple-300" : "text-purple-700"
                              }`}
                            >
                              <Clock
                                size={12}
                                className="text-purple-400 shrink-0"
                              />
                              <span>{formatShortWeekdayAndTime(app.date)}</span>
                            </span>

                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1 border ${
                                  isOnline
                                    ? darkMode
                                      ? "bg-blue-500/15 text-blue-300 border-blue-500/25"
                                      : "bg-blue-50 text-blue-700 border-blue-200"
                                    : darkMode
                                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/25"
                                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                }`}
                              >
                                {isOnline ? (
                                  <Video size={10} />
                                ) : (
                                  <MapPin size={10} />
                                )}
                                {isOnline ? "Online" : "Presencial"}
                              </span>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditModal(app);
                                }}
                                title="Editar consulta"
                                aria-label="Editar consulta"
                                className={`p-1 rounded-lg border transition-colors cursor-pointer ${
                                  darkMode
                                    ? "bg-white/5 border-white/10 text-purple-300 hover:bg-purple-500/20"
                                    : "bg-purple-50 border-purple-200 text-purple-700 hover:bg-purple-100"
                                }`}
                              >
                                <Edit2 size={11} />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAppointmentDeleteTarget(app);
                                }}
                                title="Excluir consulta"
                                aria-label="Excluir consulta"
                                className="p-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition-colors cursor-pointer"
                              >
                                <X size={11} />
                              </button>
                            </div>
                          </div>

                          <p
                            className={`font-bold text-sm leading-snug break-words group-hover/item:text-purple-300 transition-colors ${
                              darkMode ? "text-slate-100" : "text-slate-800"
                            }`}
                          >
                            {app.title}
                          </p>

                          {app.client && (
                            <div className="mt-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleGoToClient(app);
                                }}
                                className={`w-full flex items-center justify-between gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  darkMode
                                    ? "bg-purple-500/10 border-purple-500/20 text-purple-200 hover:bg-purple-500/20"
                                    : "bg-purple-50 border-purple-200/80 text-purple-800 hover:bg-purple-100"
                                }`}
                              >
                                <span className="flex items-center gap-1.5 truncate">
                                  <User
                                    size={12}
                                    className="text-purple-400 shrink-0"
                                  />
                                  <span className="truncate">
                                    {app.client.name}
                                  </span>
                                </span>
                                <ArrowUpRight
                                  size={12}
                                  className="text-purple-400 shrink-0"
                                />
                              </button>
                            </div>
                          )}

                          {app.notes && (
                            <p className="text-[11px] opacity-75 mt-2 line-clamp-2 break-words flex items-start gap-1">
                              <FileText
                                size={11}
                                className="text-purple-400 shrink-0 mt-0.5"
                              />
                              <span>{app.notes}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL 3D DE DETALHES COMPLETOS DA SEMANA SELECIONADA */}
      {activeWeekDetailData && (
        <div
          ref={weekDetailBackdropRef}
          onClick={() => closeWeekDetailModal()}
          style={{ perspective: "1000px" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md"
        >
          <div
            ref={weekDetailModalRef}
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
                  <CalendarIcon size={20} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-purple-400">
                      Semana {activeWeekDetailData.weekNumber} •{" "}
                      {monthScheduleData.monthTitle}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        darkMode
                          ? "bg-purple-500/20 text-purple-200 border border-purple-400/30"
                          : "bg-purple-100 text-purple-800"
                      }`}
                    >
                      {activeWeekDetailData.items.length}{" "}
                      {activeWeekDetailData.items.length === 1
                        ? "consulta"
                        : "consultas"}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight font-mono mt-0.5 bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                    {activeWeekDetailData.rangeLabel}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => closeWeekDetailModal()}
                disabled={isClosingWeekDetail}
                className={closeBtnClass}
                aria-label="Fechar detalhes da semana"
              >
                <X size={16} />
              </button>
            </div>

            <div className="relative z-10 space-y-5">
              {weekDaySections.map((daySec, index) => (
                <React.Fragment key={daySec.dayKey}>
                  {index > 0 && (
                    <hr
                      className={`border-0 h-px ${
                        darkMode ? "bg-purple-400/20" : "bg-purple-200/80"
                      }`}
                    />
                  )}

                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h1
                        className={`text-base sm:text-lg font-extrabold tracking-tight ${
                          darkMode ? "text-purple-200" : "text-purple-900"
                        }`}
                      >
                        {daySec.headingTitle}{" "}
                        <span className="text-xs font-mono font-semibold opacity-70">
                          ({daySec.dateShort})
                        </span>
                      </h1>
                      <span className="text-[11px] font-semibold opacity-60">
                        {daySec.appointments.length}{" "}
                        {daySec.appointments.length === 1
                          ? "consulta"
                          : "consultas"}
                      </span>
                    </div>

                    {daySec.appointments.length === 0 ? (
                      <p className="text-xs opacity-55 italic py-1">
                        Nenhuma consulta marcada para este dia.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {daySec.appointments.map((app) => {
                          const isOnline = app.type === "ONLINE";
                          return (
                            <div
                              key={app.id}
                              onClick={() => {
                                closeWeekDetailModal(() =>
                                  setSelectedAppointment(app),
                                );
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
                                    {app.title}
                                  </h4>

                                  {app.client?.name && (
                                    <p className="text-xs opacity-80 flex items-center gap-1.5">
                                      <User
                                        size={13}
                                        className="text-purple-400 shrink-0"
                                      />
                                      <span className="truncate">
                                        Cliente:{" "}
                                        <strong>{app.client.name}</strong>
                                      </span>
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                  <span
                                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 border ${
                                      isOnline
                                        ? darkMode
                                          ? "bg-blue-500/15 text-blue-300 border-blue-500/25"
                                          : "bg-blue-50 text-blue-700 border-blue-200"
                                        : darkMode
                                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/25"
                                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    }`}
                                  >
                                    {isOnline ? (
                                      <Video size={11} />
                                    ) : (
                                      <MapPin size={11} />
                                    )}
                                    {isOnline
                                      ? "Remoto / Online"
                                      : "Presencial"}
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
                                    <span>{formatTimeOnly(app.date)}</span>
                                  </span>
                                </div>
                              </div>

                              {app.notes && (
                                <p className="text-xs opacity-75 mt-2.5 p-2.5 rounded-xl bg-purple-500/5 border border-purple-500/10 break-words">
                                  <strong className="text-purple-400">
                                    Anotações:
                                  </strong>{" "}
                                  {app.notes}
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

      {/* MODAL 3D MODERNO DE CONFIRMAÇÃO PARA EXCLUIR CONSULTA */}
      {appointmentDeleteTarget && (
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
                Excluir Consulta?
              </h3>

              <p className="text-xs sm:text-sm opacity-75 mt-2 max-w-sm leading-relaxed">
                Esta ação removerá permanentemente o atendimento selecionado do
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
                  {appointmentDeleteTarget.title}
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 mt-2 text-[11px] opacity-80">
                  <span className="truncate">
                    Cliente:{" "}
                    {appointmentDeleteTarget.client?.name || "Não informado"}
                  </span>
                  {appointmentDeleteTarget.date && (
                    <span className="font-mono text-rose-400 shrink-0">
                      {formatAppointmentDateTime(
                        appointmentDeleteTarget.date,
                        "short",
                      )}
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
                onClick={confirmDeleteAppointment}
                disabled={isClosingDelete}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-rose-600 via-red-600 to-pink-600 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 shadow-[0_10px_25px_-5px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.25)]"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3D MODERNO DE CRIAR / EDITAR CONSULTA */}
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
                  {editingAppointmentId ? (
                    <Edit2 size={19} />
                  ) : (
                    <CalendarPlus size={20} />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-purple-400 truncate">
                    {editingAppointmentId
                      ? "Atualização de Atendimento"
                      : "Novo Atendimento"}
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight truncate bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                    {editingAppointmentId
                      ? "Editar Consulta"
                      : "Agendar Nova Consulta"}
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
              onSubmit={handleSaveAppointment}
              className="relative z-10 space-y-3.5 sm:space-y-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                  Título / Assunto *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Reunião Inicial de Aposentadoria"
                  className={fieldClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-75">
                    Tipo de Atendimento
                  </label>
                  <StyledSelect
                    value={type}
                    onChange={setType}
                    options={CONSULTATION_TYPE_OPTIONS}
                    darkMode={darkMode}
                    headerTitle="Modalidade"
                    headerIcon={<Video size={13} />}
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
                  Observações / Pauta Inicial
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detalhes ou documentos que o cliente trará..."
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
                  {editingAppointmentId
                    ? "Salvar Alterações"
                    : "Agendar Consulta"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3D MODERNO DE ANOTAÇÕES / DETALHES DA CONSULTA */}
      {selectedAppointment && (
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
                  <FileText size={20} />
                </div>

                <div className="min-w-0">
                  <span
                    className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider border mb-1.5 inline-block ${
                      selectedAppointment.type === "ONLINE"
                        ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    }`}
                  >
                    {selectedAppointment.type === "ONLINE"
                      ? "Online / Remoto"
                      : "Presencial"}
                  </span>

                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight break-words bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                    {selectedAppointment.title}
                  </h3>

                  <p className="text-xs text-purple-400 mt-1 flex items-center gap-1.5 font-mono">
                    <Clock size={13} className="shrink-0" />
                    <span className="truncate">
                      {formatAppointmentDateTime(
                        selectedAppointment.date,
                        "full",
                      )}
                    </span>
                  </p>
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

            {selectedAppointment.client && (
              <div className="relative z-10 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedAppointment;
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
                          {selectedAppointment.client.name}
                        </strong>
                      </span>
                    </span>

                    {selectedAppointment.client.phone && (
                      <span className="flex items-center gap-2 min-w-0 text-[11px] opacity-80">
                        <Phone size={13} className="text-purple-400 shrink-0" />
                        <span className="font-mono truncate">
                          {formatPhoneBr(selectedAppointment.client.phone)}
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
                  Anotações / Parecer do Atendimento
                </label>
                <textarea
                  rows={5}
                  value={selectedAppointment.notes || ""}
                  onChange={(e) =>
                    setSelectedAppointment({
                      ...selectedAppointment,
                      notes: e.target.value,
                    })
                  }
                  placeholder="Registre aqui as conclusões, combinados ou orientações passadas ao cliente..."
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
