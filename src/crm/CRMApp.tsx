import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  BellRing,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Cloud,
  CloudOff,
  Copy,
  DollarSign,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Filter,
  Globe,
  History,
  Link2,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  consultarDolarApi,
  cargarHistorialCotizaciones,
  obtenerCotizacionParaFecha,
  SnapshotCotizacion,
} from './cotizaciones';
import { exportarAExcel, exportarAPDF } from './exportador';
import { FichaRegistro, COLUMNAS_49_GOOGLE_SHEETS, fichaAFila49 } from './tiposFicha';
import FormularioRegistro from './registro/FormularioRegistro';
import {
  fetchCrmStateRemote,
  saveCrmStateRemote,
  verifyCrmLoginRemote,
  changeCrmPasswordRemote,
  CrmStatePayload,
} from './crmSync';

const NOMBRES_MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

// ==============================================================================
// TIPOS Y MODELO DE DATOS
// ==============================================================================

export interface Pais {
  id: number;
  nombre: string;
  codigo_iso: string;
  bandera: string;
  moneda_defecto: string;
  tasa_a_usd: number;
  tasa_a_ars: number;
}

export interface Alumna {
  codigo: string;
  nombre_completo: string;
  email?: string;
  telefono_whatsapp?: string;
  pais_id: number;
  moneda_preferida: string;
  cuota_mensual?: number;
  fecha_inicio: string;
  dia_de_pago: number;
  activa: number; // 1 | 0
  notas?: string;
}

export interface Ingreso {
  id: string;
  tipo_ingreso: 'CUOTA_ALUMNA' | 'CONTRATACION_APP' | 'COLABORACION_MARCA' | 'OTRO_INGRESO';
  alumna_codigo?: string;
  alumna_nombre_snapshot?: string;
  cliente_o_marca?: string;
  concepto: string;
  fecha_pago: string;
  moneda_original: string;
  monto_original: number;
  tasa_a_usd: number;
  tasa_a_ars: number;
  usd_equivalente: number;
  ars_equivalente: number;
  mes_periodo: number;
  anio_periodo: number;
  mes_pagado_label?: string; // ej: "Junio 2026", "Julio 2026"
  meses_adelantados?: number;
  metodo_pago: string;
  estado: 'APROBADO' | 'PENDIENTE';
  notas?: string;
}

export interface Egreso {
  id: string;
  categoria: 'PUBLICIDAD' | 'IMPUESTOS' | 'EQUIPOS' | 'SOFTWARE_HOSTING' | 'OTRO_EGRESO';
  concepto: string;
  fecha: string;
  proveedor?: string;
  moneda_original: string;
  monto_original: number;
  tasa_a_usd: number;
  tasa_a_ars: number;
  usd_equivalente: number;
  ars_equivalente: number;
  mes_periodo: number;
  anio_periodo: number;
  metodo_pago: string;
  notas?: string;
}

export interface RegistroAuditoria {
  id: string;
  fecha_hora: string;
  admin_email: string;
  modulo: 'INGRESOS' | 'EGRESOS' | 'ALUMNAS';
  tipo_accion:
    | 'EDICION_INGRESO'
    | 'ELIMINACION_INGRESO'
    | 'EDICION_EGRESO'
    | 'ELIMINACION_EGRESO'
    | 'CAMBIO_CUOTA_ALUMNA';
  detalle: string;
  monto_previo?: string;
  monto_nuevo?: string;
}

export interface ProspectContact {
  id: string;
  fullName: string;
  email?: string;
  whatsapp?: string;
  countryName?: string;
  source: 'TRIAL_FORM' | 'MANUAL';
  notes?: string;
  createdAt: string;
}

type RevenuePeriodFilter = 'current_year' | 'current_month' | 'last_year' | 'last_12_months';
type ReminderAudienceFilter = 'ALL' | 'ACTIVE' | 'INACTIVE' | 'PROSPECT';
type ReminderMessageMode = 'PAYMENT' | 'PROMO';

interface ReminderRecipient {
  id: string;
  audience: 'ACTIVE' | 'INACTIVE' | 'PROSPECT';
  codeOrTag: string;
  fullName: string;
  firstName: string;
  email?: string;
  whatsapp?: string;
  countryLabel: string;
  billingDay?: number;
  amount?: number;
  currency?: string;
  daysRemaining?: number;
  dueStatus?: 'VENCE_HOY' | 'VENCIDO' | 'PROXIMO' | 'AL_DIA';
  source?: 'TRIAL_FORM' | 'MANUAL';
  notes?: string;
  studentRef?: Alumna;
  prospectRef?: ProspectContact;
}

// ==============================================================================
// DATOS MAESTROS INICIALES CERTIFICADOS (DEL EXCEL JUNIO 2026)
// ==============================================================================

const PAISES_INICIALES: Pais[] = [
  { id: 1, nombre: 'Estados Unidos', codigo_iso: 'US', bandera: '🇺🇸', moneda_defecto: 'USD', tasa_a_usd: 1.0, tasa_a_ars: 1449.58 },
  { id: 2, nombre: 'Argentina', codigo_iso: 'AR', bandera: '🇦🇷', moneda_defecto: 'ARS', tasa_a_usd: 0.00069, tasa_a_ars: 1.0 },
  { id: 3, nombre: 'Alemania', codigo_iso: 'DE', bandera: '🇩🇪', moneda_defecto: 'EUR', tasa_a_usd: 1.1468, tasa_a_ars: 1662.36 },
  { id: 4, nombre: 'Finlandia', codigo_iso: 'FI', bandera: '🇫🇮', moneda_defecto: 'EUR', tasa_a_usd: 1.1468, tasa_a_ars: 1662.36 },
  { id: 5, nombre: 'Brasil', codigo_iso: 'BR', bandera: '🇧🇷', moneda_defecto: 'BRL', tasa_a_usd: 0.18, tasa_a_ars: 260.92 },
  { id: 6, nombre: 'Chile', codigo_iso: 'CL', bandera: '🇨🇱', moneda_defecto: 'CLP', tasa_a_usd: 0.00108, tasa_a_ars: 1.56 },
  { id: 7, nombre: 'España', codigo_iso: 'ES', bandera: '🇪🇸', moneda_defecto: 'EUR', tasa_a_usd: 1.1468, tasa_a_ars: 1662.36 },
  { id: 8, nombre: 'México', codigo_iso: 'MX', bandera: '🇲🇽', moneda_defecto: 'MXN', tasa_a_usd: 0.054, tasa_a_ars: 78.28 },
];

// English domain helpers for normalization, collision-free code generation, fuzzy matching, and versioned registration history
const normalizeText = (value?: string): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const normalizePhoneticToken = (token: string): string =>
  normalizeText(token)
    .replace(/[^a-z0-9]/g, '')
    .replace(/y/g, 'i')
    .replace(/v/g, 'b')
    .replace(/z/g, 's')
    .replace(/h/g, '');

const extractPhoneTail = (phone?: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(-8) : digits;
};

const getNextStudentCode = (students: Alumna[]): string => {
  const maxCode = students.reduce((max, student) => {
    const parsed = parseInt(student.codigo, 10);
    return Number.isFinite(parsed) && parsed > max ? parsed : max;
  }, 0);
  return (maxCode + 1).toString().padStart(4, '0');
};

const resolveRegistrationStudentCode = (
  registration: FichaRegistro,
  students: Alumna[]
): string | null => {
  if (
    registration.linked_student_code &&
    students.some((student) => student.codigo === registration.linked_student_code)
  ) {
    return registration.linked_student_code;
  }
  const regEmail = normalizeText(registration.email);
  const regFullName = normalizeText(
    registration.nombre_completo || `${registration.nombre || ''} ${registration.apellido || ''}`
  );
  const matched = students.find((student) => {
    const studentEmail = normalizeText(student.email);
    const studentName = normalizeText(student.nombre_completo);
    return (
      (Boolean(regEmail) && Boolean(studentEmail) && regEmail === studentEmail) ||
      (Boolean(regFullName) && Boolean(studentName) && regFullName === studentName)
    );
  });
  return matched ? matched.codigo : null;
};

const isRegistrationInRoster = (registration: FichaRegistro, students: Alumna[]): boolean => {
  if (registration.validated === true) return true;
  return resolveRegistrationStudentCode(registration, students) !== null;
};

interface StudentMatchCandidate {
  student: Alumna;
  score: number;
  reasons: string[];
}

const findCandidateStudents = (
  registration: FichaRegistro,
  students: Alumna[]
): StudentMatchCandidate[] => {
  const regEmail = normalizeText(registration.email);
  const regPhoneTail = extractPhoneTail(registration.telefono_whatsapp);
  const regFullName = normalizeText(
    registration.nombre_completo || `${registration.nombre || ''} ${registration.apellido || ''}`
  );
  const regTokens = Array.from(
    new Set(
      `${registration.nombre_completo || ''} ${registration.nombre || ''} ${registration.apellido || ''} ${registration.apodo || ''}`
        .split(/\s+/)
        .map(normalizePhoneticToken)
        .filter((token) => token.length >= 3)
    )
  );

  const candidates: StudentMatchCandidate[] = [];

  for (const student of students) {
    let score = 0;
    const reasons: string[] = [];

    const studentEmail = normalizeText(student.email);
    const studentPhoneTail = extractPhoneTail(student.telefono_whatsapp);
    const studentFullName = normalizeText(student.nombre_completo);
    const studentTokens = Array.from(
      new Set(
        student.nombre_completo
          .split(/\s+/)
          .map(normalizePhoneticToken)
          .filter((token) => token.length >= 3)
      )
    );

    if (regEmail && studentEmail && regEmail === studentEmail) {
      score += 100;
      reasons.push('Mismo email');
    }

    if (regPhoneTail.length >= 8 && studentPhoneTail.length >= 8 && regPhoneTail === studentPhoneTail) {
      score += 90;
      reasons.push('Mismo WhatsApp');
    }

    if (regFullName && studentFullName && regFullName === studentFullName) {
      score += 95;
      reasons.push('Mismo nombre');
    } else if (regTokens.length > 0 && studentTokens.length > 0) {
      let matchedTokens = 0;
      for (const sToken of studentTokens) {
        const hit = regTokens.some(
          (rToken) =>
            rToken === sToken ||
            (rToken.length >= 4 && sToken.length >= 4 && (rToken.startsWith(sToken) || sToken.startsWith(rToken)))
        );
        if (hit) matchedTokens += 1;
      }
      if (matchedTokens > 0) {
        score += matchedTokens * 35;
        reasons.push(matchedTokens >= 2 ? 'Coincidencia de nombre y apellido' : 'Coincidencia parcial de nombre');
      }
    }

    if (score >= 35) {
      if (student.activa === 0) {
        score += 10;
        reasons.push('Alumna inactiva');
      }
      candidates.push({ student, score, reasons });
    }
  }

  return candidates.sort((a, b) => b.score - a.score);
};

const PLANTILLA_RECORDATORIO_DEFECTO = `¡Hola {nombre}! 🌟 Espero que estés teniendo una excelente semana y sintiendo en tu cuerpo toda la fuerza y vitalidad que vienes construyendo con cada entrenamiento de TotalHIIT. 💪✨

Tu constancia y compromiso con tu salud después de los 40 son una verdadera inspiración. Cuidar de ti misma y regalarte este tiempo es la inversión más valiosa de tu vida.

Te escribo con mucho cariño para recordarte la renovación de tu membresía activa de TotalHIIT:
📌 Cuota: {monto} {moneda}
📌 Día pactado de pago: Día {dia_cobro}
{estado_detalle}

Para mantener habilitado tu plan, clases en video y acompañamiento sin interrupción, por favor envíanos tu comprobante al realizar la transferencia.

¡Seguimos juntas avanzando con fuerza hacia tu mejor versión! 🔥 Un abrazo grande,
Equipo TotalHIIT
{enlace_pago}`;

const DEFAULT_PROMO_TEMPLATE = `¡Hola {nombre}! 🌟 Te saluda Valentina de TOTALHIIT.

Queremos invitarte a aprovechar nuestra promoción especial actual para entrenar juntas y sentirte más fuerte, ágil y con energía real después de los 40. 💪✨

🔥 Clases en vivo + comunidad + acompañamiento cercano adaptado a tu ritmo.

Si quieres que te cuente los detalles del cupo promocional de este mes o reservar tu lugar, respóndeme este mensaje y lo coordinamos juntas.

¡Te esperamos con toda la energía! ❤️
Valentina — Equipo TotalHIIT
{enlace_pago}`;

const STORAGE_KEY_PROSPECTS = 'totalhiit_crm_prospects_v1';
const STORAGE_KEY_PROMO_TEMPLATE = 'totalhiit_crm_promo_template_v1';
const STORAGE_KEY_SHOW_REVENUE = 'totalhiit_crm_show_revenue_v1';

const EMAILS_ADMIN_AUTORIZADOS = [
  'ebolivar1000@gmail.com',
  'caribialabs@gmail.com',
  'totalhiit1@gmail.com',
];
const LLAVE_STORAGE_ALUMNAS = 'totalhiit_crm_alumnas';
const LLAVE_STORAGE_INGRESOS = 'totalhiit_crm_ingresos';
const LLAVE_STORAGE_EGRESOS = 'totalhiit_crm_egresos';
const LLAVE_STORAGE_PAISES = 'totalhiit_crm_paises';
const LLAVE_STORAGE_CLAVE = 'totalhiit_crm_clave_admin';
const LLAVE_STORAGE_PLANTILLA = 'totalhiit_crm_plantilla_msg';
const LLAVE_SESION_ACTIVA = 'totalhiit_crm_autenticado';

export default function CRMApp() {
  // Detección de ruta pública de registro (/crm/registro, /registro, ?modulo=registro)
  const [esRutaRegistro, setEsRutaRegistro] = useState(() => {
    return (
      window.location.pathname.includes('/registro') ||
      window.location.search.includes('modulo=registro') ||
      window.location.search.includes('registro=1') ||
      window.location.hash.includes('registro')
    );
  });

  // Si está en la ruta pública de registro, renderizar directamente el Formulario sin pedir login
  if (esRutaRegistro) {
    return <FormularioRegistro onVolverAdmin={() => setEsRutaRegistro(false)} />;
  }

  // Autenticación
  const [autenticado, setAutenticado] = useState<boolean>(() => {
    return sessionStorage.getItem(LLAVE_SESION_ACTIVA) === '1';
  });
  const [adminEmail, setAdminEmail] = useState<string>(() => {
    return sessionStorage.getItem('totalhiit_crm_admin_email') || 'ebolivar1000@gmail.com';
  });
  const [adminClave, setAdminClave] = useState<string>(() => {
    return sessionStorage.getItem('totalhiit_crm_admin_clave') || '';
  });
  const [inputEmail, setInputEmail] = useState('');
  const [inputClave, setInputClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [errorLogin, setErrorLogin] = useState('');
  const [modoRecuperar, setModoRecuperar] = useState(false);
  const [recuperarEmail, setRecuperarEmail] = useState('');
  const [msgRecuperar, setMsgRecuperar] = useState('');

  // Sincronización en la nube (Cloudflare Workers KV)
  const [remoteVersion, setRemoteVersion] = useState<number>(0);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [syncErrorMsg, setSyncErrorMsg] = useState<string>('');
  const [lastSyncTime, setLastSyncTime] = useState<string>('');

  // Navegación
  const [tab, setTab] = useState<
    'alumnas' | 'vencimientos' | 'recordatorios' | 'fichas' | 'ingresos' | 'egresos' | 'dashboard' | 'paises' | 'auditoria' | 'seguridad'
  >('alumnas');

  // Países y Monedas
  const [paises, setPaises] = useState<Pais[]>(() => {
    const raw = localStorage.getItem(LLAVE_STORAGE_PAISES);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return PAISES_INICIALES;
  });

  // Alumnas (loaded from cloud KV; never inject mock seed records)
  const [alumnas, setAlumnas] = useState<Alumna[]>(() => {
    const raw = localStorage.getItem(LLAVE_STORAGE_ALUMNAS);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  // Ingresos (loaded from cloud KV; never inject mock seed records)
  const [ingresos, setIngresos] = useState<Ingreso[]>(() => {
    const raw = localStorage.getItem(LLAVE_STORAGE_INGRESOS);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  // Egresos (loaded from cloud KV; never inject mock seed records)
  const [egresos, setEgresos] = useState<Egreso[]>(() => {
    const raw = localStorage.getItem(LLAVE_STORAGE_EGRESOS);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  // Historial de Logs & Auditoría (Solo Lectura)
  const [logsAuditoria, setLogsAuditoria] = useState<RegistroAuditoria[]>(() => {
    const raw = localStorage.getItem('totalhiit_crm_auditoria_logs');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  // Student Registration Forms (loaded from cloud KV; never resurrect mock seed records)
  const [fichas, setFichas] = useState<FichaRegistro[]>(() => {
    const raw = localStorage.getItem('totalhiit_crm_fichas_registro_v4');
    if (raw) {
      try {
        const parsed: FichaRegistro[] = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('totalhiit_crm_fichas_registro_v4', JSON.stringify(fichas));
    localStorage.setItem('totalhiit_crm_fichas_registro_v3', JSON.stringify(fichas));
    localStorage.setItem('totalhiit_crm_fichas_registro', JSON.stringify(fichas));
  }, [fichas]);

  // Modal Ver Ficha Detallada & Filtros
  const [fichaModal, setFichaModal] = useState<FichaRegistro | null>(null);
  const [busquedaFichas, setBusquedaFichas] = useState('');
  const [filtroObjetivoFichas, setFiltroObjetivoFichas] = useState<string>('todos');
  const [filtroEstadoFichas, setFiltroEstadoFichas] = useState<'todas' | 'pendientes' | 'en_padron'>('todas');
  const [copiadoLinkRegistro, setCopiadoLinkRegistro] = useState(false);
  const [validatingRegistration, setValidatingRegistration] = useState<FichaRegistro | null>(null);
  const [validationMode, setValidationMode] = useState<'create' | 'link'>('create');
  const [linkTargetStudentCode, setLinkTargetStudentCode] = useState<string>('');
  const [linkSearchQuery, setLinkSearchQuery] = useState<string>('');
  const [reactivateLinkedStudent, setReactivateLinkedStudent] = useState<boolean>(true);
  const [updateContactFromRegistration, setUpdateContactFromRegistration] = useState<boolean>(true);
  const [updateNameFromRegistration, setUpdateNameFromRegistration] = useState<boolean>(false);
  const [studentHistoryModalCode, setStudentHistoryModalCode] = useState<string | null>(null);
  const [studentFormError, setStudentFormError] = useState<string>('');
  const [incomeFormError, setIncomeFormError] = useState<string>('');

  // Plantilla de Recordatorios
  const [plantillaMsg, setPlantillaMsg] = useState<string>(() => {
    return localStorage.getItem(LLAVE_STORAGE_PLANTILLA) || PLANTILLA_RECORDATORIO_DEFECTO;
  });

  // Prospects (manual leads) & Promotional Campaign Template (persisted in Cloudflare KV)
  const [prospects, setProspects] = useState<ProspectContact[]>(() => {
    const raw = localStorage.getItem(STORAGE_KEY_PROSPECTS);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [promoTemplate, setPromoTemplate] = useState<string>(() => {
    return localStorage.getItem(STORAGE_KEY_PROMO_TEMPLATE) || DEFAULT_PROMO_TEMPLATE;
  });

  // Header Revenue KPI Period Selector (default: current year) & Privacy Eye Toggle
  const [revenuePeriod, setRevenuePeriod] = useState<RevenuePeriodFilter>('current_year');
  const [showRevenueAmount, setShowRevenueAmount] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_SHOW_REVENUE);
    return saved === null ? true : saved === '1';
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_SHOW_REVENUE, showRevenueAmount ? '1' : '0');
  }, [showRevenueAmount]);

  // Persistencia LocalStorage
  useEffect(() => {
    localStorage.setItem(LLAVE_STORAGE_PAISES, JSON.stringify(paises));
  }, [paises]);

  useEffect(() => {
    localStorage.setItem(LLAVE_STORAGE_ALUMNAS, JSON.stringify(alumnas));
  }, [alumnas]);

  useEffect(() => {
    localStorage.setItem(LLAVE_STORAGE_INGRESOS, JSON.stringify(ingresos));
  }, [ingresos]);

  useEffect(() => {
    localStorage.setItem(LLAVE_STORAGE_EGRESOS, JSON.stringify(egresos));
  }, [egresos]);

  useEffect(() => {
    localStorage.setItem('totalhiit_crm_auditoria_logs', JSON.stringify(logsAuditoria));
  }, [logsAuditoria]);

  useEffect(() => {
    localStorage.setItem(LLAVE_STORAGE_PLANTILLA, plantillaMsg);
  }, [plantillaMsg]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_PROSPECTS, JSON.stringify(prospects));
  }, [prospects]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_PROMO_TEMPLATE, promoTemplate);
  }, [promoTemplate]);

  // ============================================================================
  // SINCRONIZACIÓN EN LA NUBE (CLOUDFLARE WORKERS KV) - PERSISTENCIA ROBUSTA
  // ============================================================================
  const cloudReadyRef = useRef(false);
  const cloudVersionRef = useRef<number>(0);
  const savingInFlightRef = useRef(false);
  const pendingPayloadRef = useRef<CrmStatePayload | null>(null);
  const pendingDeletedFichaIdsRef = useRef<string[]>([]);
  const saveTimerRef = useRef<number | null>(null);
  const lastMutationTimeRef = useRef<number>(0);
  const isRemoteApplyingRef = useRef<boolean>(false);

  const getCurrentPayload = (): CrmStatePayload => ({
    paises,
    alumnas,
    ingresos,
    egresos,
    fichas,
    logsAuditoria,
    plantillaMsg,
    prospects,
    promoTemplate,
  });

  const latestPayloadRef = useRef<CrmStatePayload>(getCurrentPayload());
  latestPayloadRef.current = getCurrentPayload();

  const applyPayloadToState = (payload: CrmStatePayload) => {
    isRemoteApplyingRef.current = true;
    setPaises(payload.paises);
    setAlumnas(payload.alumnas);
    setIngresos(payload.ingresos);
    setEgresos(payload.egresos);
    setFichas(payload.fichas);
    setLogsAuditoria(payload.logsAuditoria);
    setPlantillaMsg(payload.plantillaMsg);
    if (Array.isArray(payload.prospects)) {
      setProspects(payload.prospects);
    }
    if (typeof payload.promoTemplate === 'string' && payload.promoTemplate.trim()) {
      setPromoTemplate(payload.promoTemplate);
    }
    latestPayloadRef.current = payload;
    setTimeout(() => {
      isRemoteApplyingRef.current = false;
    }, 150);
  };

  const pushToCloud = async (payloadToSave: CrmStatePayload, deletedRegistrationIds: string[] = []) => {
    if (!autenticado) return;
    lastMutationTimeRef.current = Date.now();

    if (deletedRegistrationIds.length > 0) {
      pendingDeletedFichaIdsRef.current = Array.from(
        new Set([...pendingDeletedFichaIdsRef.current, ...deletedRegistrationIds])
      );
    }

    // Queue latest payload if another save is currently in flight
    if (savingInFlightRef.current) {
      pendingPayloadRef.current = payloadToSave;
      return;
    }

    savingInFlightRef.current = true;
    setSyncStatus('syncing');
    setSyncErrorMsg('');

    try {
      let currentPayload: CrmStatePayload | null = payloadToSave;

      while (currentPayload) {
        pendingPayloadRef.current = null;
        const deletedBatch = [...pendingDeletedFichaIdsRef.current];
        pendingDeletedFichaIdsRef.current = [];

        const res = await saveCrmStateRemote(adminEmail, adminClave, currentPayload, null, deletedBatch);

        if (res.ok && typeof res.version === 'number') {
          cloudVersionRef.current = res.version;
          setRemoteVersion(res.version);
          setSyncStatus('synced');
          setLastSyncTime(new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

          // Immediately surface any newly arrived student registrations preserved by the server
          if (res.mergedNewFichas && res.mergedNewFichas.length > 0) {
            const incomingMerged = res.mergedNewFichas;
            isRemoteApplyingRef.current = true;
            setFichas((prev) => {
              const existingIds = new Set(prev.map((item) => item.id));
              const fresh = incomingMerged.filter((item) => item && item.id && !existingIds.has(item.id));
              return fresh.length > 0 ? [...fresh, ...prev] : prev;
            });
            setTimeout(() => {
              isRemoteApplyingRef.current = false;
            }, 150);
          }
        } else {
          // Restore deleted IDs to queue on failure so nothing is lost
          if (deletedBatch.length > 0) {
            pendingDeletedFichaIdsRef.current = Array.from(
              new Set([...pendingDeletedFichaIdsRef.current, ...deletedBatch])
            );
          }
          setSyncStatus('error');
          setSyncErrorMsg(res.error || 'Error al guardar en la nube');
        }

        currentPayload = pendingPayloadRef.current;
      }
    } catch {
      setSyncStatus('error');
      setSyncErrorMsg('Sin conexión al servidor de Cloudflare.');
    } finally {
      savingInFlightRef.current = false;
    }
  };

  // Immediate cloud persistence for explicit user actions (create, update, delete)
  const persistirCambioInmediato = (nuevoPayload: CrmStatePayload, deletedRegistrationIds: string[] = []) => {
    lastMutationTimeRef.current = Date.now();
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    latestPayloadRef.current = nuevoPayload;
    pushToCloud(nuevoPayload, deletedRegistrationIds);
  };

  const syncFromCloud = async (isInitial = false) => {
    if (!autenticado) return;

    // Jamás sobreescribir si hay un guardado en curso, encolado, o si el usuario hizo un cambio reciente (< 4 seg)
    if (
      savingInFlightRef.current ||
      pendingPayloadRef.current ||
      Date.now() - lastMutationTimeRef.current < 4000
    ) {
      return;
    }

    if (isInitial) {
      setSyncStatus('syncing');
      setSyncErrorMsg('');
    }

    try {
      const since = isInitial ? undefined : cloudVersionRef.current || undefined;
      const res = await fetchCrmStateRemote(adminEmail, adminClave, since);
      if (!res.ok) {
        setSyncStatus('error');
        setSyncErrorMsg(res.error || 'Error al leer de la nube');
        return;
      }

      if (res.unchanged) {
        setSyncStatus('synced');
        return;
      }

      const localSnapshot = latestPayloadRef.current;

      if (!res.state) {
        // Nube vacía (primera inicialización histórica): subir los datos locales
        cloudVersionRef.current = 0;
        cloudReadyRef.current = true;
        await pushToCloud(localSnapshot);
        return;
      }

      // Si la versión devuelta por la nube NO es estrictamente mayor que la que tenemos localmente,
      // no sobreescribir el estado local para proteger eliminaciones o ediciones locales.
      if (!isInitial && typeof res.version === 'number' && res.version <= cloudVersionRef.current) {
        setSyncStatus('synced');
        return;
      }

      // Si el usuario acaba de interactuar localmente, proteger sus cambios
      if (Date.now() - lastMutationTimeRef.current < 4000) {
        return;
      }

      applyPayloadToState(res.state);
      cloudVersionRef.current = res.version;
      cloudReadyRef.current = true;
      setRemoteVersion(res.version);
      setSyncStatus('synced');
      setLastSyncTime(new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch {
      setSyncStatus('error');
      setSyncErrorMsg('No se pudo conectar con Cloudflare.');
    }
  };

  // Carga inicial y polling en vivo entre PCs cada 15 segundos
  useEffect(() => {
    if (!autenticado) {
      cloudReadyRef.current = false;
      return;
    }

    syncFromCloud(true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFromCloud(false);
      }
    }, 15000);

    const handleFocus = () => {
      // Solo consultar en focus si no hubo una acción local reciente
      if (Date.now() - lastMutationTimeRef.current >= 4000) {
        syncFromCloud(false);
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [autenticado, adminEmail, adminClave]);

  // Guardado automático debounced ante cualquier cambio local en formulario o inputs
  useEffect(() => {
    if (!autenticado || !cloudReadyRef.current || isRemoteApplyingRef.current) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      if (!isRemoteApplyingRef.current) {
        pushToCloud(latestPayloadRef.current);
      }
    }, 400);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [paises, alumnas, ingresos, egresos, fichas, logsAuditoria, plantillaMsg, prospects, promoTemplate]);


  // Mapa de Países
  const mapaPaises = useMemo(() => {
    const map = new Map<number, Pais>();
    paises.forEach((p) => map.set(p.id, p));
    return map;
  }, [paises]);

  // Monedas Únicas
  const monedasDisponibles = useMemo(() => {
    const set = new Set<string>(['USD', 'EUR', 'ARS']);
    paises.forEach((p) => set.add(p.moneda_defecto));
    alumnas.forEach((a) => set.add(a.moneda_preferida));
    return Array.from(set);
  }, [paises, alumnas]);

  // Lista ordenada alfabéticamente de alumnas (Nombre y Apellido)
  const alumnasOrdenadasPorNombre = useMemo(() => {
    return [...alumnas].sort((a, b) =>
      a.nombre_completo.localeCompare(b.nombre_completo, 'es', { sensitivity: 'base' })
    );
  }, [alumnas]);

  // Lista ordenada numéricamente/alfabéticamente por Código
  const alumnasOrdenadasPorCodigo = useMemo(() => {
    return [...alumnas].sort((a, b) =>
      a.codigo.localeCompare(b.codigo, undefined, { numeric: true })
    );
  }, [alumnas]);

  // Meses Únicos en Ingresos y Egresos
  const mesesDisponibles = useMemo(() => {
    const set = new Set<string>();
    ingresos.forEach((i) => {
      const mesStr = `${i.anio_periodo}-${String(i.mes_periodo).padStart(2, '0')}`;
      set.add(mesStr);
    });
    egresos.forEach((e) => {
      const mesStr = `${e.anio_periodo}-${String(e.mes_periodo).padStart(2, '0')}`;
      set.add(mesStr);
    });
    set.add('2026-06');
    return Array.from(set).sort().reverse();
  }, [ingresos, egresos]);

  // Cuotas Pagadas Únicas (para filtro preciso por Cuota Pagada)
  const cuotasPagadasDisponibles = useMemo(() => {
    const map = new Map<string, { label: string; sortKey: number }>();

    ingresos.forEach((i) => {
      const label =
        i.mes_pagado_label?.trim() ||
        (i.mes_periodo ? `${NOMBRES_MESES[i.mes_periodo - 1]} ${i.anio_periodo}` : '');
      if (!label) return;

      const anio = i.anio_periodo || (label.match(/\d{4}/) ? Number(label.match(/\d{4}/)![0]) : 2026);
      const nombreMesEncontrado = NOMBRES_MESES.findIndex((nom) =>
        label.toLowerCase().includes(nom.toLowerCase())
      );
      const mesNum = (i.mes_periodo && i.mes_periodo >= 1 && i.mes_periodo <= 12)
        ? i.mes_periodo
        : (nombreMesEncontrado >= 0 ? nombreMesEncontrado + 1 : 1);

      const sortKey = anio * 100 + mesNum;
      if (!map.has(label) || sortKey > map.get(label)!.sortKey) {
        map.set(label, { label, sortKey });
      }
    });

    return Array.from(map.values())
      .sort((a, b) => b.sortKey - a.sortKey)
      .map((x) => x.label);
  }, [ingresos]);

  // ==============================================================================
  // ESTADOS DE FILTROS
  // ==============================================================================

  // Filtros Alumnas
  const [busquedaAlumnas, setBusquedaAlumnas] = useState('');
  const [filtroPaisAlumnas, setFiltroPaisAlumnas] = useState<string>('todos');
  const [filtroMonedaAlumnas, setFiltroMonedaAlumnas] = useState<string>('todas');
  const [filtroEstadoAlumnas, setFiltroEstadoAlumnas] = useState<'todos' | 'activas' | 'inactivas'>('todos');

  // Filtros y Orden en Vencimientos
  const [busquedaVenc, setBusquedaVenc] = useState('');
  const [ordenVenc, setOrdenVenc] = useState<'urgencia' | 'dia' | 'nombre' | 'pais'>('urgencia');
  const [filtroEstadoVenc, setFiltroEstadoVenc] = useState<'todos' | 'urgentes' | 'vencido' | 'vence_hoy' | 'proximo' | 'al_dia'>('todos');

  // Filtros Ingresos
  const [filtroIngMes, setFiltroIngMes] = useState<string>('todos');
  const [filtroIngMoneda, setFiltroIngMoneda] = useState<string>('todas');
  const [filtroIngPais, setFiltroIngPais] = useState<string>('todos');
  const [filtroIngCodigo, setFiltroIngCodigo] = useState<string>('todos');
  const [filtroIngAlumna, setFiltroIngAlumna] = useState<string>('todas');
  const [filtroIngTipo, setFiltroIngTipo] = useState<string>('todos');
  const [busquedaIngresos, setBusquedaIngresos] = useState('');

  // Filtros Egresos
  const [filtroEgrMes, setFiltroEgrMes] = useState<string>('todos');
  const [filtroEgrMoneda, setFiltroEgrMoneda] = useState<string>('todas');
  const [filtroEgrCat, setFiltroEgrCat] = useState<string>('todas');
  const [busquedaEgresos, setBusquedaEgresos] = useState('');

  // Filtros Métricas / Dashboard
  const [dashFiltroMes, setDashFiltroMes] = useState<string>('todos');
  const [dashFiltroMoneda, setDashFiltroMoneda] = useState<string>('consolidado_usd');
  const [dashFiltroPais, setDashFiltroPais] = useState<string>('todos');
  const [dashFiltroTipo, setDashFiltroTipo] = useState<string>('todos');
  const [dashFiltroCatEgreso, setDashFiltroCatEgreso] = useState<string>('todas');

  // ==============================================================================
  // ORDENAMIENTO DINÁMICO EN TABLAS (Ascendente / Descendente por Columna)
  // ==============================================================================

  // 1. Alumnas
  const [sortColAlumnas, setSortColAlumnas] = useState<string>('codigo');
  const [sortDirAlumnas, setSortDirAlumnas] = useState<'asc' | 'desc'>('asc');
  const handleSortAlumnas = (col: string) => {
    if (sortColAlumnas === col) {
      setSortDirAlumnas((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColAlumnas(col);
      setSortDirAlumnas('asc');
    }
  };

  // 2. Recordatorios
  const [sortColRecordatorios, setSortColRecordatorios] = useState<string>('diaCobro');
  const [sortDirRecordatorios, setSortDirRecordatorios] = useState<'asc' | 'desc'>('asc');
  const handleSortRecordatorios = (col: string) => {
    if (sortColRecordatorios === col) {
      setSortDirRecordatorios((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColRecordatorios(col);
      setSortDirRecordatorios('asc');
    }
  };

  // 3. Ficha de Alumnas
  const [sortColFichas, setSortColFichas] = useState<string>('fecha');
  const [sortDirFichas, setSortDirFichas] = useState<'asc' | 'desc'>('desc');
  const handleSortFichas = (col: string) => {
    if (sortColFichas === col) {
      setSortDirFichas((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColFichas(col);
      setSortDirFichas('asc');
    }
  };

  // 4. Ingresos
  const [sortColIngresos, setSortColIngresos] = useState<string>('fecha');
  const [sortDirIngresos, setSortDirIngresos] = useState<'asc' | 'desc'>('desc');
  const handleSortIngresos = (col: string) => {
    if (sortColIngresos === col) {
      setSortDirIngresos((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColIngresos(col);
      setSortDirIngresos('asc');
    }
  };

  // 5. Egresos
  const [sortColEgresos, setSortColEgresos] = useState<string>('fecha');
  const [sortDirEgresos, setSortDirEgresos] = useState<'asc' | 'desc'>('desc');
  const handleSortEgresos = (col: string) => {
    if (sortColEgresos === col) {
      setSortDirEgresos((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColEgresos(col);
      setSortDirEgresos('asc');
    }
  };

  const renderSortTh = (
    label: string,
    colKey: string,
    currentCol: string,
    currentDir: 'asc' | 'desc',
    onSort: (col: string) => void,
    align: 'left' | 'center' | 'right' = 'left',
    extraClasses = ''
  ) => {
    const isSorted = currentCol === colKey;
    return (
      <th
        onClick={() => onSort(colKey)}
        className={`py-3 px-3.5 select-none cursor-pointer transition hover:bg-stone-100 hover:text-stone-900 group ${
          align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
        } ${isSorted ? 'bg-rose-50/70 text-rose-700' : ''} ${extraClasses}`}
        title={`Ordenar por ${label} (${isSorted && currentDir === 'asc' ? 'Descendente' : 'Ascendente'})`}
      >
        <div
          className={`inline-flex items-center gap-1 ${
            align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
          }`}
        >
          <span>{label}</span>
          {isSorted ? (
            currentDir === 'asc' ? (
              <ChevronUp size={14} className="text-rose-600 shrink-0" />
            ) : (
              <ChevronDown size={14} className="text-rose-600 shrink-0" />
            )
          ) : (
            <ArrowUpDown size={12} className="text-stone-300 opacity-0 group-hover:opacity-100 transition shrink-0" />
          )}
        </div>
      </th>
    );
  };

  // ==============================================================================
  // MODALES
  // ==============================================================================

  // Modal Alumna (Crear / Editar)
  const [modalAlumna, setModalAlumna] = useState(false);
  const [alumnaEdit, setAlumnaEdit] = useState<Alumna | null>(null);
  const [formCod, setFormCod] = useState('');
  const [formNombre, setFormNombre] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formTel, setFormTel] = useState('');
  const [formPais, setFormPais] = useState(1);
  const [formMoneda, setFormMoneda] = useState('USD');
  const [formCuota, setFormCuota] = useState<number>(40);
  const [formDia, setFormDia] = useState(1);
  const [formActiva, setFormActiva] = useState(1);
  const [formNotas, setFormNotas] = useState('');

  // Modal País (Crear / Editar)
  const [modalPais, setModalPais] = useState(false);
  const [paisEdit, setPaisEdit] = useState<Pais | null>(null);
  const [formPaisNombre, setFormPaisNombre] = useState('');
  const [formPaisIso, setFormPaisIso] = useState('');
  const [formPaisBandera, setFormPaisBandera] = useState('🌍');
  const [formPaisMoneda, setFormPaisMoneda] = useState('USD');
  const [formPaisTasaUsd, setFormPaisTasaUsd] = useState<number>(1.0);
  const [formPaisTasaArs, setFormPaisTasaArs] = useState<number>(1449.58);

  // Cotizaciones en Vivo & Historial DolarApi
  const [cotizacionLive, setCotizacionLive] = useState<SnapshotCotizacion | null>(() => {
    const hist = cargarHistorialCotizaciones();
    return hist.length > 0 ? hist[0] : null;
  });
  const [historialCot, setHistorialCot] = useState<SnapshotCotizacion[]>(() => cargarHistorialCotizaciones());
  const [modalHistorialCot, setModalHistorialCot] = useState(false);
  const [actualizandoCot, setActualizandoCot] = useState(false);

  useEffect(() => {
    consultarDolarApi().then((data) => {
      if (data) {
        setCotizacionLive(data);
        setHistorialCot(cargarHistorialCotizaciones());
      }
    });
  }, []);

  // Modal Ingreso
  const [modalIngreso, setModalIngreso] = useState(false);
  const [ingTipo, setIngTipo] = useState<Ingreso['tipo_ingreso']>('CUOTA_ALUMNA');
  const [ingAlumnaCod, setIngAlumnaCod] = useState('');
  const [ingClienteMarca, setIngClienteMarca] = useState('');
  const [ingConcepto, setIngConcepto] = useState('Cuota Mensual TotalHIIT');
  const [ingFecha, setIngFecha] = useState('2026-06-01');
  const [ingMesPeriodo, setIngMesPeriodo] = useState<number>(6);
  const [ingAnioPeriodo, setIngAnioPeriodo] = useState<number>(2026);
  const [ingMesesAdelantados, setIngMesesAdelantados] = useState<number>(1);
  const [ingMoneda, setIngMoneda] = useState('USD');
  const [ingMonto, setIngMonto] = useState<number>(40);
  const [ingTasaUsd, setIngTasaUsd] = useState<number>(1.0);
  const [ingTasaArs, setIngTasaArs] = useState<number>(1449.58);
  const [ingMetodo, setIngMetodo] = useState('Transferencia');

  // Modal Egreso
  const [modalEgreso, setModalEgreso] = useState(false);
  const [egrCat, setEgrCat] = useState<Egreso['categoria']>('PUBLICIDAD');
  const [egrConcepto, setEgrConcepto] = useState('');
  const [egrFecha, setEgrFecha] = useState('2026-06-01');
  const [egrProv, setEgrProv] = useState('');
  const [egrMoneda, setEgrMoneda] = useState('USD');
  const [egrMonto, setEgrMonto] = useState<number>(50);
  const [egrTasaUsd, setEgrTasaUsd] = useState<number>(1.0);
  const [egrTasaArs, setEgrTasaArs] = useState<number>(1449.58);

  // Estados de Edición de Ingreso y Egreso (Requerimiento 2)
  const [ingresoEdit, setIngresoEdit] = useState<Ingreso | null>(null);
  const [egresoEdit, setEgresoEdit] = useState<Egreso | null>(null);

  // Modal Caja de Texto Copy/Paste para Email (Requerimiento 1 - Sin abrir Outlook)
  const [modalEmailBox, setModalEmailBox] = useState(false);
  const [emailDestino, setEmailDestino] = useState('');
  const [emailAlumnaNombre, setEmailAlumnaNombre] = useState('');
  const [asuntoEmail, setAsuntoEmail] = useState('');
  const [cuerpoEmail, setCuerpoEmail] = useState('');
  const [copiadoEmailCampo, setCopiadoEmailCampo] = useState<'ninguno' | 'email' | 'asunto' | 'cuerpo' | 'todo'>('ninguno');

  // Filtros Auditoría & Logs (Requerimiento 3)
  const [busquedaAuditoria, setBusquedaAuditoria] = useState('');
  const [filtroModuloAuditoria, setFiltroModuloAuditoria] = useState<string>('todos');
  const [filtroAccionAuditoria, setFiltroAccionAuditoria] = useState<string>('todas');

  // Modal Mensaje Individual
  const [modalMsg, setModalMsg] = useState(false);
  const [alumnaMsg, setAlumnaMsg] = useState<Alumna | null>(null);
  const [textoMsg, setTextoMsg] = useState('');
  const [copiado, setCopiado] = useState(false);

  // Centro de Recordatorios Masivos & Campañas (Active, Inactive & Prospects)
  const [reminderAudience, setReminderAudience] = useState<ReminderAudienceFilter>('ALL');
  const [reminderMessageMode, setReminderMessageMode] = useState<ReminderMessageMode>('PAYMENT');
  const [reminderSearchQuery, setReminderSearchQuery] = useState<string>('');
  const [filtroLoteVenc, setFiltroLoteVenc] = useState<'todos' | 'vencidas' | 'vence_hoy' | 'proximos_7d' | 'dia_especifico'>('todos');
  const [diaFiltroLote, setDiaFiltroLote] = useState<number>(1);
  const [alumnasSeleccionadas, setAlumnasSeleccionadas] = useState<Set<string>>(new Set());
  const [enviadosSesion, setEnviadosSesion] = useState<Set<string>>(new Set());
  const [modalEditarPlantilla, setModalEditarPlantilla] = useState(false);
  const [editingTemplateKind, setEditingTemplateKind] = useState<ReminderMessageMode>('PAYMENT');
  const [textoPlantillaTemp, setTextoPlantillaTemp] = useState('');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewRecipientId, setPreviewRecipientId] = useState<string>('');
  const [showBulkEmailModal, setShowBulkEmailModal] = useState(false);
  const [bulkEmailSubject, setBulkEmailSubject] = useState('');
  const [bulkEmailCopiedField, setBulkEmailCopiedField] = useState<'none' | 'emails' | 'body'>('none');
  const [showBulkWhatsAppModal, setShowBulkWhatsAppModal] = useState(false);
  const [bulkWhatsAppCopied, setBulkWhatsAppCopied] = useState(false);
  const [showProspectModal, setShowProspectModal] = useState(false);
  const [editingProspect, setEditingProspect] = useState<ProspectContact | null>(null);
  const [prospectName, setProspectName] = useState('');
  const [prospectEmail, setProspectEmail] = useState('');
  const [prospectWhatsApp, setProspectWhatsApp] = useState('');
  const [prospectCountry, setProspectCountry] = useState('');
  const [prospectNotes, setProspectNotes] = useState('');
  const [prospectFormError, setProspectFormError] = useState('');

  // Seguridad / Clave
  const [nuevaClave, setNuevaClave] = useState('');
  const [confirmarClave, setConfirmarClave] = useState('');
  const [msgSeguridad, setMsgSeguridad] = useState('');

  // ==============================================================================
  // FUNCIONES DE SOPORTE
  // ==============================================================================

  const construirMensaje = (
    plantilla: string,
    al: Alumna,
    monto: number,
    moneda: string,
    diaCobro: number,
    diasRestantes: number,
    estado: string
  ) => {
    const primerNombre = al.nombre_completo.split(' ')[0] || al.nombre_completo;
    const sim = moneda === 'EUR' ? '€' : '$';
    const montoFmt = `${sim}${monto.toLocaleString('es-ES')}`;

    let detalleEstado = '';
    if (estado === 'VENCE_HOY') {
      detalleEstado = '⚠️ Tu membresía vence hoy.';
    } else if (estado === 'VENCIDO') {
      detalleEstado = `⚠️ Tu membresía venció hace ${Math.abs(diasRestantes)} día(s).`;
    } else if (estado === 'PROXIMO') {
      detalleEstado = `⏳ Faltan ${diasRestantes} día(s) para tu fecha de renovación.`;
    } else {
      detalleEstado = `🗓️ Tu ciclo de pago habitual es el día ${diaCobro}.`;
    }

    return plantilla
      .replace(/\{nombre\}/g, primerNombre)
      .replace(/\{nombre_completo\}/g, al.nombre_completo)
      .replace(/\{monto\}/g, montoFmt)
      .replace(/\{moneda\}/g, moneda)
      .replace(/\{dia_cobro\}/g, diaCobro.toString())
      .replace(/\{dias_restantes\}/g, Math.abs(diasRestantes).toString())
      .replace(/\{estado_detalle\}/g, detalleEstado)
      .replace(/\{enlace_pago\}/g, 'https://totalhiit.net/');
  };

  const abrirModalMsg = (al: Alumna, monto: number, moneda: string, diaCobro: number, diasRestantes: number, estado: string) => {
    setAlumnaMsg(al);
    const mensaje = construirMensaje(plantillaMsg, al, monto, moneda, diaCobro, diasRestantes, estado);
    setTextoMsg(mensaje);
    setCopiado(false);
    setModalMsg(true);
  };

  // Abrir caja de texto Copy/Paste para Email (Requerimiento 1)
  const abrirModalEmailBox = (email: string, nombre: string, asunto: string, cuerpo: string) => {
    setEmailDestino(email);
    setEmailAlumnaNombre(nombre);
    setAsuntoEmail(asunto);
    setCuerpoEmail(cuerpo);
    setCopiadoEmailCampo('ninguno');
    setModalEmailBox(true);
  };

  // Acciones de Ingresos (Requerimiento 2 y 3)
  const abrirEditarIngreso = (ing: Ingreso) => {
    setIncomeFormError('');
    setIngresoEdit(ing);
    setIngTipo(ing.tipo_ingreso);
    setIngAlumnaCod(ing.alumna_codigo || '');
    setIngClienteMarca(ing.cliente_o_marca || '');
    setIngConcepto(ing.concepto);
    setIngFecha(ing.fecha_pago);
    setIngMesPeriodo(ing.mes_periodo || 6);
    setIngAnioPeriodo(ing.anio_periodo || 2026);
    setIngMesesAdelantados(1);
    setIngMoneda(ing.moneda_original);
    setIngMonto(ing.monto_original);
    setIngTasaUsd(ing.tasa_a_usd);
    setIngTasaArs(ing.tasa_a_ars);
    setIngMetodo(ing.metodo_pago || 'Transferencia');
    setModalIngreso(true);
  };

  const abrirNuevoIngreso = () => {
    setIncomeFormError('');
    setIngresoEdit(null);
    setIngTipo('CUOTA_ALUMNA');
    setIngAlumnaCod(alumnas[0]?.codigo || '');
    setIngClienteMarca('');
    setIngConcepto('Cuota Mensual TotalHIIT');
    setIngFecha(new Date().toISOString().split('T')[0]);
    setIngMesPeriodo(new Date().getMonth() + 1);
    setIngAnioPeriodo(new Date().getFullYear());
    setIngMesesAdelantados(1);
    setIngMoneda('USD');
    setIngMonto(40);
    setIngTasaUsd(1.0);
    setIngTasaArs(cotizacionLive?.usd_blue_venta || 1449.58);
    setIngMetodo('Transferencia');
    setModalIngreso(true);
  };

  const eliminarIngreso = (ing: Ingreso) => {
    if (
      window.confirm(
        `¿Seguro que deseas eliminar el ingreso de ${ing.concepto} (${ing.moneda_original} ${ing.monto_original})? Esta acción quedará registrada en Auditoría.`
      )
    ) {
      const nuevoLog: RegistroAuditoria = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        fecha_hora: new Date().toLocaleString('es-ES'),
        admin_email: adminEmail,
        modulo: 'INGRESOS',
        tipo_accion: 'ELIMINACION_INGRESO',
        detalle: `Eliminación del ingreso #${ing.id}: ${ing.concepto} (${ing.moneda_original} ${ing.monto_original})`,
        monto_previo: `${ing.moneda_original} ${ing.monto_original}`,
        monto_nuevo: '0',
      };
      const nuevosIngresos = ingresos.filter((x) => x.id !== ing.id);
      const nuevosLogs = [nuevoLog, ...logsAuditoria];

      setIngresos(nuevosIngresos);
      setLogsAuditoria(nuevosLogs);
      persistirCambioInmediato({
        ...getCurrentPayload(),
        ingresos: nuevosIngresos,
        logsAuditoria: nuevosLogs,
      });
    }
  };

  // Acciones de Egresos (Requerimiento 2 y 3)
  const abrirEditarEgreso = (egr: Egreso) => {
    setEgresoEdit(egr);
    setEgrCat(egr.categoria);
    setEgrConcepto(egr.concepto);
    setEgrFecha(egr.fecha);
    setEgrProv(egr.proveedor || '');
    setEgrMoneda(egr.moneda_original);
    setEgrMonto(egr.monto_original);
    setEgrTasaUsd(egr.tasa_a_usd);
    setEgrTasaArs(egr.tasa_a_ars);
    setModalEgreso(true);
  };

  const abrirNuevoEgreso = () => {
    setEgresoEdit(null);
    setEgrCat('PUBLICIDAD');
    setEgrConcepto('');
    setEgrFecha(new Date().toISOString().split('T')[0]);
    setEgrProv('');
    setEgrMoneda('USD');
    setEgrMonto(50);
    setEgrTasaUsd(1.0);
    setEgrTasaArs(cotizacionLive?.usd_blue_venta || 1449.58);
    setModalEgreso(true);
  };

  const eliminarEgreso = (egr: Egreso) => {
    if (
      window.confirm(
        `¿Seguro que deseas eliminar el egreso ${egr.concepto} (${egr.moneda_original} ${egr.monto_original})? Esta acción quedará registrada en Auditoría.`
      )
    ) {
      const nuevoLog: RegistroAuditoria = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        fecha_hora: new Date().toLocaleString('es-ES'),
        admin_email: adminEmail,
        modulo: 'EGRESOS',
        tipo_accion: 'ELIMINACION_EGRESO',
        detalle: `Eliminación del egreso #${egr.id}: ${egr.concepto} (${egr.moneda_original} ${egr.monto_original})`,
        monto_previo: `${egr.moneda_original} ${egr.monto_original}`,
        monto_nuevo: '0',
      };
      const nuevosEgresos = egresos.filter((x) => x.id !== egr.id);
      const nuevosLogs = [nuevoLog, ...logsAuditoria];

      setEgresos(nuevosEgresos);
      setLogsAuditoria(nuevosLogs);
      persistirCambioInmediato({
        ...getCurrentPayload(),
        egresos: nuevosEgresos,
        logsAuditoria: nuevosLogs,
      });
    }
  };

  // ==============================================================================
  // CÁLCULOS Y MEMOS
  // ==============================================================================

  // Alumnas Filtradas y Ordenadas Dinámicamente
  const alumnasFiltradas = useMemo(() => {
    const filtradas = alumnas.filter((a) => {
      const q = busquedaAlumnas.toLowerCase();
      const coincide =
        a.nombre_completo.toLowerCase().includes(q) ||
        a.codigo.toLowerCase().includes(q) ||
        (a.email || '').toLowerCase().includes(q) ||
        (a.telefono_whatsapp || '').includes(q);

      const coincPais = filtroPaisAlumnas === 'todos' || a.pais_id === Number(filtroPaisAlumnas);
      const coincMon = filtroMonedaAlumnas === 'todas' || a.moneda_preferida === filtroMonedaAlumnas;
      const coincEst =
        filtroEstadoAlumnas === 'todos' ||
        (filtroEstadoAlumnas === 'activas' && a.activa === 1) ||
        (filtroEstadoAlumnas === 'inactivas' && a.activa === 0);

      return coincide && coincPais && coincMon && coincEst;
    });

    const dir = sortDirAlumnas === 'asc' ? 1 : -1;
    return filtradas.sort((a, b) => {
      if (sortColAlumnas === 'codigo') {
        return dir * a.codigo.localeCompare(b.codigo, undefined, { numeric: true });
      }
      if (sortColAlumnas === 'nombre') {
        return dir * a.nombre_completo.localeCompare(b.nombre_completo, 'es', { sensitivity: 'base' });
      }
      if (sortColAlumnas === 'email') {
        return dir * (a.email || '').localeCompare(b.email || '', 'es', { sensitivity: 'base' });
      }
      if (sortColAlumnas === 'pais') {
        const pa = mapaPaises.get(a.pais_id)?.nombre || '';
        const pb = mapaPaises.get(b.pais_id)?.nombre || '';
        return dir * pa.localeCompare(pb, 'es', { sensitivity: 'base' });
      }
      if (sortColAlumnas === 'cuota') {
        const ca = a.cuota_mensual || 0;
        const cb = b.cuota_mensual || 0;
        return dir * (ca - cb);
      }
      if (sortColAlumnas === 'dia') {
        const da = a.dia_de_pago || 1;
        const db = b.dia_de_pago || 1;
        return dir * (da - db);
      }
      if (sortColAlumnas === 'contacto') {
        return dir * (a.telefono_whatsapp || '').localeCompare(b.telefono_whatsapp || '');
      }
      if (sortColAlumnas === 'estado') {
        return dir * ((a.activa ?? 1) - (b.activa ?? 1));
      }
      return 0;
    });
  }, [alumnas, busquedaAlumnas, filtroPaisAlumnas, filtroMonedaAlumnas, filtroEstadoAlumnas, sortColAlumnas, sortDirAlumnas, mapaPaises]);

  // Alertas de Vencimiento y Ordenamiento
  const alertasVencimiento = useMemo(() => {
    const hoy = new Date();
    const diaActual = hoy.getDate();

    const lista = alumnas.map((al) => {
      const diaCobro = al.dia_de_pago || 1;
      const diff = diaCobro - diaActual;
      let estado: 'VENCE_HOY' | 'PROXIMO' | 'VENCIDO' | 'AL_DIA' = 'AL_DIA';

      // Buscar si tiene pagos registrados (incluyendo meses adelantados)
      const pagosAlumna = ingresos.filter((i) => i.alumna_codigo === al.codigo && i.tipo_ingreso === 'CUOTA_ALUMNA');
      let ultimoMesIndex = 0;
      let ultimoMesTexto = '';
      pagosAlumna.forEach((p) => {
        const idx = (p.anio_periodo || 2026) * 12 + (p.mes_periodo || 6);
        if (idx > ultimoMesIndex) {
          ultimoMesIndex = idx;
          ultimoMesTexto = p.mes_pagado_label || `${NOMBRES_MESES[(p.mes_periodo || 6) - 1]} ${p.anio_periodo || 2026}`;
        }
      });

      const mesActualIndex = hoy.getFullYear() * 12 + (hoy.getMonth() + 1);

      if (al.activa === 0) {
        estado = 'AL_DIA';
      } else if (ultimoMesIndex > mesActualIndex) {
        estado = 'AL_DIA'; // Al día por pago de meses adelantados
      } else if (diff === 0) {
        estado = 'VENCE_HOY';
      } else if (diff > 0 && diff <= 7) {
        estado = 'PROXIMO';
      } else if (diff < 0) {
        estado = 'VENCIDO';
      }

      const montoEst = al.cuota_mensual || (al.moneda_preferida === 'ARS' ? 40000 : 40);

      return {
        alumna: al,
        pais: mapaPaises.get(al.pais_id),
        diaCobro,
        diasRestantes: diff,
        estado,
        montoEst,
        moneda: al.moneda_preferida,
        ultimoMesTexto,
      };
    });

    // Filtros de Vencimiento
    const filtradas = lista.filter((item) => {
      const q = busquedaVenc.toLowerCase();
      const matchSearch =
        item.alumna.nombre_completo.toLowerCase().includes(q) ||
        item.alumna.codigo.includes(q) ||
        (item.pais?.nombre || '').toLowerCase().includes(q);

      if (!matchSearch) return false;

      if (filtroEstadoVenc === 'urgentes') return item.estado === 'VENCE_HOY' || item.estado === 'VENCIDO';
      if (filtroEstadoVenc === 'vencido') return item.estado === 'VENCIDO';
      if (filtroEstadoVenc === 'vence_hoy') return item.estado === 'VENCE_HOY';
      if (filtroEstadoVenc === 'proximo') return item.estado === 'PROXIMO';
      if (filtroEstadoVenc === 'al_dia') return item.estado === 'AL_DIA';
      return true;
    });

    // Ordenamiento
    return filtradas.sort((a, b) => {
      if (ordenVenc === 'dia') return a.diaCobro - b.diaCobro;
      if (ordenVenc === 'nombre') return a.alumna.nombre_completo.localeCompare(b.alumna.nombre_completo);
      if (ordenVenc === 'pais') return (a.pais?.nombre || '').localeCompare(b.pais?.nombre || '');
      const p = { VENCE_HOY: 0, VENCIDO: 1, PROXIMO: 2, AL_DIA: 3 };
      return p[a.estado] - p[b.estado];
    });
  }, [alumnas, mapaPaises, busquedaVenc, filtroEstadoVenc, ordenVenc]);

  // Header Revenue KPI Calculation (Current Year default, Current Month, Last Year, Last 12 Months)
  const headerRevenueMetrics = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const cutoff12m = new Date(currentYear, now.getMonth() - 11, 1);

    const matching = ingresos.filter((inc) => {
      const parsedDate = inc.fecha_pago ? new Date(`${inc.fecha_pago}T00:00:00`) : null;
      const year = inc.anio_periodo || (parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.getFullYear() : 0);
      const month = inc.mes_periodo || (parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.getMonth() + 1 : 0);

      if (revenuePeriod === 'current_year') {
        return year === currentYear;
      }
      if (revenuePeriod === 'current_month') {
        return year === currentYear && month === currentMonth;
      }
      if (revenuePeriod === 'last_year') {
        return year === currentYear - 1;
      }
      // last_12_months
      const recordDate = year && month ? new Date(year, month - 1, 1) : parsedDate;
      return Boolean(recordDate && recordDate >= cutoff12m && recordDate <= now);
    });

    const totalUsd = matching.reduce((acc, inc) => acc + (inc.usd_equivalente || 0), 0);
    return {
      totalUsd,
      count: matching.length,
    };
  }, [ingresos, revenuePeriod]);

  // Unified Recipients Directory for Reminders & Campaigns (Active, Inactive, and Prospects)
  const allReminderRecipients = useMemo<ReminderRecipient[]>(() => {
    const list: ReminderRecipient[] = [];

    // 1. Active students (with billing cycle info from alertasVencimiento)
    for (const item of alertasVencimiento) {
      if (item.alumna.activa !== 1) continue;
      const al = item.alumna;
      list.push({
        id: `student:${al.codigo}`,
        audience: 'ACTIVE',
        codeOrTag: al.codigo,
        fullName: al.nombre_completo,
        firstName: al.nombre_completo.split(' ')[0] || al.nombre_completo,
        email: al.email,
        whatsapp: al.telefono_whatsapp,
        countryLabel: item.pais ? `${item.pais.bandera} ${item.pais.nombre}` : '🌍 —',
        billingDay: item.diaCobro,
        amount: item.montoEst,
        currency: item.moneda,
        daysRemaining: item.diasRestantes,
        dueStatus: item.estado,
        studentRef: al,
      });
    }

    // 2. Inactive students (for reactivation & promotions)
    for (const al of alumnas) {
      if (al.activa !== 0) continue;
      const pais = mapaPaises.get(al.pais_id);
      list.push({
        id: `student:${al.codigo}`,
        audience: 'INACTIVE',
        codeOrTag: al.codigo,
        fullName: al.nombre_completo,
        firstName: al.nombre_completo.split(' ')[0] || al.nombre_completo,
        email: al.email,
        whatsapp: al.telefono_whatsapp,
        countryLabel: pais ? `${pais.bandera} ${pais.nombre}` : '🌍 —',
        billingDay: al.dia_de_pago,
        amount: al.cuota_mensual,
        currency: al.moneda_preferida,
        studentRef: al,
      });
    }

    // 3. Prospects from unactivated trial/registration forms (fichas not in roster)
    const seenProspectKeys = new Set<string>();
    for (const reg of fichas) {
      if (isRegistrationInRoster(reg, alumnas)) continue;
      const key = normalizeText(reg.email) || extractPhoneTail(reg.telefono_whatsapp) || reg.id;
      if (key && seenProspectKeys.has(key)) continue;
      if (key) seenProspectKeys.add(key);

      const fullName = (reg.nombre_completo || `${reg.nombre || ''} ${reg.apellido || ''}`).trim() || 'Sin nombre';
      list.push({
        id: `form:${reg.id}`,
        audience: 'PROSPECT',
        codeOrTag: 'FORM',
        fullName,
        firstName: (reg.nombre || fullName.split(' ')[0] || fullName).trim(),
        email: reg.email,
        whatsapp: reg.telefono_whatsapp,
        countryLabel: reg.localidad_pais || '🌎 Formulario',
        source: 'TRIAL_FORM',
        notes: reg.objetivo_principal,
      });
    }

    // 4. Manually added prospects by Valentina / Admins
    for (const prospect of prospects) {
      list.push({
        id: `prospect:${prospect.id}`,
        audience: 'PROSPECT',
        codeOrTag: 'LEAD',
        fullName: prospect.fullName,
        firstName: prospect.fullName.split(' ')[0] || prospect.fullName,
        email: prospect.email,
        whatsapp: prospect.whatsapp,
        countryLabel: prospect.countryName || '🌎 Manual',
        source: prospect.source,
        notes: prospect.notes,
        prospectRef: prospect,
      });
    }

    return list;
  }, [alertasVencimiento, alumnas, mapaPaises, fichas, prospects]);

  const audienceCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let prospect = 0;
    for (const rec of allReminderRecipients) {
      if (rec.audience === 'ACTIVE') active += 1;
      else if (rec.audience === 'INACTIVE') inactive += 1;
      else prospect += 1;
    }
    return { all: allReminderRecipients.length, active, inactive, prospect };
  }, [allReminderRecipients]);

  // Filtered & Sorted Recipients for Reminders & Campaigns
  const filteredReminderRecipients = useMemo(() => {
    const query = normalizeText(reminderSearchQuery);
    const filtered = allReminderRecipients.filter((rec) => {
      if (reminderAudience !== 'ALL' && rec.audience !== reminderAudience) return false;

      if (reminderAudience === 'ACTIVE') {
        if (filtroLoteVenc === 'vencidas' && rec.dueStatus !== 'VENCIDO') return false;
        if (filtroLoteVenc === 'vence_hoy' && rec.dueStatus !== 'VENCE_HOY') return false;
        if (filtroLoteVenc === 'proximos_7d' && rec.dueStatus !== 'PROXIMO') return false;
        if (filtroLoteVenc === 'dia_especifico' && rec.billingDay !== Number(diaFiltroLote)) return false;
      }

      if (query) {
        const hay = `${rec.fullName} ${rec.codeOrTag} ${rec.email || ''} ${rec.whatsapp || ''} ${rec.countryLabel} ${rec.notes || ''}`;
        if (!normalizeText(hay).includes(query)) return false;
      }
      return true;
    });

    const dir = sortDirRecordatorios === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sortColRecordatorios === 'codigo') {
        return dir * a.codeOrTag.localeCompare(b.codeOrTag, undefined, { numeric: true });
      }
      if (sortColRecordatorios === 'nombre') {
        return dir * a.fullName.localeCompare(b.fullName, 'es', { sensitivity: 'base' });
      }
      if (sortColRecordatorios === 'pais') {
        return dir * a.countryLabel.localeCompare(b.countryLabel, 'es', { sensitivity: 'base' });
      }
      if (sortColRecordatorios === 'diaCobro') {
        return dir * ((a.billingDay ?? 99) - (b.billingDay ?? 99));
      }
      if (sortColRecordatorios === 'cuota') {
        return dir * ((a.amount ?? 0) - (b.amount ?? 0));
      }
      if (sortColRecordatorios === 'estadoVencimiento') {
        const rank = (r: ReminderRecipient) => {
          if (r.audience === 'PROSPECT') return 5;
          if (r.audience === 'INACTIVE') return 4;
          const p = { VENCE_HOY: 0, VENCIDO: 1, PROXIMO: 2, AL_DIA: 3 };
          return r.dueStatus ? p[r.dueStatus] : 3;
        };
        return dir * (rank(a) - rank(b));
      }
      if (sortColRecordatorios === 'estadoEnvio') {
        const ea = enviadosSesion.has(a.id) ? 1 : 0;
        const eb = enviadosSesion.has(b.id) ? 1 : 0;
        return dir * (ea - eb);
      }
      return 0;
    });
  }, [
    allReminderRecipients,
    reminderAudience,
    reminderSearchQuery,
    filtroLoteVenc,
    diaFiltroLote,
    sortColRecordatorios,
    sortDirRecordatorios,
    enviadosSesion,
  ]);

  // Sync bulk selection whenever visible audience list changes
  useEffect(() => {
    const ids = new Set<string>();
    filteredReminderRecipients.forEach((item) => ids.add(item.id));
    setAlumnasSeleccionadas(ids);
  }, [filteredReminderRecipients]);

  const buildCampaignMessage = (
    recipient: ReminderRecipient,
    mode: ReminderMessageMode = reminderMessageMode
  ): string => {
    if (mode === 'PAYMENT' && recipient.audience === 'ACTIVE' && recipient.studentRef) {
      return construirMensaje(
        plantillaMsg,
        recipient.studentRef,
        recipient.amount || 40,
        recipient.currency || 'USD',
        recipient.billingDay || 1,
        recipient.daysRemaining ?? 0,
        recipient.dueStatus || 'AL_DIA'
      );
    }
    const baseTemplate = mode === 'PROMO' ? promoTemplate : plantillaMsg;
    return baseTemplate
      .replace(/\{nombre\}/g, recipient.firstName)
      .replace(/\{nombre_completo\}/g, recipient.fullName)
      .replace(/\{monto\}/g, recipient.amount ? `${recipient.currency === 'EUR' ? '€' : '$'}${recipient.amount.toLocaleString('es-ES')}` : '')
      .replace(/\{moneda\}/g, recipient.currency || '')
      .replace(/\{dia_cobro\}/g, recipient.billingDay ? String(recipient.billingDay) : '')
      .replace(/\{dias_restantes\}/g, recipient.daysRemaining !== undefined ? String(Math.abs(recipient.daysRemaining)) : '')
      .replace(/\{estado_detalle\}/g, '')
      .replace(/\{enlace_pago\}/g, 'https://totalhiit.net/');
  };

  const buildGenericBroadcastMessage = (mode: ReminderMessageMode = reminderMessageMode): string => {
    const baseTemplate = mode === 'PROMO' ? promoTemplate : plantillaMsg;
    return baseTemplate
      .replace(/\{nombre\}/g, 'amiga')
      .replace(/\{nombre_completo\}/g, 'comunidad TotalHIIT')
      .replace(/\{monto\}/g, 'tu cuota')
      .replace(/\{moneda\}/g, '')
      .replace(/\{dia_cobro\}/g, 'habitual')
      .replace(/\{dias_restantes\}/g, '')
      .replace(/\{estado_detalle\}/g, '')
      .replace(/\{enlace_pago\}/g, 'https://totalhiit.net/');
  };

  const handleDeleteProspect = (prospect: ProspectContact) => {
    if (!window.confirm(`¿Eliminar al cliente potencial "${prospect.fullName}" de tu lista?`)) return;
    const updatedProspects = prospects.filter((p) => p.id !== prospect.id);
    setProspects(updatedProspects);
    persistirCambioInmediato({
      ...getCurrentPayload(),
      prospects: updatedProspects,
    });
  };

  // Ingresos Filtrados
  const ingresosFiltrados = useMemo(() => {
    const filtrados = ingresos.filter((i) => {
      const cuotaLabel =
        i.mes_pagado_label?.trim() ||
        (i.mes_periodo ? `${NOMBRES_MESES[i.mes_periodo - 1]} ${i.anio_periodo}` : '');
      const mesStr = `${i.anio_periodo}-${String(i.mes_periodo).padStart(2, '0')}`;
      const matchMes =
        filtroIngMes === 'todos' ||
        cuotaLabel === filtroIngMes ||
        cuotaLabel.toLowerCase() === filtroIngMes.toLowerCase() ||
        mesStr === filtroIngMes ||
        i.fecha_pago.startsWith(filtroIngMes);
      const matchMon = filtroIngMoneda === 'todas' || i.moneda_original === filtroIngMoneda;
      const matchTipo = filtroIngTipo === 'todos' || i.tipo_ingreso === filtroIngTipo;

      let matchCodigo = true;
      if (filtroIngCodigo !== 'todos') {
        matchCodigo = i.alumna_codigo === filtroIngCodigo;
      }

      let matchAlumna = true;
      if (filtroIngAlumna !== 'todas') {
        matchAlumna = i.alumna_codigo === filtroIngAlumna;
      }

      let matchPais = true;
      if (filtroIngPais !== 'todos') {
        if (i.alumna_codigo) {
          const al = alumnas.find((a) => a.codigo === i.alumna_codigo);
          matchPais = al ? al.pais_id === Number(filtroIngPais) : false;
        } else {
          matchPais = false;
        }
      }

      const q = busquedaIngresos.toLowerCase();
      const matchBusqueda =
        i.concepto.toLowerCase().includes(q) ||
        (i.cliente_o_marca || '').toLowerCase().includes(q) ||
        (i.alumna_codigo || '').toLowerCase().includes(q);

      return matchMes && matchMon && matchTipo && matchCodigo && matchAlumna && matchPais && matchBusqueda;
    });

    const dir = sortDirIngresos === 'asc' ? 1 : -1;
    return filtrados.sort((a, b) => {
      if (sortColIngresos === 'fecha') {
        return dir * (a.fecha_pago || '').localeCompare(b.fecha_pago || '');
      }
      if (sortColIngresos === 'cuota_pagada') {
        const ka = (a.anio_periodo || 2026) * 100 + (a.mes_periodo || 1);
        const kb = (b.anio_periodo || 2026) * 100 + (b.mes_periodo || 1);
        return dir * (ka - kb);
      }
      if (sortColIngresos === 'tipo') {
        return dir * (a.tipo_ingreso || '').localeCompare(b.tipo_ingreso || '');
      }
      if (sortColIngresos === 'alumna_o_marca') {
        const nomA = a.alumna_codigo ? (alumnas.find((x) => x.codigo === a.alumna_codigo)?.nombre_completo || a.alumna_codigo) : (a.cliente_o_marca || '');
        const nomB = b.alumna_codigo ? (alumnas.find((x) => x.codigo === b.alumna_codigo)?.nombre_completo || b.alumna_codigo) : (b.cliente_o_marca || '');
        return dir * nomA.localeCompare(nomB, 'es', { sensitivity: 'base' });
      }
      if (sortColIngresos === 'concepto') {
        return dir * (a.concepto || '').localeCompare(b.concepto || '', 'es', { sensitivity: 'base' });
      }
      if (sortColIngresos === 'monto_original') {
        return dir * ((a.monto_original || 0) - (b.monto_original || 0));
      }
      if (sortColIngresos === 'usd_equiv') {
        return dir * ((a.usd_equivalente || 0) - (b.usd_equivalente || 0));
      }
      if (sortColIngresos === 'ars_equiv') {
        return dir * ((a.ars_equivalente || 0) - (b.ars_equivalente || 0));
      }
      return 0;
    });
  }, [ingresos, filtroIngMes, filtroIngMoneda, filtroIngTipo, filtroIngCodigo, filtroIngAlumna, filtroIngPais, busquedaIngresos, alumnas, sortColIngresos, sortDirIngresos]);

  // Totales Ingresos Filtrados
  const totalesIngresosFiltrados = useMemo(() => {
    const usd = ingresosFiltrados.reduce((acc, i) => acc + (i.usd_equivalente || 0), 0);
    const ars = ingresosFiltrados.reduce((acc, i) => acc + (i.ars_equivalente || 0), 0);
    return { usd, ars, cantidad: ingresosFiltrados.length };
  }, [ingresosFiltrados]);

  // Egresos Filtrados y Ordenados Dinámicamente
  const egresosFiltrados = useMemo(() => {
    const filtrados = egresos.filter((e) => {
      const mesStr = `${e.anio_periodo}-${String(e.mes_periodo).padStart(2, '0')}`;
      const matchMes = filtroEgrMes === 'todos' || mesStr === filtroEgrMes || e.fecha.startsWith(filtroEgrMes);
      const matchMon = filtroEgrMoneda === 'todas' || e.moneda_original === filtroEgrMoneda;
      const matchCat = filtroEgrCat === 'todas' || e.categoria === filtroEgrCat;

      const q = busquedaEgresos.toLowerCase();
      const matchBusqueda =
        e.concepto.toLowerCase().includes(q) ||
        (e.proveedor || '').toLowerCase().includes(q);

      return matchMes && matchMon && matchCat && matchBusqueda;
    });

    const dir = sortDirEgresos === 'asc' ? 1 : -1;
    return filtrados.sort((a, b) => {
      if (sortColEgresos === 'fecha') {
        return dir * (a.fecha || '').localeCompare(b.fecha || '');
      }
      if (sortColEgresos === 'categoria') {
        return dir * (a.categoria || '').localeCompare(b.categoria || '');
      }
      if (sortColEgresos === 'concepto') {
        return dir * (a.concepto || '').localeCompare(b.concepto || '', 'es', { sensitivity: 'base' });
      }
      if (sortColEgresos === 'proveedor') {
        return dir * (a.proveedor || '').localeCompare(b.proveedor || '', 'es', { sensitivity: 'base' });
      }
      if (sortColEgresos === 'monto_original') {
        return dir * ((a.monto_original || 0) - (b.monto_original || 0));
      }
      if (sortColEgresos === 'usd_equiv') {
        return dir * ((a.usd_equivalente || 0) - (b.usd_equivalente || 0));
      }
      return 0;
    });
  }, [egresos, filtroEgrMes, filtroEgrMoneda, filtroEgrCat, busquedaEgresos, sortColEgresos, sortDirEgresos]);

  // Totales Egresos Filtrados
  const totalesEgresosFiltrados = useMemo(() => {
    const usd = egresosFiltrados.reduce((acc, e) => acc + (e.usd_equivalente || 0), 0);
    const ars = egresosFiltrados.reduce((acc, e) => acc + (e.ars_equivalente || 0), 0);
    return { usd, ars, cantidad: egresosFiltrados.length };
  }, [egresosFiltrados]);

  // Métricas del Dashboard con Filtros y Gráficos Visuales
  const dashboardData = useMemo(() => {
    // Filtrar Ingresos para Dashboard
    const ings = ingresos.filter((i) => {
      const mesStr = `${i.anio_periodo}-${String(i.mes_periodo).padStart(2, '0')}`;
      const matchMes = dashFiltroMes === 'todos' || mesStr === dashFiltroMes || i.fecha_pago.startsWith(dashFiltroMes);
      const matchTipo = dashFiltroTipo === 'todos' || i.tipo_ingreso === dashFiltroTipo;

      let matchPais = true;
      if (dashFiltroPais !== 'todos') {
        if (i.alumna_codigo) {
          const al = alumnas.find((a) => a.codigo === i.alumna_codigo);
          matchPais = al ? al.pais_id === Number(dashFiltroPais) : false;
        } else {
          matchPais = false;
        }
      }

      let matchMon = true;
      if (dashFiltroMoneda !== 'consolidado_usd' && dashFiltroMoneda !== 'consolidado_ars') {
        matchMon = i.moneda_original === dashFiltroMoneda;
      }

      return matchMes && matchTipo && matchPais && matchMon;
    });

    // Filtrar Egresos para Dashboard
    const egrs = egresos.filter((e) => {
      const mesStr = `${e.anio_periodo}-${String(e.mes_periodo).padStart(2, '0')}`;
      const matchMes = dashFiltroMes === 'todos' || mesStr === dashFiltroMes || e.fecha.startsWith(dashFiltroMes);
      const matchCat = dashFiltroCatEgreso === 'todas' || e.categoria === dashFiltroCatEgreso;

      let matchMon = true;
      if (dashFiltroMoneda !== 'consolidado_usd' && dashFiltroMoneda !== 'consolidado_ars') {
        matchMon = e.moneda_original === dashFiltroMoneda;
      }

      return matchMes && matchCat && matchMon;
    });

    const totalIngresosUSD = ings.reduce((acc, i) => acc + (i.usd_equivalente || 0), 0);
    const totalIngresosARS = ings.reduce((acc, i) => acc + (i.ars_equivalente || 0), 0);
    const totalEgresosUSD = egrs.reduce((acc, e) => acc + (e.usd_equivalente || 0), 0);
    const totalEgresosARS = egrs.reduce((acc, e) => acc + (e.ars_equivalente || 0), 0);

    const gananciaNetaUSD = totalIngresosUSD - totalEgresosUSD;
    const gananciaNetaARS = totalIngresosARS - totalEgresosARS;

    const margenEbitdaUSD = totalIngresosUSD > 0 ? (gananciaNetaUSD / totalIngresosUSD) * 100 : 0;

    // Ingresos por Tipo
    const tipos = [
      { id: 'CUOTA_ALUMNA', label: 'Cuotas de Alumnas', color: 'bg-rose-600' },
      { id: 'CONTRATACION_APP', label: 'Contrataciones App', color: 'bg-purple-600' },
      { id: 'COLABORACION_MARCA', label: 'Colaboraciones Marcas', color: 'bg-blue-600' },
      { id: 'OTRO_INGRESO', label: 'Otros Ingresos', color: 'bg-amber-600' },
    ];

    const ingresosPorTipo = tipos.map((t) => {
      const match = ings.filter((i) => i.tipo_ingreso === t.id);
      const usd = match.reduce((acc, i) => acc + (i.usd_equivalente || 0), 0);
      const ars = match.reduce((acc, i) => acc + (i.ars_equivalente || 0), 0);
      const pct = totalIngresosUSD > 0 ? Math.round((usd / totalIngresosUSD) * 100) : 0;
      return { ...t, usd, ars, count: match.length, pct };
    });

    // Ingresos por País
    const mapPaisesUSD = new Map<number, { usd: number; ars: number; count: number }>();
    ings.forEach((i) => {
      let pId = 1;
      if (i.alumna_codigo) {
        const al = alumnas.find((a) => a.codigo === i.alumna_codigo);
        if (al) pId = al.pais_id;
      }
      const cur = mapPaisesUSD.get(pId) || { usd: 0, ars: 0, count: 0 };
      mapPaisesUSD.set(pId, {
        usd: cur.usd + (i.usd_equivalente || 0),
        ars: cur.ars + (i.ars_equivalente || 0),
        count: cur.count + 1,
      });
    });

    const ingresosPorPais = Array.from(mapPaisesUSD.entries()).map(([pId, data]) => {
      const p = mapaPaises.get(pId);
      const pct = totalIngresosUSD > 0 ? Math.round((data.usd / totalIngresosUSD) * 100) : 0;
      return {
        paisId: pId,
        nombre: p ? p.nombre : 'Internacional',
        bandera: p ? p.bandera : '🌍',
        usd: data.usd,
        ars: data.ars,
        count: data.count,
        pct,
      };
    }).sort((a, b) => b.usd - a.usd);

    // Egresos por Categoría
    const catsEgreso = [
      { id: 'PUBLICIDAD', label: 'Publicidad (Meta/Google)', color: 'bg-red-500' },
      { id: 'IMPUESTOS', label: 'Impuestos & Tasas', color: 'bg-amber-500' },
      { id: 'EQUIPOS', label: 'Reposición Equipos / Suministros', color: 'bg-cyan-600' },
      { id: 'SOFTWARE_HOSTING', label: 'Software, Hosting & Video', color: 'bg-indigo-600' },
      { id: 'OTRO_EGRESO', label: 'Otros Gastos', color: 'bg-stone-500' },
    ];

    const egresosPorCategoria = catsEgreso.map((c) => {
      const match = egrs.filter((e) => e.categoria === c.id);
      const usd = match.reduce((acc, e) => acc + (e.usd_equivalente || 0), 0);
      const ars = match.reduce((acc, e) => acc + (e.ars_equivalente || 0), 0);
      const pct = totalEgresosUSD > 0 ? Math.round((usd / totalEgresosUSD) * 100) : 0;
      return { ...c, usd, ars, count: match.length, pct };
    });

    const ticketPromedioUSD = ings.length > 0 ? totalIngresosUSD / ings.length : 36.8;

    return {
      totalIngresosUSD,
      totalIngresosARS,
      totalEgresosUSD,
      totalEgresosARS,
      gananciaNetaUSD,
      gananciaNetaARS,
      margenEbitdaUSD,
      ingresosPorTipo,
      ingresosPorPais,
      egresosPorCategoria,
      ticketPromedioUSD,
      cantidadIngresos: ings.length,
      cantidadEgresos: egrs.length,
    };
  }, [ingresos, egresos, alumnas, mapaPaises, dashFiltroMes, dashFiltroMoneda, dashFiltroPais, dashFiltroTipo, dashFiltroCatEgreso]);

  // Auditoría Filtrada (Requerimiento 3)
  const logsAuditoriaFiltrados = useMemo(() => {
    return logsAuditoria.filter((log) => {
      const q = busquedaAuditoria.toLowerCase();
      const matchBusqueda =
        log.detalle.toLowerCase().includes(q) ||
        log.admin_email.toLowerCase().includes(q) ||
        log.tipo_accion.toLowerCase().includes(q);

      const matchModulo = filtroModuloAuditoria === 'todos' || log.modulo === filtroModuloAuditoria;
      const matchAccion = filtroAccionAuditoria === 'todas' || log.tipo_accion === filtroAccionAuditoria;

      return matchBusqueda && matchModulo && matchAccion;
    });
  }, [logsAuditoria, busquedaAuditoria, filtroModuloAuditoria, filtroAccionAuditoria]);

  // ==============================================================================
  // FUNCIONES DE EXPORTACIÓN A EXCEL Y PDF (REQUERIMIENTO 4)
  // ==============================================================================

  const exportarAlumnasExcel = () => {
    const columnas = ['Código', 'Nombre Completo', 'Email', 'Teléfono WhatsApp', 'País', 'Moneda', 'Cuota Pactada', 'Día Cobro', 'Estado', 'Notas'];
    const filas = alumnasFiltradas.map((a) => {
      const p = mapaPaises.get(a.pais_id);
      return [
        a.codigo,
        a.nombre_completo,
        a.email || '—',
        a.telefono_whatsapp || '—',
        p?.nombre || '—',
        a.moneda_preferida,
        a.cuota_mensual,
        a.dia_de_pago || 1,
        a.activa === 1 ? 'Activa' : 'Inactiva',
        a.notas || '',
      ];
    });
    exportarAExcel('TotalHIIT_Alumnas', 'Padrón Oficial de Alumnas', columnas, filas);
  };

  const exportarAlumnasPDF = () => {
    const columnas = ['Código', 'Nombre Completo', 'Email', 'Teléfono', 'País', 'Moneda', 'Cuota', 'Día', 'Estado'];
    const filas = alumnasFiltradas.map((a) => {
      const p = mapaPaises.get(a.pais_id);
      return [
        a.codigo,
        a.nombre_completo,
        a.email || '—',
        a.telefono_whatsapp || '—',
        p?.nombre || '—',
        a.moneda_preferida,
        `${a.moneda_preferida === 'EUR' ? '€' : '$'}${a.cuota_mensual}`,
        `Día ${a.dia_de_pago || 1}`,
        a.activa === 1 ? 'Activa' : 'Inactiva',
      ];
    });
    exportarAPDF(
      'Padrón Oficial de Alumnas TotalHIIT',
      `Reporte con ${alumnasFiltradas.length} alumnas registradas`,
      columnas,
      filas,
      [
        { etiqueta: 'Total Alumnas', valor: String(alumnasFiltradas.length) },
        { etiqueta: 'Activas', valor: String(alumnasFiltradas.filter((x) => x.activa === 1).length) },
        { etiqueta: 'Inactivas', valor: String(alumnasFiltradas.filter((x) => x.activa === 0).length) },
      ]
    );
  };

  const exportarVencimientosExcel = () => {
    const columnas = ['Código', 'Alumna', 'País', 'Día de Cobro', 'Cuota Estimada', 'Moneda', 'Días Restantes', 'Estado Vencimiento', 'Último Pago'];
    const filas = alertasVencimiento.map((item) => [
      item.alumna.codigo,
      item.alumna.nombre_completo,
      item.pais?.nombre || '—',
      item.diaCobro,
      item.montoEst,
      item.moneda,
      item.diasRestantes,
      item.estado,
      item.ultimoMesTexto || 'Pendiente',
    ]);
    exportarAExcel('TotalHIIT_Vencimientos', 'Ciclos de Cobro y Vencimientos', columnas, filas);
  };

  const exportarVencimientosPDF = () => {
    const columnas = ['Cód', 'Alumna', 'País', 'Día Cobro', 'Cuota', 'Estado', 'Último Período Pagado'];
    const filas = alertasVencimiento.map((item) => [
      item.alumna.codigo,
      item.alumna.nombre_completo,
      item.pais?.nombre || '—',
      `Día ${item.diaCobro}`,
      `${item.moneda === 'EUR' ? '€' : '$'}${item.montoEst}`,
      item.estado === 'VENCE_HOY' ? 'VENCE HOY' : item.estado === 'VENCIDO' ? `VENCIDO (${Math.abs(item.diasRestantes)}d)` : item.estado === 'PROXIMO' ? `PRÓXIMO (${item.diasRestantes}d)` : 'AL DÍA',
      item.ultimoMesTexto || 'Sin registro',
    ]);
    exportarAPDF(
      'Reporte de Vencimientos y Ciclos de Cobro',
      `Monitoreo de cobranzas y membresías activas`,
      columnas,
      filas,
      [
        { etiqueta: 'Total Alumnas', valor: String(alertasVencimiento.length) },
        { etiqueta: 'Vence Hoy / Vencidas', valor: String(alertasVencimiento.filter((x) => x.estado === 'VENCE_HOY' || x.estado === 'VENCIDO').length) },
        { etiqueta: 'Próximas (7 días)', valor: String(alertasVencimiento.filter((x) => x.estado === 'PROXIMO').length) },
      ]
    );
  };

  const exportarIngresosExcel = () => {
    const columnas = ['ID', 'Fecha Cobro', 'Cuota Pagada', 'Tipo Ingreso', 'Alumna / Marca', 'Concepto', 'Moneda', 'Monto Original', 'Equiv USD', 'Equiv ARS', 'Método'];
    const filas = ingresosFiltrados.map((i) => [
      i.id,
      i.fecha_pago,
      i.mes_pagado_label || `${i.mes_periodo || ''}/${i.anio_periodo || ''}`,
      i.tipo_ingreso,
      i.alumna_codigo || i.cliente_o_marca || '—',
      i.concepto,
      i.moneda_original,
      i.monto_original,
      i.usd_equivalente,
      i.ars_equivalente,
      i.metodo_pago,
    ]);
    exportarAExcel('TotalHIIT_Ingresos', 'Libro Oficial de Ingresos', columnas, filas);
  };

  const exportarIngresosPDF = () => {
    const columnas = ['Fecha', 'Cuota Pagada', 'Tipo', 'Detalle / Alumna', 'Monto Original', 'Equiv USD', 'Equiv ARS'];
    const filas = ingresosFiltrados.map((i) => [
      i.fecha_pago,
      i.mes_pagado_label || `${i.mes_periodo}/${i.anio_periodo}`,
      i.tipo_ingreso === 'CUOTA_ALUMNA' ? 'Cuota' : i.tipo_ingreso === 'CONTRATACION_APP' ? 'App' : i.tipo_ingreso === 'COLABORACION_MARCA' ? 'Marca' : 'Otro',
      i.concepto,
      `${i.moneda_original === 'EUR' ? '€' : '$'}${i.monto_original} ${i.moneda_original}`,
      `$${i.usd_equivalente.toFixed(2)}`,
      `$${i.ars_equivalente.toLocaleString('es-ES', { maximumFractionDigits: 0 })}`,
    ]);
    exportarAPDF(
      'Libro Oficial de Ingresos TotalHIIT',
      `Reporte financiero filtrado (${ingresosFiltrados.length} operaciones)`,
      columnas,
      filas,
      [
        { etiqueta: 'Total Operaciones', valor: String(ingresosFiltrados.length) },
        { etiqueta: 'Total USD', valor: `$${totalesIngresosFiltrados.usd.toFixed(2)} USD` },
        { etiqueta: 'Total ARS', valor: `$${totalesIngresosFiltrados.ars.toLocaleString('es-ES', { maximumFractionDigits: 0 })} ARS` },
      ]
    );
  };

  const exportarEgresosExcel = () => {
    const columnas = ['ID', 'Fecha', 'Período', 'Categoría', 'Concepto', 'Proveedor', 'Moneda', 'Monto Original', 'Equiv USD', 'Equiv ARS'];
    const filas = egresosFiltrados.map((e) => [
      e.id,
      e.fecha,
      `${e.mes_periodo || ''}/${e.anio_periodo || ''}`,
      e.categoria,
      e.concepto,
      e.proveedor || '—',
      e.moneda_original,
      e.monto_original,
      e.usd_equivalente,
      e.ars_equivalente,
    ]);
    exportarAExcel('TotalHIIT_Egresos', 'Libro de Egresos y Gastos', columnas, filas);
  };

  const exportarEgresosPDF = () => {
    const columnas = ['Fecha', 'Categoría', 'Concepto', 'Proveedor', 'Monto Original', 'Equiv USD', 'Equiv ARS'];
    const filas = egresosFiltrados.map((e) => [
      e.fecha,
      e.categoria,
      e.concepto,
      e.proveedor || '—',
      `${e.moneda_original === 'EUR' ? '€' : '$'}${e.monto_original} ${e.moneda_original}`,
      `$${e.usd_equivalente.toFixed(2)}`,
      `$${e.ars_equivalente.toLocaleString('es-ES', { maximumFractionDigits: 0 })}`,
    ]);
    exportarAPDF(
      'Libro de Egresos Operativos TotalHIIT',
      `Reporte de gastos y egresos (${egresosFiltrados.length} partidas)`,
      columnas,
      filas,
      [
        { etiqueta: 'Total Gastos', valor: String(egresosFiltrados.length) },
        { etiqueta: 'Total USD', valor: `$${totalesEgresosFiltrados.usd.toFixed(2)} USD` },
        { etiqueta: 'Total ARS', valor: `$${totalesEgresosFiltrados.ars.toLocaleString('es-ES', { maximumFractionDigits: 0 })} ARS` },
      ]
    );
  };

  const exportarAuditoriaExcel = () => {
    const columnas = ['Fecha y Hora', 'Admin Responsable', 'Módulo', 'Acción', 'Detalle Operación', 'Valor Previo', 'Valor Nuevo'];
    const filas = logsAuditoriaFiltrados.map((l) => [
      l.fecha_hora,
      l.admin_email,
      l.modulo,
      l.tipo_accion,
      l.detalle,
      l.monto_previo || '—',
      l.monto_nuevo || '—',
    ]);
    exportarAExcel('TotalHIIT_Auditoria_Logs', 'Auditoría y Logs del Sistema (Solo Lectura)', columnas, filas);
  };

  const exportarAuditoriaPDF = () => {
    const columnas = ['Fecha / Hora', 'Admin', 'Módulo', 'Acción', 'Detalle Operación', 'Valor Previo', 'Valor Nuevo'];
    const filas = logsAuditoriaFiltrados.map((l) => [
      l.fecha_hora,
      l.admin_email,
      l.modulo,
      l.tipo_accion,
      l.detalle,
      l.monto_previo || '—',
      l.monto_nuevo || '—',
    ]);
    exportarAPDF(
      'Registro Oficial de Auditoría y Seguridad',
      `Historial inmutable de modificaciones y eliminaciones (${logsAuditoriaFiltrados.length} registros)`,
      columnas,
      filas,
      [
        { etiqueta: 'Total Eventos', valor: String(logsAuditoriaFiltrados.length) },
        { etiqueta: 'Ediciones', valor: String(logsAuditoriaFiltrados.filter((x) => x.tipo_accion.startsWith('EDICION')).length) },
        { etiqueta: 'Eliminaciones', valor: String(logsAuditoriaFiltrados.filter((x) => x.tipo_accion.startsWith('ELIMINACION')).length) },
        { etiqueta: 'Cambios Cuota', valor: String(logsAuditoriaFiltrados.filter((x) => x.tipo_accion === 'CAMBIO_CUOTA_ALUMNA').length) },
      ]
    );
  };

  // Pending student registrations (not yet validated/linked in roster)
  const fichasPendientesValidacion = useMemo(() => {
    return fichas.filter((f) => !isRegistrationInRoster(f, alumnas));
  }, [fichas, alumnas]);

  // Group all registrations by resolved student code (versioned medical history, current record first)
  const studentRegistrationsMap = useMemo(() => {
    const map = new Map<string, FichaRegistro[]>();
    for (const registration of fichas) {
      const code = resolveRegistrationStudentCode(registration, alumnas);
      if (!code) continue;
      const list = map.get(code) || [];
      list.push(registration);
      map.set(code, list);
    }
    for (const [code, list] of map.entries()) {
      list.sort((a, b) => {
        if (a.is_current_record === true && b.is_current_record !== true) return -1;
        if (b.is_current_record === true && a.is_current_record !== true) return 1;
        if (a.is_current_record === false && b.is_current_record !== false) return 1;
        if (b.is_current_record === false && a.is_current_record !== false) return -1;
        return b.id.localeCompare(a.id);
      });
      map.set(code, list);
    }
    return map;
  }, [fichas, alumnas]);

  // Smart candidate matches when validating a registration form (active & inactive students)
  const validationCandidates = useMemo(() => {
    if (!validatingRegistration) return [];
    return findCandidateStudents(validatingRegistration, alumnas);
  }, [validatingRegistration, alumnas]);

  // Memos y Exportaciones de Fichas de Alumnas (Google Form Integrado)
  const fichasFiltradas = useMemo(() => {
    const filtradas = fichas.filter((f) => {
      const q = busquedaFichas.toLowerCase();
      const matchBusqueda =
        f.nombre_completo.toLowerCase().includes(q) ||
        (f.apodo || '').toLowerCase().includes(q) ||
        f.email.toLowerCase().includes(q) ||
        f.telefono_whatsapp.includes(q) ||
        f.localidad_pais.toLowerCase().includes(q);

      const matchObj = filtroObjetivoFichas === 'todos' || f.objetivo_principal === filtroObjetivoFichas;

      const yaEnPadron = isRegistrationInRoster(f, alumnas);
      if (filtroEstadoFichas === 'pendientes' && yaEnPadron) return false;
      if (filtroEstadoFichas === 'en_padron' && !yaEnPadron) return false;

      return matchBusqueda && matchObj;
    });

    const dir = sortDirFichas === 'asc' ? 1 : -1;
    return filtradas.sort((a, b) => {
      if (sortColFichas === 'fecha') {
        const fa = a.marca_temporal || a.fecha_registro || '';
        const fb = b.marca_temporal || b.fecha_registro || '';
        return dir * fa.localeCompare(fb);
      }
      if (sortColFichas === 'alumna') {
        return dir * a.nombre_completo.localeCompare(b.nombre_completo, 'es', { sensitivity: 'base' });
      }
      if (sortColFichas === 'contacto') {
        return dir * ((a.telefono_whatsapp || '') + (a.email || '')).localeCompare((b.telefono_whatsapp || '') + (b.email || ''));
      }
      if (sortColFichas === 'ubicacion') {
        return dir * (a.localidad_pais || '').localeCompare(b.localidad_pais || '', 'es', { sensitivity: 'base' });
      }
      if (sortColFichas === 'contextura') {
        const ca = parseFloat(a.altura || '0') || 0;
        const cb = parseFloat(b.altura || '0') || 0;
        return dir * (ca - cb);
      }
      if (sortColFichas === 'alergias') {
        return dir * (a.alergias || '').localeCompare(b.alergias || '', 'es', { sensitivity: 'base' });
      }
      if (sortColFichas === 'meta') {
        return dir * (a.objetivo_principal || '').localeCompare(b.objetivo_principal || '', 'es', { sensitivity: 'base' });
      }
      return 0;
    });
  }, [fichas, alumnas, busquedaFichas, filtroObjetivoFichas, filtroEstadoFichas, sortColFichas, sortDirFichas]);

  const exportarTodasFichasExcel = () => {
    const filas = fichasFiltradas.map((f) => fichaAFila49(f));
    exportarAExcel(
      'TotalHIIT_Fichas_Alumnas_49_Campos_Google_Sheets',
      'Padrón Oficial de Fichas Integrales de Salud & Entrenamiento (49 Columnas de Google Sheets)',
      COLUMNAS_49_GOOGLE_SHEETS,
      filas
    );
  };

  const exportarTodasFichasPDF = () => {
    const columnas = ['Fecha', 'Alumna', 'Contacto', 'Ubicación', 'Contextura', 'Alergias / Lesiones', 'Objetivo'];
    const filas = fichasFiltradas.map((f) => [
      (f.marca_temporal || f.fecha_registro).split(' ')[0],
      f.nombre_completo || `${f.nombre} ${f.apellido}`.trim(),
      `${f.email} | ${f.telefono_whatsapp}`,
      f.localidad_pais,
      `${f.altura} / ${f.peso} (Talla ${f.talla_remera})`,
      f.detalle_lesiones || f.lesiones_desde_cuando ? `${f.alergias} | ${f.detalle_lesiones || f.lesiones_desde_cuando}` : f.alergias,
      f.objetivo_principal.includes('Corporal') ? 'Composición Corporal' : 'Salud Integral',
    ]);
    exportarAPDF(
      'Fichas Integrales de Salud & Entrenamiento TotalHIIT',
      `Reporte con ${fichasFiltradas.length} fichas oficiales recibidas (Google Sheets)`,
      columnas,
      filas,
      [
        { etiqueta: 'Total Fichas', valor: String(fichasFiltradas.length) },
        { etiqueta: 'Objetivo Corporal', valor: String(fichasFiltradas.filter((x) => x.objetivo_principal.includes('Corporal')).length) },
        { etiqueta: 'Salud Integral', valor: String(fichasFiltradas.filter((x) => x.objetivo_principal.includes('Salud')).length) },
      ]
    );
  };

  const exportarFichaIndividualPDF = (ficha: FichaRegistro) => {
    const columnas = ['Área / Pregunta Oficial', 'Respuesta Certificada (Google Forms)'];
    const filas: (string | number)[][] = [
      ['1. Marca temporal', ficha.marca_temporal || ficha.fecha_registro],
      ['2. Correo electrónico', ficha.email],
      ['3. Nombre', ficha.nombre || ficha.nombre_completo.split(' ')[0]],
      ['4. Apellido', ficha.apellido || ficha.nombre_completo.split(' ').slice(1).join(' ')],
      ['5. Sexo', ficha.sexo],
      ['6. Apodo preferido', ficha.apodo || '—'],
      ['7. Fecha de nacimiento', ficha.fecha_nacimiento],
      ['8. Edad', `${ficha.edad} años`],
      ['9. Dónde vives, localidad, País', ficha.localidad_pais],
      ['10. Altura (Expresada en M)', ficha.altura],
      ['11. Peso (Expresado en Kg)', ficha.peso],
      ['12. Talla de Remera', ficha.talla_remera],
      ['13. Alergias', ficha.alergias],
      ['14. Embarazos?', ficha.embarazos],
      ['15. Tienes hijos?', ficha.hijos],
      ['16. ¿Tuviste Coronavirus?', ficha.tuvo_covid],
      ['17. Secuelas de COVID / Problemas respiratorios', ficha.secuelas_covid || 'No refiere'],
      ['18. Problema, patología o lesión muscular/articular/óseo', ficha.problemas_musculares_oseos],
      ['19. ¿Desde cuándo? ¿Qué tienes?', ficha.lesiones_desde_cuando || ficha.detalle_lesiones || '—'],
      ['20. ¿Estás realizando algún tratamiento que mejore tu condición?', ficha.tratamiento_actual || '—'],
      ['21. ¿Tomas algún medicamento en el día a día?', ficha.toma_medicamentos],
      ['22. ¿Cuál? ¿Cómo?', ficha.medicamentos_detalle || ficha.detalle_medicamentos || '—'],
      ['23. ¿Tienes alguna discapacidad (motriz, auditiva, visual, verbal)?', ficha.discapacidad || 'Ninguna'],
      ['24. Observaciones de utilidad', ficha.observaciones_medicas || '—'],
      ['25. ¿Consumes bebidas alcohólicas?', ficha.consume_alcohol],
      ['26. ¿Fumas?', ficha.fuma],
      ['27. Frecuencia de fumar', ficha.frecuencia_fuma || '—'],
      ['28. Suplementos deportivos, hormonas, anticonceptivos', ficha.suplementos_anticonceptivos || 'Ninguno'],
      ['29. ¿Cómo llegaste a conocer a TOTALHIIT?', ficha.como_conocio_totalhiit || '—'],
      ['30. Teléfono y/o Celular', ficha.telefono_whatsapp],
      ['31. Sumar al grupo de WhatsApp', ficha.sumar_grupo_whatsapp],
      ['32. Instagram (Nombre de usuario)', ficha.instagram || '—'],
      ['33. Consentimiento fotos / grabaciones de clase', ficha.consentimiento_fotos],
      ['34. Redes: Instagram @TOTALHIIT1', ficha.redes_instagram || '—'],
      ['35. Redes: YouTube TOTALHIIT', ficha.redes_youtube || '—'],
      ['36. Redes: Voy corriendo a Seguirlos', ficha.redes_voy_seguirlos || '—'],
      ['37. Contacto de Emergencia', ficha.contacto_emergencia],
      ['38. Objetivo principal', ficha.objetivo_principal],
      ['39. ¿Por qué decidiste acceder a los servicios de TOTALHIIT?', ficha.motivo_totalhiit || '—'],
      ['40. ¿Qué esperas recibir de nuestra parte?', ficha.expectativas || '—'],
      ['41. ¿Realizas actividad física actualmente?', ficha.actividad_fisica_actual],
      ['42. ¿Cuál o Cuáles actividades físicas?', ficha.detalle_actividad_actual || '—'],
      ['43. 3 Deportes o disciplinas que más te gusten', ficha.deportes_favoritos || '—'],
      ['44. Actividades que realizaste antes', ficha.actividades_previas || '—'],
      ['45. Horas de sueño diarias', ficha.horas_sueno],
      ['46. Cómo te sientes emocionalmente', ficha.estado_emocional || '—'],
      ['47. ¿Asiste a terapia (tradicional o alternativa)?', ficha.asiste_terapia || '—'],
      ['48. ¿Cuál o Cuáles terapias?', ficha.detalle_terapia || '—'],
      ['49. Compromiso y disposición de recibir ayuda integral', ficha.compromiso_ayuda],
    ];

    exportarAPDF(
      `Ficha Integral de Salud y Entrenamiento (49 Campos)`,
      `Alumna: ${ficha.nombre_completo} | Registrado: ${ficha.marca_temporal || ficha.fecha_registro}`,
      columnas,
      filas,
      [
        { etiqueta: 'Alumna', valor: ficha.nombre_completo },
        { etiqueta: 'Edad', valor: `${ficha.edad} años` },
        { etiqueta: 'Objetivo', valor: ficha.objetivo_principal.includes('Corporal') ? 'Composición Corporal' : 'Salud Integral' },
      ]
    );
  };

  const deleteRegistration = (registration: FichaRegistro) => {
    if (
      window.confirm(
        `¿Seguro que deseas eliminar permanentemente la ficha de ${registration.nombre_completo}? Esta acción no se puede deshacer y quedará registrada en Auditoría.`
      )
    ) {
      const auditEntry: RegistroAuditoria = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        fecha_hora: new Date().toLocaleString('es-ES'),
        admin_email: adminEmail,
        modulo: 'ALUMNAS',
        tipo_accion: 'CAMBIO_CUOTA_ALUMNA',
        detalle: `Eliminación permanente de ficha de registro #${registration.id}: ${registration.nombre_completo} (${registration.email || 'sin email'})`,
        monto_previo: 'Ficha Registro',
        monto_nuevo: 'Eliminada',
      };
      const updatedRegistrations = fichas.filter((item) => item.id !== registration.id);
      const updatedLogs = [auditEntry, ...logsAuditoria];

      setFichas(updatedRegistrations);
      setLogsAuditoria(updatedLogs);
      if (fichaModal?.id === registration.id) {
        setFichaModal(null);
      }
      persistirCambioInmediato(
        {
          ...getCurrentPayload(),
          fichas: updatedRegistrations,
          logsAuditoria: updatedLogs,
        },
        [registration.id]
      );
    }
  };

  const populateNewStudentFromRegistration = (f: FichaRegistro) => {
    setFormCod(getNextStudentCode(alumnas));
    setFormNombre((f.nombre_completo || `${f.nombre || ''} ${f.apellido || ''}`).trim());
    setFormEmail((f.email || '').trim());
    setFormTel((f.telefono_whatsapp || '').trim());
    let matchPaisId = 1;
    const locLower = normalizeText(f.localidad_pais);
    for (const p of paises) {
      if (locLower.includes(normalizeText(p.nombre))) {
        matchPaisId = p.id;
        break;
      }
    }
    setFormPais(matchPaisId);
    const pObj = mapaPaises.get(matchPaisId);
    if (pObj) {
      setFormMoneda(pObj.moneda_defecto);
      setFormCuota(pObj.moneda_defecto === 'ARS' ? 40000 : 40);
    }
    setFormDia(1);
    setFormActiva(1);
    setFormNotas(`Ficha #${f.id} | Meta: ${f.objetivo_principal} | Altura: ${f.altura} | Peso: ${f.peso} | Talla: ${f.talla_remera}`);
  };

  const applyLinkedStudentForm = (
    student: Alumna,
    registration: FichaRegistro,
    syncContact: boolean,
    syncName: boolean,
    reactivate: boolean
  ) => {
    setLinkTargetStudentCode(student.codigo);
    setFormCod(student.codigo);
    setFormNombre(
      syncName
        ? (registration.nombre_completo || `${registration.nombre || ''} ${registration.apellido || ''}`).trim()
        : student.nombre_completo
    );
    setFormEmail(syncContact && registration.email ? registration.email.trim() : student.email || registration.email || '');
    setFormTel(
      syncContact && registration.telefono_whatsapp
        ? registration.telefono_whatsapp.trim()
        : student.telefono_whatsapp || registration.telefono_whatsapp || ''
    );
    setFormPais(student.pais_id);
    setFormMoneda(student.moneda_preferida);
    setFormCuota(student.cuota_mensual || (student.moneda_preferida === 'ARS' ? 40000 : 40));
    setFormDia(student.dia_de_pago || 1);
    setFormActiva(student.activa === 0 && reactivate ? 1 : student.activa);
    const healthSummary = `Actualización Ficha #${registration.id} (${registration.fecha_registro.split(' ')[0]}) | Meta: ${registration.objetivo_principal}`;
    const existingNotes = (student.notas || '').trim();
    setFormNotas(existingNotes ? `${existingNotes}\n${healthSummary}` : healthSummary);
  };

  const switchValidationMode = (mode: 'create' | 'link', targetCode?: string) => {
    setValidationMode(mode);
    setStudentFormError('');
    if (!validatingRegistration) return;

    if (mode === 'create') {
      populateNewStudentFromRegistration(validatingRegistration);
      return;
    }

    const chosenCode = targetCode || linkTargetStudentCode || validationCandidates[0]?.student.codigo || '';
    const targetStudent = alumnas.find((a) => a.codigo === chosenCode);
    if (targetStudent) {
      const shouldReactivate = targetStudent.activa === 0;
      setReactivateLinkedStudent(shouldReactivate);
      setUpdateContactFromRegistration(true);
      setUpdateNameFromRegistration(false);
      applyLinkedStudentForm(targetStudent, validatingRegistration, true, false, shouldReactivate);
    } else {
      setLinkTargetStudentCode('');
    }
  };

  const resetValidationModalState = () => {
    setModalAlumna(false);
    setValidatingRegistration(null);
    setValidationMode('create');
    setLinkTargetStudentCode('');
    setLinkSearchQuery('');
    setStudentFormError('');
  };

  const pasarFichaAAlumna = (f: FichaRegistro) => {
    const candidates = findCandidateStudents(f, alumnas);
    setAlumnaEdit(null);
    setValidatingRegistration(f);
    setValidationMode('create');
    setLinkTargetStudentCode(candidates[0]?.student.codigo || '');
    setLinkSearchQuery('');
    setReactivateLinkedStudent(true);
    setUpdateContactFromRegistration(true);
    setUpdateNameFromRegistration(false);
    setStudentFormError('');
    populateNewStudentFromRegistration(f);
    setModalAlumna(true);
  };

  // Manejo Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorLogin('');
    const normEmail = inputEmail.trim().toLowerCase();
    const claveIngresada = inputClave.trim();

    if (!EMAILS_ADMIN_AUTORIZADOS.includes(normEmail)) {
      setErrorLogin('Acceso denegado: El correo no pertenece a los administradores autorizados.');
      return;
    }

    // Validar siempre contra el servidor (Cloudflare Pages Functions + KV)
    const remoteCheck = await verifyCrmLoginRemote(normEmail, claveIngresada);
    if (!remoteCheck.ok) {
      setErrorLogin(remoteCheck.error || 'Contraseña incorrecta. Por favor verifica tus credenciales.');
      return;
    }

    sessionStorage.setItem(LLAVE_SESION_ACTIVA, '1');
    sessionStorage.setItem('totalhiit_crm_admin_email', normEmail);
    sessionStorage.setItem('totalhiit_crm_admin_clave', claveIngresada);
    setAdminEmail(normEmail);
    setAdminClave(claveIngresada);
    setAutenticado(true);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(LLAVE_SESION_ACTIVA);
    sessionStorage.removeItem('totalhiit_crm_admin_email');
    sessionStorage.removeItem('totalhiit_crm_admin_clave');
    setAutenticado(false);
  };

  const handleRecuperar = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = recuperarEmail.trim().toLowerCase();
    if (EMAILS_ADMIN_AUTORIZADOS.includes(norm)) {
      setMsgRecuperar('Por seguridad, el restablecimiento de clave se realiza desde Cloudflare Pages / KV por el administrador principal.');
    } else {
      setMsgRecuperar('⚠️ Correo no autorizado para recuperación.');
    }
  };

  // Pantalla de Login si no está autenticado
  if (!autenticado) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-950 p-4 font-sans text-stone-100">
        <div className="w-full max-w-sm space-y-6">
          <div className="text-center">
            <img
              src="/images/logo_valen.jpeg"
              alt="TotalHIIT"
              className="mx-auto h-20 w-20 rounded-2xl border-2 border-rose-600 object-cover shadow-2xl"
            />
            <h1 className="mt-3 font-edo text-2xl tracking-wider text-white">
              TOTAL<span className="text-rose-600">HIIT</span> CRM
            </h1>
            <p className="mt-1 text-xs text-stone-400">
              Administración de Alumnas & Finanzas Multi-divisa
            </p>
          </div>

          <div className="rounded-3xl border border-stone-800 bg-stone-900/90 p-6 shadow-xl backdrop-blur-md">
            {!modoRecuperar ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    Correo Administrador
                  </label>
                  <input
                    type="email"
                    placeholder="ebolivar1000@gmail.com"
                    value={inputEmail}
                    onChange={(e) => setInputEmail(e.target.value)}
                    required
                    className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3.5 py-2.5 text-xs text-white placeholder-stone-500 outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={verClave ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={inputClave}
                      onChange={(e) => setInputClave(e.target.value)}
                      required
                      className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3.5 py-2.5 pr-10 text-xs text-white placeholder-stone-500 outline-none focus:border-rose-500"
                    />
                    <button
                      type="button"
                      onClick={() => setVerClave(!verClave)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white"
                    >
                      {verClave ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {errorLogin && (
                  <div className="rounded-xl border border-red-500/30 bg-red-950/50 p-2.5 text-xs font-semibold text-red-300 flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0 text-red-400" />
                    <span>{errorLogin}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-rose-600 py-3 text-xs font-bold text-white shadow-lg shadow-rose-600/30 hover:bg-rose-700 transition"
                >
                  Entrar al Portal CRM
                </button>

                <div className="flex items-center justify-between pt-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setModoRecuperar(true);
                      setErrorLogin('');
                    }}
                    className="text-rose-400 hover:underline"
                  >
                    ¿Olvidaste la clave?
                  </button>
                  <a href="/" className="text-stone-400 hover:text-stone-200">
                    ← Volver a la Web
                  </a>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRecuperar} className="space-y-4">
                <h3 className="text-xs font-bold uppercase text-white">Restablecer Contraseña</h3>
                <p className="text-[11px] text-stone-400">
                  Ingresa tu correo autorizado para reiniciar la contraseña de acceso:
                </p>

                <input
                  type="email"
                  placeholder="ej: caribialabs@gmail.com"
                  value={recuperarEmail}
                  onChange={(e) => setRecuperarEmail(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-700 bg-stone-800 px-3.5 py-2.5 text-xs text-white placeholder-stone-500 outline-none"
                />

                {msgRecuperar && (
                  <div className="rounded-xl border border-stone-700 bg-stone-800 p-2.5 text-xs font-semibold text-stone-200">
                    {msgRecuperar}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
                >
                  Confirmar Reinicio
                </button>

                <button
                  type="button"
                  onClick={() => setModoRecuperar(false)}
                  className="w-full text-center text-[11px] text-stone-400 hover:underline"
                >
                  Volver al inicio de sesión
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==============================================================================
  // VISTA PRINCIPAL
  // ==============================================================================
  return (
    <div className="min-h-screen bg-stone-100 font-sans text-stone-900 pb-20">
      {/* Barra Superior */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur shadow-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/logo_valen.jpeg"
              alt="TotalHIIT"
              className="h-9 w-9 rounded-xl border border-rose-600 object-cover"
            />
            <div>
              <span className="font-edo text-base tracking-wider text-stone-900">
                TOTAL<span className="text-rose-600">HIIT</span>
              </span>
              <span className="ml-2 rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                CRM PRO
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Ticker Cotizaciones En Vivo DolarApi */}
            <div className="hidden md:flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px]">
              <span className="font-bold text-stone-700 flex items-center gap-0.5">
                <DollarSign size={12} className="text-emerald-600" /> Blue:
              </span>
              <span className="font-black text-emerald-700">${cotizacionLive?.usd_blue_venta || 1555} ARS</span>
              <span className="text-stone-300">|</span>
              <span className="font-bold text-stone-700">Oficial:</span>
              <span className="font-bold text-stone-800">${cotizacionLive?.usd_oficial_venta || 1570} ARS</span>
              <span className="text-stone-300">|</span>
              <span className="font-bold text-stone-700">Euro:</span>
              <span className="font-bold text-blue-700">${cotizacionLive?.eur_venta || 1738} ARS</span>
              <button
                onClick={async () => {
                  setActualizandoCot(true);
                  const res = await consultarDolarApi();
                  if (res) {
                    setCotizacionLive(res);
                    setHistorialCot(cargarHistorialCotizaciones());
                  }
                  setActualizandoCot(false);
                }}
                disabled={actualizandoCot}
                className="ml-0.5 rounded-lg bg-stone-200 p-1 text-stone-600 hover:bg-stone-300 hover:text-stone-900 transition cursor-pointer"
                title="Actualizar cotización en vivo desde DolarApi.com"
              >
                <RotateCcw size={11} className={actualizandoCot ? 'animate-spin' : ''} />
              </button>
              <button
                onClick={() => setModalHistorialCot(true)}
                className="rounded-lg bg-white border border-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                title="Ver historial de cotizaciones por fecha"
              >
                Historial
              </button>
            </div>

            {/* Indicador de Sincronización en la Nube */}
            <button
              onClick={() => {
                if (syncStatus === 'error') {
                  pushToCloud(latestPayloadRef.current);
                } else {
                  syncFromCloud(false);
                }
              }}
              disabled={syncStatus === 'syncing'}
              title={syncErrorMsg || (lastSyncTime ? `Última sincronización: ${lastSyncTime} (v${remoteVersion})` : 'Sincronizar con la nube')}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                syncStatus === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : syncStatus === 'syncing'
                  ? 'border-amber-300 bg-amber-50 text-amber-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {syncStatus === 'error' ? (
                <CloudOff size={13} />
              ) : (
                <Cloud size={13} className={syncStatus === 'syncing' ? 'animate-pulse' : ''} />
              )}
              <span className="hidden md:inline">
                {syncStatus === 'error'
                  ? 'Error Nube (Reintentar)'
                  : syncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : `Nube v${remoteVersion}`}
              </span>
            </button>

            <span className="hidden sm:inline-block rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">
              {adminEmail}
            </span>
            <a
              href="/admin.html"
              className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50"
            >
              Admin Web
            </a>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 rounded-xl bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-300"
            >
              <LogOut size={13} />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenedor Principal */}
      <main className="mx-auto max-w-6xl px-4 py-5 space-y-5">
        {/* Banner de Cabecera */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-stone-950 via-rose-950 to-stone-900 p-5 text-white shadow-lg">
          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-pink-200">
                <span className="h-1.5 w-1.5 rounded-full bg-pink-400 animate-pulse" />
                PANEL DE CONTROL PROFESIONAL
              </span>
              <h2 className="mt-1 font-edo text-xl tracking-wide sm:text-2xl">
                CRM & Gestión Financiera Integral
              </h2>
              <p className="mt-0.5 text-xs text-stone-300 max-w-xl">
                Padrón activo/inactivo, cobros automáticos, control de divisas por país, reportes de EBITDA y recordatorios masivos motivadores.
              </p>
            </div>

            <div className="flex flex-wrap items-stretch gap-2">
              <div className="rounded-2xl border border-white/10 bg-white/10 px-3.5 py-2 text-center backdrop-blur-md flex flex-col justify-center">
                <span className="block text-[10px] text-pink-200 font-bold uppercase">Activas</span>
                <span className="text-xl font-black text-white">{alumnas.filter((a) => a.activa === 1).length}</span>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md min-w-[195px]">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={revenuePeriod}
                    onChange={(e) => setRevenuePeriod(e.target.value as RevenuePeriodFilter)}
                    aria-label="Seleccionar período de facturación"
                    className="rounded-lg bg-white/15 border border-white/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-pink-100 outline-none cursor-pointer hover:bg-white/25 transition"
                  >
                    <option value="current_year" className="text-stone-900">
                      Año actual ({new Date().getFullYear()})
                    </option>
                    <option value="current_month" className="text-stone-900">
                      Mes actual ({NOMBRES_MESES[new Date().getMonth()].slice(0, 3)} {new Date().getFullYear()})
                    </option>
                    <option value="last_year" className="text-stone-900">
                      Último año ({new Date().getFullYear() - 1})
                    </option>
                    <option value="last_12_months" className="text-stone-900">
                      Últimos 12 meses
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowRevenueAmount((prev) => !prev)}
                    aria-label={showRevenueAmount ? 'Ocultar monto facturado' : 'Mostrar monto facturado'}
                    title={showRevenueAmount ? 'Ocultar monto' : 'Mostrar monto'}
                    className="rounded-lg p-1 text-pink-200 hover:bg-white/15 hover:text-white transition cursor-pointer"
                  >
                    {showRevenueAmount ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="text-xl font-black text-white tracking-tight">
                    {showRevenueAmount
                      ? `$${Math.round(headerRevenueMetrics.totalUsd).toLocaleString('es-ES')}`
                      : '••••••'}{' '}
                    <span className="text-xs font-normal text-pink-100">USD</span>
                  </span>
                  <span className="text-[10px] text-stone-300 font-semibold">
                    {headerRevenueMetrics.count} cobros
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pestañas de Navegación */}
        <div className="flex overflow-x-auto rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xs gap-1">
          {[
            { id: 'alumnas', label: '👥 Alumnas', count: alumnas.length },
            { id: 'vencimientos', label: '⏰ Vencimientos', badge: alertasVencimiento.filter((a) => a.estado === 'VENCE_HOY' || a.estado === 'VENCIDO').length },
            { id: 'recordatorios', label: '✉️ Recordatorios' },
            { id: 'fichas', label: '📋 Fichas Alumnas', count: fichas.length, badge: fichasPendientesValidacion.length },
            { id: 'ingresos', label: '💵 Ingresos', count: ingresos.length },
            { id: 'egresos', label: '📉 Egresos', count: egresos.length },
            { id: 'dashboard', label: '📊 Métricas & P&L' },
            { id: 'auditoria', label: '🛡️ Auditoría', count: logsAuditoria.length },
            { id: 'paises', label: '🌍 Países & Divisas', count: paises.length },
            { id: 'seguridad', label: '🔐 Clave' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                tab === item.id
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className={`rounded-full px-1.5 py-0.2 text-[10px] ${tab === item.id ? 'bg-white/30 text-white' : 'bg-stone-100 text-stone-600'}`}>
                  {item.count}
                </span>
              )}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white animate-pulse">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Banner Alerta de Fichas Pendientes de Validación para Valentina y Admins */}
        {fichasPendientesValidacion.length > 0 && (
          <div className="rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-teal-50 to-white p-3.5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <BellRing size={16} className="animate-bounce" />
              </div>
              <div>
                <h4 className="text-xs font-black text-emerald-950">
                  ¡Tienes {fichasPendientesValidacion.length} nueva(s) ficha(s) de alumna(s) lista(s) para validar!
                </h4>
                <p className="text-[11px] text-stone-600">
                  {fichasPendientesValidacion.slice(0, 3).map((f) => f.nombre_completo).join(', ')}
                  {fichasPendientesValidacion.length > 3 ? ` y ${fichasPendientesValidacion.length - 3} más` : ''} completaron su registro.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFiltroEstadoFichas('pendientes');
                setTab('fichas');
              }}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition cursor-pointer shrink-0"
            >
              <span>Validar Alumnas Ahora</span>
              <ArrowRight size={13} />
            </button>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: ALUMNAS                                               */}
        {/* ============================================================== */}
        {tab === 'alumnas' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex flex-1 flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Buscar por nombre, código, email, WhatsApp..."
                    value={busquedaAlumnas}
                    onChange={(e) => setBusquedaAlumnas(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white pl-8 pr-3 py-2 text-xs outline-none focus:border-rose-600"
                  />
                </div>

                <select
                  value={filtroPaisAlumnas}
                  onChange={(e) => setFiltroPaisAlumnas(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs outline-none"
                >
                  <option value="todos">🌍 Todos los países</option>
                  {paises.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.bandera} {p.nombre}
                    </option>
                  ))}
                </select>

                <select
                  value={filtroMonedaAlumnas}
                  onChange={(e) => setFiltroMonedaAlumnas(e.target.value)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs outline-none"
                >
                  <option value="todas">🪙 Todas las monedas</option>
                  {monedasDisponibles.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>

                <select
                  value={filtroEstadoAlumnas}
                  onChange={(e) => setFiltroEstadoAlumnas(e.target.value as typeof filtroEstadoAlumnas)}
                  className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs outline-none font-semibold"
                >
                  <option value="todos">Estado: Todos</option>
                  <option value="activas">✅ Solo Activas ({alumnas.filter((a) => a.activa === 1).length})</option>
                  <option value="inactivas">⏸️ Solo Inactivas ({alumnas.filter((a) => a.activa === 0).length})</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={exportarAlumnasExcel}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Alumnas a Excel"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={exportarAlumnasPDF}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Alumnas a PDF / Imprimir"
                >
                  <Printer size={14} className="text-rose-600" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={() => {
                    setAlumnaEdit(null);
                    setValidatingRegistration(null);
                    setValidationMode('create');
                    setLinkTargetStudentCode('');
                    setLinkSearchQuery('');
                    setStudentFormError('');
                    setFormCod(getNextStudentCode(alumnas));
                    setFormNombre('');
                    setFormEmail('');
                    setFormTel('');
                    setFormPais(1);
                    setFormMoneda('USD');
                    setFormCuota(40);
                    setFormDia(1);
                    setFormActiva(1);
                    setFormNotas('');
                    setModalAlumna(true);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700 transition cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Nueva Alumna</span>
                </button>
              </div>
            </div>

            {/* Listado de Alumnas */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                    <tr>
                      {renderSortTh('Cód', 'codigo', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('Alumna', 'nombre', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('Correo', 'email', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('País', 'pais', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('Cuota Pactada', 'cuota', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('Día Cobro', 'dia', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('Contacto', 'contacto', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      {renderSortTh('Estado', 'estado', sortColAlumnas, sortDirAlumnas, handleSortAlumnas)}
                      <th className="py-3 px-3.5 text-right select-none">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {alumnasFiltradas.map((a) => {
                      const pais = mapaPaises.get(a.pais_id);
                      const cuota = a.cuota_mensual || (a.moneda_preferida === 'ARS' ? 40000 : 40);
                      const sim = a.moneda_preferida === 'EUR' ? '€' : '$';

                      return (
                        <tr key={a.codigo} className={`hover:bg-stone-50/80 transition ${a.activa === 0 ? 'bg-stone-50/50 opacity-70' : ''}`}>
                          <td className="py-3 px-3.5 font-mono font-bold text-rose-600">
                            {a.codigo}
                          </td>
                          <td className="py-3 px-3.5 font-bold text-stone-900">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{a.nombre_completo}</span>
                              {(() => {
                                const historyList = studentRegistrationsMap.get(a.codigo) || [];
                                if (historyList.length === 0) return null;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setStudentHistoryModalCode(a.codigo)}
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                                      historyList.length > 1
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                                    }`}
                                    title="Ver historial médico y fichas de salud de esta alumna"
                                  >
                                    <ClipboardList size={10} />
                                    <span>{historyList.length === 1 ? '1 ficha' : `${historyList.length} fichas`}</span>
                                  </button>
                                );
                              })()}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-stone-500">
                            {a.email ? (
                              <a href={`mailto:${a.email}`} className="hover:text-rose-600 hover:underline">
                                {a.email}
                              </a>
                            ) : (
                              <span className="text-stone-300 italic">Sin email</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span className="mr-1">{pais?.bandera || '🌍'}</span>
                            <span className="text-stone-700">{pais?.nombre}</span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span className="font-bold text-stone-900">
                              {sim}{cuota.toLocaleString('es-ES')}
                            </span>
                            <span className="ml-1 text-[10px] text-stone-400 font-semibold">{a.moneda_preferida}</span>
                          </td>
                          <td className="py-3 px-3.5 font-semibold text-stone-800">
                            Día {a.dia_de_pago}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap space-y-0.5">
                            {a.telefono_whatsapp && (
                              <a
                                href={`https://wa.me/${a.telefono_whatsapp.replace(/[^\d]/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
                              >
                                <MessageCircle size={13} />
                                <span>{a.telefono_whatsapp}</span>
                              </a>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            <button
                              onClick={() => {
                                const nuevoEstado = a.activa === 1 ? 0 : 1;
                                const nuevasAlumnas = alumnas.map((x) =>
                                  x.codigo === a.codigo ? { ...x, activa: nuevoEstado } : x
                                );
                                setAlumnas(nuevasAlumnas);
                                persistirCambioInmediato({
                                  ...getCurrentPayload(),
                                  alumnas: nuevasAlumnas,
                                });
                              }}
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer transition ${
                                a.activa === 1
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-stone-200 text-stone-600 hover:bg-stone-300'
                              }`}
                              title="Haz clic para alternar Activa / Inactiva"
                            >
                              {a.activa === 1 ? '✅ Activa' : '⏸️ Inactiva'}
                            </button>
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1">
                            <button
                              onClick={() => {
                                setAlumnaEdit(a);
                                setValidatingRegistration(null);
                                setValidationMode('create');
                                setLinkTargetStudentCode('');
                                setLinkSearchQuery('');
                                setStudentFormError('');
                                setFormCod(a.codigo);
                                setFormNombre(a.nombre_completo);
                                setFormEmail(a.email || '');
                                setFormTel(a.telefono_whatsapp || '');
                                setFormPais(a.pais_id);
                                setFormMoneda(a.moneda_preferida);
                                setFormCuota(a.cuota_mensual || (a.moneda_preferida === 'ARS' ? 40000 : 40));
                                setFormDia(a.dia_de_pago);
                                setFormActiva(a.activa);
                                setFormNotas(a.notas || '');
                                setModalAlumna(true);
                              }}
                              className="rounded-lg bg-stone-100 p-1.5 text-stone-700 hover:bg-stone-200"
                              title="Editar Alumna"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              onClick={() => {
                                const linkedPaymentsCount = ingresos.filter((inc) => inc.alumna_codigo === a.codigo).length;
                                const warningNote =
                                  linkedPaymentsCount > 0
                                    ? `\n\nNota: Esta alumna tiene ${linkedPaymentsCount} pago(s) registrado(s) en Ingresos; sus pagos conservarán su nombre histórico.`
                                    : '';
                                if (window.confirm(`¿Seguro que deseas eliminar a ${a.nombre_completo}? Esta acción quedará registrada en Auditoría.${warningNote}`)) {
                                  const nuevoLog: RegistroAuditoria = {
                                    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                                    fecha_hora: new Date().toLocaleString('es-ES'),
                                    admin_email: adminEmail,
                                    modulo: 'ALUMNAS',
                                    tipo_accion: 'CAMBIO_CUOTA_ALUMNA',
                                    detalle: `Eliminación del padrón de la alumna ${a.nombre_completo} (${a.codigo})`,
                                    monto_previo: `${a.moneda_preferida} ${a.cuota_mensual}`,
                                    monto_nuevo: '0 (Alumna eliminada)',
                                  };
                                  const nuevasAlumnas = alumnas.filter((x) => x.codigo !== a.codigo);
                                  // Preserve student name snapshot on historical payments so they never turn into "—"
                                  const updatedIncomes = ingresos.map((inc) =>
                                    inc.alumna_codigo === a.codigo && !inc.alumna_nombre_snapshot
                                      ? { ...inc, alumna_nombre_snapshot: a.nombre_completo }
                                      : inc
                                  );
                                  const nuevosLogs = [nuevoLog, ...logsAuditoria];

                                  setAlumnas(nuevasAlumnas);
                                  setIngresos(updatedIncomes);
                                  setLogsAuditoria(nuevosLogs);
                                  persistirCambioInmediato({
                                    ...getCurrentPayload(),
                                    alumnas: nuevasAlumnas,
                                    ingresos: updatedIncomes,
                                    logsAuditoria: nuevosLogs,
                                  });
                                }
                              }}
                              className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                              title="Eliminar Alumna"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: VENCIMIENTOS & CICLOS DE COBRO                       */}
        {/* ============================================================== */}
        {tab === 'vencimientos' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div>
                <h3 className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle size={15} />
                  <span>Ciclos de Cobro & Vencimientos Inteligentes</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-amber-800">
                  Detección automática de fechas de pago. Ordena por día, nombre o país y envía recordatorios motivadores.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={exportarVencimientosExcel}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Vencimientos a Excel"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={exportarVencimientosPDF}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Vencimientos a PDF / Imprimir"
                >
                  <Printer size={14} className="text-rose-600" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={() => setTab('recordatorios')}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 shrink-0 cursor-pointer"
                >
                  <Send size={14} />
                  <span>⚡ Enviar Recordatorios Masivos</span>
                </button>
              </div>
            </div>

            {/* Barra de Filtros y Ordenamiento */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
              <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Buscar en vencimientos..."
                  value={busquedaVenc}
                  onChange={(e) => setBusquedaVenc(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white pl-8 pr-3 py-1.5 text-xs outline-none focus:border-rose-600"
                />
              </div>

              {/* Filtro Estado */}
              <select
                value={filtroEstadoVenc}
                onChange={(e) => setFiltroEstadoVenc(e.target.value as typeof filtroEstadoVenc)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs outline-none font-semibold text-stone-700"
              >
                <option value="todos">Todos los vencimientos</option>
                <option value="urgentes">🚨 Solo Urgentes (Vencidas + Hoy)</option>
                <option value="vencido">⚠️ Solo Vencidas</option>
                <option value="vence_hoy">⏰ Solo Vence Hoy</option>
                <option value="proximo">⏳ Próximas (7 días)</option>
                <option value="al_dia">✅ Al Día</option>
              </select>

              {/* Ordenamiento */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-stone-500 flex items-center gap-1">
                  <ArrowUpDown size={13} /> Orden:
                </span>
                <button
                  onClick={() => setOrdenVenc('urgencia')}
                  className={`rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                    ordenVenc === 'urgencia' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Urgencia
                </button>
                <button
                  onClick={() => setOrdenVenc('dia')}
                  className={`rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                    ordenVenc === 'dia' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Día (1-31)
                </button>
                <button
                  onClick={() => setOrdenVenc('nombre')}
                  className={`rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                    ordenVenc === 'nombre' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Nombre
                </button>
                <button
                  onClick={() => setOrdenVenc('pais')}
                  className={`rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                    ordenVenc === 'pais' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  País
                </button>
              </div>
            </div>

            {/* Grid de Tarjetas de Vencimiento */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {alertasVencimiento.map((item) => {
                const al = item.alumna;
                const pais = item.pais;
                const esUrgente = item.estado === 'VENCE_HOY' || item.estado === 'VENCIDO';

                return (
                  <div
                    key={al.codigo}
                    className={`rounded-2xl border p-4 flex flex-col justify-between shadow-xs transition ${
                      esUrgente
                        ? 'border-red-300 bg-red-50/40'
                        : item.estado === 'PROXIMO'
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-stone-200 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-rose-600">{al.codigo}</span>
                            {al.activa === 0 && (
                              <span className="rounded-md bg-stone-200 px-1.5 py-0.2 text-[9px] font-bold text-stone-600">Inactiva</span>
                            )}
                          </div>
                          <h4 className="font-bold text-stone-900 text-sm">{al.nombre_completo}</h4>
                          <span className="text-xs text-stone-500">{pais?.bandera} {pais?.nombre}</span>
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            item.estado === 'VENCE_HOY'
                              ? 'bg-red-500 text-white animate-pulse'
                              : item.estado === 'VENCIDO'
                              ? 'bg-red-100 text-red-800'
                              : item.estado === 'PROXIMO'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.estado === 'VENCE_HOY'
                            ? '🚨 Vence Hoy'
                            : item.estado === 'VENCIDO'
                            ? `⚠️ Venció hace ${Math.abs(item.diasRestantes)}d`
                            : item.estado === 'PROXIMO'
                            ? `⏳ Vence en ${item.diasRestantes}d`
                            : '✅ Al Día'}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-stone-600 border-t border-stone-100 pt-2.5">
                        <div className="flex justify-between">
                          <span>Día de renovación:</span>
                          <strong className="text-stone-900">Día {item.diaCobro} de cada mes</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Cuota mensual:</span>
                          <strong className="text-rose-600 font-bold">
                            {item.moneda === 'EUR' ? '€' : '$'}{item.montoEst.toLocaleString('es-ES')} {item.moneda}
                          </strong>
                        </div>
                        {al.email && (
                          <div className="flex justify-between text-[11px] text-stone-500">
                            <span>Email:</span>
                            <span className="truncate max-w-[150px]">{al.email}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex gap-1.5">
                      <button
                        onClick={() => abrirModalMsg(al, item.montoEst, item.moneda, item.diaCobro, item.diasRestantes, item.estado)}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                      >
                        <MessageCircle size={14} />
                        <span>Recordatorio</span>
                      </button>
                      {al.email && (
                        <button
                          type="button"
                          onClick={() => {
                            const cuerpo = construirMensaje(plantillaMsg, al, item.montoEst, item.moneda, item.diaCobro, item.diasRestantes, item.estado);
                            abrirModalEmailBox(al.email || '', al.nombre_completo, `Recordatorio TotalHIIT - ${al.nombre_completo}`, cuerpo);
                          }}
                          className="rounded-xl border border-stone-200 bg-stone-50 p-2 text-stone-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition flex items-center justify-center cursor-pointer"
                          title="Copiar / Enviar por Email"
                        >
                          <Mail size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: CENTRO DE RECORDATORIOS MASIVOS & PLANTILLAS          */}
        {/* ============================================================== */}
        {tab === 'recordatorios' && (() => {
          const selectedRecipients = filteredReminderRecipients.filter((r) => alumnasSeleccionadas.has(r.id));
          const selectedWithEmail = selectedRecipients.filter((r) => Boolean(r.email && r.email.trim()));
          const selectedWithWhatsApp = selectedRecipients.filter((r) => Boolean((r.whatsapp || '').replace(/[^\d]/g, '').length >= 6));
          const activeTemplateText = reminderMessageMode === 'PROMO' ? promoTemplate : plantillaMsg;

          return (
            <div className="space-y-4">
              {/* Cabecera, Modo de Mensaje y Acciones de Plantilla / Vista Previa */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                      <Send size={16} className="text-rose-600" />
                      <span>Centro de Recordatorios, Promociones & Clientes Potenciales</span>
                    </h3>
                    <p className="text-xs text-stone-500">
                      Envía recordatorios de pago a activas o promociones a inactivas y clientes potenciales (desde formularios o carga manual) por WhatsApp o Email.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProspect(null);
                        setProspectName('');
                        setProspectEmail('');
                        setProspectWhatsApp('');
                        setProspectCountry('');
                        setProspectNotes('');
                        setProspectFormError('');
                        setShowProspectModal(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 transition shadow-xs cursor-pointer"
                    >
                      <UserPlus size={13} />
                      <span>Agregar Cliente Potencial</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const firstRec = selectedRecipients[0] || filteredReminderRecipients[0] || allReminderRecipients[0];
                        setPreviewRecipientId(firstRec?.id || '');
                        setShowPreviewModal(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
                    >
                      <Eye size={13} className="text-rose-600" />
                      <span>Vista Previa</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplateKind(reminderMessageMode);
                        setTextoPlantillaTemp(activeTemplateText);
                        setModalEditarPlantilla(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                    >
                      <Edit2 size={13} />
                      <span>Personalizar Mensaje</span>
                    </button>
                  </div>
                </div>

                {/* Selector de Tipo de Mensaje (Pago vs Promoción) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-stone-600 uppercase tracking-wide">
                      Tipo de Mensaje:
                    </span>
                    <div className="inline-flex rounded-xl bg-stone-200/80 p-0.5">
                      <button
                        type="button"
                        onClick={() => setReminderMessageMode('PAYMENT')}
                        className={`rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                          reminderMessageMode === 'PAYMENT'
                            ? 'bg-white text-rose-700 shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        💳 Recordatorio de Pago
                      </button>
                      <button
                        type="button"
                        onClick={() => setReminderMessageMode('PROMO')}
                        className={`rounded-lg px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                          reminderMessageMode === 'PROMO'
                            ? 'bg-white text-emerald-700 shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        🎉 Promoción / Reactivación
                      </button>
                    </div>
                  </div>
                  <span className="text-[11px] text-stone-500">
                    Plantilla activa: <strong className="text-stone-700">{reminderMessageMode === 'PROMO' ? 'Promoción & Reactivación' : 'Cobro de Cuota'}</strong>
                  </span>
                </div>

                {/* Resumen de la Plantilla Activa */}
                <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs text-stone-700">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[11px] text-stone-500 uppercase tracking-wide">
                      Extracto del Mensaje Activo (variables dinámicas aplicadas automáticamente):
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const firstRec = selectedRecipients[0] || filteredReminderRecipients[0] || allReminderRecipients[0];
                        setPreviewRecipientId(firstRec?.id || '');
                        setShowPreviewModal(true);
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Ver Vista Previa Completa →
                    </button>
                  </div>
                  <p className="whitespace-pre-line leading-relaxed font-sans text-stone-600 line-clamp-3">
                    {activeTemplateText}
                  </p>
                </div>
              </div>

              {/* Panel de Selector de Audiencia, Filtros y Envío Masivo */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-stone-700 flex items-center gap-1">
                      <Filter size={14} /> Público Objetivo:
                    </span>
                    <select
                      value={reminderAudience}
                      onChange={(e) => {
                        const nextAudience = e.target.value as ReminderAudienceFilter;
                        setReminderAudience(nextAudience);
                        if (nextAudience === 'INACTIVE' || nextAudience === 'PROSPECT') {
                          setReminderMessageMode('PROMO');
                        } else if (nextAudience === 'ACTIVE') {
                          setReminderMessageMode('PAYMENT');
                        }
                      }}
                      className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold outline-none text-stone-800 cursor-pointer"
                    >
                      <option value="ALL">🌐 Todas ({audienceCounts.all})</option>
                      <option value="ACTIVE">✅ Alumnas Activas ({audienceCounts.active})</option>
                      <option value="INACTIVE">⏸️ Alumnas Inactivas ({audienceCounts.inactive})</option>
                      <option value="PROSPECT">🌟 Clientes Potenciales ({audienceCounts.prospect})</option>
                    </select>

                    {reminderAudience === 'ACTIVE' && (
                      <>
                        <select
                          value={filtroLoteVenc}
                          onChange={(e) => setFiltroLoteVenc(e.target.value as typeof filtroLoteVenc)}
                          className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold outline-none text-stone-800"
                        >
                          <option value="todos">Todas las Activas</option>
                          <option value="vencidas">🚨 Solo Vencidas</option>
                          <option value="vence_hoy">⏰ Vencen Hoy</option>
                          <option value="proximos_7d">⏳ Próximas 7 días</option>
                          <option value="dia_especifico">📅 Día exacto de pago...</option>
                        </select>

                        {filtroLoteVenc === 'dia_especifico' && (
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-stone-500">Día:</span>
                            <input
                              type="number"
                              min="1"
                              max="31"
                              value={diaFiltroLote}
                              onChange={(e) => setDiaFiltroLote(Number(e.target.value))}
                              className="w-16 rounded-xl border border-stone-300 px-2 py-1 text-xs text-center font-bold"
                            />
                          </div>
                        )}
                      </>
                    )}

                    <div className="relative">
                      <Search size={13} className="absolute left-2.5 top-2 text-stone-400" />
                      <input
                        type="text"
                        value={reminderSearchQuery}
                        onChange={(e) => setReminderSearchQuery(e.target.value)}
                        placeholder="Buscar nombre, email, WhatsApp..."
                        className="rounded-xl border border-stone-300 bg-white pl-8 pr-3 py-1.5 text-xs outline-none focus:border-rose-500 w-52"
                      />
                    </div>
                  </div>

                  {/* Contador y Selección Masiva */}
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-700">
                      Seleccionadas: {selectedRecipients.length} de {filteredReminderRecipients.length}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        if (selectedRecipients.length === filteredReminderRecipients.length && filteredReminderRecipients.length > 0) {
                          setAlumnasSeleccionadas(new Set());
                        } else {
                          const allIds = new Set<string>();
                          filteredReminderRecipients.forEach((r) => allIds.add(r.id));
                          setAlumnasSeleccionadas(allIds);
                        }
                      }}
                      className="flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      {selectedRecipients.length === filteredReminderRecipients.length && filteredReminderRecipients.length > 0 ? (
                        <>
                          <Square size={13} /> Deseleccionar
                        </>
                      ) : (
                        <>
                          <CheckSquare size={13} /> Seleccionar Todas
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Barra de Envío Masivo en 1 Clic (Mismo Email o Mismo WhatsApp) */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-rose-50 border border-emerald-200 p-4">
                  <div>
                    <h4 className="text-xs font-bold text-stone-900">
                      Envío Masivo con 1 Solo Mensaje ({selectedRecipients.length} seleccionadas)
                    </h4>
                    <p className="text-[11px] text-stone-600">
                      Con email válido: <strong>{selectedWithEmail.length}</strong> • Con WhatsApp válido: <strong>{selectedWithWhatsApp.length}</strong>. Revisa la Vista Previa o lanza el envío masivo ahora.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={selectedWithWhatsApp.length === 0}
                      onClick={() => {
                        setBulkWhatsAppCopied(false);
                        setShowBulkWhatsAppModal(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <MessageCircle size={14} />
                      <span>Enviar Mismo WhatsApp ({selectedWithWhatsApp.length})</span>
                    </button>

                    <button
                      type="button"
                      disabled={selectedWithEmail.length === 0}
                      onClick={() => {
                        setBulkEmailSubject(
                          reminderMessageMode === 'PROMO'
                            ? '🌟 Promoción Especial TotalHIIT — ¡Entrena con nosotras!'
                            : 'Recordatorio de Membresía TotalHIIT'
                        );
                        setBulkEmailCopiedField('none');
                        setShowBulkEmailModal(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <Mail size={14} />
                      <span>Enviar Mismo Email ({selectedWithEmail.length})</span>
                    </button>
                  </div>
                </div>

                {/* Tabla Unificada de Destinatarias */}
                <div className="overflow-x-auto rounded-2xl border border-stone-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                      <tr>
                        <th className="py-3 px-3.5 w-10 text-center select-none">Sel</th>
                        {renderSortTh('Tipo / Cód', 'codigo', sortColRecordatorios, sortDirRecordatorios, handleSortRecordatorios)}
                        {renderSortTh('Nombre', 'nombre', sortColRecordatorios, sortDirRecordatorios, handleSortRecordatorios)}
                        <th className="py-3 px-3.5 select-none">Contacto</th>
                        {renderSortTh('Ubicación', 'pais', sortColRecordatorios, sortDirRecordatorios, handleSortRecordatorios)}
                        {renderSortTh('Estado / Ciclo', 'estadoVencimiento', sortColRecordatorios, sortDirRecordatorios, handleSortRecordatorios)}
                        {renderSortTh('Envío', 'estadoEnvio', sortColRecordatorios, sortDirRecordatorios, handleSortRecordatorios)}
                        <th className="py-3 px-3.5 text-right select-none">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredReminderRecipients.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-stone-400">
                            No hay destinatarias para el filtro seleccionado. Puedes cambiar el público objetivo o agregar un Cliente Potencial manualmente.
                          </td>
                        </tr>
                      ) : (
                        filteredReminderRecipients.map((rec) => {
                          const isSelected = alumnasSeleccionadas.has(rec.id);
                          const isSent = enviadosSesion.has(rec.id);
                          const cleanPhone = (rec.whatsapp || '').replace(/[^\d]/g, '');

                          return (
                            <tr key={rec.id} className={`hover:bg-stone-50/80 transition ${isSelected ? 'bg-rose-50/20' : ''}`}>
                              <td className="py-3 px-3.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {
                                    const next = new Set(alumnasSeleccionadas);
                                    if (isSelected) next.delete(rec.id);
                                    else next.add(rec.id);
                                    setAlumnasSeleccionadas(next);
                                  }}
                                  className="h-4 w-4 rounded accent-rose-600 cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap">
                                <div className="flex flex-col gap-0.5">
                                  <span
                                    className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      rec.audience === 'ACTIVE'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : rec.audience === 'INACTIVE'
                                        ? 'bg-stone-200 text-stone-700'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {rec.audience === 'ACTIVE'
                                      ? '✅ Activa'
                                      : rec.audience === 'INACTIVE'
                                      ? '⏸️ Inactiva'
                                      : '🌟 Potencial'}
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-stone-500">
                                    {rec.audience === 'PROSPECT'
                                      ? rec.source === 'TRIAL_FORM'
                                        ? '📋 Formulario'
                                        : '✍️ Manual'
                                      : `#${rec.codeOrTag}`}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3.5">
                                <div className="font-bold text-stone-900">{rec.fullName}</div>
                                {rec.notes && (
                                  <div className="text-[10px] text-stone-500 truncate max-w-[200px]" title={rec.notes}>
                                    {rec.notes}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-[11px]">
                                {rec.whatsapp ? (
                                  <div className="font-mono text-emerald-700 font-semibold">{rec.whatsapp}</div>
                                ) : (
                                  <div className="text-stone-300 italic">Sin WhatsApp</div>
                                )}
                                {rec.email ? (
                                  <div className="text-stone-600 truncate max-w-[180px]">{rec.email}</div>
                                ) : (
                                  <div className="text-stone-300 italic">Sin email</div>
                                )}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap text-stone-700">
                                {rec.countryLabel}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap">
                                {rec.audience === 'ACTIVE' ? (
                                  <div className="space-y-0.5">
                                    <span
                                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        rec.dueStatus === 'VENCE_HOY'
                                          ? 'bg-red-500 text-white'
                                          : rec.dueStatus === 'VENCIDO'
                                          ? 'bg-red-100 text-red-800'
                                          : rec.dueStatus === 'PROXIMO'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-emerald-100 text-emerald-800'
                                      }`}
                                    >
                                      {rec.dueStatus === 'VENCE_HOY'
                                        ? 'Vence Hoy'
                                        : rec.dueStatus === 'VENCIDO'
                                        ? 'Vencida'
                                        : rec.dueStatus === 'PROXIMO'
                                        ? 'Próxima'
                                        : 'Al Día'}
                                    </span>
                                    <div className="text-[10px] text-stone-500 font-semibold">
                                      Día {rec.billingDay} • {rec.currency === 'EUR' ? '€' : '$'}{(rec.amount || 0).toLocaleString('es-ES')} {rec.currency}
                                    </div>
                                  </div>
                                ) : rec.audience === 'INACTIVE' ? (
                                  <span className="text-[11px] font-semibold text-stone-500">
                                    Inactiva (Reactivación)
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-amber-700">
                                    Sin activar
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3.5">
                                {isSent ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                    <CheckCircle2 size={11} /> Enviado
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-500">
                                    Pendiente
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewRecipientId(rec.id);
                                    setShowPreviewModal(true);
                                  }}
                                  className="rounded-lg bg-stone-100 p-1.5 text-stone-600 hover:bg-stone-200 cursor-pointer"
                                  title="Vista Previa del mensaje para esta persona"
                                >
                                  <Eye size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const msg = buildCampaignMessage(rec, reminderMessageMode);
                                    if (cleanPhone.length >= 6) {
                                      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
                                      setEnviadosSesion((prev) => new Set(prev).add(rec.id));
                                    } else {
                                      alert(`${rec.fullName} no tiene teléfono WhatsApp configurado.`);
                                    }
                                  }}
                                  className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-700 font-bold hover:bg-emerald-100 cursor-pointer"
                                  title="Enviar por WhatsApp"
                                >
                                  <MessageCircle size={13} className="inline mr-1" />
                                  WhatsApp
                                </button>
                                {rec.email && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const msg = buildCampaignMessage(rec, reminderMessageMode);
                                      const subject =
                                        reminderMessageMode === 'PROMO'
                                          ? `🌟 Promoción Especial TotalHIIT para ${rec.firstName}`
                                          : `Recordatorio TotalHIIT - ${rec.fullName}`;
                                      abrirModalEmailBox(rec.email || '', rec.fullName, subject, msg);
                                      setEnviadosSesion((prev) => new Set(prev).add(rec.id));
                                    }}
                                    className="rounded-lg bg-stone-100 px-2 py-1 text-stone-700 font-bold hover:bg-stone-200 cursor-pointer"
                                    title="Preparar / Copiar Email"
                                  >
                                    <Mail size={13} className="inline mr-1" />
                                    Email
                                  </button>
                                )}
                                {rec.prospectRef && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const p = rec.prospectRef!;
                                        setEditingProspect(p);
                                        setProspectName(p.fullName);
                                        setProspectEmail(p.email || '');
                                        setProspectWhatsApp(p.whatsapp || '');
                                        setProspectCountry(p.countryName || '');
                                        setProspectNotes(p.notes || '');
                                        setProspectFormError('');
                                        setShowProspectModal(true);
                                      }}
                                      className="rounded-lg bg-stone-100 p-1.5 text-stone-600 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                                      title="Editar Cliente Potencial"
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteProspect(rec.prospectRef!)}
                                      className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                                      title="Eliminar Cliente Potencial"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ============================================================== */}
        {/* PESTAÑA: FICHAS DE REGISTRO E HISTORIAL (GOOGLE FORM INTEGRADO)*/}
        {/* ============================================================== */}
        {tab === 'fichas' && (
          <div className="space-y-4">
            {/* Banner Enlace Compartible para Alumnas */}
            <div className="rounded-3xl border border-rose-200 bg-gradient-to-r from-rose-50 via-pink-50 to-amber-50 p-5 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ClipboardList size={18} className="text-rose-600" />
                    <h3 className="text-sm font-bold text-stone-900">
                      Formulario de Ingreso de Alumnas (Reemplazo Google Forms)
                    </h3>
                  </div>
                  <p className="text-xs text-stone-600">
                    Pásale este enlace a las nuevas clientas. Cada alumna llena sus datos de salud y objetivos, y al pulsar <strong>FINALIZAR REGISTRO</strong> la ficha se bloquea y queda registrada aquí.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={exportarTodasFichasExcel}
                    className="flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 shadow-xs transition cursor-pointer"
                    title="Exportar Todas las Fichas a Excel"
                  >
                    <FileSpreadsheet size={14} className="text-emerald-600" />
                    <span>Excel</span>
                  </button>
                  <button
                    onClick={exportarTodasFichasPDF}
                    className="flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 shadow-xs transition cursor-pointer"
                    title="Exportar Todas las Fichas a PDF"
                  >
                    <Printer size={14} className="text-rose-600" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {/* Caja de Enlace Rápido para Enviar a Alumna */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-rose-200/60">
                <div className="flex-1 flex items-center gap-2 rounded-2xl bg-white border border-rose-300 px-3 py-2 text-xs font-mono font-bold text-rose-800 shadow-inner">
                  <span className="text-stone-400 select-none">🔗 Link:</span>
                  <span className="truncate">https://totalhiit.net/crm/registro</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText('https://totalhiit.net/crm/registro');
                        setCopiadoLinkRegistro(true);
                        setTimeout(() => setCopiadoLinkRegistro(false), 2500);
                      } catch {}
                    }}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700 shadow-sm transition cursor-pointer"
                  >
                    {copiadoLinkRegistro ? <CheckCircle2 size={14} className="text-emerald-300" /> : <Copy size={14} />}
                    <span>{copiadoLinkRegistro ? '¡Enlace Copiado!' : 'Copiar Link para Alumna'}</span>
                  </button>

                  <a
                    href="/crm/registro"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
                    title="Ver cómo ve el formulario la alumna"
                  >
                    <ExternalLink size={14} />
                    <span className="hidden sm:inline">Probar Formulario</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Barra de Filtros Fichas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Buscar por alumna, apodo, email, whatsapp, ciudad..."
                  value={busquedaFichas}
                  onChange={(e) => setBusquedaFichas(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white pl-8 pr-3 py-2 text-xs outline-none focus:border-rose-600"
                />
              </div>

              <div>
                <select
                  value={filtroEstadoFichas}
                  onChange={(e) => setFiltroEstadoFichas(e.target.value as 'todas' | 'pendientes' | 'en_padron')}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none font-semibold text-stone-700"
                >
                  <option value="todas">Todas las fichas ({fichas.length})</option>
                  <option value="pendientes">
                    🔔 Pendientes de validar ({fichasPendientesValidacion.length})
                  </option>
                  <option value="en_padron">
                    ✅ Ya incorporadas ({fichas.length - fichasPendientesValidacion.length})
                  </option>
                </select>
              </div>

              <div>
                <select
                  value={filtroObjetivoFichas}
                  onChange={(e) => setFiltroObjetivoFichas(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none font-semibold text-stone-700"
                >
                  <option value="todos">Todos los objetivos principales</option>
                  <option value="Corporal: Bajar grasa y aumentar masa muscular">
                    🏋️ Corporal: Grasa y músculo
                  </option>
                  <option value="Mejorar tu salud de manera integral">
                    🌿 Salud integral
                  </option>
                </select>
              </div>
            </div>

            {/* Tabla de Fichas Recibidas */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                    <tr>
                      {renderSortTh('Fecha', 'fecha', sortColFichas, sortDirFichas, handleSortFichas)}
                      {renderSortTh('Alumna', 'alumna', sortColFichas, sortDirFichas, handleSortFichas)}
                      {renderSortTh('Contacto', 'contacto', sortColFichas, sortDirFichas, handleSortFichas)}
                      {renderSortTh('Ubicación', 'ubicacion', sortColFichas, sortDirFichas, handleSortFichas)}
                      {renderSortTh('Contextura', 'contextura', sortColFichas, sortDirFichas, handleSortFichas)}
                      {renderSortTh('Alergias / Lesiones', 'alergias', sortColFichas, sortDirFichas, handleSortFichas)}
                      {renderSortTh('Meta Principal', 'meta', sortColFichas, sortDirFichas, handleSortFichas)}
                      <th className="py-3 px-3.5 text-right select-none">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {fichasFiltradas.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-stone-400">
                          No se encontraron fichas de registro con los filtros seleccionados.
                        </td>
                      </tr>
                    ) : (
                      fichasFiltradas.map((f) => {
                        const yaEnPadron = isRegistrationInRoster(f, alumnas);
                        const linkedCode = resolveRegistrationStudentCode(f, alumnas);
                        const studentHistory = linkedCode ? studentRegistrationsMap.get(linkedCode) || [] : [];
                        const hasMultipleVersions = studentHistory.length > 1;
                        const isLatestVersion =
                          hasMultipleVersions &&
                          (f.is_current_record === true || studentHistory[0]?.id === f.id);

                        return (
                          <tr
                            key={f.id}
                            className={`hover:bg-stone-50/80 transition ${
                              hasMultipleVersions && !isLatestVersion ? 'bg-stone-50/60 opacity-80' : ''
                            }`}
                          >
                            <td className="py-3 px-3.5 font-mono text-[11px] text-stone-500 whitespace-nowrap">
                              {f.fecha_registro.split(' ')[0]}
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-stone-900">{f.nombre_completo}</span>
                                {linkedCode && (
                                  <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-600">
                                    #{linkedCode}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                {f.apodo && <span className="text-[10px] text-rose-600 font-semibold">"{f.apodo}"</span>}
                                {hasMultipleVersions && (
                                  <button
                                    type="button"
                                    onClick={() => linkedCode && setStudentHistoryModalCode(linkedCode)}
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold cursor-pointer transition ${
                                      isLatestVersion
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                        : 'bg-stone-200 text-stone-600 hover:bg-stone-300'
                                    }`}
                                    title="Haz clic para ver y comparar todas las fichas de esta alumna"
                                  >
                                    <span>{isLatestVersion ? '🩺 Ficha Vigente' : '📁 Historial Anterior'}</span>
                                    <span>• {studentHistory.length} fichas</span>
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="text-stone-700">{f.email}</div>
                              <div className="text-[11px] text-stone-500 font-mono">{f.telefono_whatsapp}</div>
                            </td>
                            <td className="py-3 px-3.5 text-stone-600">{f.localidad_pais}</td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <div className="font-bold text-stone-800">{f.altura} • {f.peso}</div>
                              <div className="text-[10px] text-stone-500">Talla: {f.talla_remera}</div>
                            </td>
                            <td className="py-3 px-3.5 text-stone-600 max-w-xs truncate" title={f.alergias}>
                              {f.alergias !== 'Ninguna conocida' && f.alergias !== 'Ninguna indicada' && f.alergias !== 'Ninguna' ? (
                                <span className="rounded bg-red-50 text-red-700 px-1.5 py-0.5 text-[10px] font-bold mr-1">
                                  ⚠️ {f.alergias}
                                </span>
                              ) : (
                                <span className="text-[11px] text-stone-400">Sin alergias</span>
                              )}
                              {f.detalle_lesiones && (
                                <span className="block text-[10px] text-amber-700 truncate">
                                  🩹 {f.detalle_lesiones}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                                  f.objetivo_principal.includes('Corporal')
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                {f.objetivo_principal.includes('Corporal') ? 'Composición Corporal' : 'Salud Integral'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-right whitespace-nowrap space-x-1">
                              <button
                                onClick={() => setFichaModal(f)}
                                className="rounded-lg bg-stone-100 p-1.5 text-stone-700 hover:bg-stone-200 cursor-pointer"
                                title="Ver Ficha Completa"
                              >
                                <Eye size={13} />
                              </button>
                              <button
                                onClick={() => exportarFichaIndividualPDF(f)}
                                className="rounded-lg bg-stone-100 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Exportar Ficha a PDF"
                              >
                                <Printer size={13} />
                              </button>
                              {!yaEnPadron ? (
                                <div className="inline-flex items-center gap-1">
                                  <a
                                    href={`https://wa.me/${f.telefono_whatsapp.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                                      `¡Hola ${f.nombre || f.nombre_completo}! 👋 Te saluda Valentina de TOTALHIIT. Recibí tu Ficha de Registro y quiero coordinar contigo los detalles para validar tu ingreso al grupo. 💪✨`
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer inline-flex items-center"
                                    title="Escribir por WhatsApp a la Alumna"
                                  >
                                    <MessageCircle size={13} />
                                  </a>
                                  <button
                                    onClick={() => pasarFichaAAlumna(f)}
                                    className="rounded-lg bg-emerald-600 px-2 py-1 text-white font-bold hover:bg-emerald-700 cursor-pointer text-[11px] shadow-2xs inline-flex items-center"
                                    title="Validar e incorporar al padrón de alumnas del CRM"
                                  >
                                    <UserCheck size={12} className="inline mr-1" />
                                    Validar
                                  </button>
                                </div>
                              ) : (
                                <span className="rounded-lg bg-stone-100 px-2 py-1 text-[10px] font-bold text-stone-500">
                                  ✓ En Padrón
                                </span>
                              )}
                              <button
                                onClick={() => deleteRegistration(f)}
                                className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer inline-flex items-center"
                                title="Eliminar ficha permanentemente"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: INGRESOS                                              */}
        {/* ============================================================== */}
        {tab === 'ingresos' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">Registro & Filtro de Ingresos</h3>
                <p className="text-xs text-stone-500">
                  Cuotas de alumnas, contrataciones de App, patrocinios de marca y otros ingresos.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportarIngresosExcel}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Ingresos a Excel"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={exportarIngresosPDF}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Ingresos a PDF / Imprimir"
                >
                  <Printer size={14} className="text-rose-600" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={abrirNuevoIngreso}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 shadow-xs transition cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Registrar Ingreso</span>
                </button>
              </div>
            </div>

            {/* Barra de Filtros Múltiples */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
              {/* Buscador Ingresos */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Buscar Concepto / Marca</label>
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Buscar..."
                    value={busquedaIngresos}
                    onChange={(e) => setBusquedaIngresos(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white pl-7 pr-2 py-2 text-xs outline-none focus:border-rose-600"
                  />
                </div>
              </div>
              {/* Filtro Cuota Pagada */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Cuota Pagada</label>
                <select
                  value={filtroIngMes}
                  onChange={(e) => setFiltroIngMes(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todos">Todas las cuotas</option>
                  {cuotasPagadasDisponibles.map((cuota) => (
                    <option key={cuota} value={cuota}>{cuota}</option>
                  ))}
                </select>
              </div>

              {/* Filtro Moneda */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Moneda</label>
                <select
                  value={filtroIngMoneda}
                  onChange={(e) => setFiltroIngMoneda(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todas">Todas las monedas</option>
                  {monedasDisponibles.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              {/* Filtro País */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">País</label>
                <select
                  value={filtroIngPais}
                  onChange={(e) => setFiltroIngPais(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todos">Todos los países</option>
                  {paises.map((p) => (
                    <option key={p.id} value={p.id}>{p.bandera} {p.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Filtro Tipo */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Tipo de Ingreso</label>
                <select
                  value={filtroIngTipo}
                  onChange={(e) => setFiltroIngTipo(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todos">Todos los tipos</option>
                  <option value="CUOTA_ALUMNA">Cuotas Alumnas</option>
                  <option value="CONTRATACION_APP">Contratación App</option>
                  <option value="COLABORACION_MARCA">Colaboraciones Marcas</option>
                  <option value="OTRO_INGRESO">Otros Ingresos</option>
                </select>
              </div>

              {/* Filtro Código */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Código</label>
                <select
                  value={filtroIngCodigo}
                  onChange={(e) => {
                    const cod = e.target.value;
                    setFiltroIngCodigo(cod);
                    if (cod !== 'todos' && filtroIngAlumna !== 'todas' && filtroIngAlumna !== cod) {
                      setFiltroIngAlumna('todas');
                    }
                  }}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todos">Todos los códigos</option>
                  {alumnasOrdenadasPorCodigo.map((a) => (
                    <option key={a.codigo} value={a.codigo}>{a.codigo}</option>
                  ))}
                </select>
              </div>

              {/* Filtro Alumna (Nombre y Apellido) */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Alumna</label>
                <select
                  value={filtroIngAlumna}
                  onChange={(e) => {
                    const cod = e.target.value;
                    setFiltroIngAlumna(cod);
                    if (cod !== 'todas' && filtroIngCodigo !== 'todos' && filtroIngCodigo !== cod) {
                      setFiltroIngCodigo('todos');
                    }
                  }}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todas">Todas las alumnas</option>
                  {alumnasOrdenadasPorNombre.map((a) => (
                    <option key={a.codigo} value={a.codigo}>{a.nombre_completo}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tarjetas KPI Filtradas */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <span className="block text-[10px] font-bold text-emerald-800 uppercase">Ingresos USD (Filtrado)</span>
                <span className="text-xl font-black text-emerald-700">${totalesIngresosFiltrados.usd.toFixed(2)}</span>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Ingresos ARS (Filtrado)</span>
                <span className="text-xl font-black text-stone-800">${totalesIngresosFiltrados.ars.toLocaleString('es-ES', { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Cobros Registrados</span>
                <span className="text-xl font-black text-rose-600">{totalesIngresosFiltrados.cantidad}</span>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Ticket Promedio USD</span>
                <span className="text-xl font-black text-purple-600">
                  ${totalesIngresosFiltrados.cantidad > 0 ? (totalesIngresosFiltrados.usd / totalesIngresosFiltrados.cantidad).toFixed(1) : '0.0'}
                </span>
              </div>
            </div>

            {/* Tabla */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                    <tr>
                      {renderSortTh('Fecha', 'fecha', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('Cuota Pagada', 'cuota_pagada', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('Tipo', 'tipo', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('Alumna / Marca', 'alumna_o_marca', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('Concepto', 'concepto', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('Monto Original', 'monto_original', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('USD Equiv.', 'usd_equiv', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      {renderSortTh('ARS Equiv.', 'ars_equiv', sortColIngresos, sortDirIngresos, handleSortIngresos)}
                      <th className="py-3 px-3.5 text-right select-none">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {ingresosFiltrados.map((ing) => {
                      const al = ing.alumna_codigo ? alumnas.find((a) => a.codigo === ing.alumna_codigo) : null;
                      const pais = al ? mapaPaises.get(al.pais_id) : null;
                      const mesLabel = ing.mes_pagado_label || (ing.mes_periodo ? `${NOMBRES_MESES[ing.mes_periodo - 1]} ${ing.anio_periodo}` : '—');

                      return (
                        <tr key={ing.id} className="hover:bg-stone-50/80 transition">
                          <td className="py-3 px-3.5 text-stone-500 whitespace-nowrap">{ing.fecha_pago}</td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2 py-0.5 font-bold text-rose-700 text-[11px]">
                              <Calendar size={11} className="text-rose-500" />
                              <span>{mesLabel}</span>
                            </span>
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                              {ing.tipo_ingreso === 'CUOTA_ALUMNA' ? 'Alumna' : ing.tipo_ingreso === 'CONTRATACION_APP' ? 'App' : ing.tipo_ingreso === 'COLABORACION_MARCA' ? 'Marca' : 'Otro'}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 font-semibold text-stone-800">
                            {al ? (
                              <span>
                                {pais?.bandera} {al.nombre_completo}
                              </span>
                            ) : ing.tipo_ingreso === 'CUOTA_ALUMNA' ? (
                              <span className="inline-flex items-center gap-1 text-amber-700" title="Alumna no encontrada en el padrón actual; puedes editar este ingreso para reasignarlo">
                                <span>{ing.alumna_nombre_snapshot || (ing.alumna_codigo ? `Cód. ${ing.alumna_codigo}` : 'Sin alumna')}</span>
                                <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                                  Reasignar / Eliminada
                                </span>
                              </span>
                            ) : (
                              ing.cliente_o_marca || '—'
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-stone-600">{ing.concepto}</td>
                          <td className="py-3 px-3.5 font-bold text-stone-900 whitespace-nowrap">
                            {ing.moneda_original === 'EUR' ? '€' : '$'}{ing.monto_original.toLocaleString('es-ES')} <span className="text-[10px] text-stone-400">{ing.moneda_original}</span>
                          </td>
                          <td className="py-3 px-3.5 font-bold text-emerald-600 whitespace-nowrap">
                            ${ing.usd_equivalente.toFixed(2)}
                          </td>
                          <td className="py-3 px-3.5 text-stone-600 whitespace-nowrap">
                            ${ing.ars_equivalente.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
                          </td>
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => abrirEditarIngreso(ing)}
                                className="rounded-lg p-1.5 text-stone-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                title="Editar Ingreso"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                onClick={() => eliminarIngreso(ing)}
                                className="rounded-lg p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Eliminar Ingreso"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: EGRESOS                                               */}
        {/* ============================================================== */}
        {tab === 'egresos' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">Control de Egresos de la Marca</h3>
                <p className="text-xs text-stone-500">
                  Publicidad Meta/Google, reposición de equipos, software, servidores e impuestos.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportarEgresosExcel}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Egresos a Excel"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={exportarEgresosPDF}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Egresos a PDF / Imprimir"
                >
                  <Printer size={14} className="text-rose-600" />
                  <span>PDF</span>
                </button>
                <button
                  onClick={abrirNuevoEgreso}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-stone-800 px-4 py-2 text-xs font-bold text-white hover:bg-stone-900 shadow-xs transition cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Declarar Egreso</span>
                </button>
              </div>
            </div>

            {/* Barra de Filtros Egresos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
              {/* Buscador Egresos */}
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Buscar Proveedor / Concepto</label>
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Buscar gasto..."
                    value={busquedaEgresos}
                    onChange={(e) => setBusquedaEgresos(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white pl-7 pr-2 py-2 text-xs outline-none focus:border-rose-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Mes / Período</label>
                <select
                  value={filtroEgrMes}
                  onChange={(e) => setFiltroEgrMes(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todos">Todos los meses</option>
                  {mesesDisponibles.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Categoría de Gasto</label>
                <select
                  value={filtroEgrCat}
                  onChange={(e) => setFiltroEgrCat(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todas">Todas las categorías</option>
                  <option value="PUBLICIDAD">📢 Publicidad (Meta/Google)</option>
                  <option value="IMPUESTOS">🏛️ Impuestos & AFIP</option>
                  <option value="EQUIPOS">🎥 Reposición Equipos / Suministros</option>
                  <option value="SOFTWARE_HOSTING">💻 Software, Hosting & Cloud</option>
                  <option value="OTRO_EGRESO">📦 Otros Gastos</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Moneda</label>
                <select
                  value={filtroEgrMoneda}
                  onChange={(e) => setFiltroEgrMoneda(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todas">Todas las monedas</option>
                  {monedasDisponibles.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tarjetas KPI Egresos */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-red-200 bg-red-50/40 p-3.5">
                <span className="block text-[10px] font-bold text-red-800 uppercase">Total Gastos USD</span>
                <span className="text-xl font-black text-red-700">${totalesEgresosFiltrados.usd.toFixed(2)}</span>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Total Gastos ARS</span>
                <span className="text-xl font-black text-stone-800">${totalesEgresosFiltrados.ars.toLocaleString('es-ES', { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5 col-span-2 sm:col-span-1">
                <span className="block text-[10px] font-bold text-stone-400 uppercase">Cantidad de Gastos</span>
                <span className="text-xl font-black text-stone-700">{totalesEgresosFiltrados.cantidad}</span>
              </div>
            </div>

            {/* Tabla */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                    <tr>
                      {renderSortTh('Fecha', 'fecha', sortColEgresos, sortDirEgresos, handleSortEgresos)}
                      {renderSortTh('Categoría', 'categoria', sortColEgresos, sortDirEgresos, handleSortEgresos)}
                      {renderSortTh('Concepto', 'concepto', sortColEgresos, sortDirEgresos, handleSortEgresos)}
                      {renderSortTh('Proveedor', 'proveedor', sortColEgresos, sortDirEgresos, handleSortEgresos)}
                      {renderSortTh('Monto Original', 'monto_original', sortColEgresos, sortDirEgresos, handleSortEgresos)}
                      {renderSortTh('USD Equiv.', 'usd_equiv', sortColEgresos, sortDirEgresos, handleSortEgresos)}
                      <th className="py-3 px-3.5 text-right select-none">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {egresosFiltrados.map((egr) => (
                      <tr key={egr.id} className="hover:bg-stone-50/80 transition">
                        <td className="py-3 px-3.5 text-stone-500 whitespace-nowrap">{egr.fecha}</td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                            {egr.categoria}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 font-semibold text-stone-800">{egr.concepto}</td>
                        <td className="py-3 px-3.5 text-stone-500">{egr.proveedor || '—'}</td>
                        <td className="py-3 px-3.5 font-bold text-stone-900 whitespace-nowrap">
                          ${egr.monto_original} {egr.moneda_original}
                        </td>
                        <td className="py-3 px-3.5 font-bold text-red-600 whitespace-nowrap">
                          ${egr.usd_equivalente.toFixed(2)}
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => abrirEditarEgreso(egr)}
                              className="rounded-lg p-1.5 text-stone-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                              title="Editar Egreso"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              onClick={() => eliminarEgreso(egr)}
                              className="rounded-lg p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Eliminar Egreso"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: DASHBOARD & REPORTES VISUALES (REQUERIMIENTO 5)        */}
        {/* ============================================================== */}
        {tab === 'dashboard' && (
          <div className="space-y-5">
            {/* Barra de Filtros del Dashboard */}
            <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                  <BarChart3 size={15} className="text-rose-600" />
                  <span>Filtros de Análisis Financiero</span>
                </h4>
                <button
                  onClick={() => {
                    setDashFiltroMes('todos');
                    setDashFiltroMoneda('consolidado_usd');
                    setDashFiltroPais('todos');
                    setDashFiltroTipo('todos');
                    setDashFiltroCatEgreso('todas');
                  }}
                  className="text-[11px] font-semibold text-rose-600 hover:underline flex items-center gap-1"
                >
                  <RotateCcw size={12} /> Reiniciar filtros
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Mes</label>
                  <select
                    value={dashFiltroMes}
                    onChange={(e) => setDashFiltroMes(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    <option value="todos">Todos los meses</option>
                    {mesesDisponibles.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Moneda Base</label>
                  <select
                    value={dashFiltroMoneda}
                    onChange={(e) => setDashFiltroMoneda(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    <option value="consolidado_usd">Consolidado USD ($)</option>
                    <option value="consolidado_ars">Consolidado ARS ($)</option>
                    <option value="USD">Solo Transacciones USD</option>
                    <option value="EUR">Solo Transacciones EUR</option>
                    <option value="ARS">Solo Transacciones ARS</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">País</label>
                  <select
                    value={dashFiltroPais}
                    onChange={(e) => setDashFiltroPais(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    <option value="todos">Todos los países</option>
                    {paises.map((p) => (
                      <option key={p.id} value={p.id}>{p.bandera} {p.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Tipo Ingreso</label>
                  <select
                    value={dashFiltroTipo}
                    onChange={(e) => setDashFiltroTipo(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    <option value="todos">Todos los ingresos</option>
                    <option value="CUOTA_ALUMNA">Cuotas Alumnas</option>
                    <option value="CONTRATACION_APP">Contrataciones App</option>
                    <option value="COLABORACION_MARCA">Colaboraciones Marcas</option>
                    <option value="OTRO_INGRESO">Otros Ingresos</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Tipo Egreso</label>
                  <select
                    value={dashFiltroCatEgreso}
                    onChange={(e) => setDashFiltroCatEgreso(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    <option value="todas">Todos los egresos</option>
                    <option value="PUBLICIDAD">Publicidad</option>
                    <option value="IMPUESTOS">Impuestos</option>
                    <option value="EQUIPOS">Equipos / Suministros</option>
                    <option value="SOFTWARE_HOSTING">Software / Hosting</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Tarjetas P&L Principal */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-3xl border border-emerald-300 bg-gradient-to-br from-emerald-50 to-white p-5 shadow-xs">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold uppercase text-emerald-800 tracking-wider">Ingresos Totales</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {dashboardData.cantidadIngresos} cobros
                  </span>
                </div>
                <div className="mt-2 text-2xl font-black text-emerald-700">
                  ${dashboardData.totalIngresosUSD.toFixed(2)} <span className="text-xs font-normal text-stone-500">USD</span>
                </div>
                <div className="mt-1 text-xs text-stone-500 font-mono">
                  ARS: ${dashboardData.totalIngresosARS.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
                </div>
              </div>

              <div className="rounded-3xl border border-red-300 bg-gradient-to-br from-red-50 to-white p-5 shadow-xs">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold uppercase text-red-800 tracking-wider">Egresos Operativos</span>
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                    {dashboardData.cantidadEgresos} gastos
                  </span>
                </div>
                <div className="mt-2 text-2xl font-black text-red-700">
                  ${dashboardData.totalEgresosUSD.toFixed(2)} <span className="text-xs font-normal text-stone-500">USD</span>
                </div>
                <div className="mt-1 text-xs text-stone-500 font-mono">
                  ARS: ${dashboardData.totalEgresosARS.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
                </div>
              </div>

              <div className="rounded-3xl border-2 border-rose-600 bg-gradient-to-br from-rose-50 to-white p-5 shadow-sm">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold uppercase text-rose-700 tracking-wider">Beneficio Neto Real (EBITDA)</span>
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    Margen {dashboardData.margenEbitdaUSD.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 text-2xl font-black text-rose-600">
                  ${dashboardData.gananciaNetaUSD.toFixed(2)} <span className="text-xs font-normal text-stone-500">USD</span>
                </div>
                <div className="mt-1 text-xs text-stone-500 font-mono">
                  ARS: ${dashboardData.gananciaNetaARS.toLocaleString('es-ES', { maximumFractionDigits: 0 })}
                </div>
              </div>
            </div>

            {/* Gráficos de Barras Visuales (Requerimiento 5) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Gráfico: Desglose de Ingresos por Tipo */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="text-xs font-bold uppercase text-stone-800 tracking-wider flex items-center gap-1.5">
                    <TrendingUp size={14} className="text-rose-600" />
                    <span>Ingresos por Tipo de Fuente</span>
                  </h4>
                  <span className="text-[10px] font-bold text-stone-400">Total: ${dashboardData.totalIngresosUSD.toFixed(0)} USD</span>
                </div>

                <div className="space-y-3">
                  {dashboardData.ingresosPorTipo.map((item) => (
                    <div key={item.id} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-stone-800">{item.label}</span>
                        <div className="space-x-2">
                          <span className="text-stone-500 text-[11px]">({item.count} ops)</span>
                          <span className="font-bold text-stone-900">${item.usd.toFixed(2)}</span>
                          <span className="rounded-md bg-stone-100 px-1.5 py-0.2 font-mono text-[10px] font-bold text-rose-600">
                            {item.pct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-3 w-full rounded-full bg-stone-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${item.color}`}
                          style={{ width: `${Math.max(item.pct, 2)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Gráfico: Desglose de Ingresos por País */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="text-xs font-bold uppercase text-stone-800 tracking-wider flex items-center gap-1.5">
                    <Globe size={14} className="text-blue-600" />
                    <span>Distribución Geográfica de Facturación</span>
                  </h4>
                  <span className="text-[10px] font-bold text-stone-400">{dashboardData.ingresosPorPais.length} Países</span>
                </div>

                <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                  {dashboardData.ingresosPorPais.map((p) => (
                    <div key={p.paisId} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-stone-800 flex items-center gap-1.5">
                          <span>{p.bandera}</span>
                          <span>{p.nombre}</span>
                        </span>
                        <div className="space-x-2">
                          <span className="font-bold text-stone-900">${p.usd.toFixed(2)}</span>
                          <span className="rounded-md bg-stone-100 px-1.5 py-0.2 font-mono text-[10px] font-bold text-blue-600">
                            {p.pct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-500"
                          style={{ width: `${Math.max(p.pct, 2)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Gráfico: Egresos por Categoría */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="text-xs font-bold uppercase text-stone-800 tracking-wider flex items-center gap-1.5">
                    <DollarSign size={14} className="text-red-600" />
                    <span>Estructura de Gastos & Costos</span>
                  </h4>
                  <span className="text-[10px] font-bold text-stone-400">Total: ${dashboardData.totalEgresosUSD.toFixed(0)} USD</span>
                </div>

                <div className="space-y-3">
                  {dashboardData.egresosPorCategoria.map((cat) => (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-stone-800">{cat.label}</span>
                        <div className="space-x-2">
                          <span className="font-bold text-stone-900">${cat.usd.toFixed(2)}</span>
                          <span className="rounded-md bg-stone-100 px-1.5 py-0.2 font-mono text-[10px] font-bold text-red-600">
                            {cat.pct}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${cat.color}`}
                          style={{ width: `${Math.max(cat.pct, 2)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Simulador de Escalabilidad Dinámico */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="text-xs font-bold uppercase text-stone-800 tracking-wider flex items-center gap-1.5">
                    <TrendingUp size={14} className="text-purple-600" />
                    <span>Simulador de Escalabilidad & Crecimiento</span>
                  </h4>
                  <span className="text-[10px] font-bold text-stone-400">Ticket medio: ${dashboardData.ticketPromedioUSD.toFixed(1)} USD</span>
                </div>

                <div className="space-y-2.5 text-xs">
                  {[50, 100, 250, 500].map((cant) => {
                    const factUSD = cant * dashboardData.ticketPromedioUSD;
                    const factARS = factUSD * 1449.58;
                    const ebitdaEst = factUSD * (dashboardData.margenEbitdaUSD > 0 ? dashboardData.margenEbitdaUSD / 100 : 0.75);

                    return (
                      <div key={cant} className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
                        <div>
                          <span className="font-bold text-stone-900 text-sm">{cant} Alumnas</span>
                          <span className="block text-[11px] text-stone-500">
                            ARS ~${Math.round(factARS).toLocaleString('es-ES')} / mes
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="block text-sm font-black text-rose-600">
                            ${Math.round(factUSD).toLocaleString('es-ES')} USD/mes
                          </span>
                          <span className="text-[10px] font-bold text-emerald-700">
                            EBITDA est: ~${Math.round(ebitdaEst).toLocaleString('es-ES')} USD
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: AUDITORÍA & LOGS (SOLO LECTURA - REQUERIMIENTO 3)      */}
        {/* ============================================================== */}
        {tab === 'auditoria' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-rose-600" />
                  <span>Historial de Auditoría & Logs del Sistema</span>
                  <span className="rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-600">
                    🔒 Solo Lectura
                  </span>
                </h3>
                <p className="text-xs text-stone-500">
                  Registro cronológico estricto e inmutable de modificaciones y eliminaciones en ingresos, egresos y cambios de cuotas de alumnas.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={exportarAuditoriaExcel}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Registro de Auditoría a Excel"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={exportarAuditoriaPDF}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 shadow-xs hover:bg-stone-50 transition cursor-pointer"
                  title="Exportar Registro de Auditoría a PDF / Imprimir"
                >
                  <Printer size={14} className="text-rose-600" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {/* Barra de Filtros Auditoría */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs">
              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Buscar en Detalle o Email</label>
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Buscar evento..."
                    value={busquedaAuditoria}
                    onChange={(e) => setBusquedaAuditoria(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white pl-7 pr-2 py-2 text-xs outline-none focus:border-rose-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Módulo</label>
                <select
                  value={filtroModuloAuditoria}
                  onChange={(e) => setFiltroModuloAuditoria(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todos">Todos los módulos</option>
                  <option value="INGRESOS">💵 Ingresos</option>
                  <option value="EGRESOS">📉 Egresos</option>
                  <option value="ALUMNAS">👥 Alumnas</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-stone-400 uppercase mb-0.5">Tipo de Acción</label>
                <select
                  value={filtroAccionAuditoria}
                  onChange={(e) => setFiltroAccionAuditoria(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs outline-none"
                >
                  <option value="todas">Todas las acciones</option>
                  <option value="EDICION_INGRESO">✏️ Edición de Ingreso</option>
                  <option value="ELIMINACION_INGRESO">🗑️ Eliminación de Ingreso</option>
                  <option value="EDICION_EGRESO">✏️ Edición de Egreso</option>
                  <option value="ELIMINACION_EGRESO">🗑️ Eliminación de Egreso</option>
                  <option value="CAMBIO_CUOTA_ALUMNA">💰 Cambio Cuota Alumna</option>
                </select>
              </div>
            </div>

            {/* Tabla de Logs de Auditoría */}
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                    <tr>
                      <th className="py-3 px-3.5">Fecha y Hora</th>
                      <th className="py-3 px-3.5">Admin Responsable</th>
                      <th className="py-3 px-3.5">Módulo</th>
                      <th className="py-3 px-3.5">Acción</th>
                      <th className="py-3 px-3.5">Detalle de la Operación</th>
                      <th className="py-3 px-3.5">Valor Previo</th>
                      <th className="py-3 px-3.5">Valor Nuevo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {logsAuditoriaFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-stone-400">
                          No se encontraron registros de auditoría que coincidan con los filtros.
                        </td>
                      </tr>
                    ) : (
                      logsAuditoriaFiltrados.map((log) => {
                        let badgeColor = 'bg-stone-100 text-stone-700';
                        let badgeIcon = '📋';
                        let accionLabel: string = log.tipo_accion;

                        if (log.tipo_accion === 'EDICION_INGRESO') {
                          badgeColor = 'bg-blue-50 text-blue-700 border border-blue-200';
                          badgeIcon = '✏️';
                          accionLabel = 'Edición Ingreso';
                        } else if (log.tipo_accion === 'ELIMINACION_INGRESO') {
                          badgeColor = 'bg-red-50 text-red-700 border border-red-200';
                          badgeIcon = '🗑️';
                          accionLabel = 'Eliminación Ingreso';
                        } else if (log.tipo_accion === 'EDICION_EGRESO') {
                          badgeColor = 'bg-blue-50 text-blue-700 border border-blue-200';
                          badgeIcon = '✏️';
                          accionLabel = 'Edición Egreso';
                        } else if (log.tipo_accion === 'ELIMINACION_EGRESO') {
                          badgeColor = 'bg-red-50 text-red-700 border border-red-200';
                          badgeIcon = '🗑️';
                          accionLabel = 'Eliminación Egreso';
                        } else if (log.tipo_accion === 'CAMBIO_CUOTA_ALUMNA') {
                          badgeColor = 'bg-amber-50 text-amber-800 border border-amber-200';
                          badgeIcon = '💰';
                          accionLabel = 'Cambio Cuota';
                        }

                        return (
                          <tr key={log.id} className="hover:bg-stone-50/80 transition">
                            <td className="py-3 px-3.5 font-mono text-[11px] text-stone-500 whitespace-nowrap">
                              {log.fecha_hora}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-stone-700 font-semibold whitespace-nowrap">
                              {log.admin_email}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                                {log.modulo === 'INGRESOS' ? '💵 INGRESOS' : log.modulo === 'EGRESOS' ? '📉 EGRESOS' : '👥 ALUMNAS'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold flex items-center gap-1 w-fit ${badgeColor}`}>
                                <span>{badgeIcon}</span>
                                <span>{accionLabel}</span>
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-stone-800 max-w-xs">{log.detalle}</td>
                            <td className="py-3 px-3.5 font-mono text-stone-500 line-through whitespace-nowrap">
                              {log.monto_previo || '—'}
                            </td>
                            <td className="py-3 px-3.5 font-mono font-bold text-stone-900 whitespace-nowrap">
                              {log.monto_nuevo || '—'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: PAÍSES & MONEDAS (REQUERIMIENTO 2)                     */}
        {/* ============================================================== */}
        {tab === 'paises' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                  <Globe size={16} className="text-rose-600" />
                  <span>Configuración de Países, Divisas & Tasas de Cambio</span>
                </h3>
                <p className="text-xs text-stone-500">
                  Agrega nuevos países donde tengas alumnas y define sus monedas oficiales y equivalencias cambiarias.
                </p>
              </div>

              <button
                onClick={() => {
                  setPaisEdit(null);
                  setFormPaisNombre('');
                  setFormPaisIso('');
                  setFormPaisBandera('🌍');
                  setFormPaisMoneda('USD');
                  setFormPaisTasaUsd(1.0);
                  setFormPaisTasaArs(1449.58);
                  setModalPais(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 shadow-xs"
              >
                <Plus size={15} />
                <span>Agregar País / Moneda</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                  <tr>
                    <th className="py-3 px-3.5">Bandera</th>
                    <th className="py-3 px-3.5">País</th>
                    <th className="py-3 px-3.5">Código ISO</th>
                    <th className="py-3 px-3.5">Moneda Oficial</th>
                    <th className="py-3 px-3.5">Tasa a USD</th>
                    <th className="py-3 px-3.5">Tasa a ARS</th>
                    <th className="py-3 px-3.5">Alumnas Activas</th>
                    <th className="py-3 px-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {paises.map((p) => {
                    const cant = alumnas.filter((a) => a.pais_id === p.id).length;
                    return (
                      <tr key={p.id} className="hover:bg-stone-50/80 transition">
                        <td className="py-3 px-3.5 text-lg">{p.bandera}</td>
                        <td className="py-3 px-3.5 font-bold text-stone-900">{p.nombre}</td>
                        <td className="py-3 px-3.5 font-mono text-stone-600">{p.codigo_iso}</td>
                        <td className="py-3 px-3.5 font-bold text-rose-600">{p.moneda_defecto}</td>
                        <td className="py-3 px-3.5 font-mono text-stone-700">1 {p.moneda_defecto} = {p.tasa_a_usd} USD</td>
                        <td className="py-3 px-3.5 font-mono text-stone-700">1 {p.moneda_defecto} = {p.tasa_a_ars} ARS</td>
                        <td className="py-3 px-3.5">
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                            {cant} {cant === 1 ? 'alumna' : 'alumnas'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-right space-x-1">
                          <button
                            onClick={() => {
                              setPaisEdit(p);
                              setFormPaisNombre(p.nombre);
                              setFormPaisIso(p.codigo_iso);
                              setFormPaisBandera(p.bandera);
                              setFormPaisMoneda(p.moneda_defecto);
                              setFormPaisTasaUsd(p.tasa_a_usd);
                              setFormPaisTasaArs(p.tasa_a_ars);
                              setModalPais(true);
                            }}
                            className="rounded-lg bg-stone-100 p-1.5 text-stone-700 hover:bg-stone-200"
                            title="Editar País"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => {
                              if (cant > 0) {
                                alert(`No se puede eliminar ${p.nombre} porque tiene ${cant} alumna(s) asociada(s).`);
                                return;
                              }
                              if (window.confirm(`¿Eliminar ${p.nombre}?`)) {
                                const nuevosPaises = paises.filter((x) => x.id !== p.id);
                                setPaises(nuevosPaises);
                                persistirCambioInmediato({
                                  ...getCurrentPayload(),
                                  paises: nuevosPaises,
                                });
                              }
                            }}
                            className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                            title="Eliminar País"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PESTAÑA: SEGURIDAD & CLAVE                                     */}
        {/* ============================================================== */}
        {tab === 'seguridad' && (
          <div className="max-w-md mx-auto space-y-4">
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
              <h4 className="text-xs font-bold uppercase tracking-wide text-rose-600">Cambiar Contraseña de Administrador</h4>
              <p className="mt-1 text-xs text-stone-500">Personaliza la clave de acceso para los 3 administradores.</p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (nuevaClave.trim() !== confirmarClave.trim()) {
                    setMsgSeguridad('⚠️ Las contraseñas no coinciden.');
                    return;
                  }
                  if (nuevaClave.trim().length < 6) {
                    setMsgSeguridad('⚠️ Mínimo 6 caracteres.');
                    return;
                  }
                  const res = await changeCrmPasswordRemote(adminEmail, adminClave, nuevaClave.trim());
                  localStorage.setItem(LLAVE_STORAGE_CLAVE, nuevaClave.trim());
                  sessionStorage.setItem('totalhiit_crm_admin_clave', nuevaClave.trim());
                  setAdminClave(nuevaClave.trim());
                  setMsgSeguridad(
                    res.ok
                      ? '✅ Contraseña actualizada en la nube para todos los administradores.'
                      : '✅ Contraseña actualizada localmente (aviso nube: ' + (res.error || 'sin conexión') + ').'
                  );
                  setNuevaClave('');
                  setConfirmarClave('');
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Nueva Contraseña</label>
                  <input
                    type="password"
                    placeholder="Mínimo 6 caracteres..."
                    value={nuevaClave}
                    onChange={(e) => setNuevaClave(e.target.value)}
                    required
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Confirmar Contraseña</label>
                  <input
                    type="password"
                    placeholder="Repite la contraseña..."
                    value={confirmarClave}
                    onChange={(e) => setConfirmarClave(e.target.value)}
                    required
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs outline-none focus:border-rose-600"
                  />
                </div>

                {msgSeguridad && (
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs font-semibold text-stone-800">
                    {msgSeguridad}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
                >
                  Guardar Contraseña
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* ============================================================== */}
      {/* MODAL ALTA / EDICIÓN ALUMNA (REQUERIMIENTO 1)                   */}
      {/* ============================================================== */}
      {modalAlumna && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  {alumnaEdit
                    ? 'Editar Alumna'
                    : validatingRegistration
                    ? validationMode === 'link'
                      ? 'Vincular Ficha a Alumna Existente'
                      : 'Validar e Incorporar Alumna al Padrón'
                    : 'Nueva Alumna'}
                </h3>
                {validatingRegistration && (
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Ficha recibida: <strong className="text-stone-700">{validatingRegistration.nombre_completo}</strong> ({validatingRegistration.fecha_registro.split(' ')[0]})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={resetValidationModalState}
                className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Dual-Mode Switcher: only shown when validating a student registration form */}
            {validatingRegistration && !alumnaEdit && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1">
                  <button
                    type="button"
                    onClick={() => switchValidationMode('create')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-[11px] font-bold transition cursor-pointer ${
                      validationMode === 'create'
                        ? 'bg-white text-rose-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <UserPlus size={14} />
                    <span>Nueva Alumna</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchValidationMode('link')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-[11px] font-bold transition cursor-pointer ${
                      validationMode === 'link'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Link2 size={14} />
                    <span>Vincular a Existente</span>
                  </button>
                </div>

                {/* Smart Auto-Match Suggestion Banner */}
                {validationMode === 'create' && validationCandidates.length > 0 && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-[11px] text-amber-950 leading-snug">
                        <p className="font-bold">Posible alumna existente detectada en el padrón</p>
                        <p className="text-amber-800 mt-0.5">
                          <strong>#{validationCandidates[0].student.codigo} — {validationCandidates[0].student.nombre_completo}</strong>{' '}
                          <span className="inline-block rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-bold">
                            {validationCandidates[0].student.activa === 1 ? '✅ Activa' : '⏸️ Inactiva'}
                          </span>{' '}
                          ({validationCandidates[0].reasons.join(', ')}). Si es la misma persona, vincúlala para conservar su historial de pagos y fichas médicas.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchValidationMode('link', validationCandidates[0].student.codigo)}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2 px-3 text-[11px] font-bold text-white shadow-2xs transition cursor-pointer"
                    >
                      <Link2 size={13} />
                      <span>
                        {validationCandidates[0].student.activa === 0
                          ? `Vincular y Reactivar a ${validationCandidates[0].student.nombre_completo}`
                          : `Vincular ficha a ${validationCandidates[0].student.nombre_completo}`}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {studentFormError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                ⚠️ {studentFormError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setStudentFormError('');

                // ================================================================
                // MODE B: LINK REGISTRATION TO EXISTING STUDENT (ACTIVE OR INACTIVE)
                // ================================================================
                if (validatingRegistration && validationMode === 'link') {
                  const targetStudent = alumnas.find((a) => a.codigo === linkTargetStudentCode);
                  if (!targetStudent) {
                    setStudentFormError('Selecciona primero la alumna existente a la que deseas vincular esta ficha.');
                    return;
                  }

                  const cleanName = formNombre.trim();
                  const cleanEmail = formEmail.trim().toLowerCase();
                  const cleanPhone = formTel.trim();
                  const cleanCountryId = Number(formPais);
                  const cleanCurrency = formMoneda.trim().toUpperCase();
                  const cleanFee = Number(formCuota);
                  const cleanBillingDay = Number(formDia);

                  if (cleanName.length < 2) {
                    setStudentFormError('El nombre completo es obligatorio.');
                    return;
                  }
                  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                    setStudentFormError('Ingresa un correo electrónico válido.');
                    return;
                  }
                  if (!cleanPhone || cleanPhone.replace(/[^\d]/g, '').length < 6) {
                    setStudentFormError('El teléfono WhatsApp es obligatorio (mínimo 6 dígitos).');
                    return;
                  }
                  if (!cleanCountryId || !mapaPaises.has(cleanCountryId)) {
                    setStudentFormError('Debes seleccionar un país válido.');
                    return;
                  }
                  if (!cleanCurrency) {
                    setStudentFormError('Debes seleccionar una moneda.');
                    return;
                  }
                  if (!Number.isFinite(cleanFee) || cleanFee <= 0) {
                    setStudentFormError('La cuota mensual pactada debe ser mayor a 0.');
                    return;
                  }
                  if (!Number.isInteger(cleanBillingDay) || cleanBillingDay < 1 || cleanBillingDay > 31) {
                    setStudentFormError('El día de cobro debe estar entre 1 y 31.');
                    return;
                  }

                  const wasInactive = targetStudent.activa === 0;
                  const nextActiveState = Number(formActiva);
                  const updatedStudent: Alumna = {
                    ...targetStudent,
                    nombre_completo: cleanName,
                    email: cleanEmail,
                    telefono_whatsapp: cleanPhone,
                    pais_id: cleanCountryId,
                    moneda_preferida: cleanCurrency,
                    cuota_mensual: cleanFee,
                    dia_de_pago: cleanBillingDay,
                    activa: nextActiveState,
                    notas: formNotas.trim() || undefined,
                  };

                  const updatedStudents = alumnas
                    .map((a) => (a.codigo === targetStudent.codigo ? updatedStudent : a))
                    .sort((a, b) => a.codigo.localeCompare(b.codigo));

                  // Keep payment name snapshots synchronized if the student name was updated
                  let updatedIncomes = ingresos;
                  if (targetStudent.nombre_completo !== updatedStudent.nombre_completo) {
                    updatedIncomes = ingresos.map((inc) =>
                      inc.alumna_codigo === targetStudent.codigo
                        ? { ...inc, alumna_nombre_snapshot: updatedStudent.nombre_completo }
                        : inc
                    );
                    setIngresos(updatedIncomes);
                  }

                  // Preserve all previous medical records as archived history & mark new one as current
                  const archivedAtIso = new Date().toISOString();
                  const oldStudentEmail = normalizeText(targetStudent.email);
                  const oldStudentName = normalizeText(targetStudent.nombre_completo);
                  const updatedRegistrations = fichas.map((reg) => {
                    if (reg.id === validatingRegistration.id) {
                      return {
                        ...reg,
                        validated: true,
                        linked_student_code: targetStudent.codigo,
                        is_current_record: true,
                        archived_at: undefined,
                      };
                    }
                    const belongsToTarget =
                      reg.linked_student_code === targetStudent.codigo ||
                      (oldStudentEmail && normalizeText(reg.email) === oldStudentEmail) ||
                      (oldStudentName && normalizeText(reg.nombre_completo) === oldStudentName);
                    if (belongsToTarget) {
                      return {
                        ...reg,
                        validated: true,
                        linked_student_code: targetStudent.codigo,
                        is_current_record: false,
                        archived_at: reg.archived_at || archivedAtIso,
                      };
                    }
                    return reg;
                  });

                  const newAuditEntries: RegistroAuditoria[] = [];
                  if (
                    targetStudent.cuota_mensual !== updatedStudent.cuota_mensual ||
                    targetStudent.moneda_preferida !== updatedStudent.moneda_preferida
                  ) {
                    newAuditEntries.push({
                      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                      fecha_hora: new Date().toLocaleString('es-ES'),
                      admin_email: adminEmail,
                      modulo: 'ALUMNAS',
                      tipo_accion: 'CAMBIO_CUOTA_ALUMNA',
                      detalle: `Modificación de cuota mensual para ${updatedStudent.nombre_completo} (${updatedStudent.codigo}) al vincular nueva ficha`,
                      monto_previo: `${targetStudent.moneda_preferida} ${targetStudent.cuota_mensual}`,
                      monto_nuevo: `${updatedStudent.moneda_preferida} ${updatedStudent.cuota_mensual}`,
                    });
                  }
                  newAuditEntries.push({
                    id: `log-${Date.now() + 1}-${Math.random().toString(36).substring(2, 6)}`,
                    fecha_hora: new Date().toLocaleString('es-ES'),
                    admin_email: adminEmail,
                    modulo: 'ALUMNAS',
                    tipo_accion: 'CAMBIO_CUOTA_ALUMNA',
                    detalle: `Actualización de ficha médica #${validatingRegistration.id} vinculada a ${updatedStudent.nombre_completo} (${updatedStudent.codigo})${wasInactive && nextActiveState === 1 ? ' + Reactivación' : ''}`,
                    monto_previo: wasInactive ? 'Inactiva' : 'Activa',
                    monto_nuevo: nextActiveState === 1 ? 'Activa (Ficha Vigente)' : 'Inactiva (Ficha Vigente)',
                  });

                  const updatedLogs = [...newAuditEntries, ...logsAuditoria];

                  setAlumnas(updatedStudents);
                  setFichas(updatedRegistrations);
                  setLogsAuditoria(updatedLogs);
                  persistirCambioInmediato({
                    ...getCurrentPayload(),
                    alumnas: updatedStudents,
                    ingresos: updatedIncomes,
                    fichas: updatedRegistrations,
                    logsAuditoria: updatedLogs,
                  });
                  resetValidationModalState();
                  return;
                }

                // ================================================================
                // MODE A: CREATE NEW STUDENT OR REGULAR EDIT EXISTING STUDENT
                // ================================================================
                const cleanCode = formCod.trim();
                const cleanName = formNombre.trim();
                const cleanEmail = formEmail.trim().toLowerCase();
                const cleanPhone = formTel.trim();
                const cleanCountryId = Number(formPais);
                const cleanCurrency = formMoneda.trim().toUpperCase();
                const cleanFee = Number(formCuota);
                const cleanBillingDay = Number(formDia);

                if (!cleanCode) {
                  setStudentFormError('El código de la alumna es obligatorio.');
                  return;
                }
                if (cleanName.length < 2) {
                  setStudentFormError('El nombre completo es obligatorio.');
                  return;
                }
                if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                  setStudentFormError('Ingresa un correo electrónico válido (campo obligatorio).');
                  return;
                }
                if (!cleanPhone || cleanPhone.replace(/[^\d]/g, '').length < 6) {
                  setStudentFormError('El teléfono WhatsApp es obligatorio (mínimo 6 dígitos).');
                  return;
                }
                if (!cleanCountryId || !mapaPaises.has(cleanCountryId)) {
                  setStudentFormError('Debes seleccionar un país válido.');
                  return;
                }
                if (!cleanCurrency) {
                  setStudentFormError('Debes seleccionar una moneda.');
                  return;
                }
                if (!Number.isFinite(cleanFee) || cleanFee <= 0) {
                  setStudentFormError('La cuota mensual pactada debe ser mayor a 0.');
                  return;
                }
                if (!Number.isInteger(cleanBillingDay) || cleanBillingDay < 1 || cleanBillingDay > 31) {
                  setStudentFormError('El día de cobro debe estar entre 1 y 31.');
                  return;
                }

                // Prevent silent overwrite of an existing student code
                const duplicateCodeOwner = alumnas.find(
                  (existing) =>
                    existing.codigo === cleanCode &&
                    (!alumnaEdit || existing.codigo !== alumnaEdit.codigo)
                );
                if (duplicateCodeOwner) {
                  setStudentFormError(
                    `El código ${cleanCode} ya pertenece a ${duplicateCodeOwner.nombre_completo}. Usa el código sugerido ${getNextStudentCode(alumnas)} u otro libre.`
                  );
                  return;
                }

                const newStudent: Alumna = {
                  codigo: cleanCode,
                  nombre_completo: cleanName,
                  email: cleanEmail,
                  telefono_whatsapp: cleanPhone,
                  pais_id: cleanCountryId,
                  moneda_preferida: cleanCurrency,
                  cuota_mensual: cleanFee,
                  fecha_inicio: alumnaEdit ? alumnaEdit.fecha_inicio : new Date().toISOString().split('T')[0],
                  dia_de_pago: cleanBillingDay,
                  activa: Number(formActiva),
                  notas: formNotas.trim() || undefined,
                };

                let updatedLogs = logsAuditoria;
                if (
                  alumnaEdit &&
                  (alumnaEdit.cuota_mensual !== newStudent.cuota_mensual ||
                    alumnaEdit.moneda_preferida !== newStudent.moneda_preferida)
                ) {
                  const auditEntry: RegistroAuditoria = {
                    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    fecha_hora: new Date().toLocaleString('es-ES'),
                    admin_email: adminEmail,
                    modulo: 'ALUMNAS',
                    tipo_accion: 'CAMBIO_CUOTA_ALUMNA',
                    detalle: `Modificación de cuota mensual para ${newStudent.nombre_completo} (${newStudent.codigo})`,
                    monto_previo: `${alumnaEdit.moneda_preferida} ${alumnaEdit.cuota_mensual}`,
                    monto_nuevo: `${newStudent.moneda_preferida} ${newStudent.cuota_mensual}`,
                  };
                  updatedLogs = [auditEntry, ...logsAuditoria];
                  setLogsAuditoria(updatedLogs);
                }

                const previousCode = alumnaEdit ? alumnaEdit.codigo : newStudent.codigo;
                const withoutPrevious = alumnas.filter((x) => x.codigo !== previousCode);
                const updatedStudents = [...withoutPrevious, newStudent].sort((a, b) =>
                  a.codigo.localeCompare(b.codigo)
                );

                // If student code or name changed, keep linked income records synchronized
                let updatedIncomes = ingresos;
                if (alumnaEdit && (alumnaEdit.codigo !== newStudent.codigo || alumnaEdit.nombre_completo !== newStudent.nombre_completo)) {
                  updatedIncomes = ingresos.map((inc) =>
                    inc.alumna_codigo === alumnaEdit.codigo
                      ? { ...inc, alumna_codigo: newStudent.codigo, alumna_nombre_snapshot: newStudent.nombre_completo }
                      : inc
                  );
                  setIngresos(updatedIncomes);
                }

                // If validating a pending registration form, atomically mark it validated & current
                let updatedRegistrations = fichas;
                if (validatingRegistration) {
                  updatedRegistrations = fichas.map((reg) =>
                    reg.id === validatingRegistration.id
                      ? {
                          ...reg,
                          validated: true,
                          linked_student_code: newStudent.codigo,
                          is_current_record: true,
                        }
                      : reg
                  );
                  setFichas(updatedRegistrations);
                }

                setAlumnas(updatedStudents);
                persistirCambioInmediato({
                  ...getCurrentPayload(),
                  alumnas: updatedStudents,
                  ingresos: updatedIncomes,
                  fichas: updatedRegistrations,
                  logsAuditoria: updatedLogs,
                });
                resetValidationModalState();
              }}
              className="space-y-3"
            >
              {/* EXISTING STUDENT PICKER (ONLY IN LINK MODE) */}
              {validatingRegistration && validationMode === 'link' && (() => {
                const candidateCodeSet = new Set(validationCandidates.map((c) => c.student.codigo));
                const queryNorm = normalizeText(linkSearchQuery);
                const filteredExistingStudents = [...alumnas]
                  .filter((student) => {
                    if (!queryNorm) return true;
                    return (
                      normalizeText(student.nombre_completo).includes(queryNorm) ||
                      normalizeText(student.codigo).includes(queryNorm) ||
                      normalizeText(student.email).includes(queryNorm) ||
                      (student.telefono_whatsapp || '').includes(queryNorm)
                    );
                  })
                  .sort((a, b) => {
                    const aCand = validationCandidates.find((c) => c.student.codigo === a.codigo)?.score || 0;
                    const bCand = validationCandidates.find((c) => c.student.codigo === b.codigo)?.score || 0;
                    if (aCand !== bCand) return bCand - aCand;
                    if (a.activa !== b.activa) return a.activa - b.activa; // Inactive students first
                    return a.nombre_completo.localeCompare(b.nombre_completo, 'es', { sensitivity: 'base' });
                  });

                const selectedTarget = alumnas.find((a) => a.codigo === linkTargetStudentCode) || null;
                const linkedPaymentCount = selectedTarget
                  ? ingresos.filter((inc) => inc.alumna_codigo === selectedTarget.codigo).length
                  : 0;
                const priorRegistrationsCount = selectedTarget
                  ? (studentRegistrationsMap.get(selectedTarget.codigo) || []).length
                  : 0;

                return (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
                      <label className="block text-[11px] font-bold text-emerald-950">
                        1. Selecciona la alumna existente (Activa o Inactiva) <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-2.5 text-stone-400" />
                        <input
                          type="text"
                          value={linkSearchQuery}
                          onChange={(e) => setLinkSearchQuery(e.target.value)}
                          placeholder="Buscar por nombre, código o email (ej: Abigail, 0014)..."
                          className="w-full rounded-xl border border-emerald-200 bg-white pl-8 pr-3 py-2 text-xs outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div className="max-h-40 overflow-y-auto rounded-xl border border-stone-200 bg-white divide-y divide-stone-100">
                        {filteredExistingStudents.length === 0 ? (
                          <div className="p-3 text-center text-[11px] text-stone-400">
                            No se encontraron alumnas con "{linkSearchQuery}".
                          </div>
                        ) : (
                          filteredExistingStudents.map((student) => {
                            const isSelected = student.codigo === linkTargetStudentCode;
                            const isSuggested = candidateCodeSet.has(student.codigo);
                            return (
                              <button
                                key={student.codigo}
                                type="button"
                                onClick={() => {
                                  const shouldReactivate = student.activa === 0;
                                  setReactivateLinkedStudent(shouldReactivate);
                                  applyLinkedStudentForm(
                                    student,
                                    validatingRegistration,
                                    updateContactFromRegistration,
                                    updateNameFromRegistration,
                                    shouldReactivate
                                  );
                                }}
                                className={`w-full flex items-center justify-between px-3 py-2 text-left transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-emerald-50 text-emerald-950'
                                    : 'hover:bg-stone-50 text-stone-800'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-bold text-rose-600">{student.codigo}</span>
                                    <span className="font-bold truncate">{student.nombre_completo}</span>
                                    {isSuggested && (
                                      <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[9px] font-bold">
                                        ✨ Sugerida
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-stone-500 truncate">
                                    {student.email || 'Sin email'} • {student.telefono_whatsapp || 'Sin WhatsApp'}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    student.activa === 1
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-stone-200 text-stone-700'
                                  }`}
                                >
                                  {student.activa === 1 ? '✅ Activa' : '⏸️ Inactiva'}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {selectedTarget && (
                      <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-stone-900">
                            Historial preservado para #{selectedTarget.codigo}
                          </span>
                          <span className="rounded-full bg-white border border-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                            {linkedPaymentCount} pago(s) • {priorRegistrationsCount} ficha(s) previa(s)
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 leading-snug">
                          Se conservará el código <strong>{selectedTarget.codigo}</strong>, su fecha de inicio ({selectedTarget.fecha_inicio}) y todos sus pagos. Su ficha anterior pasará a <strong>Historial Anterior</strong> y la nueva quedará como <strong>Ficha Vigente</strong>.
                        </p>

                        <div className="space-y-1.5 pt-1 border-t border-stone-200">
                          {selectedTarget.activa === 0 && (
                            <label className="flex items-center gap-2 text-[11px] font-bold text-emerald-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={reactivateLinkedStudent}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setReactivateLinkedStudent(checked);
                                  setFormActiva(checked ? 1 : 0);
                                }}
                                className="rounded border-stone-300 text-emerald-600"
                              />
                              <span>Reactivar alumna automáticamente (Inactiva → Activa)</span>
                            </label>
                          )}

                          <label className="flex items-center gap-2 text-[11px] font-semibold text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={updateContactFromRegistration}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setUpdateContactFromRegistration(checked);
                                applyLinkedStudentForm(
                                  selectedTarget,
                                  validatingRegistration,
                                  checked,
                                  updateNameFromRegistration,
                                  reactivateLinkedStudent
                                );
                              }}
                              className="rounded border-stone-300 text-rose-600"
                            />
                            <span>Actualizar correo y WhatsApp desde la nueva ficha</span>
                          </label>

                          {normalizeText(selectedTarget.nombre_completo) !==
                            normalizeText(validatingRegistration.nombre_completo) && (
                            <label className="flex items-center gap-2 text-[11px] font-semibold text-stone-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={updateNameFromRegistration}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setUpdateNameFromRegistration(checked);
                                  applyLinkedStudentForm(
                                    selectedTarget,
                                    validatingRegistration,
                                    updateContactFromRegistration,
                                    checked,
                                    reactivateLinkedStudent
                                  );
                                }}
                                className="rounded border-stone-300 text-rose-600"
                              />
                              <span>
                                Actualizar nombre del padrón a <strong>"{validatingRegistration.nombre_completo}"</strong>
                              </span>
                            </label>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* STUDENT PROFILE FIELDS (shown always in create/edit, or once a target student is selected in link mode) */}
              {(!validatingRegistration || validationMode === 'create' || Boolean(linkTargetStudentCode)) && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Código <span className="text-red-500">*</span>
                      </label>
                      <input
                        value={formCod}
                        onChange={(e) => setFormCod(e.target.value)}
                        required
                        disabled={Boolean(validatingRegistration && validationMode === 'link')}
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs font-mono font-bold disabled:bg-stone-100 disabled:text-stone-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Estado <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formActiva}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setFormActiva(val);
                          if (validatingRegistration && validationMode === 'link') {
                            setReactivateLinkedStudent(val === 1);
                          }
                        }}
                        required
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs font-bold"
                      >
                        <option value={1}>✅ Activa</option>
                        <option value={0}>⏸️ Inactiva</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                      Nombre Completo <span className="text-red-500">*</span>
                    </label>
                    <input
                      value={formNombre}
                      onChange={(e) => setFormNombre(e.target.value)}
                      required
                      placeholder="Ej: Ana García"
                      className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Correo Electrónico (Email) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        required
                        placeholder="alumna@gmail.com"
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Teléfono WhatsApp <span className="text-red-500">*</span>
                      </label>
                      <input
                        value={formTel}
                        onChange={(e) => setFormTel(e.target.value)}
                        required
                        placeholder="+1 305 555 0101"
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        País <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formPais}
                        onChange={(e) => {
                          const pId = Number(e.target.value);
                          setFormPais(pId);
                          const p = mapaPaises.get(pId);
                          if (p) {
                            setFormMoneda(p.moneda_defecto);
                            if (p.moneda_defecto === 'ARS') setFormCuota(40000);
                            else setFormCuota(40);
                          }
                        }}
                        required
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                      >
                        {paises.map((p) => (
                          <option key={p.id} value={p.id}>{p.bandera} {p.nombre}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Moneda Preferida <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formMoneda}
                        onChange={(e) => setFormMoneda(e.target.value)}
                        required
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                      >
                        {monedasDisponibles.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Cuota Mensual Pactada <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={formCuota}
                        onChange={(e) => setFormCuota(Number(e.target.value))}
                        required
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                        Día de Cobro (1-31) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={formDia}
                        onChange={(e) => setFormDia(Number(e.target.value))}
                        required
                        className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                      Notas / Observaciones <span className="text-stone-400 font-normal">(Opcional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={formNotas}
                      onChange={(e) => setFormNotas(e.target.value)}
                      placeholder="Detalles sobre entrenamiento, horarios o acuerdos especiales..."
                      className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                    />
                  </div>
                </>
              )}

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={resetValidationModalState}
                  className="flex-1 rounded-xl border border-stone-300 py-2.5 font-bold text-stone-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={Boolean(validatingRegistration && validationMode === 'link' && !linkTargetStudentCode)}
                  className={`flex-1 rounded-xl py-2.5 font-bold text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    validatingRegistration && validationMode === 'link'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {validatingRegistration
                    ? validationMode === 'link'
                      ? formActiva === 1
                        ? 'Vincular y Guardar Alumna'
                        : 'Vincular Ficha al Perfil'
                      : 'Validar y Crear Nueva Alumna'
                    : 'Guardar Alumna'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL ALTA / EDICIÓN PAÍS Y MONEDA (REQUERIMIENTO 2)           */}
      {/* ============================================================== */}
      {modalPais && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900">{paisEdit ? 'Editar País & Tasas' : 'Agregar Nuevo País'}</h3>
              <button onClick={() => setModalPais(false)} className="text-stone-400 hover:text-stone-600 text-sm">✕</button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const nuevo: Pais = {
                  id: paisEdit ? paisEdit.id : Date.now(),
                  nombre: formPaisNombre.trim(),
                  codigo_iso: formPaisIso.trim().toUpperCase(),
                  bandera: formPaisBandera.trim() || '🌍',
                  moneda_defecto: formPaisMoneda.trim().toUpperCase(),
                  tasa_a_usd: Number(formPaisTasaUsd) || 1.0,
                  tasa_a_ars: Number(formPaisTasaArs) || 1449.58,
                };
                const sinActual = paises.filter((x) => x.id !== nuevo.id);
                const nuevosPaises = [...sinActual, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre));
                setPaises(nuevosPaises);
                persistirCambioInmediato({
                  ...getCurrentPayload(),
                  paises: nuevosPaises,
                });
                setModalPais(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Nombre del País</label>
                <input
                  value={formPaisNombre}
                  onChange={(e) => setFormPaisNombre(e.target.value)}
                  required
                  placeholder="ej: Colombia, España..."
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Código ISO (2 letras)</label>
                  <input
                    value={formPaisIso}
                    onChange={(e) => setFormPaisIso(e.target.value)}
                    required
                    maxLength={2}
                    placeholder="CO, ES, US..."
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs uppercase font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Bandera (Emoji)</label>
                  <input
                    value={formPaisBandera}
                    onChange={(e) => setFormPaisBandera(e.target.value)}
                    required
                    placeholder="🇨🇴, 🇪🇸, 🇺🇸..."
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs text-center text-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Moneda Oficial / Defecto</label>
                <input
                  value={formPaisMoneda}
                  onChange={(e) => setFormPaisMoneda(e.target.value)}
                  required
                  placeholder="COP, EUR, USD, ARS..."
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs uppercase font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Tasa a USD (1 {formPaisMoneda} = ? USD)</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={formPaisTasaUsd}
                    onChange={(e) => setFormPaisTasaUsd(Number(e.target.value))}
                    required
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Tasa a ARS (1 {formPaisMoneda} = ? ARS)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formPaisTasaArs}
                    onChange={(e) => setFormPaisTasaArs(Number(e.target.value))}
                    required
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setModalPais(false)}
                  className="flex-1 rounded-xl border border-stone-300 py-2.5 font-bold text-stone-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-rose-600 py-2.5 font-bold text-white hover:bg-rose-700"
                >
                  Guardar País
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL PERSONALIZAR PLANTILLA RECORDATORIO (REQUERIMIENTO 6)     */}
      {/* ============================================================== */}
      {modalEditarPlantilla && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900">Personalizar Mensaje de Recordatorio</h3>
              <button onClick={() => setModalEditarPlantilla(false)} className="text-stone-400 hover:text-stone-600 text-sm">✕</button>
            </div>

            <p className="text-xs text-stone-500">
              Personaliza el mensaje que se enviará a las alumnas. Puedes usar las siguientes etiquetas dinámicas:
            </p>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {['{nombre}', '{monto}', '{moneda}', '{dia_cobro}', '{dias_restantes}', '{estado_detalle}', '{enlace_pago}'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTextoPlantillaTemp((prev) => `${prev} ${tag}`)}
                  className="rounded-lg bg-stone-100 px-2 py-1 font-mono font-bold text-rose-600 hover:bg-rose-50 border border-stone-200"
                >
                  + {tag}
                </button>
              ))}
            </div>

            <textarea
              rows={12}
              value={textoPlantillaTemp}
              onChange={(e) => setTextoPlantillaTemp(e.target.value)}
              className="w-full rounded-2xl border border-stone-300 p-3 text-xs leading-relaxed outline-none focus:border-rose-600 font-sans"
            />

            <div className="flex items-center justify-between pt-2 border-t">
              <button
                type="button"
                onClick={() =>
                  setTextoPlantillaTemp(
                    editingTemplateKind === 'PROMO' ? DEFAULT_PROMO_TEMPLATE : PLANTILLA_RECORDATORIO_DEFECTO
                  )
                }
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={13} /> Restaurar plantilla original
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalEditarPlantilla(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 font-bold text-stone-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editingTemplateKind === 'PROMO') {
                      setPromoTemplate(textoPlantillaTemp);
                      persistirCambioInmediato({
                        ...getCurrentPayload(),
                        promoTemplate: textoPlantillaTemp,
                      });
                    } else {
                      setPlantillaMsg(textoPlantillaTemp);
                      persistirCambioInmediato({
                        ...getCurrentPayload(),
                        plantillaMsg: textoPlantillaTemp,
                      });
                    }
                    setModalEditarPlantilla(false);
                  }}
                  className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  Guardar Plantilla
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: MESSAGE PREVIEW (WHATSAPP & EMAIL)                      */}
      {/* ============================================================== */}
      {showPreviewModal && (() => {
        const previewRecipient =
          allReminderRecipients.find((r) => r.id === previewRecipientId) ||
          filteredReminderRecipients[0] ||
          allReminderRecipients[0] ||
          null;
        const renderedMessage = previewRecipient
          ? buildCampaignMessage(previewRecipient, reminderMessageMode)
          : buildGenericBroadcastMessage(reminderMessageMode);
        const previewSubject =
          reminderMessageMode === 'PROMO'
            ? `🌟 Promoción Especial TotalHIIT${previewRecipient ? ` para ${previewRecipient.firstName}` : ''}`
            : `Recordatorio TotalHIIT${previewRecipient ? ` - ${previewRecipient.fullName}` : ''}`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                    <Eye size={16} className="text-rose-600" />
                    <span>Vista Previa del Mensaje</span>
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Así verá exactamente el mensaje la destinataria en WhatsApp y Email.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {allReminderRecipients.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[11px] font-bold text-stone-600">Previsualizar para:</label>
                  <select
                    value={previewRecipient?.id || ''}
                    onChange={(e) => setPreviewRecipientId(e.target.value)}
                    className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 outline-none"
                  >
                    {allReminderRecipients.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.audience === 'ACTIVE' ? '✅' : r.audience === 'INACTIVE' ? '⏸️' : '🌟'} {r.fullName} ({r.email || r.whatsapp || 'sin contacto'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* WhatsApp Bubble Preview */}
              <div className="rounded-2xl border border-emerald-200 bg-[#efeae2] p-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-emerald-900 uppercase tracking-wide">
                  <span className="flex items-center gap-1">
                    <MessageCircle size={12} className="text-emerald-700" /> Vista WhatsApp
                  </span>
                  <span>{previewRecipient?.whatsapp || 'Sin WhatsApp'}</span>
                </div>
                <div className="rounded-2xl rounded-tr-xs bg-[#d9fdd3] p-3.5 text-xs text-stone-900 shadow-xs whitespace-pre-line leading-relaxed">
                  {renderedMessage}
                </div>
              </div>

              {/* Email Preview */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold text-stone-600 uppercase tracking-wide">
                  <span className="flex items-center gap-1">
                    <Mail size={12} className="text-rose-600" /> Vista Correo Electrónico
                  </span>
                  <span>{previewRecipient?.email || 'Sin Email'}</span>
                </div>
                <div className="rounded-xl bg-white border border-stone-200 p-3 space-y-2">
                  <div className="border-b border-stone-100 pb-1.5 text-[11px]">
                    <span className="font-bold text-stone-500">Asunto:</span>{' '}
                    <span className="font-bold text-stone-900">{previewSubject}</span>
                  </div>
                  <div className="whitespace-pre-line text-xs text-stone-700 leading-relaxed">
                    {renderedMessage}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowPreviewModal(false);
                    setEditingTemplateKind(reminderMessageMode);
                    setTextoPlantillaTemp(reminderMessageMode === 'PROMO' ? promoTemplate : plantillaMsg);
                    setModalEditarPlantilla(true);
                  }}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Editar Plantilla
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="rounded-xl bg-stone-900 px-4 py-2 font-bold text-white hover:bg-stone-800 cursor-pointer"
                >
                  Cerrar Vista Previa
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL: BULK EMAIL DISPATCH (1 MESSAGE TO MANY VIA BCC / CCO)   */}
      {/* ============================================================== */}
      {showBulkEmailModal && (() => {
        const recipientsWithEmail = filteredReminderRecipients.filter(
          (r) => alumnasSeleccionadas.has(r.id) && Boolean(r.email && r.email.trim())
        );
        const emailListCsv = recipientsWithEmail.map((r) => r.email!.trim()).join(', ');
        const broadcastBody = buildGenericBroadcastMessage(reminderMessageMode);
        const mailtoHref = `mailto:?bcc=${encodeURIComponent(emailListCsv)}&subject=${encodeURIComponent(bulkEmailSubject)}&body=${encodeURIComponent(broadcastBody)}`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                    <Mail size={16} className="text-rose-600" />
                    <span>Envío Masivo de Email ({recipientsWithEmail.length} destinatarias)</span>
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Usa copia oculta (CCO / BCC) para proteger la privacidad de todos los correos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkEmailModal(false)}
                  className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-stone-600">
                    Destinatarias (CCO / BCC — {recipientsWithEmail.length} correos)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(emailListCsv);
                      setBulkEmailCopiedField('emails');
                      setTimeout(() => setBulkEmailCopiedField('none'), 2500);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>{bulkEmailCopiedField === 'emails' ? '¡Correos copiados!' : 'Copiar todos los correos'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={2}
                  value={emailListCsv}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-[11px] font-mono text-stone-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-600 mb-1">Asunto del Correo</label>
                <input
                  value={bulkEmailSubject}
                  onChange={(e) => setBulkEmailSubject(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 p-2.5 text-xs font-semibold outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-stone-600">Vista Previa del Mensaje</label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(broadcastBody);
                      setBulkEmailCopiedField('body');
                      setTimeout(() => setBulkEmailCopiedField('none'), 2500);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>{bulkEmailCopiedField === 'body' ? '¡Mensaje copiado!' : 'Copiar mensaje'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={8}
                  value={broadcastBody}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700 leading-relaxed"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
                <a
                  href={mailtoHref}
                  onClick={() => {
                    const nextSent = new Set(enviadosSesion);
                    recipientsWithEmail.forEach((r) => nextSent.add(r.id));
                    setEnviadosSesion(nextSent);
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 px-4 font-bold text-white hover:bg-rose-700 transition text-center cursor-pointer"
                >
                  <Send size={14} />
                  <span>Abrir Correo con las {recipientsWithEmail.length} en CCO</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const nextSent = new Set(enviadosSesion);
                    recipientsWithEmail.forEach((r) => nextSent.add(r.id));
                    setEnviadosSesion(nextSent);
                    setShowBulkEmailModal(false);
                  }}
                  className="rounded-xl border border-stone-300 px-4 py-2.5 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Marcar Enviadas y Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL: BULK WHATSAPP DISPATCH (GUIDED + BROADCAST COPY)        */}
      {/* ============================================================== */}
      {showBulkWhatsAppModal && (() => {
        const recipientsWithWa = filteredReminderRecipients.filter(
          (r) => alumnasSeleccionadas.has(r.id) && (r.whatsapp || '').replace(/[^\d]/g, '').length >= 6
        );
        const pendingWa = recipientsWithWa.filter((r) => !enviadosSesion.has(r.id));
        const broadcastText = buildGenericBroadcastMessage(reminderMessageMode);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                    <MessageCircle size={16} className="text-emerald-600" />
                    <span>Envío Masivo de WhatsApp ({recipientsWithWa.length} destinatarias)</span>
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Envía 1 por 1 con un solo clic (personalizado con el nombre de cada una) o copia el texto para tu Lista de Difusión.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkWhatsAppModal(false)}
                  className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-950">
                    Pendientes en este lote: {pendingWa.length} de {recipientsWithWa.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(broadcastText);
                      setBulkWhatsAppCopied(true);
                      setTimeout(() => setBulkWhatsAppCopied(false), 2500);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-300 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>{bulkWhatsAppCopied ? '¡Mensaje copiado!' : 'Copiar para Difusión'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={pendingWa.length === 0}
                  onClick={() => {
                    const nextRec = pendingWa[0];
                    if (!nextRec) return;
                    const phone = (nextRec.whatsapp || '').replace(/[^\d]/g, '');
                    const personalizedMsg = buildCampaignMessage(nextRec, reminderMessageMode);
                    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(personalizedMsg)}`, '_blank');
                    setEnviadosSesion((prev) => new Set(prev).add(nextRec.id));
                  }}
                  className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed py-3 px-4 font-bold text-white shadow-sm transition cursor-pointer"
                >
                  <Send size={14} />
                  <span>
                    {pendingWa.length > 0
                      ? `🚀 Abrir Siguiente Chat: ${pendingWa[0].fullName} (${pendingWa.length} restantes)`
                      : '✅ ¡Todas las destinatarias de este lote ya fueron abiertas!'}
                  </span>
                </button>
              </div>

              <div className="max-h-52 overflow-y-auto rounded-2xl border border-stone-200 divide-y divide-stone-100">
                {recipientsWithWa.map((rec) => {
                  const done = enviadosSesion.has(rec.id);
                  const phone = (rec.whatsapp || '').replace(/[^\d]/g, '');
                  return (
                    <div key={rec.id} className="flex items-center justify-between px-3 py-2">
                      <div className="min-w-0">
                        <div className="font-bold text-stone-800 truncate">{rec.fullName}</div>
                        <div className="text-[10px] font-mono text-stone-500">{rec.whatsapp}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const msg = buildCampaignMessage(rec, reminderMessageMode);
                          window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
                          setEnviadosSesion((prev) => new Set(prev).add(rec.id));
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                          done
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-700 hover:bg-emerald-50 hover:text-emerald-700'
                        }`}
                      >
                        {done ? '✓ Enviado' : 'Abrir Chat'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowBulkWhatsAppModal(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL: CREATE / EDIT MANUAL PROSPECT (CLIENTE POTENCIAL)       */}
      {/* ============================================================== */}
      {showProspectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900">
                {editingProspect ? 'Editar Cliente Potencial' : 'Agregar Cliente Potencial'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProspectModal(false)}
                className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {prospectFormError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                ⚠️ {prospectFormError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setProspectFormError('');
                const cleanName = prospectName.trim();
                const cleanEmail = prospectEmail.trim().toLowerCase();
                const cleanWa = prospectWhatsApp.trim();

                if (cleanName.length < 2) {
                  setProspectFormError('Ingresa el nombre del cliente potencial.');
                  return;
                }
                if (!cleanEmail && !cleanWa) {
                  setProspectFormError('Ingresa al menos un WhatsApp o un Correo Electrónico para poder contactarla.');
                  return;
                }
                if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
                  setProspectFormError('El correo electrónico no tiene un formato válido.');
                  return;
                }

                const newRecord: ProspectContact = {
                  id: editingProspect ? editingProspect.id : `lead-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                  fullName: cleanName,
                  email: cleanEmail || undefined,
                  whatsapp: cleanWa || undefined,
                  countryName: prospectCountry.trim() || undefined,
                  source: editingProspect ? editingProspect.source : 'MANUAL',
                  notes: prospectNotes.trim() || undefined,
                  createdAt: editingProspect ? editingProspect.createdAt : new Date().toISOString(),
                };

                const updatedProspects = editingProspect
                  ? prospects.map((p) => (p.id === editingProspect.id ? newRecord : p))
                  : [newRecord, ...prospects];

                setProspects(updatedProspects);
                persistirCambioInmediato({
                  ...getCurrentPayload(),
                  prospects: updatedProspects,
                });
                setShowProspectModal(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">
                  Nombre Completo <span className="text-red-500">*</span>
                </label>
                <input
                  value={prospectName}
                  onChange={(e) => setProspectName(e.target.value)}
                  required
                  placeholder="Ej: Laura Martínez"
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Teléfono WhatsApp</label>
                  <input
                    value={prospectWhatsApp}
                    onChange={(e) => setProspectWhatsApp(e.target.value)}
                    placeholder="+54 9 11 5555 0000"
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Correo Electrónico</label>
                  <input
                    type="email"
                    value={prospectEmail}
                    onChange={(e) => setProspectEmail(e.target.value)}
                    placeholder="laura@gmail.com"
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">País / Ciudad (Opcional)</label>
                <input
                  value={prospectCountry}
                  onChange={(e) => setProspectCountry(e.target.value)}
                  placeholder="Ej: Argentina, España, USA..."
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Notas / Origen (Opcional)</label>
                <textarea
                  rows={2}
                  value={prospectNotes}
                  onChange={(e) => setProspectNotes(e.target.value)}
                  placeholder="Ej: Hizo clase de prueba en diciembre, interesada en promo enero..."
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setShowProspectModal(false)}
                  className="flex-1 rounded-xl border border-stone-300 py-2.5 font-bold text-stone-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-rose-600 py-2.5 font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  {editingProspect ? 'Guardar Cambios' : 'Guardar Cliente Potencial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL MENSAJE INDIVIDUAL                                       */}
      {/* ============================================================== */}
      {modalMsg && alumnaMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900">Recordatorio: {alumnaMsg.nombre_completo}</h3>
              <button onClick={() => setModalMsg(false)} className="text-stone-400 hover:text-stone-600">✕</button>
            </div>

            <textarea
              rows={10}
              value={textoMsg}
              onChange={(e) => setTextoMsg(e.target.value)}
              className="w-full rounded-2xl border border-stone-300 p-3 text-xs leading-relaxed outline-none focus:border-rose-600"
            />

            <div className="flex flex-col gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(textoMsg);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                  } catch {}
                }}
                className="w-full rounded-xl border border-stone-300 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 flex items-center justify-center gap-1.5"
              >
                {copiado ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span>{copiado ? '¡Mensaje Copiado!' : 'Copiar Mensaje'}</span>
              </button>

              {alumnaMsg.telefono_whatsapp && (
                <a
                  href={`https://wa.me/${alumnaMsg.telefono_whatsapp.replace(/[^\d]/g, '')}?text=${encodeURIComponent(textoMsg)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-center text-xs font-bold text-white hover:bg-emerald-700 flex items-center justify-center gap-1.5"
                >
                  <MessageCircle size={15} />
                  <span>Abrir en WhatsApp</span>
                </a>
              )}

              {alumnaMsg.email && (
                <button
                  type="button"
                  onClick={() => {
                    abrirModalEmailBox(alumnaMsg.email || '', alumnaMsg.nombre_completo, `Recordatorio TotalHIIT - ${alumnaMsg.nombre_completo}`, textoMsg);
                    setModalMsg(false);
                  }}
                  className="w-full rounded-xl bg-stone-100 py-2 text-center text-xs font-bold text-stone-800 hover:bg-stone-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail size={15} />
                  <span>Preparar / Copiar para Correo</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL REGISTRAR / EDITAR INGRESO (REQUERIMIENTO 2)             */}
      {/* ============================================================== */}
      {modalIngreso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-3 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900">{ingresoEdit ? 'Editar Ingreso' : 'Registrar Ingreso'}</h3>
              <button
                onClick={() => {
                  setModalIngreso(false);
                  setIncomeFormError('');
                }}
                className="text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {incomeFormError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                ⚠️ {incomeFormError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setIncomeFormError('');
                const montoMes = Number(ingMonto) || 0;

                const selectedStudent =
                  ingTipo === 'CUOTA_ALUMNA'
                    ? alumnas.find((a) => a.codigo === ingAlumnaCod)
                    : undefined;

                if (ingTipo === 'CUOTA_ALUMNA' && !selectedStudent) {
                  setIncomeFormError('Debes seleccionar una alumna válida del padrón antes de guardar el ingreso.');
                  return;
                }
                if (montoMes <= 0) {
                  setIncomeFormError('El monto debe ser mayor a 0.');
                  return;
                }

                if (ingresoEdit) {
                  const labelMes = `${NOMBRES_MESES[ingMesPeriodo - 1]} ${ingAnioPeriodo}`;
                  const itemActualizado: Ingreso = {
                    ...ingresoEdit,
                    tipo_ingreso: ingTipo,
                    alumna_codigo: ingTipo === 'CUOTA_ALUMNA' ? selectedStudent?.codigo : undefined,
                    alumna_nombre_snapshot: ingTipo === 'CUOTA_ALUMNA' ? selectedStudent?.nombre_completo : undefined,
                    cliente_o_marca: ingTipo !== 'CUOTA_ALUMNA' ? ingClienteMarca : undefined,
                    concepto: ingConcepto,
                    fecha_pago: ingFecha,
                    moneda_original: ingMoneda,
                    monto_original: montoMes,
                    tasa_a_usd: ingTasaUsd,
                    tasa_a_ars: ingTasaArs,
                    usd_equivalente: Math.round(montoMes * ingTasaUsd * 100) / 100,
                    ars_equivalente: Math.round(montoMes * ingTasaArs * 100) / 100,
                    mes_periodo: ingMesPeriodo,
                    anio_periodo: ingAnioPeriodo,
                    mes_pagado_label: labelMes,
                    metodo_pago: ingMetodo,
                  };
                  const nuevosIngresos = ingresos.map((x) => (x.id === ingresoEdit.id ? itemActualizado : x));
                  const nuevoLog: RegistroAuditoria = {
                    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    fecha_hora: new Date().toLocaleString('es-ES'),
                    admin_email: adminEmail,
                    modulo: 'INGRESOS',
                    tipo_accion: 'EDICION_INGRESO',
                    detalle: `Edición del ingreso #${ingresoEdit.id}: ${ingConcepto}`,
                    monto_previo: `${ingresoEdit.moneda_original} ${ingresoEdit.monto_original}`,
                    monto_nuevo: `${ingMoneda} ${montoMes}`,
                  };
                  const nuevosLogs = [nuevoLog, ...logsAuditoria];
                  setIngresos(nuevosIngresos);
                  setLogsAuditoria(nuevosLogs);
                  persistirCambioInmediato({
                    ...getCurrentPayload(),
                    ingresos: nuevosIngresos,
                    logsAuditoria: nuevosLogs,
                  });
                  setModalIngreso(false);
                  return;
                }

                const cantMeses = ingTipo === 'CUOTA_ALUMNA' ? Math.max(Number(ingMesesAdelantados) || 1, 1) : 1;
                const nuevos: Ingreso[] = [];

                for (let k = 0; k < cantMeses; k++) {
                  let m = ingMesPeriodo + k;
                  let a = ingAnioPeriodo;
                  while (m > 12) {
                    m -= 12;
                    a += 1;
                  }
                  const labelMes = `${NOMBRES_MESES[m - 1]} ${a}`;
                  const conc = cantMeses > 1
                    ? `${ingConcepto} (Mes ${k + 1}/${cantMeses} - ${labelMes})`
                    : ingTipo === 'CUOTA_ALUMNA'
                    ? `${ingConcepto} (${labelMes})`
                    : ingConcepto;

                  nuevos.push({
                    id: `ing-${Date.now()}-${k}`,
                    tipo_ingreso: ingTipo,
                    alumna_codigo: ingTipo === 'CUOTA_ALUMNA' ? selectedStudent?.codigo : undefined,
                    alumna_nombre_snapshot: ingTipo === 'CUOTA_ALUMNA' ? selectedStudent?.nombre_completo : undefined,
                    cliente_o_marca: ingTipo !== 'CUOTA_ALUMNA' ? ingClienteMarca : undefined,
                    concepto: conc,
                    fecha_pago: ingFecha,
                    moneda_original: ingMoneda,
                    monto_original: montoMes,
                    tasa_a_usd: ingTasaUsd,
                    tasa_a_ars: ingTasaArs,
                    usd_equivalente: Math.round(montoMes * ingTasaUsd * 100) / 100,
                    ars_equivalente: Math.round(montoMes * ingTasaArs * 100) / 100,
                    mes_periodo: m,
                    anio_periodo: a,
                    mes_pagado_label: labelMes,
                    meses_adelantados: cantMeses,
                    metodo_pago: ingMetodo,
                    estado: 'APROBADO',
                  });
                }

                const nuevosIngresos = [...nuevos, ...ingresos];
                const nuevosLogsAud: RegistroAuditoria[] = [
                  ...nuevos.map((n) => ({
                    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    fecha_hora: new Date().toLocaleString('es-ES'),
                    admin_email: adminEmail,
                    modulo: 'INGRESOS' as const,
                    tipo_accion: 'EDICION_INGRESO' as const,
                    detalle: `Nuevo ingreso registrado: ${n.concepto} (${n.moneda_original} ${n.monto_original})`,
                    monto_previo: '0',
                    monto_nuevo: `${n.moneda_original} ${n.monto_original}`,
                  })),
                  ...logsAuditoria,
                ];

                setIngresos(nuevosIngresos);
                setLogsAuditoria(nuevosLogsAud);
                persistirCambioInmediato({
                  ...getCurrentPayload(),
                  ingresos: nuevosIngresos,
                  logsAuditoria: nuevosLogsAud,
                });
                setModalIngreso(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Tipo de Ingreso</label>
                <select
                  value={ingTipo}
                  onChange={(e) => setIngTipo(e.target.value as typeof ingTipo)}
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                >
                  <option value="CUOTA_ALUMNA">Cuota de Alumna</option>
                  <option value="CONTRATACION_APP">Contratación de App</option>
                  <option value="COLABORACION_MARCA">Colaboración con Marca</option>
                  <option value="OTRO_INGRESO">Otro Ingreso</option>
                </select>
              </div>

              {ingTipo === 'CUOTA_ALUMNA' ? (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Alumna</label>
                    <select
                      value={ingAlumnaCod}
                      onChange={(e) => {
                        const cod = e.target.value;
                        setIngAlumnaCod(cod);
                        const al = alumnas.find((a) => a.codigo === cod);
                        if (al) {
                          setIngMoneda(al.moneda_preferida);
                          setIngMonto(al.cuota_mensual || (al.moneda_preferida === 'ARS' ? 40000 : 40));
                          const p = mapaPaises.get(al.pais_id);
                          if (p) {
                            setIngTasaUsd(p.tasa_a_usd);
                            setIngTasaArs(p.tasa_a_ars);
                          }
                        }
                      }}
                      required
                      className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                    >
                      <option value="">Selecciona alumna...</option>
                      {alumnas.map((a) => (
                        <option key={a.codigo} value={a.codigo}>{a.codigo} — {a.nombre_completo}</option>
                      ))}
                    </select>
                  </div>

                  {/* Sección Mes Pagado y Meses Adelantados (Requerimiento 3) */}
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-rose-800 flex items-center gap-1">
                        <Calendar size={13} /> Mes Abonado & Pagos Adelantados
                      </span>
                      <span className="text-[10px] text-rose-600 font-semibold">1 alumna, N meses</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">Mes</label>
                        <select
                          value={ingMesPeriodo}
                          onChange={(e) => setIngMesPeriodo(Number(e.target.value))}
                          className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs font-semibold"
                        >
                          {NOMBRES_MESES.map((nom, idx) => (
                            <option key={idx + 1} value={idx + 1}>{nom}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">Año</label>
                        <input
                          type="number"
                          value={ingAnioPeriodo}
                          onChange={(e) => setIngAnioPeriodo(Number(e.target.value))}
                          className="w-full rounded-xl border border-stone-300 bg-white p-2 text-xs font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-stone-600 mb-0.5">¿Meses a pagar?</label>
                        <select
                          value={ingMesesAdelantados}
                          onChange={(e) => setIngMesesAdelantados(Number(e.target.value))}
                          className="w-full rounded-xl border border-rose-300 bg-white p-2 text-xs font-bold text-rose-700"
                        >
                          <option value={1}>1 mes (Normal)</option>
                          <option value={2}>2 meses</option>
                          <option value={3}>3 meses (Trimestre)</option>
                          <option value={6}>6 meses (Semestre)</option>
                          <option value={12}>12 meses (Año)</option>
                        </select>
                      </div>
                    </div>

                    {ingMesesAdelantados > 1 && (
                      <div className="rounded-xl bg-white border border-rose-200 p-2 text-[11px] text-rose-800">
                        💡 Se generarán <strong>{ingMesesAdelantados} registros individuales</strong> consecutivos (cuota mensual: ${ingMonto} {ingMoneda}). Total cobrado hoy: <strong>${ingMonto * ingMesesAdelantados} {ingMoneda}</strong>.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Empresa / Marca</label>
                  <input
                    value={ingClienteMarca}
                    onChange={(e) => setIngClienteMarca(e.target.value)}
                    required
                    placeholder="Marca de Suplementos..."
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Concepto</label>
                <input
                  value={ingConcepto}
                  onChange={(e) => setIngConcepto(e.target.value)}
                  required
                  placeholder="Cuota Mensual TotalHIIT"
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Fecha de Cobro</label>
                  <input
                    type="date"
                    value={ingFecha}
                    onChange={(e) => {
                      const f = e.target.value;
                      setIngFecha(f);
                      const cot = obtenerCotizacionParaFecha(f);
                      if (ingMoneda === 'USD') {
                        setIngTasaUsd(1);
                        setIngTasaArs(cot.usd_a_ars);
                      } else if (ingMoneda === 'EUR') {
                        setIngTasaUsd(Math.round((cot.eur_a_ars / cot.usd_a_ars) * 10000) / 10000);
                        setIngTasaArs(cot.eur_a_ars);
                      } else if (ingMoneda === 'ARS') {
                        setIngTasaUsd(Math.round((1 / cot.usd_a_ars) * 1000000) / 1000000);
                        setIngTasaArs(1);
                      }
                    }}
                    required
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                  <span className="block mt-0.5 text-[9px] text-stone-500">
                    Foto cambiaria: 1 USD = ${ingTasaArs} ARS ({obtenerCotizacionParaFecha(ingFecha).fuente})
                  </span>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Método</label>
                  <select
                    value={ingMetodo}
                    onChange={(e) => setIngMetodo(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    <option value="Transferencia">Transferencia</option>
                    <option value="PayPal">PayPal</option>
                    <option value="Stripe">Stripe</option>
                    <option value="MercadoPago">MercadoPago</option>
                    <option value="Efectivo">Efectivo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Monto</label>
                  <input
                    type="number"
                    value={ingMonto}
                    onChange={(e) => setIngMonto(Number(e.target.value))}
                    required
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Moneda</label>
                  <select
                    value={ingMoneda}
                    onChange={(e) => {
                      const m = e.target.value;
                      setIngMoneda(m);
                      const p = paises.find((x) => x.moneda_defecto === m);
                      if (p) {
                        setIngTasaUsd(p.tasa_a_usd);
                        setIngTasaArs(p.tasa_a_ars);
                      }
                    }}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    {monedasDisponibles.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-1 border-t">
                <button
                  type="button"
                  onClick={() => setModalIngreso(false)}
                  className="flex-1 rounded-xl border border-stone-300 py-2 font-bold text-stone-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-rose-600 py-2 font-bold text-white hover:bg-rose-700"
                >
                  {ingresoEdit ? 'Guardar Cambios' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL REGISTRAR / EDITAR EGRESO (REQUERIMIENTO 2)              */}
      {/* ============================================================== */}
      {modalEgreso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-3 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-stone-900">{egresoEdit ? 'Editar Egreso' : 'Declarar Egreso'}</h3>
              <button onClick={() => setModalEgreso(false)} className="text-stone-400 hover:text-stone-600">✕</button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const monto = Number(egrMonto) || 0;

                if (egresoEdit) {
                  const itemActualizado: Egreso = {
                    ...egresoEdit,
                    categoria: egrCat,
                    concepto: egrConcepto,
                    fecha: egrFecha,
                    proveedor: egrProv,
                    moneda_original: egrMoneda,
                    monto_original: monto,
                    tasa_a_usd: egrTasaUsd,
                    tasa_a_ars: egrTasaArs,
                    usd_equivalente: Math.round(monto * egrTasaUsd * 100) / 100,
                    ars_equivalente: Math.round(monto * egrTasaArs * 100) / 100,
                    mes_periodo: Number(egrFecha.split('-')[1]) || 6,
                    anio_periodo: Number(egrFecha.split('-')[0]) || 2026,
                  };
                  const nuevosEgresos = egresos.map((x) => (x.id === egresoEdit.id ? itemActualizado : x));
                  const nuevoLog: RegistroAuditoria = {
                    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    fecha_hora: new Date().toLocaleString('es-ES'),
                    admin_email: adminEmail,
                    modulo: 'EGRESOS',
                    tipo_accion: 'EDICION_EGRESO',
                    detalle: `Edición de egreso #${egresoEdit.id}: ${egrConcepto}`,
                    monto_previo: `${egresoEdit.moneda_original} ${egresoEdit.monto_original}`,
                    monto_nuevo: `${egrMoneda} ${monto}`,
                  };
                  const nuevosLogs = [nuevoLog, ...logsAuditoria];
                  setEgresos(nuevosEgresos);
                  setLogsAuditoria(nuevosLogs);
                  persistirCambioInmediato({
                    ...getCurrentPayload(),
                    egresos: nuevosEgresos,
                    logsAuditoria: nuevosLogs,
                  });
                  setModalEgreso(false);
                  return;
                }

                const nuevo: Egreso = {
                  id: `egr-${Date.now()}`,
                  categoria: egrCat,
                  concepto: egrConcepto,
                  fecha: egrFecha,
                  proveedor: egrProv,
                  moneda_original: egrMoneda,
                  monto_original: monto,
                  tasa_a_usd: egrTasaUsd,
                  tasa_a_ars: egrTasaArs,
                  usd_equivalente: Math.round(monto * egrTasaUsd * 100) / 100,
                  ars_equivalente: Math.round(monto * egrTasaArs * 100) / 100,
                  mes_periodo: Number(egrFecha.split('-')[1]) || 6,
                  anio_periodo: Number(egrFecha.split('-')[0]) || 2026,
                  metodo_pago: 'Tarjeta',
                };
                const nuevosEgresos = [nuevo, ...egresos];
                const nuevoLog: RegistroAuditoria = {
                  id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                  fecha_hora: new Date().toLocaleString('es-ES'),
                  admin_email: adminEmail,
                  modulo: 'EGRESOS',
                  tipo_accion: 'EDICION_EGRESO',
                  detalle: `Nuevo egreso registrado: ${nuevo.concepto} (${nuevo.moneda_original} ${nuevo.monto_original})`,
                  monto_previo: '0',
                  monto_nuevo: `${nuevo.moneda_original} ${nuevo.monto_original}`,
                };
                const nuevosLogs = [nuevoLog, ...logsAuditoria];
                setEgresos(nuevosEgresos);
                setLogsAuditoria(nuevosLogs);
                persistirCambioInmediato({
                  ...getCurrentPayload(),
                  egresos: nuevosEgresos,
                  logsAuditoria: nuevosLogs,
                });
                setModalEgreso(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Categoría</label>
                <select
                  value={egrCat}
                  onChange={(e) => setEgrCat(e.target.value as typeof egrCat)}
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                >
                  <option value="PUBLICIDAD">📢 Publicidad (Meta/Google)</option>
                  <option value="IMPUESTOS">🏛️ Impuestos</option>
                  <option value="EQUIPOS">🎥 Reposición Equipos / Suministros</option>
                  <option value="SOFTWARE_HOSTING">💻 Software / Hosting</option>
                  <option value="OTRO_EGRESO">📦 Otros Gastos</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Concepto</label>
                <input
                  value={egrConcepto}
                  onChange={(e) => setEgrConcepto(e.target.value)}
                  required
                  placeholder="Micrófono inalámbrico, Meta Ads..."
                  className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Proveedor</label>
                  <input
                    value={egrProv}
                    onChange={(e) => setEgrProv(e.target.value)}
                    placeholder="Meta Ads, Amazon..."
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Fecha</label>
                  <input
                    type="date"
                    value={egrFecha}
                    onChange={(e) => setEgrFecha(e.target.value)}
                    required
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Monto</label>
                  <input
                    type="number"
                    value={egrMonto}
                    onChange={(e) => setEgrMonto(Number(e.target.value))}
                    required
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-0.5">Moneda</label>
                  <select
                    value={egrMoneda}
                    onChange={(e) => {
                      const m = e.target.value;
                      setEgrMoneda(m);
                      const p = paises.find((x) => x.moneda_defecto === m);
                      if (p) {
                        setEgrTasaUsd(p.tasa_a_usd);
                        setEgrTasaArs(p.tasa_a_ars);
                      }
                    }}
                    className="w-full rounded-xl border border-stone-300 p-2 text-xs"
                  >
                    {monedasDisponibles.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-1 border-t">
                <button
                  type="button"
                  onClick={() => setModalEgreso(false)}
                  className="flex-1 rounded-xl border border-stone-300 py-2 font-bold text-stone-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-stone-800 py-2 font-bold text-white hover:bg-stone-900"
                >
                  {egresoEdit ? 'Guardar Cambios' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL COPIAR RECORDATORIO POR EMAIL (REQUERIMIENTO 1)          */}
      {/* ============================================================== */}
      {modalEmailBox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <Mail size={16} className="text-rose-600" />
                <h3 className="text-sm font-bold text-stone-900">
                  Enviar Recordatorio por Email — {emailAlumnaNombre}
                </h3>
              </div>
              <button
                onClick={() => setModalEmailBox(false)}
                className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-stone-500">
              Copia los datos con un solo clic para pegarlos en tu cliente de correo favorito (Gmail, Outlook Web, Yahoo, etc.) sin abrir aplicaciones externas no deseadas.
            </p>

            {/* Destinatario */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-stone-600">Destinatario (Email):</label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(emailDestino);
                      setCopiadoEmailCampo('email');
                      setTimeout(() => setCopiadoEmailCampo('ninguno'), 2000);
                    } catch {}
                  }}
                  className="flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  {copiadoEmailCampo === 'email' ? <CheckCircle2 size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiadoEmailCampo === 'email' ? '¡Email Copiado!' : 'Copiar Email'}</span>
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={emailDestino}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 font-mono text-xs text-stone-800 select-all"
              />
            </div>

            {/* Asunto */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-stone-600">Asunto del Correo:</label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(asuntoEmail);
                      setCopiadoEmailCampo('asunto');
                      setTimeout(() => setCopiadoEmailCampo('ninguno'), 2000);
                    } catch {}
                  }}
                  className="flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  {copiadoEmailCampo === 'asunto' ? <CheckCircle2 size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiadoEmailCampo === 'asunto' ? '¡Asunto Copiado!' : 'Copiar Asunto'}</span>
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={asuntoEmail}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 font-semibold text-xs text-stone-800 select-all"
              />
            </div>

            {/* Cuerpo del Mensaje */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-stone-600">Cuerpo del Mensaje:</label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(cuerpoEmail);
                      setCopiadoEmailCampo('cuerpo');
                      setTimeout(() => setCopiadoEmailCampo('ninguno'), 2000);
                    } catch {}
                  }}
                  className="flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  {copiadoEmailCampo === 'cuerpo' ? <CheckCircle2 size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copiadoEmailCampo === 'cuerpo' ? '¡Mensaje Copiado!' : 'Copiar Mensaje Completo'}</span>
                </button>
              </div>
              <textarea
                rows={9}
                readOnly
                value={cuerpoEmail}
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-800 select-all font-sans"
              />
            </div>

            {/* Acciones Rápidas */}
            <div className="pt-2 border-t space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const textoTotal = `Para: ${emailDestino}\nAsunto: ${asuntoEmail}\n\n${cuerpoEmail}`;
                    try {
                      await navigator.clipboard.writeText(textoTotal);
                      setCopiadoEmailCampo('todo');
                      setTimeout(() => setCopiadoEmailCampo('ninguno'), 2000);
                    } catch {}
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 py-2.5 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  {copiadoEmailCampo === 'todo' ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  <span>{copiadoEmailCampo === 'todo' ? '¡Todo Copiado!' : '📋 Copiar Todo'}</span>
                </button>

                <a
                  href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(emailDestino)}&su=${encodeURIComponent(asuntoEmail)}&body=${encodeURIComponent(cuerpoEmail)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-red-600 py-2.5 font-bold text-white hover:bg-red-700 shadow-xs cursor-pointer"
                >
                  <Mail size={14} />
                  <span>Redactar en Gmail Web</span>
                </a>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setModalEmailBox(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL HISTORIAL DE COTIZACIONES (REQUERIMIENTO 2)               */}
      {/* ============================================================== */}
      {modalHistorialCot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-2">
                <History size={16} className="text-rose-600" />
                <h3 className="text-sm font-bold text-stone-900">Historial de Cotizaciones de Divisas</h3>
              </div>
              <button onClick={() => setModalHistorialCot(false)} className="text-stone-400 hover:text-stone-600 text-sm">✕</button>
            </div>

            <p className="text-xs text-stone-500">
              Registro diario del Dólar Blue, Oficial y Euro vs Peso Argentino. Cada ingreso o egreso conserva la cotización exacta del día en que se realizó la operación (la foto guardada).
            </p>

            <div className="overflow-hidden rounded-2xl border border-stone-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 bg-stone-50 font-bold text-stone-600">
                  <tr>
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3">USD Blue (Venta)</th>
                    <th className="py-2.5 px-3">USD Oficial</th>
                    <th className="py-2.5 px-3">Euro Oficial</th>
                    <th className="py-2.5 px-3">Fuente</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {historialCot.map((h) => (
                    <tr key={h.fecha} className="hover:bg-stone-50/80">
                      <td className="py-2.5 px-3 font-semibold text-stone-800">{h.fecha}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">${h.usd_blue_venta}</td>
                      <td className="py-2.5 px-3 font-mono text-stone-700">${h.usd_oficial_venta}</td>
                      <td className="py-2.5 px-3 font-mono text-blue-700">${h.eur_venta}</td>
                      <td className="py-2.5 px-3 text-stone-500 text-[11px]">{h.fuente}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t">
              <button
                type="button"
                onClick={async () => {
                  setActualizandoCot(true);
                  const res = await consultarDolarApi();
                  if (res) {
                    setCotizacionLive(res);
                    setHistorialCot(cargarHistorialCotizaciones());
                  }
                  setActualizandoCot(false);
                }}
                disabled={actualizandoCot}
                className="flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-1.5 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <RotateCcw size={12} className={actualizandoCot ? 'animate-spin' : ''} />
                <span>Actualizar hoy desde DolarApi</span>
              </button>

              <button
                type="button"
                onClick={() => setModalHistorialCot(false)}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL DETALLE COMPLETO DE FICHA ALUMNA (GOOGLE FORM)           */}
      {/* ============================================================== */}
      {fichaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <ClipboardList size={18} className="text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    Ficha Integral: {fichaModal.nombre_completo} {fichaModal.apodo ? `("${fichaModal.apodo}")` : ''}
                  </h3>
                  <span className="text-[10px] text-stone-400 font-mono">
                    Registrado el {fichaModal.fecha_registro} • ID: {fichaModal.id}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setFichaModal(null)}
                className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Contenido en 10 Secciones Oficiales (49 Preguntas de Google Forms) */}
            <div className="space-y-3.5 max-h-[70vh] overflow-y-auto pr-1">
              {/* Sección 1: Datos Personales */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  1. Datos Personales & Identificación
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-700">
                  <div><strong>Correo Electrónico:</strong> {fichaModal.email}</div>
                  <div><strong>Nombre y Apellido:</strong> {fichaModal.nombre || fichaModal.nombre_completo.split(' ')[0]} {fichaModal.apellido || fichaModal.nombre_completo.split(' ').slice(1).join(' ')}</div>
                  <div><strong>Sexo:</strong> {fichaModal.sexo}</div>
                  <div><strong>Apodo preferido:</strong> {fichaModal.apodo || '—'}</div>
                  <div><strong>Fecha de Nacimiento:</strong> {fichaModal.fecha_nacimiento}</div>
                  <div><strong>Edad:</strong> {fichaModal.edad} años</div>
                  <div className="sm:col-span-2"><strong>Dónde vives, localidad, País:</strong> {fichaModal.localidad_pais}</div>
                  <div className="sm:col-span-2 text-[10px] text-stone-400 font-mono">
                    Marca temporal original: {fichaModal.marca_temporal || fichaModal.fecha_registro}
                  </div>
                </div>
              </div>

              {/* Sección 2: Contextura Corporal */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  2. Contextura Corporal & Tallas
                </span>
                <div className="grid grid-cols-3 gap-2 text-stone-700">
                  <div className="bg-white p-2.5 rounded-xl border border-stone-200 text-center shadow-2xs">
                    <span className="text-[10px] text-stone-400 block font-bold">ALTURA (M)</span>
                    <strong className="text-sm text-stone-900">{fichaModal.altura}</strong>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-stone-200 text-center shadow-2xs">
                    <span className="text-[10px] text-stone-400 block font-bold">PESO (KG)</span>
                    <strong className="text-sm text-stone-900">{fichaModal.peso}</strong>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-stone-200 text-center shadow-2xs">
                    <span className="text-[10px] text-stone-400 block font-bold">TALLA DE REMERA</span>
                    <strong className="text-sm text-stone-900">Talla {fichaModal.talla_remera}</strong>
                  </div>
                </div>
              </div>

              {/* Sección 3: Datos Médicos Generales */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  3. Datos Médicos & Embarazos
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-stone-700">
                  <div><strong>Embarazos?:</strong> {fichaModal.embarazos}</div>
                  <div><strong>Tienes hijos?:</strong> {fichaModal.hijos}</div>
                  <div className="sm:col-span-3">
                    <strong>Alergias:</strong>{' '}
                    <span className={fichaModal.alergias !== 'Ninguna conocida' && fichaModal.alergias !== 'Ninguna indicada' && fichaModal.alergias !== 'Ninguna' ? 'text-red-700 font-bold' : ''}>
                      {fichaModal.alergias}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sección 4: Enfermedades y Patologías */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  4. Enfermedades, Patologías & Antecedentes Clínicos
                </span>
                <div className="space-y-1.5 text-stone-700">
                  <div>
                    <strong>¿Tuviste Coronavirus?:</strong> {fichaModal.tuvo_covid}
                    {fichaModal.secuelas_covid && <span className="text-amber-800 ml-1">— Secuelas: {fichaModal.secuelas_covid}</span>}
                  </div>
                  <div>
                    <strong>Problema articular/muscular/óseo:</strong> {fichaModal.problemas_musculares_oseos}
                    {(fichaModal.lesiones_desde_cuando || fichaModal.detalle_lesiones) && (
                      <span className="text-stone-800 block text-[11px] mt-0.5 ml-2">
                        ↳ ¿Desde cuándo? ¿Qué tienes?: {fichaModal.lesiones_desde_cuando || fichaModal.detalle_lesiones}
                      </span>
                    )}
                  </div>
                  {fichaModal.tratamiento_actual && (
                    <div><strong>Tratamiento actual:</strong> {fichaModal.tratamiento_actual}</div>
                  )}
                  <div>
                    <strong>Toma medicamentos diarios:</strong> {fichaModal.toma_medicamentos}
                    {(fichaModal.medicamentos_detalle || fichaModal.detalle_medicamentos) && (
                      <span className="text-stone-800 ml-1">
                        ({fichaModal.medicamentos_detalle || fichaModal.detalle_medicamentos})
                      </span>
                    )}
                  </div>
                  <div><strong>Discapacidad (motriz/auditiva/visual/verbal):</strong> {fichaModal.discapacidad || 'Ninguna'}</div>
                  {fichaModal.observaciones_medicas && (
                    <div><strong>Observaciones de utilidad:</strong> {fichaModal.observaciones_medicas}</div>
                  )}
                </div>
              </div>

              {/* Sección 5: Sustancias y Suplementos */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  5. Hábitos, Sustancias & Suplementación
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-700">
                  <div><strong>¿Consumes alcohol?:</strong> {fichaModal.consume_alcohol}</div>
                  <div>
                    <strong>¿Fumas?:</strong> {fichaModal.fuma}{' '}
                    {fichaModal.frecuencia_fuma ? `(Frecuencia: ${fichaModal.frecuencia_fuma})` : ''}
                  </div>
                  <div className="sm:col-span-2">
                    <strong>Suplementos / Hormonas / Anticonceptivos:</strong> {fichaModal.suplementos_anticonceptivos || 'Ninguno'}
                  </div>
                </div>
              </div>

              {/* Sección 6: Medios de Comunicación y Redes */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  6. Medios de Comunicación & Redes Sociales
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-700">
                  <div><strong>¿Cómo conoció TotalHIIT?:</strong> {fichaModal.como_conocio_totalhiit || '—'}</div>
                  <div><strong>Teléfono / WhatsApp:</strong> {fichaModal.telefono_whatsapp}</div>
                  <div><strong>Sumar a Grupo de WhatsApp:</strong> {fichaModal.sumar_grupo_whatsapp}</div>
                  <div><strong>Instagram de la Alumna:</strong> {fichaModal.instagram || '—'}</div>
                  <div className="sm:col-span-2">
                    <strong>Consentimiento fotos / grabaciones de clases:</strong> {fichaModal.consentimiento_fotos}
                  </div>
                  <div className="sm:col-span-2 rounded-xl border border-stone-200 bg-white p-2">
                    <span className="text-[10px] font-bold text-stone-400 uppercase block mb-1">
                      Seguimiento en Redes de TOTALHIIT:
                    </span>
                    <div className="grid grid-cols-3 gap-1 text-[11px]">
                      <div>📸 IG: <span className="font-semibold">{fichaModal.redes_instagram || '—'}</span></div>
                      <div>🎥 YT: <span className="font-semibold">{fichaModal.redes_youtube || '—'}</span></div>
                      <div>🏃 Seguirlos: <span className="font-semibold">{fichaModal.redes_voy_seguirlos || '—'}</span></div>
                    </div>
                  </div>
                  <div className="sm:col-span-2 rounded-xl bg-amber-50/70 border border-amber-200 p-2">
                    <strong className="text-amber-900 block text-[10px] uppercase">Contacto de Emergencia:</strong>
                    <span className="text-amber-950 font-medium">{fichaModal.contacto_emergencia}</span>
                  </div>
                </div>
              </div>

              {/* Sección 7: Objetivos y Metas */}
              <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block">
                  7. Objetivos & Metas
                </span>
                <div className="space-y-1.5 text-stone-800">
                  <div>
                    <strong>Objetivo Principal:</strong>{' '}
                    <span className="font-bold text-rose-700">{fichaModal.objetivo_principal}</span>
                  </div>
                  {fichaModal.motivo_totalhiit && (
                    <div><strong>¿Por qué decidiste TOTALHIIT?:</strong> {fichaModal.motivo_totalhiit}</div>
                  )}
                  {fichaModal.expectativas && (
                    <div><strong>¿Qué esperas recibir de TotalHIIT?:</strong> {fichaModal.expectativas}</div>
                  )}
                </div>
              </div>

              {/* Sección 8: Historia & Actividad Física */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  8. Historia & Actividad Física
                </span>
                <div className="space-y-1.5 text-stone-700">
                  <div>
                    <strong>¿Realiza actividad física actualmente?:</strong> {fichaModal.actividad_fisica_actual}
                    {fichaModal.detalle_actividad_actual && ` — ${fichaModal.detalle_actividad_actual}`}
                  </div>
                  {fichaModal.deportes_favoritos && (
                    <div><strong>3 Deportes o actividades favoritas:</strong> {fichaModal.deportes_favoritos}</div>
                  )}
                  {fichaModal.actividades_previas && (
                    <div><strong>Actividades que realizaste antes:</strong> {fichaModal.actividades_previas}</div>
                  )}
                  <div><strong>Horas aproximadas de sueño diario:</strong> {fichaModal.horas_sueno}</div>
                </div>
              </div>

              {/* Sección 9: Estado Emocional & Salud Mental */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2">
                <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">
                  9. Estado Emocional & Terapia
                </span>
                <div className="space-y-1.5 text-stone-700">
                  <div><strong>¿Cómo te sientes emocionalmente?:</strong> {fichaModal.estado_emocional || '—'}</div>
                  <div>
                    <strong>¿Asiste a terapia (tradicional o alternativa)?:</strong> {fichaModal.asiste_terapia || '—'}
                    {fichaModal.detalle_terapia && ` (${fichaModal.detalle_terapia})`}
                  </div>
                </div>
              </div>

              {/* Sección 10: Importante & Compromiso */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1.5">
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                  10. Compromiso & Disposición de Mejora
                </span>
                <div className="text-stone-800">
                  <strong>¿Dispuesto/a a recibir nuestra ayuda para mejorar su salud de forma integral y divertida?:</strong>{' '}
                  <span className="font-extrabold text-emerald-700 text-xs uppercase ml-1">
                    ✓ {fichaModal.compromiso_ayuda}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer de Acciones del Modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => exportarFichaIndividualPDF(fichaModal)}
                  className="flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <Printer size={13} className="text-rose-600" />
                  <span>Exportar a PDF</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/${fichaModal.telefono_whatsapp.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                    `¡Hola ${fichaModal.nombre || fichaModal.nombre_completo}! 👋 Te saluda Valentina de TOTALHIIT. Recibí tu Ficha de Registro y quiero coordinar contigo los detalles para validar tu ingreso al grupo. 💪✨`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer shadow-xs"
                >
                  <MessageCircle size={14} />
                  <span>Escribir por WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={() => deleteRegistration(fichaModal)}
                  className="flex items-center gap-1.5 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Eliminar Ficha</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    pasarFichaAAlumna(fichaModal);
                    setFichaModal(null);
                  }}
                  className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <UserCheck size={14} />
                  <span>+ Incorporar al Padrón de Alumnas</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFichaModal(null)}
                  className="rounded-xl border border-stone-300 px-4 py-2 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: STUDENT VERSIONED MEDICAL HISTORY                       */}
      {/* ============================================================== */}
      {studentHistoryModalCode && (() => {
        const studentRecord = alumnas.find((a) => a.codigo === studentHistoryModalCode);
        const versionList = studentRegistrationsMap.get(studentHistoryModalCode) || [];
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-rose-50 px-2 py-0.5 font-mono text-xs font-bold text-rose-700">
                      #{studentHistoryModalCode}
                    </span>
                    <h3 className="text-sm font-black text-stone-900">
                      Historial Médico de {studentRecord?.nombre_completo || 'Alumna'}
                    </h3>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {versionList.length} {versionList.length === 1 ? 'ficha registrada' : 'fichas registradas'} — compara evolución física, alergias, lesiones y medicamentos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStudentHistoryModalCode(null)}
                  className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {versionList.length === 0 ? (
                <div className="py-8 text-center text-stone-400">
                  Esta alumna aún no tiene fichas médicas vinculadas.
                </div>
              ) : (
                <div className="space-y-3">
                  {versionList.map((reg, index) => {
                    const isCurrent = reg.is_current_record === true || (reg.is_current_record !== false && index === 0);
                    return (
                      <div
                        key={reg.id}
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          isCurrent
                            ? 'border-emerald-300 bg-emerald-50/40'
                            : 'border-stone-200 bg-stone-50/70'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                isCurrent
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-stone-300 text-stone-700'
                              }`}
                            >
                              {isCurrent ? '🩺 Ficha Vigente' : '📁 Historial Anterior'}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-stone-700">
                              {reg.fecha_registro}
                            </span>
                            <span className="text-[11px] text-stone-500">• {reg.nombre_completo}</span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setStudentHistoryModalCode(null);
                                setFichaModal(reg);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-white border border-stone-300 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                            >
                              <Eye size={12} />
                              <span>Ver Completa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportarFichaIndividualPDF(reg)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white border border-stone-300 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Printer size={12} />
                              <span>PDF</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="rounded-xl bg-white/90 border border-stone-200/80 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-stone-400">Contextura & Meta</span>
                            <p className="font-bold text-stone-800 mt-0.5">
                              {reg.altura} • {reg.peso} (Talla {reg.talla_remera})
                            </p>
                            <p className="text-rose-700 font-semibold">{reg.objetivo_principal}</p>
                          </div>

                          <div className="rounded-xl bg-white/90 border border-stone-200/80 p-2.5">
                            <span className="block text-[10px] font-bold uppercase text-stone-400">Alergias / Lesiones / Medicación</span>
                            <p className="text-stone-800 mt-0.5">
                              <strong>Alergias:</strong> {reg.alergias || 'Ninguna'}
                            </p>
                            <p className="text-stone-700">
                              <strong>Lesiones:</strong> {reg.lesiones_desde_cuando || reg.detalle_lesiones || reg.problemas_musculares_oseos || 'No'}
                            </p>
                            <p className="text-stone-700">
                              <strong>Medicación:</strong> {reg.medicamentos_detalle || reg.detalle_medicamentos || reg.toma_medicamentos || 'No'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setStudentHistoryModalCode(null)}
                  className="rounded-xl border border-stone-300 px-4 py-2 font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
