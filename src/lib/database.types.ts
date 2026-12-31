import type { RevolutionCuenta } from "@/lib/revolution";

export type Profile = {
  id: string;
  nombre: string;
  referred_by: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  bio: string | null;
  instagram: string | null;
  tours_seen: string[];
  last_seen: string | null;
  accent_color: string | null;
  streak_reminder: boolean;
  badges_unlocked: string[];
  mejor_racha_celebrada: number;
  cover_url: string | null;
  created_at: string;
};

export type InversionAporte = {
  owner_id: string;
  activo: "BTC" | "UNI" | "SP500";
  mes: string;
  monto: number;
  unidades: number;
  created_at: string;
};

export type Cliente = {
  id: string;
  owner_id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  fecha: string | null;
  fondeo: string | null;
  cuenta: string | null;
  comision: number | null;
  calificado: boolean;
  mes_calificacion: string | null;
  inactivo: boolean;
  exness_ultima_operacion: string | null;
  exness_volumen_lotes: number | null;
  exness_comision_usd: number | null;
  exness_sync_at: string | null;
  created_at: string;
};

export type Finanza = {
  id: string;
  owner_id: string;
  tipo: "gasto" | "ahorro" | "inversion" | "sueno";
  fecha: string | null;
  categoria: string | null;
  descripcion: string;
  monto: number;
  created_at: string;
};

export type Settings = {
  id: number;
  usd_rate: number;
  comision_indirecta: Record<string, number>;
};

export type UserSettings = {
  owner_id: string;
  usd_rate: number;
  ahorro_pct_default: number;
  /** Regla opcional de reparto de ingresos (piso de Vida en USD/mes); null/undefined = desactivado. */
  distribucion?: { vida_usd: number } | null;
};

export type Ingreso = {
  id: string;
  owner_id: string;
  tipo: "spread" | "cpa";
  fecha: string;
  mes: string;
  moneda: "ARS" | "USD";
  monto_original: number;
  monto_ars: number;
  ahorro_pct: number | null;
  ahorro_monto: number | null;
  created_at: string;
};

export type TeamCommissionRow = {
  member_id: string;
  nombre: string;
  depth: number;
  referred_by: string | null;
  qualified_count: number;
  clientes_pendientes: number;
  own_commission_sum: number;
  rate: number;
  monto: number;
};

export type HistoricoMensual = {
  owner_id: string;
  mes: string;
  ingreso_spread: number;
  ingreso_cpa: number;
  gastos: number;
  ahorros: number;
  fondeos_nuevos: number;
  clientes_calificados: number;
  comision: number;
  notas: string | null;
  created_at: string;
};

export type TeamIncomeRow = {
  member_id: string;
  nombre: string;
  depth: number;
  spread: number;
  cpa: number;
  total: number;
};

export type TeamClienteRow = {
  cliente_id: string;
  owner_id: string;
  owner_nombre: string;
  depth: number;
  nombre: string;
  telefono: string | null;
  fecha: string | null;
  fondeo: string | null;
  cuenta: string | null;
  calificado: boolean;
  mes_calificacion: string | null;
};

export type Notificacion = {
  id: string;
  owner_id: string;
  tipo: "cliente_viejo" | "admin" | "inactividad" | "celebracion" | "racha_riesgo" | "seguimiento_cliente" | "resumen_diario" | "aplauso" | "pulso_diario" | "ranking_podio" | "cliente_enfriado" | "exness";
  titulo: string;
  cuerpo: string;
  cliente_id: string | null;
  from_nombre: string | null;
  leido: boolean;
  created_at: string;
};

export type PulsoDiario = {
  id: string;
  owner_id: string;
  fecha: string;
  emoji: "🔥" | "😅" | "😴";
  created_at: string;
};

export type PushSubscriptionRow = {
  id: string;
  owner_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
};

export type PushSubscriptionForSend = {
  owner_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type Meta = {
  id: string;
  owner_id: string;
  titulo: string;
  monto_objetivo: number;
  orden: number;
  created_at: string;
};

export type RetiroAhorro = {
  id: string;
  owner_id: string;
  fecha: string;
  monto: number;
  meta_id: string | null;
  descripcion: string;
  devuelto: number;
  created_at: string;
};

export type ExnessEvento = {
  id: string;
  owner_id: string;
  cliente_id: string | null;
  cuenta: string | null;
  tipo: string;
  titulo: string;
  detalle: string;
  created_at: string;
};

export type ExnessSyncEstado = {
  id: number;
  primera_vez: string | null;
  ultima: string | null;
  cuentas: number | null;
  clientes: number | null;
  error: string | null;
};

export type ExnessCuentaCliente = {
  cliente_id: string;
  nombre: string;
  cuenta_cargada: string;
  cuenta: string;
  tipo_cuenta: string | null;
  plataforma: string | null;
  creada: string | null;
  ultima_operacion: string | null;
  ftd: boolean | null;
  ftt: boolean | null;
  rango_deposito: number | null;
  rango_saldo: number | null;
};

export type ExnessPersonaNueva = {
  client_uid: string;
  registro: string | null;
  cuentas: string | null;
  cuenta: string | null;
  ftd: boolean;
  ftt: boolean;
};

export type GastoFijo = {
  id: string;
  owner_id: string;
  nombre: string;
  monto: number;
  moneda: "USD" | "ARS";
  aplica: "ambas" | "actual" | "nuevo";
  created_at: string;
};

export type PlanBmw = {
  owner_id: string;
  precio: number;
  meses_colchon: number;
  pct_anticipo: number;
  ahorro_mensual: number;
  ahorrado_inicial: number;
  situacion: "actual" | "nuevo";
  updated_at: string;
};

export type PlanBmwAporte = {
  id: string;
  owner_id: string;
  mes: string;
  monto: number;
  created_at: string;
};

export type Broadcast = {
  id: string;
  from_id: string;
  from_nombre: string;
  titulo: string;
  cuerpo: string;
  created_at: string;
};

export type Encuesta = {
  id: string;
  pregunta: string;
  opciones: string[];
  created_by: string;
  created_by_nombre: string;
  cerrada: boolean;
  created_at: string;
};

export type EncuestaVoto = {
  encuesta_id: string;
  owner_id: string;
  opcion: number;
  created_at: string;
};

export type EncuestaResultadoRow = {
  opcion: number;
  votos: number;
};

export type BroadcastReaccion = {
  broadcast_id: string;
  owner_id: string;
  emoji: string;
  created_at: string;
};

export type TeamActivityRow = {
  member_id: string;
  nombre: string;
  activity_date: string;
};

export type EventoEquipo = {
  id: string;
  tipo: "cliente_nuevo" | "cliente_calificado" | "racha_record" | "insignia" | "nivel_subida";
  titulo: string;
  cuerpo: string;
  actor_nombre: string;
  actor_id: string | null;
  created_at: string;
};

export type EventoReaccion = {
  evento_id: string;
  owner_id: string;
  emoji: string;
  created_at: string;
};

export type EventoCalendario = {
  id: string;
  created_by: string;
  titulo: string;
  descripcion: string | null;
  fecha_hora: string;
  created_at: string;
};

export type SolicitudLlamada = {
  id: string;
  owner_id: string;
  owner_nombre: string;
  tipo: "grupal" | "individual";
  admin_id: string | null;
  admin_nombre: string | null;
  motivo: string;
  estado: "pendiente" | "agendada" | "rechazada";
  fecha_hora: string | null;
  created_at: string;
};

export type EventoAsistencia = {
  evento_id: string;
  owner_id: string;
  owner_nombre: string;
  confirmado: boolean;
  created_at: string;
};

export type MetaEquipo = {
  id: string;
  mes: string;
  tipo: "clientes_nuevos" | "comision" | "invitados_presentacion";
  objetivo: number;
  created_by: string;
  created_at: string;
};

export type TeamMonthReportRow = {
  member_id: string;
  nombre: string;
  clientes_nuevos: number;
  comision: number;
  ingreso_ars: number;
};

export type MetaPuntual = {
  id: string;
  titulo: string;
  emoji: string;
  objetivo: number;
  fecha_limite: string | null;
  created_by: string;
  created_at: string;
};

export type MetaPuntualAporte = {
  id: string;
  meta_id: string;
  owner_id: string;
  cantidad: number;
  created_at: string;
};

export type InvitadoPresentacion = {
  id: string;
  owner_id: string;
  fecha: string;
  mes: string;
  cantidad: number;
  created_at: string;
};

export type TeamInvitadosRow = {
  member_id: string;
  nombre: string;
  cantidad: number;
};

export type TeamPuntosRow = {
  member_id: string;
  nombre: string;
  avatar_url: string | null;
  calificados: number;
  dias_activos: number;
  dias_combo: number;
  invitados: number;
  insignias: number;
  multiplicador: number;
  puntos: number;
  bonus: number;
};

export type TeamPuntosMesRow = {
  member_id: string;
  nombre: string;
  avatar_url: string | null;
  calificados: number;
  clientes_nuevos: number;
  dias_activos: number;
  dias_combo: number;
  invitados: number;
  tareas: number;
  aportes_metas: number;
  metas_cumplidas: number;
  multiplicador: number;
  puntos: number;
};

export type TeamSaludRow = {
  member_id: string;
  nombre: string;
  avatar_url: string | null;
  ultima_actividad: string | null;
  dias_sin_actividad: number;
  calificados_30d: number;
};

export type MetaPersonal = {
  id: string;
  owner_id: string;
  mes: string;
  objetivo: number;
  objetivo_usd: number | null;
  visible: boolean;
  created_at: string;
};

export type MisionTipo =
  | "contenido"
  | "reel"
  | "historias"
  | "testimonios"
  | "seguimiento"
  | "estudio"
  | "gimnasio"
  | "presentaciones"
  | "clientes_nuevos"
  | "calificados";

export type PremioPodio = {
  puesto: 1 | 2 | 3;
  premio: string | null;
  updated_by: string | null;
  updated_at: string;
};

export type ConexionDiaria = {
  owner_id: string;
  fecha: string;
  created_at: string;
};

export type MisionEquipo = {
  id: string;
  titulo: string;
  tipo: MisionTipo;
  objetivo: number;
  periodo: "semana" | "mes" | "sprint";
  fecha_inicio: string;
  fecha_fin: string;
  premio: string | null;
  created_by: string;
  created_at: string;
};

export type MisionConProgreso = MisionEquipo & {
  total: number;
  participantes: number;
  mio: number;
};

export type TeamMetaPersonalRow = {
  member_id: string;
  nombre: string;
  avatar_url: string | null;
  objetivo: number;
  actual: number;
};

export type ActividadLog = {
  id: string;
  owner_id: string;
  tipo: string;
  cantidad: number;
  fecha: string;
  created_at: string;
};

export type DesafioSemanal = {
  id: string;
  owner_id: string;
  semana: string;
  tipo: string;
  meta: number;
  created_at: string;
};

export type DesafioSemanaRow = {
  member_id: string;
  nombre: string;
  avatar_url: string | null;
  total: number;
  seguimientos: number;
  presentaciones: number;
  conversaciones: number;
  dias_activos: number;
  total_prev: number;
  nuevos_clientes: number;
};

export type ClienteComentario = {
  id: string;
  cliente_id: string;
  owner_id: string;
  mensaje: string;
  created_at: string;
};

// Minimal shape the Supabase client needs — not the full generated schema,
// just enough for typed table() calls in this app.
export type Evento = {
  id: string;
  titulo: string;
  descripcion: string | null;
  lugar: string | null;
  fecha_hora: string;
  precio: number | null;
  meta_entradas: number | null;
  created_by: string;
  created_at: string;
};

export type EventoEntrada = {
  id: string;
  evento_id: string;
  owner_id: string;
  comprador_nombre: string;
  telefono: string | null;
  email: string | null;
  cantidad: number;
  pagado: boolean;
  notas: string | null;
  created_at: string;
};

export type EventoEnlace = {
  evento_id: string;
  enlace: string;
  updated_by: string | null;
  updated_at: string;
};

export type EventoTotal = { evento_id: string; entradas: number; vendedores: number };

type TableDef<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ClienteContacto = {
  id: string;
  owner_id: string;
  cliente_id: string;
  created_at: string;
};

export type Presupuesto = {
  owner_id: string;
  categoria: string;
  monto: number;
};

export type ExnessInteresado = {
  client_uid: string;
  registro: string | null;
  cuentas: string | null;
  cuenta: string | null;
  ftd: boolean;
  ftt: boolean;
  nombre: string | null;
  email: string | null;
  whatsapp: string | null;
};

export type ExnessRankingFila = {
  client_uid: string;
  cliente_id: string | null;
  nombre: string | null;
  reward_usd: number;
  lotes: number;
  ultima_operacion: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<Profile, Partial<Profile> & { id: string; nombre: string }, Partial<Profile>>;
      clientes: TableDef<Cliente, Partial<Cliente> & { owner_id: string; nombre: string }, Partial<Cliente>>;
      finanzas: TableDef<Finanza, Partial<Finanza> & { owner_id: string; tipo: string; monto: number }, Partial<Finanza>>;
      settings: TableDef<Settings, Partial<Settings>, Partial<Settings>>;
      user_settings: TableDef<UserSettings, Partial<UserSettings> & { owner_id: string }, Partial<UserSettings>>;
      ingresos: TableDef<
        Ingreso,
        Partial<Ingreso> & { owner_id: string; tipo: string; fecha: string; mes: string; monto_original: number; monto_ars: number },
        Partial<Ingreso>
      >;
      historico_mensual: TableDef<
        HistoricoMensual,
        Partial<HistoricoMensual> & { owner_id: string; mes: string },
        Partial<HistoricoMensual>
      >;
      notificaciones: TableDef<
        Notificacion,
        Partial<Notificacion> & { owner_id: string; tipo: string; titulo: string; cuerpo: string },
        Partial<Notificacion>
      >;
      push_subscriptions: TableDef<
        PushSubscriptionRow,
        Partial<PushSubscriptionRow> & { owner_id: string; endpoint: string; p256dh: string; auth: string },
        Partial<PushSubscriptionRow>
      >;
      metas: TableDef<
        Meta,
        Partial<Meta> & { owner_id: string; titulo: string; monto_objetivo: number },
        Partial<Meta>
      >;
      retiros_ahorro: TableDef<
        RetiroAhorro,
        Partial<RetiroAhorro> & { owner_id: string; monto: number; descripcion: string },
        Partial<RetiroAhorro>
      >;
      cliente_contactos: TableDef<ClienteContacto, Partial<ClienteContacto> & { owner_id: string; cliente_id: string }, Partial<ClienteContacto>>;
      exness_interesados: TableDef<
        { client_uid: string; owner_id: string; nombre: string | null; email: string | null; whatsapp: string | null; updated_at: string },
        { client_uid: string; owner_id: string; nombre?: string | null; email?: string | null; whatsapp?: string | null },
        { nombre?: string | null; email?: string | null; whatsapp?: string | null }
      >;
      revolution_sync_estado: TableDef<
        { id: number; ultima: string | null; cuentas: number | null; corte: string | null; error: string | null },
        Partial<{ id: number; ultima: string | null; cuentas: number | null; corte: string | null; error: string | null }>,
        Partial<{ ultima: string | null; cuentas: number | null; corte: string | null; error: string | null }>
      >;
      partner_contactos: TableDef<
        { owner_id: string; partner: string; whatsapp: string | null },
        { owner_id: string; partner: string; whatsapp?: string | null },
        { whatsapp?: string | null }
      >;
      revolution_cuentas: TableDef<RevolutionCuenta, RevolutionCuenta, Partial<RevolutionCuenta>>;
      revisiones_cuentas: TableDef<
        { owner_id: string; cuenta: string; cliente_id: string | null; desde: string | null; hasta: string | null; datos: unknown; updated_at: string },
        { owner_id: string; cuenta: string; cliente_id?: string | null; desde?: string | null; hasta?: string | null; datos: unknown; updated_at?: string },
        { cliente_id?: string | null; datos?: unknown }
      >;
      inversion_aportes: TableDef<InversionAporte, Omit<InversionAporte, "created_at">, Partial<InversionAporte>>;
      presupuestos: TableDef<Presupuesto, Presupuesto, Partial<Presupuesto>>;
      exness_eventos: TableDef<ExnessEvento, Partial<ExnessEvento>, Partial<ExnessEvento>>;
      exness_sync_estado: TableDef<ExnessSyncEstado, Partial<ExnessSyncEstado>, Partial<ExnessSyncEstado>>;
      gastos_fijos: TableDef<
        GastoFijo,
        Partial<GastoFijo> & { owner_id: string; nombre: string; monto: number },
        Partial<GastoFijo>
      >;
      plan_bmw: TableDef<PlanBmw, Partial<PlanBmw> & { owner_id: string }, Partial<PlanBmw>>;
      plan_bmw_aportes: TableDef<
        PlanBmwAporte,
        Partial<PlanBmwAporte> & { owner_id: string; mes: string; monto: number },
        Partial<PlanBmwAporte>
      >;
      cliente_comentarios: TableDef<
        ClienteComentario,
        Partial<ClienteComentario> & { cliente_id: string; owner_id: string; mensaje: string },
        Partial<ClienteComentario>
      >;
      broadcasts: TableDef<
        Broadcast,
        Partial<Broadcast> & { from_id: string; from_nombre: string; titulo: string; cuerpo: string },
        Partial<Broadcast>
      >;
      broadcast_reacciones: TableDef<
        BroadcastReaccion,
        Partial<BroadcastReaccion> & { broadcast_id: string; owner_id: string; emoji: string },
        Partial<BroadcastReaccion>
      >;
      eventos: TableDef<
        Evento,
        Partial<Evento> & { created_by: string; titulo: string; fecha_hora: string },
        Partial<Evento>
      >;
      evento_entradas: TableDef<
        EventoEntrada,
        Partial<EventoEntrada> & { evento_id: string; owner_id: string; comprador_nombre: string },
        Partial<EventoEntrada>
      >;
      evento_enlaces: TableDef<
        EventoEnlace,
        Partial<EventoEnlace> & { evento_id: string; enlace: string },
        Partial<EventoEnlace>
      >;
      eventos_calendario: TableDef<
        EventoCalendario,
        Partial<EventoCalendario> & { created_by: string; titulo: string; fecha_hora: string },
        Partial<EventoCalendario>
      >;
      solicitudes_llamada: TableDef<
        SolicitudLlamada,
        Partial<SolicitudLlamada> & { owner_id: string; owner_nombre: string; tipo: string; motivo: string },
        Partial<SolicitudLlamada>
      >;
      evento_asistencia: TableDef<
        EventoAsistencia,
        Partial<EventoAsistencia> & { evento_id: string; owner_id: string; owner_nombre: string; confirmado: boolean },
        Partial<EventoAsistencia>
      >;
      metas_equipo: TableDef<
        MetaEquipo,
        Partial<MetaEquipo> & { mes: string; tipo: string; objetivo: number; created_by: string },
        Partial<MetaEquipo>
      >;
      pulso_diario: TableDef<
        PulsoDiario,
        Partial<PulsoDiario> & { owner_id: string; fecha: string; emoji: string },
        Partial<PulsoDiario>
      >;
      metas_puntuales: TableDef<
        MetaPuntual,
        Partial<MetaPuntual> & { titulo: string; objetivo: number; created_by: string },
        Partial<MetaPuntual>
      >;
      metas_puntuales_aportes: TableDef<
        MetaPuntualAporte,
        Partial<MetaPuntualAporte> & { meta_id: string; owner_id: string; cantidad: number },
        Partial<MetaPuntualAporte>
      >;
      invitados_presentacion: TableDef<
        InvitadoPresentacion,
        Partial<InvitadoPresentacion> & { owner_id: string; mes: string; cantidad: number },
        Partial<InvitadoPresentacion>
      >;
      eventos_equipo: TableDef<
        EventoEquipo,
        Partial<EventoEquipo> & { tipo: string; titulo: string; cuerpo: string; actor_nombre: string },
        Partial<EventoEquipo>
      >;
      evento_reacciones: TableDef<
        EventoReaccion,
        Partial<EventoReaccion> & { evento_id: string; owner_id: string; emoji: string },
        Partial<EventoReaccion>
      >;
      metas_personales: TableDef<
        MetaPersonal,
        Partial<MetaPersonal> & { owner_id: string; mes: string; objetivo: number },
        Partial<MetaPersonal>
      >;
      actividad_log: TableDef<
        ActividadLog,
        Partial<ActividadLog> & { owner_id: string; tipo: string; cantidad: number },
        Partial<ActividadLog>
      >;
      desafios_semanales: TableDef<
        DesafioSemanal,
        Partial<DesafioSemanal> & { owner_id: string; semana: string; tipo: string; meta: number },
        Partial<DesafioSemanal>
      >;
      encuestas: TableDef<
        Encuesta,
        Partial<Encuesta> & { pregunta: string; opciones: string[]; created_by: string; created_by_nombre: string },
        Partial<Encuesta>
      >;
      encuesta_votos: TableDef<
        EncuestaVoto,
        Partial<EncuestaVoto> & { encuesta_id: string; owner_id: string; opcion: number },
        Partial<EncuestaVoto>
      >;
      misiones_equipo: TableDef<
        MisionEquipo,
        Partial<MisionEquipo> & {
          titulo: string;
          tipo: string;
          objetivo: number;
          periodo: string;
          fecha_inicio: string;
          fecha_fin: string;
          created_by: string;
        },
        Partial<MisionEquipo>
      >;
      conexiones_diarias: TableDef<
        ConexionDiaria,
        Partial<ConexionDiaria> & { owner_id: string; fecha: string },
        Partial<ConexionDiaria>
      >;
      premios_podio: TableDef<PremioPodio, Partial<PremioPodio> & { puesto: number }, Partial<PremioPodio>>;
    };
    Views: Record<string, never>;
    Functions: {
      team_commission_summary: {
        Args: { target_month: string };
        Returns: TeamCommissionRow[];
      };
      team_income_ranking: {
        Args: { target_month: string };
        Returns: TeamIncomeRow[];
      };
      team_clientes: {
        Args: Record<string, never>;
        Returns: TeamClienteRow[];
      };
      misiones_activas_con_progreso: {
        Args: Record<string, never>;
        Returns: MisionConProgreso[];
      };
      team_puntos_mes: {
        Args: { target_month: string };
        Returns: TeamPuntosMesRow[];
      };
      send_broadcast: {
        Args: { p_titulo: string; p_cuerpo: string };
        Returns: undefined;
      };
      get_all_push_subscriptions: {
        Args: Record<string, never>;
        Returns: PushSubscriptionForSend[];
      };
      set_admin: {
        Args: { target_id: string; make_admin: boolean };
        Returns: undefined;
      };
      scan_clientes_viejos_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string; cantidad: number }[];
      };
      exness_sincronizar: {
        Args: { p_secret: string; p_cuentas: unknown; p_clientes: unknown };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      exness_registrar_error: {
        Args: { p_secret: string; p_error: string };
        Returns: undefined;
      };
      revolution_guardar: {
        Args: { p_secret: string; p_rows: unknown };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      revolution_registrar_error: {
        Args: { p_secret: string; p_error: string };
        Returns: undefined;
      };
      exness_guardar_rewards: {
        Args: { p_secret: string; p_rows: unknown };
        Returns: number;
      };
      exness_guardar_operativa: {
        Args: { p_secret: string; p_rows: unknown };
        Returns: number;
      };
      exness_analisis_cuentas: {
        Args: Record<string, never>;
        Returns: {
          cuenta: string;
          neto: number;
          rango_saldo: number | null;
          primer_deposito: string | null;
          ops: number;
          lotes: number;
          lote_prom: number;
          lote_max: number;
          min_prom: number | null;
          dias_activos: number;
          simbolos: Record<string, number>;
          ultima: string | null;
          actualizado: string;
        }[];
      };
      exness_cuentas_saldo: {
        Args: Record<string, never>;
        Returns: {
          cuenta: string;
          neto: number;
          primer_deposito: string | null;
          rango_saldo: number;
          rango_deposito: number | null;
          ultima_operacion: string | null;
          cliente_id: string | null;
          nombre: string | null;
          estado: string | null;
        }[];
      };
      exness_efectividad_primera_operacion: {
        Args: Record<string, never>;
        Returns: { cliente_id: string; nombre: string; avisado: string; confirmada: boolean }[];
      };
      exness_guardar_acumulado: {
        Args: { p_secret: string; p_rows: unknown };
        Returns: number;
      };
      reporte_datos: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      reporte_guardar_foto: {
        Args: { p_secret: string };
        Returns: number;
      };
      exness_acumulado_cuentas: {
        Args: Record<string, never>;
        Returns: { cuenta: string; reward_usd: number }[];
      };
      exness_spread_mes: {
        Args: { p_mes: string };
        Returns: { total: number; clientes: number }[];
      };
      exness_ranking_spread: {
        Args: { p_mes: string };
        Returns: ExnessRankingFila[];
      };
      exness_interesados: {
        Args: Record<string, never>;
        Returns: ExnessInteresado[];
      };
      exness_personas_nuevas: {
        Args: Record<string, never>;
        Returns: ExnessPersonaNueva[];
      };
      exness_mis_cuentas: {
        Args: Record<string, never>;
        Returns: ExnessCuentaCliente[];
      };
      exness_avisar_calificados: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      exness_cred_estado: {
        Args: Record<string, never>;
        Returns: { api_key_final: string; host: string; ultima: string | null; cuentas: number | null; clientes: number | null; error: string | null }[];
      };
      exness_cred_guardar: {
        Args: { p_secret: string; p_owner: string; p_key: string; p_cifrado: string; p_host: string };
        Returns: undefined;
      };
      exness_cred_leer: {
        Args: { p_secret: string };
        Returns: { owner_id: string; api_key: string; secreto_cifrado: string; host: string }[];
      };
      exness_cred_borrar: {
        Args: { p_secret: string; p_owner: string };
        Returns: undefined;
      };
      exness_cred_error: {
        Args: { p_secret: string; p_owner: string; p_error: string };
        Returns: undefined;
      };
      exness_sincronizar_propio: {
        Args: { p_secret: string; p_owner: string; p_cuentas: unknown; p_clientes: unknown; p_rewards: unknown };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      exness_falta_calificar: {
        Args: Record<string, never>;
        Returns: {
          client_uid: string;
          cliente_id: string | null;
          nombre: string | null;
          cuenta: string;
          cuentas: string[];
          creada: string | null;
          ultima: string | null;
          fondeo: number | null;
          rango_deposito: number | null;
          reward: number;
          meta: number;
          estimada: boolean;
        }[];
      };
      scan_clientes_enfriados_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string; cantidad: number }[];
      };
      scan_seguimiento_cliente_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string; cantidad: number }[];
      };
      scan_resumen_diario_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      desafio_semana: {
        Args: { p_semana: string };
        Returns: DesafioSemanaRow[];
      };
      sync_exness_clientes_cron: {
        Args: { p_secret: string; p_rows: unknown };
        Returns: number;
      };
      get_push_subscriptions_for_cron: {
        Args: { p_secret: string; p_owner_ids: string[] };
        Returns: PushSubscriptionForSend[];
      };
      team_activity_summary: {
        Args: Record<string, never>;
        Returns: TeamActivityRow[];
      };
      scan_inactivos_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      scan_streak_risk_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      notify_user: {
        Args: { target_id: string; p_titulo: string; p_cuerpo: string };
        Returns: undefined;
      };
      send_celebration_notification: {
        Args: { p_titulo: string; p_cuerpo: string };
        Returns: undefined;
      };
      get_all_push_subscriptions_public: {
        Args: Record<string, never>;
        Returns: PushSubscriptionForSend[];
      };
      team_month_report: {
        Args: { target_month: string };
        Returns: TeamMonthReportRow[];
      };
      team_invitados_summary: {
        Args: { target_month: string };
        Returns: TeamInvitadosRow[];
      };
      notify_users: {
        Args: { target_ids: string[]; p_titulo: string; p_cuerpo: string };
        Returns: undefined;
      };
      get_push_subscriptions_for_targets: {
        Args: { target_ids: string[] };
        Returns: PushSubscriptionForSend[];
      };
      aplaudir: {
        Args: { p_destino: string; p_emoji: string; p_contexto: string };
        Returns: string | null;
      };
      scan_aniversarios_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      scan_pulso_diario_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      scan_ranking_podio_cron: {
        Args: { p_secret: string };
        Returns: { owner_id: string; titulo: string; cuerpo: string }[];
      };
      get_push_subscriptions_de: {
        Args: { p_destino: string };
        Returns: PushSubscriptionForSend[];
      };
      log_evento_equipo: {
        Args: { p_tipo: string; p_titulo: string; p_cuerpo: string; p_actor_nombre: string };
        Returns: undefined;
      };
      team_puntos: {
        Args: Record<string, never>;
        Returns: TeamPuntosRow[];
      };
      team_salud: {
        Args: Record<string, never>;
        Returns: TeamSaludRow[];
      };
      team_metas_personales: {
        Args: { target_month: string };
        Returns: TeamMetaPersonalRow[];
      };
      perfil_mejor_mes: {
        Args: { target_id: string };
        Returns: { mes: string; cantidad: number }[];
      };
      dar_puntos: {
        Args: { target_id: string; p_puntos: number; p_mensaje: string };
        Returns: undefined;
      };
      eventos_totales: {
        Args: Record<string, never>;
        Returns: EventoTotal[];
      };
      perfil_tareas_recientes: {
        Args: { target_id: string; limite?: number };
        Returns: { id: string; tipo: string; cantidad: number; fecha: string; created_at: string }[];
      };
      admin_tareas_mes: {
        Args: { target_id: string; target_month: string };
        Returns: { id: string; tipo: string; cantidad: number; created_at: string }[];
      };
      encuesta_resultados: {
        Args: { target_id: string };
        Returns: EncuestaResultadoRow[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
