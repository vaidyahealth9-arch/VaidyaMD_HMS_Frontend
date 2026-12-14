'use client';



import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'next/navigation';

import { useForm, useFieldArray } from 'react-hook-form';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { patientsApi, opdApi, templatesApi, appointmentsApi, counselingApi, CounselingNote, billingApi, pharmacyApi, authApi } from '@/lib/api';

import { useAuth } from '@/contexts/AuthContext';
import { isUserDoctor, formatDoctorName, getTodayIst, formatDateToIst } from '@/lib/utils';

import {

  Stethoscope,

  HeartPulse,

  History,

  AlertTriangle,

  Sparkles,

  Save,

  CheckCircle,

  Plus,

  Calendar,

  User,

  FlaskConical,

  Pill,

  Clock,

  Printer,

  FileText,

  X,

  ChevronDown,

  ChevronUp,

  PanelLeftClose,

  PanelLeftOpen,

  Trash2,

  SlidersHorizontal,

  HeartHandshake,

  Eye,

  ClipboardList,

  Heart,

  Baby,

  Activity,

  Layers,

  RotateCcw,

} from 'lucide-react';

import { Button } from '@/shared/ui/button';

import { Input } from '@/shared/ui/input';

import { Card, CardHeader, CardTitle, CardContent } from '@/shared/ui/card';

import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/shared/ui/tabs';

import { Badge } from '@/shared/ui/badge';

import SmartOrderDialog from './SmartOrderDialog';

import TemplateManagementDialog, { ClinicalTemplateItem, RxTemplateItem } from './TemplateManagementDialog';

import PrintablePrescription from '@/components/common/PrintablePrescription';

import PrintableCounselingSheetModal from '@/components/common/PrintableCounselingSheetModal';

import ClinicalHistoryProformaModal from './ClinicalHistoryProformaModal';

import EditAlertsModal from '@/components/patients/EditAlertsModal';

import OPDSidebar from './OPDSidebar';

import OPDWorkbenchHeader from './OPDWorkbenchHeader';

import OPDVitalsSection from './OPDVitalsSection';

import OPDClinicalHistorySection from './OPDClinicalHistorySection';

import OPDPrescriptionSection from './OPDPrescriptionSection';

import ConsultationRecordModal from './ConsultationRecordModal';

import ConfirmDialog from '@/components/common/ConfirmDialog';

import { toast } from '@/contexts/ToastContext';

import { calculateBMI, formatDateTime } from '@/lib/utils';

import {

  CLINICAL_TEMPLATES,
  extractClinicalTemplateData,

  RxTemplate,

  COMMON_INVESTIGATION_OPTIONS,

  RX_TEMPLATES,

} from './opdTemplates';



export default function OPDWorkbench({

  patientId,

  patient: propPatient,
  partner: propPartner,

  triageData,

  appointment,

  onBack,

}: {

  patientId?: string;

  patient?: any;
  partner?: any;

  triageData?: any;

  appointment?: any;

  onBack?: () => void;

}) {

  const { user, activeRole } = useAuth();
  const userRole = (user?.role || activeRole || '').toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'super_admin' || userRole === 'hospital_admin';
  const isClinicianUser = isUserDoctor(user);

  const queryClient = useQueryClient();

  const selectedPatientId = patientId || '';

  const [smartOrderOpen, setSmartOrderOpen] = useState(false);

  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);

  const [templateDialogTab, setTemplateDialogTab] = useState<'clinical' | 'rx'>('clinical');

  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  const [viewingRecord, setViewingRecord] = useState<any>(null);

  const [printablePrescription, setPrintablePrescription] = useState<any>(null);

  const [activeConsultationRecordId, setActiveConsultationRecordId] = useState<string | null>(null);



  const [showEditAlertsModal, setShowEditAlertsModal] = useState(false);

  const [localAlerts, setLocalAlerts] = useState<string[] | null>(null);

  const [sidebarTab, setSidebarTab] = useState<'consultations' | 'counseling'>('consultations');

  const [viewingCounselingNote, setViewingCounselingNote] = useState<CounselingNote | null>(null);

  const [clinicalHistoryTemplate, setClinicalHistoryTemplate] = useState<'standard' | 'fertility' | 'gynaecology' | 'obstetric'>('standard');

  const [activeNoteTemplateId, setActiveNoteTemplateId] = useState<string | null>(null);

  const [pendingTemplateChange, setPendingTemplateChange] = useState<{

    type: 'mode' | 'template';

    targetValue: string;

    targetName: string;

  } | null>(null);



  // Fetch Counselor Notes for selected patient

  const { data: counselingNotes = [] } = useQuery<CounselingNote[]>({

    queryKey: ['counseling-notes', selectedPatientId],

    queryFn: () => counselingApi.listNotes({ patient_id: selectedPatientId }),

    enabled: !!selectedPatientId,

  });




  // Workbench Mode: Doctor Consultation vs Nurse Triage View

  const searchParams = useSearchParams();
  const autoPrintRef = useRef(false);
  const isNurseUser = userRole === 'nurse';
  const [workbenchMode, setWorkbenchMode] = useState<'doctor' | 'nurse'>(isNurseUser ? 'nurse' : 'doctor');

  useEffect(() => {
    if (isNurseUser && workbenchMode !== 'nurse') {
      setWorkbenchMode('nurse');
    }
  }, [isNurseUser, workbenchMode]);



  // Collapsible States

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [isDoctorVitalsExpanded, setIsDoctorVitalsExpanded] = useState(false); // Collapsed by default for Doctor

  const [isHistorySectionExpanded, setIsHistorySectionExpanded] = useState(true);

  const [isPlanSectionExpanded, setIsPlanSectionExpanded] = useState(true);



  // Reset local alerts when patient changes

  useEffect(() => {

    setLocalAlerts(null);

  }, [selectedPatientId]);



  // Fetch Selected Patient Details

  const { data: queryPatient } = useQuery({

    queryKey: ['patient', selectedPatientId],

    queryFn: () => patientsApi.get(selectedPatientId),

    enabled: !!selectedPatientId,

  });




  const patient = propPatient || queryPatient;

  const activeAlerts = localAlerts !== null ? localAlerts : (patient?.alert_notes || []);



  // Fetch all custom clinical & rx templates from backend repository
  const { data: allTemplatesFromDb = [], refetch: refetchAllTemplates } = useQuery({
    queryKey: ['all-hospital-templates'],
    queryFn: async () => {
      try {
        const res = await templatesApi.list();
        if (Array.isArray(res) && res.length > 0) return res;
      } catch (err) {
        console.error('templatesApi.list failed, trying opdApi fallback', err);
      }
      try {
        const res = await opdApi.getTemplates('clinical_template');
        if (Array.isArray(res)) return res;
      } catch (err) {
        console.error('Fallback getTemplates failed', err);
      }
      return [];
    },
  });

  const refetchClinicalTemplates = refetchAllTemplates;
  const refetchRxTemplates = refetchAllTemplates;

  const customClinicalData = useMemo(() => {
    return allTemplatesFromDb
      .filter((t: any) => {
        const pId = (t.plugin_id || '').toLowerCase();
        const rType = (t.record_type || '').toLowerCase();
        if (pId === 'rx_template' || rType.startsWith('rx_') || pId === 'appointment_visit_type' || rType.startsWith('visit_')) {
          return false;
        }
        return true;
      })
      .map((t: any) => extractClinicalTemplateData(t));
  }, [allTemplatesFromDb]);

  const customRxData = useMemo(() => {
    return allTemplatesFromDb
      .filter((t: any) => {
        const pId = (t.plugin_id || '').toLowerCase();
        const rType = (t.record_type || '').toLowerCase();
        return (
          pId === 'rx_template' ||
          rType.startsWith('rx_') ||
          rType.includes('stim') ||
          rType.includes('protocol') ||
          (t.schema_json && Array.isArray(t.schema_json.medications) && t.schema_json.medications.length > 0)
        );
      })
      .map((t: any) => ({
        id: t.id,
        name: t.title,
        isCustom: true,
        category: t.schema_json?.category || 'General',
        medications: Array.isArray(t.schema_json?.medications) ? t.schema_json.medications : [],
        advice: t.schema_json?.advice || '',
      }));
  }, [allTemplatesFromDb]);

  const allClinicalTemplates: ClinicalTemplateItem[] = useMemo(() => {

    return [...CLINICAL_TEMPLATES, ...customClinicalData];

  }, [customClinicalData]);



  const allRxTemplates: RxTemplateItem[] = useMemo(() => {

    return customRxData.length > 0 ? customRxData : RX_TEMPLATES;

  }, [customRxData]);



  // Dynamic Service Catalog for Investigations

  const { data: serviceCatalog = [] } = useQuery({

    queryKey: ['service-catalog'],

    queryFn: () => billingApi.getServiceCatalog().catch(() => []),

  });



  const dynamicInvestigations = useMemo(() => {

    if (Array.isArray(serviceCatalog) && serviceCatalog.length > 0) {

      const invs = serviceCatalog

        .filter((s: any) => ['investigation', 'lab', 'diagnostics', 'radiology'].includes(s.service_category?.toLowerCase()))

        .map((s: any) => s.service_name);

      if (invs.length > 0) return Array.from(new Set(invs));

    }

    return COMMON_INVESTIGATION_OPTIONS;

  }, [serviceCatalog]);



  // Fetch Patient OPD History

  const { data: consultationHistory } = useQuery({

    queryKey: ['opd-history', selectedPatientId],

    queryFn: () => opdApi.getPatientConsultations(selectedPatientId),

    enabled: !!selectedPatientId,

  });




  // Fetch Patient Appointments (to locate today's triage / active appointment if not explicitly passed)

  const { data: appointmentResponse } = useQuery({

    queryKey: ['patient-appointments', selectedPatientId],

    queryFn: () => appointmentsApi.list({ patient_id: selectedPatientId }),

    enabled: !!selectedPatientId,

  });




  // Auto-print triggered via URL parameter (e.g. 1-click Print Rx from Reception Appointment Queue)
  useEffect(() => {
    if (searchParams?.get('auto_print') === '1' && !autoPrintRef.current && consultationHistory && consultationHistory.length > 0) {
      autoPrintRef.current = true;
      handlePrintPrevious(consultationHistory[0]);
    }
  }, [searchParams, consultationHistory]);

  const patientAppointments = appointmentResponse?.appointments || [];

  // Fetch System Doctors from Master Settings (Single source of truth for credentials)
  const { data: systemDoctors = [] } = useQuery({
    queryKey: ['system-doctors'],
    queryFn: () => authApi.getDoctors(),
    staleTime: 5 * 60 * 1000,
  });

  // Resolve Doctor credentials reliably using Master Settings
  const resolveDoctorDetails = (rawName?: string, docObj?: any) => {
    const isClinicianUser = isUserDoctor(user);

    // Determine target name candidate
    const candidateName =
      rawName ||
      docObj?.doctor_name ||
      docObj?.name ||
      (isClinicianUser
        ? user?.name
        : (appointment?.doctor_name ||
           (appointment as any)?.doctor?.name ||
           patient?.treating_doctor_name ||
           patient?.treating_doctor ||
           patient?.consulting_doctor ||
           'Dr. Pooja Papishetty'));

    const candidateId =
      docObj?.id ||
      docObj?.doctor_id ||
      (isClinicianUser ? user?.id : (appointment?.doctor_id || patient?.treating_doctor_id));

    // Lookup in systemDoctors (Master Settings)
    const norm = (s?: string) => (s || '').toLowerCase().replace(/^dr\.?\s*/i, '').trim();
    const matched = (systemDoctors || []).find((d: any) => {
      if (candidateId && d.id === candidateId) return true;
      if (candidateName) {
        if (d.id === candidateName) return true;
        const nd = norm(d.name);
        const nc = norm(candidateName);
        if (nd && nc && (nd === nc || nd.includes(nc) || nc.includes(nd))) return true;
      }
      return false;
    });

    const finalName = matched?.name
      ? (matched.name.startsWith('Dr') ? matched.name : `Dr. ${matched.name}`)
      : (candidateName && candidateName.startsWith('Dr') ? candidateName : `Dr. ${candidateName || 'Doctor'}`);

    const cleanBogus = (val?: string, forbidden: string[] = []) => {
      if (!val) return '';
      const trimVal = val.trim();
      return forbidden.some(f => f.toLowerCase() === trimVal.toLowerCase()) ? '' : trimVal;
    };

    const qualification =
      matched?.qualification ||
      (isClinicianUser ? (user?.qualification || (user as any)?.qualifications) : '') ||
      cleanBogus(docObj?.doctor_qualification || docObj?.qualification, ['Consultant Specialist', 'Consultant Clinician', 'MBBS, MS, DNB']) ||
      '';

    const specialization =
      matched?.specialization ||
      (matched?.departments?.[0]) ||
      (isClinicianUser ? (user?.specialization || user?.department) : '') ||
      cleanBogus(docObj?.doctor_specialization || docObj?.specialization, ['Outpatient Department', 'Consultant Specialist']) ||
      '';

    const regNumber =
      matched?.reg_number ||
      (isClinicianUser ? (user?.reg_number || (user as any)?.registration_number) : '') ||
      docObj?.doctor_reg_number ||
      docObj?.reg_number ||
      undefined;

    const department =
      matched?.departments?.[0] ||
      docObj?.doctor_department ||
      docObj?.department ||
      (isClinicianUser ? (user?.department || user?.departments?.[0]) : '') ||
      appointment?.department ||
      'Outpatient Department';

    return {
      id: matched?.id || candidateId,
      name: finalName,
      qualification,
      specialization,
      reg_number: regNumber,
      department,
    };
  };




  // Active or linked appointment
  const currentAppointment = useMemo(() => {
    if (appointment) {
      if (appointment.status === 'completed' || appointment.status === 'cancelled') {
        return null;
      }
      return appointment;
    }
    if (!patientAppointments || patientAppointments.length === 0) return null;

    // Strict appointment resolution:
    // Only link an appointment if it is scheduled for TODAY and is still active (not completed or cancelled)
    const todayStr = getTodayIst();
    const activeTodayAppt = patientAppointments.find((a: any) => {
      if (a.status === 'completed' || a.status === 'cancelled') return false;
      const apptDate = a.scheduled_at ? formatDateToIst(a.scheduled_at) : (a.appointment_date || '');
      return apptDate === todayStr && ['waiting', 'in_progress', 'scheduled', 'in_consultation', 'arrived'].includes(a.status);
    });

    return activeTodayAppt || null;
  }, [appointment, patientAppointments]);

  const activeRecord = activeConsultationRecordId
    ? consultationHistory?.find((r: any) => r.id === activeConsultationRecordId)
    : null;
  const activeRecordDocName = activeRecord?.data?.doctor?.name || activeRecord?.data?.doctor_name || activeRecord?.created_by_name;
  const consultationDoctorName = formatDoctorName(
    activeRecordDocName || currentAppointment?.doctor_name || (currentAppointment as any)?.doctor?.name || patient?.treating_doctor_name || 'Consultant'
  );
  const canEditConsultation = activeConsultationRecordId ? isAdmin : (isAdmin || isClinicianUser);



  // Compute effective triage data across all sources (Appointment, Props, or Past Nurse Triage Records)
  const effectiveTriage = useMemo(() => {
    // 1. If viewing an existing past consultation record, triage linking is not applicable
    if (activeConsultationRecordId) {
      return null;
    }

    // 2. If there is no active appointment, or if current appointment is completed or cancelled, do NOT pull triage!
    if (!currentAppointment || currentAppointment.status === 'completed' || currentAppointment.status === 'cancelled') {
      return null;
    }

    // 3. Check if this appointment's triage was already linked to an existing completed consultation
    const alreadyMerged = consultationHistory?.some(
      (r: any) => (r.data?.appointment_id === currentAppointment.id || r.appointment_id === currentAppointment.id) && r.id !== activeConsultationRecordId
    );
    if (alreadyMerged) {
      return null;
    }

    // 4. Explicit triageData prop (only valid if current appointment is active and not merged)
    if (triageData?.vitals || triageData?.chief_complaint || triageData?.provisional_diagnosis || triageData?.diagnosis) {
      return {
        vitals: triageData.vitals,
        chief_complaint: triageData.chief_complaint,
        nurse_notes: triageData.nurse_notes,
        provisional_diagnosis: triageData.provisional_diagnosis || triageData.diagnosis,
        source: 'Appointment Triage',
      };
    }

    // 2. Appointment triage metadata
    const apptTriage = currentAppointment?.metadata?.triage || currentAppointment?.metadata_?.triage;
    if (apptTriage?.vitals || apptTriage?.chief_complaint || apptTriage?.provisional_diagnosis || apptTriage?.diagnosis) {
      return {
        vitals: apptTriage.vitals,
        chief_complaint: apptTriage.chief_complaint,
        nurse_notes: apptTriage.nurse_notes,
        provisional_diagnosis: apptTriage.provisional_diagnosis || apptTriage.diagnosis,
        source: 'Appointment Triage',
      };
    }

    // 3. Nurse triage record only if it explicitly belongs to this current appointment and is not completed
    const triageRecord = currentAppointment?.id && consultationHistory
      ? consultationHistory.find(
          (r: any) =>
            (r.data?.appointment_id === currentAppointment.id || r.appointment_id === currentAppointment.id) &&
            (r.record_type === 'nurse_triage' || r.data?.record_type === 'nurse_triage') &&
            r.data?.status !== 'completed'
        )
      : null;

    if (triageRecord) {
      return {
        vitals: triageRecord.data?.vitals || {
          bp:
            triageRecord.data?.blood_pressure_systolic && triageRecord.data?.blood_pressure_diastolic
              ? `${triageRecord.data.blood_pressure_systolic}/${triageRecord.data.blood_pressure_diastolic}`
              : undefined,
          hr: triageRecord.data?.heart_rate,
          rr: triageRecord.data?.respiratory_rate,
          temp: triageRecord.data?.temperature,
          spo2: triageRecord.data?.spo2,
          weight: triageRecord.data?.weight,
          height: triageRecord.data?.height,
          bmi: triageRecord.data?.bmi,
        },
        chief_complaint: triageRecord.data?.chief_complaints || triageRecord.data?.chief_complaint,
        nurse_notes: triageRecord.data?.nurse_notes,
        provisional_diagnosis: triageRecord.data?.provisional_diagnosis || triageRecord.data?.diagnosis,
        cvs_findings: triageRecord.data?.cvs_findings,
        cns_findings: triageRecord.data?.cns_findings,
        rs_findings: triageRecord.data?.rs_findings,
        record_id: triageRecord.id,
        source: 'Nurse Triage Record',
      };
    }

    return null;
  }, [triageData, currentAppointment, consultationHistory, activeConsultationRecordId]);



  // Form Setup with Clean Non-Dummy Defaults

  const { register, handleSubmit, setValue, getValues, watch, reset, control } = useForm({

    defaultValues: {

      visit_date: '',

      weight: '',

      height: '',

      bmi: '',

      blood_pressure_systolic: '',

      blood_pressure_diastolic: '',

      heart_rate: '',

      respiratory_rate: '',

      temperature: '',

      spo2: '',

      chief_complaints: '',

      history_of_illness: '',

      provisional_diagnosis: '',

      differential_diagnosis: '',

      investigations_ordered: '',

      plan: '',

      nurse_notes: '',

      cvs_findings: '',

      cns_findings: '',

      rs_findings: '',

      previous_history: '',

      present_history: '',

      examination: '',

      previous_investigations: '',

      investigations_to_be_advised: '',

      female_investigations: '',

      male_investigations: '',

      female_medications: [] as any[],

      male_medications: [] as any[],

      treatment_notes: '',

      future_consultation_notes: '',

      medications: [{ drug_name: '', dose: '', frequency: '', duration: '', instructions: '' }],

      follow_up: '1_week',

      clinical_proforma: null as any,

    },

  });



  const { fields: medFields, append: appendMed, remove: removeMed, replace: replaceMeds } = useFieldArray({

    control,

    name: 'medications'

  });
  // Fresh consultations strictly default to standard free-text notes
  useEffect(() => {
    setActiveConsultationRecordId(null);
    setClinicalHistoryTemplate('standard');
    setActiveNoteTemplateId(null);
  }, [selectedPatientId]);




  // Auto-populate Triage Data into form fields whenever effectiveTriage updates

  useEffect(() => {
    // Never overwrite loaded consultation with triage
    if (activeConsultationRecordId) return;
    if (effectiveTriage) {

      const v = effectiveTriage.vitals;

      if (v) {

        if (v.weight) setValue('weight', String(v.weight));

        if (v.height) setValue('height', String(v.height));

        if (v.bmi) setValue('bmi', String(v.bmi));

        if (v.bp) {

          const parts = String(v.bp).split('/');

          if (parts[0]) setValue('blood_pressure_systolic', parts[0]);

          if (parts[1]) setValue('blood_pressure_diastolic', parts[1]);

        }

        if (v.hr) setValue('heart_rate', String(v.hr));

        if (v.rr) setValue('respiratory_rate', String(v.rr));

        if (v.temp) setValue('temperature', String(v.temp));

        if (v.spo2) setValue('spo2', String(v.spo2));

      }

      if (effectiveTriage.chief_complaint) {
        const curComplaint = getValues('chief_complaints');
        if (!curComplaint || /^[.\s\-_]*$/.test(curComplaint.trim())) {
          setValue('chief_complaints', effectiveTriage.chief_complaint);
        }
      }

      if (effectiveTriage.nurse_notes) {

        setValue('nurse_notes', effectiveTriage.nurse_notes);

      }

      if (effectiveTriage.provisional_diagnosis) {

        setValue('provisional_diagnosis', effectiveTriage.provisional_diagnosis);

      }

      if (effectiveTriage.cvs_findings) setValue('cvs_findings', effectiveTriage.cvs_findings);

      if (effectiveTriage.cns_findings) setValue('cns_findings', effectiveTriage.cns_findings);

      if (effectiveTriage.rs_findings) setValue('rs_findings', effectiveTriage.rs_findings);

    }

  }, [effectiveTriage, setValue]);



  // Clean Non-Assumed Defaults:

  // Form starts clean without pre-filling unverified clinical narrative defaults.

  // Clinicians can deliberately apply structured proformas or note templates from the single top selector.



  const weight = watch('weight');

  const height = watch('height');



  // Auto calculate BMI

  useEffect(() => {

    if (weight && height) {

      const calculated = calculateBMI(Number(weight), Number(height));

      setValue('bmi', calculated);

    }

  }, [weight, height, setValue]);



  // Keyboard shortcut Cmd+K / Ctrl+K for Smart Order Sets

  useEffect(() => {

    const handleKeyDown = (e: KeyboardEvent) => {

      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {

        e.preventDefault();

        setSmartOrderOpen((prev) => !prev);

      }

    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);

  }, []);



  // Helper to extract structured prescription medications

  const resolvePrescriptionMeds = (rawMeds: any[], fallbackPlan?: string) => {

    if (Array.isArray(rawMeds) && rawMeds.length > 0) {

      const valid = rawMeds

        .filter((m: any) => (m?.drug_name || m?.drug) && (m?.drug_name || m?.drug).toString().trim())

        .map((m: any) => ({

          drug: (m.drug_name || m.drug).toString().trim(),

          dose: m.dose ? m.dose.toString().trim() : '1 tab',

          route: m.route ? m.route.toString().trim() : undefined,

          freq: m.frequency || m.freq || 'OD',

          duration: m.duration ? m.duration.toString().trim() : '—',

          instructions: m.instructions ? m.instructions.toString().trim() : 'After food',

        }));

      if (valid.length > 0) return valid;

    }



    if (fallbackPlan && typeof fallbackPlan === 'string' && fallbackPlan.trim()) {

      const lines = fallbackPlan

        .split('\n')

        .map((l: string) => l.trim())

        .filter((l: string) => l.length > 0);

      

      // Only treat fallback lines as meds if they look like medications (e.g. Tab/Inj/Cap/Syp/numbered lines)

      const likelyMeds = lines.filter(l => /^(tab|inj|cap|syp|tablet|injection|capsule|\d+[\.\)])\s+/i.test(l));

      if (likelyMeds.length > 0) {

        return likelyMeds.map((line: string) => ({

          drug: line.replace(/^\d+[\.\)]\s*/, '').trim(),

          dose: 'As advised',

          freq: 'OD',

          duration: '—',

          instructions: 'As directed by physician',

        }));

      }

    }

    return [];

  };



  const formatFollowUpSchedule = (raw?: string) => {

    if (!raw) return 'As advised';

    const val = raw.trim();

    const lower = val.toLowerCase();

    if (lower === '1_week' || lower === '1 week') return 'Review in 1 week';

    if (lower === '2_weeks' || lower === '2 weeks') return 'Review in 2 weeks';

    if (lower === '1_month' || lower === '1 month') return 'Review in 1 month';

    if (lower.startsWith('review in') || lower.startsWith('review after') || lower.startsWith('sos')) {

      return val;

    }

    return `Review in ${val}`;

  };



  // Open Prescription Print Preview directly from current form state

  const handleOpenPrintPreview = (customMeds?: any[]) => {

    const formVals = getValues();

    const proforma = formVals.clinical_proforma;

    const isFertility = clinicalHistoryTemplate === 'fertility';



    const proformaFemaleMeds = resolvePrescriptionMeds(formVals.female_medications || proforma?.femaleMedications || []);

    const proformaMaleMeds = resolvePrescriptionMeds(formVals.male_medications || proforma?.maleMedications || []);

    const hasCoupleMeds = proformaFemaleMeds.length > 0 || proformaMaleMeds.length > 0;



    const rawMeds = customMeds || formVals.medications || [];

    const standardMeds = resolvePrescriptionMeds(rawMeds);



    const meds = (isFertility || hasCoupleMeds) && proformaFemaleMeds.length > 0

      ? proformaFemaleMeds

      : standardMeds;

    const partnerMeds = (isFertility || hasCoupleMeds)

      ? proformaMaleMeds

      : [];

    const partnerName = proforma?.maleName || patient?.partner?.name || 'Spouse / Partner';

    const isClinician = isUserDoctor(user);
    const latestConsultation = activeConsultationRecordId
      ? consultationHistory?.find((r: any) => r.id === activeConsultationRecordId)
      : consultationHistory?.[0];
    const savedDoc = latestConsultation?.data?.doctor || latestConsultation?.data;
    const resolvedDoctor = resolveDoctorDetails(undefined, savedDoc);

    setPrintablePrescription({
      patient: {
        name: patient?.name,
        vid: patient?.vid,
        mrn: patient?.mrn,
        age: patient?.age,
        gender: patient?.gender,
        phone: patient?.phone,
        blood_group: patient?.blood_group,
      },
      doctor: resolvedDoctor,

      visitDate:
        formVals.visit_date ||
        latestConsultation?.data?.visit_date ||
        (latestConsultation?.created_at
          ? latestConsultation.created_at.split('T')[0]
          : new Date().toISOString().split('T')[0]),

      chiefComplaint: formVals.chief_complaints,

      hopi: formVals.present_history || formVals.history_of_illness,

      pastHistory: formVals.previous_history,

      examination: formVals.examination,

      previousInvestigations: formVals.previous_investigations,

      vitals: {

        bp:

          formVals.blood_pressure_systolic && formVals.blood_pressure_diastolic

            ? `${formVals.blood_pressure_systolic}/${formVals.blood_pressure_diastolic}`

            : undefined,

        pulse: formVals.heart_rate ? `${formVals.heart_rate} bpm` : undefined,

        temp: formVals.temperature ? `${formVals.temperature} °F` : undefined,

        weight: formVals.weight ? `${formVals.weight} kg` : undefined,

        height: formVals.height ? `${formVals.height} cm` : undefined,

        bmi: formVals.bmi ? `${formVals.bmi}` : undefined,

        spo2: formVals.spo2 ? `${formVals.spo2}%` : undefined,

        rr: formVals.respiratory_rate ? `${formVals.respiratory_rate} /min` : undefined,

      },

      diagnosis: formVals.provisional_diagnosis || (formVals.examination ? undefined : 'Fertility Review'),

      differentialDiagnosis: formVals.differential_diagnosis,

      investigations: (formVals.female_investigations || formVals.male_investigations)
        ? [
            formVals.female_investigations ? `[Female Investigations]\n${formVals.female_investigations}` : '',
            formVals.male_investigations ? `[Male Investigations]\n${formVals.male_investigations}` : '',
          ].filter(Boolean).join('\n\n')
        : (formVals.investigations_to_be_advised || formVals.investigations_ordered),

      medications: meds,

      partnerMedications: partnerMeds,

      partnerName: partnerName,

      advice: formVals.treatment_notes || formVals.plan,

      nextFollowUp: formatFollowUpSchedule(formVals.follow_up),

    });

  };



  // Apply Rx Template to structured medications array

  const handleApplyRxTemplate = (templateId: string) => {

    const tmpl = allRxTemplates.find((t) => t.id === templateId);

    if (!tmpl) return;



    // Filter out completely blank rows

    const currentMeds = getValues('medications') || watch('medications') || [];

    const existing = currentMeds.filter((f: any) => (f.drug_name || f.drug) && (f.drug_name || f.drug).trim());

    

    // Set medications with template rows using replaceMeds so useFieldArray updates immediately

    const updatedMeds = [

      ...existing,

      ...tmpl.medications.map((m) => ({

        drug_name: m.drug_name,

        dose: m.dose,

        frequency: m.frequency,

        duration: m.duration || '',

        instructions: m.instructions,

      })),

    ];

    replaceMeds(updatedMeds);



    if (tmpl.advice) {

      const currentAdvice = watch('treatment_notes');

      setValue('treatment_notes', currentAdvice && currentAdvice.trim() ? `${currentAdvice.trim()}\n\n${tmpl.advice}` : tmpl.advice);

    }



    toast.success('Rx Template Applied', `Loaded "${tmpl.name}" with ${tmpl.medications.length} medications`);

  };



  // Load an existing past consultation into Workbench in in-place update mode
  const handleLoadConsultationForEdit = (rec: any) => {
    const d = rec?.data || {};

    // Determine the template type saved with this consultation record
    let template: 'standard' | 'fertility' | 'gynaecology' | 'obstetric' = 'standard';
    if (d.clinical_history_template && ['standard', 'fertility', 'gynaecology', 'obstetric'].includes(d.clinical_history_template)) {
      template = d.clinical_history_template;
    } else if (d.clinical_proforma?.activeTab && ['standard', 'fertility', 'gynaecology', 'obstetric'].includes(d.clinical_proforma.activeTab)) {
      template = d.clinical_proforma.activeTab;
    } else if (
      rec.record_type === 'clinical_proforma_fertility' ||
      d.template_type === 'fertility' ||
      (Array.isArray(d.female_medications) && d.female_medications.length > 0) ||
      (Array.isArray(d.male_medications) && d.male_medications.length > 0) ||
      (Array.isArray(d.partner_medications) && d.partner_medications.length > 0) ||
      (d.clinical_proforma && Object.keys(d.clinical_proforma).length > 0)
    ) {
      template = 'fertility';
    } else if (rec.record_type === 'clinical_proforma_gynaecology' || d.template_type === 'gynaecology') {
      template = 'gynaecology';
    } else if (rec.record_type === 'clinical_proforma_obstetric' || d.template_type === 'obstetric') {
      template = 'obstetric';
    }

    const proformaData = d.clinical_proforma ? {
      ...d.clinical_proforma,
      activeTab: d.clinical_proforma.activeTab || template,
      femaleMedications: (Array.isArray(d.clinical_proforma.femaleMedications) && d.clinical_proforma.femaleMedications.length > 0)
        ? d.clinical_proforma.femaleMedications
        : (Array.isArray(d.female_medications) ? d.female_medications : []),
      maleMedications: (Array.isArray(d.clinical_proforma.maleMedications) && d.clinical_proforma.maleMedications.length > 0)
        ? d.clinical_proforma.maleMedications
        : (Array.isArray(d.male_medications) ? d.male_medications : (Array.isArray(d.partner_medications) ? d.partner_medications : [])),
      femaleName: d.clinical_proforma.femaleName || patient?.name || '',
      maleName: d.clinical_proforma.maleName || d.partner_name || patient?.partner?.name || '',
    } : (template !== 'standard' || (Array.isArray(d.female_medications) && d.female_medications.length > 0) || (Array.isArray(d.male_medications) && d.male_medications.length > 0) ? {
      activeTab: template,
      femaleMedications: Array.isArray(d.female_medications) ? d.female_medications : [],
      maleMedications: Array.isArray(d.male_medications) ? d.male_medications : (Array.isArray(d.partner_medications) ? d.partner_medications : []),
      femaleName: patient?.name || '',
      maleName: d.partner_name || patient?.partner?.name || '',
    } : null);

    const vitals = d.vitals || {};
    let bpSys = d.blood_pressure_systolic || '';
    let bpDia = d.blood_pressure_diastolic || '';
    if (vitals.bp) {
      const parts = String(vitals.bp).split('/');
      if (parts[0]) bpSys = parts[0];
      if (parts[1]) bpDia = parts[1];
    }

    const meds = Array.isArray(d.medications) && d.medications.length > 0
      ? d.medications.map((m: any) => ({
          drug_name: m.drug_name || m.drug || '',
          dose: m.dose || '',
          frequency: m.frequency || m.freq || 'OD',
          duration: m.duration || '',
          instructions: m.instructions || '',
        }))
      : [{ drug_name: '', dose: '', frequency: '', duration: '', instructions: '' }];

    reset({
      visit_date: d.visit_date || (rec.created_at ? rec.created_at.split('T')[0] : ''),
      chief_complaints: d.chief_complaints || '',
      history_of_illness: d.history_of_illness || '',
      previous_history: d.previous_history || '',
      present_history: d.present_history || '',
      examination: d.examination || '',
      provisional_diagnosis: d.provisional_diagnosis || d.diagnosis || '',
      differential_diagnosis: d.differential_diagnosis || '',
      investigations_ordered: d.investigations_ordered || '',
      investigations_to_be_advised: d.investigations_to_be_advised || '',
      treatment_notes: d.treatment_notes || '',
      plan: d.plan || '',
      future_consultation_notes: d.future_consultation_notes || '',
      follow_up: d.follow_up || '1_week',
      nurse_notes: d.nurse_notes || '',
      cvs_findings: d.cvs_findings || '',
      cns_findings: d.cns_findings || '',
      rs_findings: d.rs_findings || '',
      blood_pressure_systolic: bpSys,
      blood_pressure_diastolic: bpDia,
      heart_rate: vitals.hr || d.heart_rate || '',
      respiratory_rate: vitals.rr || d.respiratory_rate || '',
      temperature: vitals.temp || d.temperature || '',
      spo2: vitals.spo2 || d.spo2 || '',
      weight: vitals.weight || d.weight || '',
      height: vitals.height || d.height || '',
      bmi: vitals.bmi || d.bmi || '',
      medications: meds,
      clinical_proforma: proformaData,
    });

    setClinicalHistoryTemplate(template);
    setActiveNoteTemplateId(d.active_note_template_id || null);
    setActiveConsultationRecordId(rec.id);

    toast.info('Consultation Loaded', `Loaded consultation (${rec.created_at?.split('T')[0] || 'history'}) in in-place update mode`);
  };



  // Clear / Discard Form handler

  const handleClearForm = () => {

    if (window.confirm('Discard current edits and start a fresh consultation? Any unsaved changes will be lost.')) {

      reset({

        chief_complaints: '',

        history_of_illness: '',

        previous_history: '',

        present_history: '',

        examination: '',

        provisional_diagnosis: '',

        investigations_to_be_advised: '',

        treatment_notes: '',

        plan: '',

        future_consultation_notes: '',

        follow_up: '1_week',

        nurse_notes: '',

        cvs_findings: '',

        cns_findings: '',

        rs_findings: '',

        medications: [],

        clinical_proforma: null,
        weight: '',
        height: '',
        bmi: '',
        blood_pressure_systolic: '',
        blood_pressure_diastolic: '',
        heart_rate: '',
        respiratory_rate: '',
        temperature: '',
        spo2: '',

      });

      setActiveConsultationRecordId(null);
      setClinicalHistoryTemplate('standard');
      setActiveNoteTemplateId(null);

      setSaveSuccessMessage(null);

      toast.info('Form Cleared', 'Consultation workbench has been reset to a fresh note.');

    }

  };



  // Delete Consultation Mutation

  const deleteMutation = useMutation({

    mutationFn: async (recordId: string) => {

      return opdApi.deleteConsultation(recordId);

    },

    onSuccess: (_, deletedRecordId) => {

      queryClient.invalidateQueries({ queryKey: ['opd-history', selectedPatientId] });

      queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId] });

      queryClient.invalidateQueries({ queryKey: ['clinical-records'] });



      // If the currently edited or viewed record was deleted, reset workbench state

      if (activeConsultationRecordId === deletedRecordId) {

        setActiveConsultationRecordId(null);
        setClinicalHistoryTemplate('standard');
        setActiveNoteTemplateId(null);

        reset({

          chief_complaints: '',

          history_of_illness: '',

          previous_history: '',

          present_history: '',

          examination: '',

          provisional_diagnosis: '',

          investigations_to_be_advised: '',

          treatment_notes: '',

          plan: '',

          future_consultation_notes: '',

          follow_up: '1_week',

          nurse_notes: '',

          cvs_findings: '',

          cns_findings: '',

          rs_findings: '',

          medications: [],

          clinical_proforma: null,

        });

      }

      if (viewingRecord?.id === deletedRecordId) {

        setViewingRecord(null);

      }

      toast.success('Consultation Deleted', 'The consultation note was successfully deleted.');

    },

    onError: (err: any) => {

      console.error('Failed to delete consultation note', err);

      toast.error('Delete Failed', err?.message || 'Could not delete consultation note');

    },

  });



  const handleDeleteConsultation = (rec: any) => {

    const recordId = rec?.id || rec;

    if (!recordId) return;

    deleteMutation.mutate(recordId);

  };



  // Save Consultation Mutation (Doctor)

  const saveMutation = useMutation({

    mutationFn: (formData: any) => {

      const bpValue = formData.blood_pressure_systolic && formData.blood_pressure_diastolic
        ? `${formData.blood_pressure_systolic}/${formData.blood_pressure_diastolic}`
        : (formData.bp || effectiveTriage?.vitals?.bp || undefined);

      const vitalsPayload = {
        bp: bpValue,
        hr: formData.heart_rate || effectiveTriage?.vitals?.hr || undefined,
        rr: formData.respiratory_rate || effectiveTriage?.vitals?.rr || undefined,
        temp: formData.temperature || effectiveTriage?.vitals?.temp || undefined,
        spo2: formData.spo2 || effectiveTriage?.vitals?.spo2 || undefined,
        weight: formData.weight || effectiveTriage?.vitals?.weight || undefined,
        height: formData.height || effectiveTriage?.vitals?.height || undefined,
        bmi: formData.bmi || effectiveTriage?.vitals?.bmi || undefined,
      };



      const targetRecordId = activeConsultationRecordId; // In-place update if already saved in current consultation!
       const existingDoc = consultationHistory?.find((r: any) => r.id === targetRecordId)?.data?.doctor;
       const authorDoctor = resolveDoctorDetails(undefined, existingDoc);

       const consultationPayload: Record<string, any> = {

         ...formData,

         record_type: 'opd_consultation',

         vitals: vitalsPayload,

         nurse_triage_merged: !!effectiveTriage,

         triage_source: effectiveTriage?.source,

         linked_triage_record_id: effectiveTriage?.record_id,

         future_consultation_notes: formData.future_consultation_notes,

         status: 'completed',

         doctor: authorDoctor,

         doctor_id: authorDoctor?.id,

         doctor_name: authorDoctor?.name,

         doctor_qualification: authorDoctor?.qualification,

         doctor_specialization: authorDoctor?.specialization,

         doctor_reg_number: authorDoctor?.reg_number,

         doctor_department: authorDoctor?.department,

       };

       if (!isAdmin) {
         delete consultationPayload.visit_date;
       } else if (!consultationPayload.visit_date) {
         delete consultationPayload.visit_date;
       }



       return opdApi.saveConsultation({

         patient_id: selectedPatientId,

         created_by: user?.id,

         record_id: targetRecordId || undefined,

         record_type: 'opd_consultation',

         plugin_id: 'opd',

         data: consultationPayload,

       });

     },

     onError: (err: any) => {

       console.error('Failed to save consultation', err);

       toast.error('Failed to Save Consultation', err?.message || 'Server error saving clinical record');

     },

     onSuccess: async (savedRecord: any, variables: any) => {

       if (savedRecord?.id) {

         setActiveConsultationRecordId(savedRecord.id);

       }

       queryClient.invalidateQueries({ queryKey: ['opd-history', selectedPatientId] });

       queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId] });

       queryClient.invalidateQueries({ queryKey: ['appointments'] });

       queryClient.invalidateQueries({ queryKey: ['patient-appointments', selectedPatientId] });



       // Automatically mark linked appointment as completed

       const linkedApptId = currentAppointment?.id || appointment?.id;

       if (linkedApptId) {

         try {

           await appointmentsApi.update(linkedApptId, { status: 'completed' });

           queryClient.invalidateQueries({ queryKey: ['appointment', linkedApptId] });

           queryClient.invalidateQueries({ queryKey: ['appointments'] });

         } catch (err) {

           console.error('Failed to complete linked appointment:', err);

         }

       }



       // Dispatch OPD prescription directly into Pharmacy Pending Dispense Queue (fire-and-forget)

       const medsToIndent = (variables?.medications || []).filter((m: any) => m && (m.drug_name || '').trim());

       if (medsToIndent.length > 0 && selectedPatientId) {

         try {

           const patientName = patient?.name || patient?.full_name || 'OPD Patient';

           const patientVid = patient?.vid || patient?.uhid || selectedPatientId;

           const doctorName = user?.name || (user as any)?.full_name || 'Consulting Doctor';



           await pharmacyApi.createIndent({

             requesting_department: 'OPD',

             requested_by_id: user?.id,

             urgency: 'Routine',

             indent_type: 'OPD_RX',

             notes: `OPD Rx: ${patientName} (${patientVid}) - Dr. ${doctorName}`,

             items: medsToIndent.map((m: any) => {

               const rawDur = String(m.duration || '');

               const durMatch = rawDur.match(/\d+/);

               const calcQty = durMatch ? parseInt(durMatch[0], 10) : 1;

               return {

                 item_name: m.drug_name,

                 item_code: m.item_code || m.drug_name,

                 dose: m.dose || '',

                 frequency: m.frequency || 'OD',

                 duration: m.duration || '',

                 instructions: m.instructions || '',

                 quantity: calcQty,

                 quantity_requested: calcQty,

                 patient_id: selectedPatientId,

                 patient_name: patientName,

                 patient_vid: patientVid,

                 opd_record_id: savedRecord?.id,

                 doctor_name: doctorName,

                 doctor_id: user?.id,

               };

             }),

           });

           queryClient.invalidateQueries({ queryKey: ['pharmacy-indents'] });

         } catch (err) {

           console.warn('Could not auto-raise pharmacy indent for OPD prescription:', err);

         }

       }



       setSaveSuccessMessage(

         activeConsultationRecordId

           ? 'OPD Consultation updated in-place successfully!'

           : 'OPD Consultation record successfully saved and added to EMR!'

       );

       setTimeout(() => setSaveSuccessMessage(null), 5000);

     },

   });



   // Save Triage Mutation (Nurse)

   const saveNurseTriageMutation = useMutation({

     mutationFn: async (formData: any) => {

       const vitalsPayload = {

         bp:

           formData.blood_pressure_systolic && formData.blood_pressure_diastolic

             ? `${formData.blood_pressure_systolic}/${formData.blood_pressure_diastolic}`

             : undefined,

         hr: formData.heart_rate,

         rr: formData.respiratory_rate,

         temp: formData.temperature,

         spo2: formData.spo2,

         weight: formData.weight,

         height: formData.height,

         bmi: formData.bmi,

       };



       const linkedApptId = currentAppointment?.id || appointment?.id;

       if (linkedApptId) {

         await appointmentsApi.triage(linkedApptId, {

           vitals: vitalsPayload,

           chief_complaint: formData.chief_complaints,

           nurse_notes: formData.nurse_notes,

           provisional_diagnosis: formData.provisional_diagnosis,

         });

       }



       return opdApi.saveConsultation({

         patient_id: selectedPatientId,

         created_by: user?.id,

         record_id: effectiveTriage?.record_id,

         record_type: 'nurse_triage',

         plugin_id: 'opd',

         data: {

           ...formData,

           record_type: 'nurse_triage',

           vitals: vitalsPayload,

           provisional_diagnosis: formData.provisional_diagnosis,

           diagnosis: formData.provisional_diagnosis,

           status: 'triage_completed',

         },

       });

     },

     onError: (err: any) => {

       console.error('Failed to save nurse triage', err);

       toast.error('Failed to Save Triage', err?.message || 'Server error saving nurse triage');

     },

     onSuccess: () => {

      queryClient.invalidateQueries({ queryKey: ['opd-history', selectedPatientId] });

      queryClient.invalidateQueries({ queryKey: ['appointments'] });

      queryClient.invalidateQueries({ queryKey: ['patient-appointments', selectedPatientId] });

      setSaveSuccessMessage('Nurse triage vitals & provisional diagnosis recorded successfully for Doctor OPD Consultation!');

      setTimeout(() => setSaveSuccessMessage(null), 5000);

    },

  });



  const onSubmit = (data: any, andPrint = false) => {

    if (workbenchMode === 'nurse') {

      saveNurseTriageMutation.mutate(data);

      return;

    }



    // Accurately capture medications from form or values

    const rawMeds = (data.medications && data.medications.length > 0) ? data.medications : (getValues('medications') || []);

    let validMeds = Array.isArray(rawMeds)

      ? rawMeds

          .filter((m: any) => (m?.drug_name || m?.drug) && (m?.drug_name || m?.drug).toString().trim())

          .map((m: any) => ({

            drug_name: (m.drug_name || m.drug).toString().trim(),

            dose: (m.dose || '').toString().trim(),

            frequency: (m.frequency || m.freq || 'OD').toString().trim(),

            duration: (m.duration || '').toString().trim(),

            instructions: (m.instructions || '').toString().trim(),

          }))

      : [];



    const proforma = data.clinical_proforma || getValues('clinical_proforma');

    const proformaFemaleMeds = resolvePrescriptionMeds(data.female_medications || proforma?.femaleMedications || []);

    const proformaMaleMeds = resolvePrescriptionMeds(data.male_medications || proforma?.maleMedications || []);

    const isFertility = clinicalHistoryTemplate === 'fertility';



    if (validMeds.length === 0 && (isFertility || proformaFemaleMeds.length > 0)) {

      validMeds = proformaFemaleMeds.map((m) => ({

        drug_name: m.drug,

        dose: m.dose,

        frequency: m.freq,

        duration: m.duration,

        instructions: m.instructions,

      }));

    }



    const partnerName = proforma?.maleName || patient?.partner?.name || 'Spouse / Partner';



    const consultationData = {
      ...data,
      medications: validMeds,
      clinical_proforma: proforma || null,
      female_medications: proformaFemaleMeds,
      male_medications: proformaMaleMeds,
      partner_medications: proformaMaleMeds,
      partner_name: partnerName,
      clinical_history_template: clinicalHistoryTemplate,
      active_note_template_id: activeNoteTemplateId,
    };



    saveMutation.mutate(consultationData, {

      onSuccess: () => {

        if (andPrint) {

          handleOpenPrintPreview(validMeds);

        }

      },

    });

  };



  const handleApplyTemplate = (templateId: string) => {

    const tmpl = allClinicalTemplates.find((t) => t.id === templateId);

    if (!tmpl) return;

    setValue('chief_complaints', tmpl.complaint);

    setValue('present_history', tmpl.hopi);

    setValue('provisional_diagnosis', tmpl.diagnosis);

    setValue('investigations_to_be_advised', tmpl.investigations);

    setValue('treatment_notes', tmpl.plan);

    if (tmpl.past_history) setValue('previous_history', tmpl.past_history);
    if (tmpl.examination) setValue('examination', tmpl.examination);
    if (tmpl.female_investigations) {
      setValue('female_investigations', tmpl.female_investigations);
      setValue('investigations_to_be_advised', tmpl.female_investigations);
    }
    if (tmpl.male_investigations) {
      setValue('male_investigations', tmpl.male_investigations);
    }

    toast.success('Clinical Template Applied', `Loaded "${tmpl.name}"`);

  };



  const handleSelectUnifiedTemplate = (targetKey: string) => {

    if (!targetKey) return;



    const currentComplaints = getValues('chief_complaints')?.trim();

    const currentHopi = (getValues('present_history') || getValues('history_of_illness'))?.trim();

    const hasUnsavedContent = !!(currentComplaints || currentHopi);



    if (targetKey.startsWith('mode:')) {

      const mode = targetKey.replace('mode:', '') as 'standard' | 'fertility' | 'gynaecology' | 'obstetric';

      if (mode === clinicalHistoryTemplate && !activeNoteTemplateId) return;



      const modeNames: Record<string, string> = {

        standard: 'Standard Free-Text Notes',

        fertility: 'Fertility Couple Proforma',

        gynaecology: 'Gynaecology Case Proforma',

        obstetric: 'Obstetric Antenatal Proforma',

      };



      if (hasUnsavedContent && clinicalHistoryTemplate !== mode) {

        setPendingTemplateChange({

          type: 'mode',

          targetValue: mode,

          targetName: modeNames[mode] || mode,

        });

        return;

      }



      setClinicalHistoryTemplate(mode);

      setActiveNoteTemplateId(null);

      toast.info('Assessment Mode Switched', `Active: ${modeNames[mode] || mode}`);

    } else if (targetKey.startsWith('tmpl:')) {

      const tmplId = targetKey.replace('tmpl:', '');

      const tmpl = allClinicalTemplates.find((t) => t.id === tmplId);

      if (!tmpl) return;



      if (hasUnsavedContent) {

        setPendingTemplateChange({

          type: 'template',

          targetValue: tmplId,

          targetName: tmpl.name,

        });

        return;

      }



      setClinicalHistoryTemplate('standard');

      setActiveNoteTemplateId(tmplId);

      handleApplyTemplate(tmplId);

    }

  };



  const handleConfirmTemplateChange = () => {

    if (!pendingTemplateChange) return;



    if (pendingTemplateChange.type === 'mode') {

      const mode = pendingTemplateChange.targetValue as 'standard' | 'fertility' | 'gynaecology' | 'obstetric';

      setClinicalHistoryTemplate(mode);

      setActiveNoteTemplateId(null);

      toast.info('Assessment Mode Switched', `Active: ${pendingTemplateChange.targetName}`);

    } else if (pendingTemplateChange.type === 'template') {

      setClinicalHistoryTemplate('standard');

      setActiveNoteTemplateId(pendingTemplateChange.targetValue);

      handleApplyTemplate(pendingTemplateChange.targetValue);

    }



    setPendingTemplateChange(null);

  };



  // Populate from Ambient Scribe

  const handleScribeParsed = (extracted: any) => {

    if (extracted.vitals) {

      Object.entries(extracted.vitals).forEach(([k, v]) => {

        if (v !== '' && v !== null && v !== undefined) setValue(k as any, v);

      });

    }

    if (extracted.clinical) {

      Object.entries(extracted.clinical).forEach(([k, v]) => {

        if (v) setValue(k as any, v);

      });

    }

    if (extracted.assessment) {

      Object.entries(extracted.assessment).forEach(([k, v]) => {

        if (v) setValue(k as any, v);

      });

    }

  };



  // Insert Order Set from Smart Order Palette

  const handleSelectOrderSet = (orderSet: any) => {

    const invItems = Array.isArray(orderSet.investigations) ? orderSet.investigations : [];

    const medItems = Array.isArray(orderSet.medications) ? orderSet.medications : [];



    const newInv = `[${orderSet.name}]:\n- ${invItems.join('\n- ')}`;

    const currentInv = watch('investigations_to_be_advised');

    setValue('investigations_to_be_advised', currentInv && currentInv.trim() ? `${currentInv.trim()}\n\n${newInv}` : newInv);



    const instPart = orderSet.instructions ? `\nInstructions: ${orderSet.instructions}` : '';

    if (instPart) {

      const currentPlan = watch('treatment_notes');

      setValue('treatment_notes', currentPlan && currentPlan.trim() ? `${currentPlan.trim()}\n\n[${orderSet.name}] ${instPart}` : `[${orderSet.name}] ${instPart}`);

    }



    // Append medications to the new structured table

    medItems.forEach((medItem: any) => {

      if (typeof medItem === 'string') {

        appendMed({ drug_name: medItem, dose: '', frequency: '', duration: '', instructions: '' });

      } else {

        appendMed({

          drug_name: medItem.drug_name || '',

          dose: medItem.dose || '',

          frequency: medItem.frequency || '',

          duration: medItem.duration || '',

          instructions: medItem.instructions || ''

        });

      }

    });

  };



  const handlePrintPrevious = (rec: any) => {

    const proforma = rec.data?.clinical_proforma;

    const femaleMeds = resolvePrescriptionMeds(rec.data?.female_medications || proforma?.femaleMedications || []);

    const maleMeds = resolvePrescriptionMeds(rec.data?.male_medications || rec.data?.partner_medications || proforma?.maleMedications || []);

    const hasCoupleMeds = femaleMeds.length > 0 || maleMeds.length > 0;

    const partnerName = rec.data?.partner_name || proforma?.maleName || rec.data?.partner?.name || 'Spouse / Partner';



    const meds = hasCoupleMeds && femaleMeds.length > 0

      ? femaleMeds

      : resolvePrescriptionMeds(rec.data?.medications, rec.data?.treatment_notes || rec.data?.plan);

    setPrintablePrescription({

      patient: {

        name: patient?.name,

        vid: patient?.vid,

        mrn: patient?.mrn,

        age: patient?.age,

        gender: patient?.gender,

        phone: patient?.phone,

        blood_group: patient?.blood_group,

      },

      doctor: resolveDoctorDetails(
        rec.data?.doctor?.name || rec.data?.doctor_name || rec.created_by_name,
        rec.data?.doctor || rec.data
      ),

      visitDate: rec.data?.visit_date || (rec.created_at ? rec.created_at.split('T')[0] : new Date().toISOString().split('T')[0]),

      chiefComplaint: rec.data?.chief_complaints,

      hopi: rec.data?.present_history || rec.data?.history_of_illness,

      pastHistory: rec.data?.previous_history || rec.data?.past_medical_history,

      examination: rec.data?.examination,

      previousInvestigations: rec.data?.previous_investigations,

      vitals: {

        bp:

          rec.data?.blood_pressure_systolic && rec.data?.blood_pressure_diastolic

            ? `${rec.data.blood_pressure_systolic}/${rec.data.blood_pressure_diastolic}`

            : undefined,

        pulse: rec.data?.heart_rate ? `${rec.data.heart_rate} bpm` : undefined,

        temp: rec.data?.temperature ? `${rec.data.temperature} °F` : undefined,

        weight: rec.data?.weight ? `${rec.data.weight} kg` : undefined,

        height: rec.data?.height ? `${rec.data.height} cm` : undefined,

        bmi: rec.data?.bmi ? `${rec.data.bmi}` : undefined,

        spo2: rec.data?.spo2 ? `${rec.data.spo2}%` : undefined,

        rr: rec.data?.respiratory_rate ? `${rec.data.respiratory_rate} /min` : undefined,

      },

      diagnosis: rec.data?.provisional_diagnosis || rec.data?.diagnosis || (rec.data?.examination ? undefined : 'Fertility Review'),

      differentialDiagnosis: rec.data?.differential_diagnosis,

      investigations: rec.data?.investigations_to_be_advised || rec.data?.investigations_ordered,

      medications: meds,

      partnerMedications: maleMeds,

      partnerName: partnerName,

      advice: rec.data?.treatment_notes || rec.data?.plan,

      nextFollowUp: formatFollowUpSchedule(rec.data?.follow_up),

    });

  };



  return (

    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden bg-slate-50">

      {/* Top Patient Selector & Tools Bar */}

      <OPDWorkbenchHeader

        workbenchMode={workbenchMode}

        setWorkbenchMode={setWorkbenchMode}
        isNurse={isNurseUser}

        onBack={onBack}

        clinicalHistoryTemplate={clinicalHistoryTemplate}

        activeNoteTemplateId={activeNoteTemplateId}

        allClinicalTemplates={allClinicalTemplates}

        onSelectUnifiedTemplate={handleSelectUnifiedTemplate}

        onOpenTemplatesStudio={() => {

          setTemplateDialogTab('clinical');

          setTemplateDialogOpen(true);

        }}

        onOpenSmartOrder={() => setSmartOrderOpen(true)}

      />



      {/* Main Split-Screen Workspace */}

      <div className="flex-1 flex overflow-hidden">

        {/* LEFT PANE: Collapsible Consultation History Sidebar */}

        <OPDSidebar

          isSidebarOpen={isSidebarOpen}

          setIsSidebarOpen={setIsSidebarOpen}

          sidebarTab={sidebarTab}

          setSidebarTab={setSidebarTab}

          consultationHistory={consultationHistory || []}

          counselingNotes={counselingNotes || []}

          activeAlerts={activeAlerts || []}

          onEditAlerts={() => setShowEditAlertsModal(true)}

          activeConsultationRecordId={activeConsultationRecordId}

          onSelectRecord={(rec) => setViewingRecord(rec)}

          onLoadConsultationForEdit={(rec) => handleLoadConsultationForEdit(rec)}

          onPrintPrevious={(rec) => handlePrintPrevious(rec)}

          onDeleteConsultation={(rec) => handleDeleteConsultation(rec)}

          onSelectCounselingNote={(note) => setViewingCounselingNote(note)}

        />



        {/* RIGHT PANE: Dynamic Form (Doctor Consultation vs Nurse Triage) */}

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 relative">

          {saveSuccessMessage && (

            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 text-sm font-semibold flex items-center gap-2 animate-in fade-in">

              <CheckCircle className="w-4 h-4 text-emerald-600" />

              <span>{saveSuccessMessage}</span>

            </div>

          )}



          {/* Prominent Clinical Alerts / Allergies Warning Banner */}

          {activeAlerts && activeAlerts.length > 0 && (

            <div className="mb-4 p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-center justify-between gap-3 text-xs text-amber-950 animate-in fade-in shadow-2xs">

              <div className="flex items-center gap-2 flex-wrap">

                <div className="flex items-center gap-1.5 font-bold text-amber-900 uppercase tracking-wide">

                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />

                  <span>Clinical Alerts &amp; Critical Allergies:</span>

                </div>

                <div className="flex items-center gap-1.5 flex-wrap">

                  {activeAlerts.map((a: string, i: number) => (

                    <span

                      key={i}

                      className="px-2 py-0.5 rounded bg-white text-amber-900 border border-amber-300 font-bold text-[11px] shadow-2xs"

                    >

                      {a}

                    </span>

                  ))}

                </div>

              </div>

              <button

                type="button"

                onClick={() => setShowEditAlertsModal(true)}

                className="text-[11px] font-bold text-amber-800 hover:text-amber-950 hover:underline shrink-0 cursor-pointer"

              >

                Edit Alerts

              </button>

            </div>

          )}



          {/* ========================================================= */}

          {/* NURSE TRIAGE VIEW: ONLY PATIENT VITALS & ANTHROPOMETRICS */}

          {/* ========================================================= */}

          {workbenchMode === 'nurse' ? (

            <form onSubmit={handleSubmit((data) => onSubmit(data, false))} className="space-y-6 w-full pb-24">

              <OPDVitalsSection

                workbenchMode="nurse"

                register={register}

                watch={watch}

                setValue={setValue}

                effectiveTriage={effectiveTriage}

                isDoctorVitalsExpanded={isDoctorVitalsExpanded}

                setIsDoctorVitalsExpanded={setIsDoctorVitalsExpanded}

                isPending={saveNurseTriageMutation.isPending}

              />



              {/* Nurse Triage Save & Preview Actions */}

              <div className="flex items-center justify-start gap-3 pt-4 border-t border-slate-200">

                <Button

                  type="submit"

                  disabled={saveNurseTriageMutation.isPending}

                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-6 h-10 rounded-md shadow-sm gap-2"

                >

                  <Save className="w-4 h-4" />

                  <span>{saveNurseTriageMutation.isPending ? 'Saving Triage...' : 'Save Nurse Triage & Diagnosis'}</span>

                </Button>

                <Button

                  type="button"

                  variant="outline"

                  onClick={() => handleOpenPrintPreview()}

                  className="border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold px-4 h-10 rounded-md shadow-2xs gap-1.5 cursor-pointer"

                >

                  <Printer className="w-4 h-4 text-slate-500" />

                  <span>Print / Preview Assessment Sheet</span>

                </Button>

              </div>

            </form>

          ) : (

            /* ========================================================= */

            /* DOCTOR CONSULTATION VIEW: COLLAPSED SUMMARY ON TOP        */

            /* ========================================================= */

            <form onSubmit={handleSubmit((data) => onSubmit(data, false))} className="space-y-5 w-full pb-24">

              {isAdmin && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700">Prescription / Visit Date</span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      Admin Only
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      {...register('visit_date')}
                      className="h-8 px-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                </div>
              )}

              {/* Active Consultation In-Place Update or Read-Only Alert */}
              {activeConsultationRecordId && (
                <div className={`p-3 rounded-lg flex items-center justify-between shadow-2xs animate-in fade-in ${
                  canEditConsultation ? 'bg-amber-50 border border-amber-300' : 'bg-blue-50/80 border border-blue-200'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${canEditConsultation ? 'bg-amber-500 animate-pulse' : 'bg-blue-500'}`} />
                    <div>
                      {canEditConsultation ? (
                        <>
                          <p className="text-xs font-bold text-amber-950">Editing Existing Consultation (Admin In-Place Update Mode)</p>
                          <p className="text-[10px] text-amber-700">Any changes saved will directly update this consultation in EMR without creating duplicates.</p>
                        </>
                      ) : (
                        <>
                          <p className="text-xs font-bold text-blue-950">
                            Consultation Assigned to {formatDoctorName(consultationDoctorName)}. You are viewing in read-only mode.
                          </p>
                          <p className="text-[10px] text-blue-700">
                            Only an administrator may modify this consultation.
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActiveConsultationRecordId(null);
                      setClinicalHistoryTemplate('standard');
                      setActiveNoteTemplateId(null);
                      reset({
                        chief_complaints: '',
                        history_of_illness: '',
                        previous_history: '',
                        present_history: '',
                        examination: '',
                        provisional_diagnosis: '',
                        differential_diagnosis: '',
                        investigations_ordered: '',
                        investigations_to_be_advised: '',
                        treatment_notes: '',
                        plan: '',
                        future_consultation_notes: '',
                        follow_up: '1_week',
                        nurse_notes: '',
                        cvs_findings: '',
                        cns_findings: '',
                        rs_findings: '',
                        blood_pressure_systolic: '',
                        blood_pressure_diastolic: '',
                        heart_rate: '',
                        respiratory_rate: '',
                        temperature: '',
                        spo2: '',
                        weight: '',
                        height: '',
                        bmi: '',
                        medications: [{ drug_name: '', dose: '', frequency: '', duration: '', instructions: '' }],
                        clinical_proforma: null,
                      });
                      toast.info('New Consultation', 'Reset form to start a brand new consultation record');
                    }}
                    className="h-7 text-xs font-bold bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  >
                    + Start New Consult
                  </Button>
                </div>
              )}

              {/* Pre-ART Counselor Session Quick Review Banner (Doctor Consultation) */}

              {counselingNotes && counselingNotes.length > 0 && (

                <div className="p-3 bg-violet-50/90 border border-violet-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">

                  <div className="flex items-center gap-2.5">

                    <div className="w-8 h-8 rounded-md bg-violet-100 text-violet-700 flex items-center justify-center flex-shrink-0">

                      <HeartHandshake className="w-4 h-4" />

                    </div>

                    <div>

                      <div className="flex items-center gap-2">

                        <p className="text-xs font-bold text-violet-950">Pre-ART Counselor Notes on File ({counselingNotes.length})</p>

                        <Badge className="bg-violet-600 text-white text-[10px] px-1.5 py-0">

                          {counselingNotes[0].procedure || 'Pre-ART Consultation'}

                        </Badge>

                        <span className="text-[10px] text-violet-700 font-semibold hidden sm:inline">

                          Source: {counselingNotes[0].source || 'Direct'}

                        </span>

                      </div>

                      <p className="text-[11px] text-violet-800 line-clamp-1">

                        Counselor: <strong>{counselingNotes[0].counselor_name || 'Counselor'}</strong> · {formatDateTime(counselingNotes[0].created_at)}

                        {counselingNotes[0].discussion ? ` · Discussion: ${counselingNotes[0].discussion.slice(0, 80)}...` : ''}

                      </p>

                    </div>

                  </div>

                  <div className="flex items-center gap-2">

                    <Button

                      type="button"

                      size="sm"

                      onClick={() => setViewingCounselingNote(counselingNotes[0])}

                      className="h-7 text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-2xs gap-1"

                    >

                      <Eye className="w-3 h-3" />

                      <span>Review 8-Point Case Sheet</span>

                    </Button>

                  </div>

                </div>

              )}



              <fieldset disabled={!canEditConsultation} className={`space-y-5 w-full ${!canEditConsultation ? 'pointer-events-none opacity-90 select-text' : ''}`}>
              {/* Top Collapsible Vitals & Triage Summary Banner (Doctor View) */}

              <OPDVitalsSection

                workbenchMode="doctor"

                register={register}

                watch={watch}

                setValue={setValue}

                effectiveTriage={effectiveTriage}

                isDoctorVitalsExpanded={isDoctorVitalsExpanded}

                setIsDoctorVitalsExpanded={setIsDoctorVitalsExpanded}

              />



              {/* SECTION 1: Subjective / Clinical History (Collapsible Card with Inline Template Support) */}

              <OPDClinicalHistorySection

                isHistorySectionExpanded={isHistorySectionExpanded}

                setIsHistorySectionExpanded={setIsHistorySectionExpanded}

                clinicalHistoryTemplate={clinicalHistoryTemplate}

                activeNoteTemplateId={activeNoteTemplateId}

                register={register}

                setValue={setValue}
                watch={watch}
                activeConsultationRecordId={activeConsultationRecordId}

                patient={patient}

                onCloseStructured={() => handleSelectUnifiedTemplate('mode:standard')}

              />



              {/* SECTION 2: Assessment, Orders & Management Plan */}

              <OPDPrescriptionSection

                register={register}

                clinicalHistoryTemplate={clinicalHistoryTemplate}

                activeNoteTemplateId={activeNoteTemplateId}

                watch={watch}

                setValue={setValue}

                medFields={medFields}

                appendMed={appendMed}

                removeMed={removeMed}

                dynamicInvestigations={dynamicInvestigations}

                allRxTemplates={allRxTemplates}

                onApplyRxTemplate={handleApplyRxTemplate}

                onManageTemplates={() => {

                  setTemplateDialogTab('rx');

                  setTemplateDialogOpen(true);

                }}

                onPreviewRx={() => handleOpenPrintPreview()}

                isPlanSectionExpanded={isPlanSectionExpanded}

                setIsPlanSectionExpanded={setIsPlanSectionExpanded}

                onOpenSmartOrder={() => setSmartOrderOpen(true)}

              />



              </fieldset>

              {/* Bottom Form Actions */}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">

                <div className="flex items-center gap-2">

                  <Button

                    type="button"

                    variant="outline"

                    onClick={handleClearForm}

                    className="text-slate-600 border-slate-200 hover:bg-slate-100 font-medium px-4 h-10 rounded-md shadow-2xs gap-1.5"

                    title="Clear form or exit editing of existing note"

                  >

                    <RotateCcw className="w-4 h-4 text-slate-500" />

                    <span>{activeConsultationRecordId ? 'Discard / New Note' : 'Clear Form'}</span>

                  </Button>

                  {activeConsultationRecordId && (

                    <span className="text-xs bg-amber-50 text-amber-800 border border-amber-300 px-2.5 py-1 rounded-md font-semibold">

                      Editing Saved Record

                    </span>

                  )}

                </div>



                <div className="flex items-center gap-3">
                  {canEditConsultation ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={saveMutation.isPending}
                        onClick={handleSubmit((data) => onSubmit(data, true))}
                        className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 font-bold px-5 h-10 rounded-md shadow-xs gap-2"
                      >
                        <Printer className="w-4 h-4 text-emerald-600" />
                        <span>Save &amp; Print Rx</span>
                      </Button>
                      <Button
                        type="submit"
                        disabled={saveMutation.isPending}
                        className="bg-[rgb(var(--clr-primary))] hover:bg-[rgb(var(--clr-primary)/0.9)] text-white font-semibold px-6 h-10 rounded-md shadow-xs gap-2"
                      >
                        <Save className="w-4 h-4" />
                        <span>{saveMutation.isPending ? 'Saving to EMR...' : activeConsultationRecordId ? 'Update Consultation' : 'Save Consultation Record'}</span>
                      </Button>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-4 py-2 rounded-md">
                      Read-Only (Admin Edit Only)
                    </span>
                  )}
                </div>

              </div>

            </form>

          )}

        </div>

      </div>



      {/* Smart Order Set Palette (Cmd+K) */}

      <SmartOrderDialog

        open={smartOrderOpen}

        onOpenChange={setSmartOrderOpen}

        onSelectOrderSet={handleSelectOrderSet}

      />



      {/* History Full View Modal */}

      <ConsultationRecordModal

        record={viewingRecord}
        consultationHistory={consultationHistory}

        onClose={() => setViewingRecord(null)}

        onLoadForEdit={(rec) => handleLoadConsultationForEdit(rec)}

        onPrintRx={(rec) => handlePrintPrevious(rec)}

        onDelete={(rec) => handleDeleteConsultation(rec)}

      />



      {/* Printable Prescription Modal */}

      {printablePrescription && (

        <PrintablePrescription

          {...printablePrescription}

          onClose={() => setPrintablePrescription(null)}

        />

      )}



      {/* Edit Clinical Alerts Modal */}

      <EditAlertsModal

        open={showEditAlertsModal}

        onClose={() => setShowEditAlertsModal(false)}

        patientId={selectedPatientId}

        patientName={patient?.name || 'Patient'}

        initialAlerts={activeAlerts}

        onSuccess={(updatedAlerts: string[]) => {

          setLocalAlerts(updatedAlerts);

          queryClient.setQueryData(['patient', selectedPatientId], (old: any) =>

            old ? { ...old, alert_notes: updatedAlerts } : old

          );

          queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId] });

        }}

      />



      {/* Template Management Dialog (Clinical & Rx) */}

      <TemplateManagementDialog

        open={templateDialogOpen}

        onOpenChange={setTemplateDialogOpen}

        defaultTab={templateDialogTab}

        initialClinicalTemplates={CLINICAL_TEMPLATES}

        initialRxTemplates={RX_TEMPLATES}

        onApplyClinicalTemplate={(tmpl) => handleApplyTemplate(tmpl.id)}

        onApplyRxTemplate={(tmpl) => handleApplyRxTemplate(tmpl.id)}

        onTemplatesUpdated={() => {

          refetchClinicalTemplates();

          refetchRxTemplates();

        }}

      />



      {/* Pre-ART Clinical Counseling Sheet Modal */}

      <PrintableCounselingSheetModal

        isOpen={!!viewingCounselingNote}

        onClose={() => setViewingCounselingNote(null)}

        note={viewingCounselingNote}

        patient={patient}

      />



      {/* Template Switch Confirmation Dialog */}

      <ConfirmDialog

        isOpen={!!pendingTemplateChange}

        onClose={() => setPendingTemplateChange(null)}

        onCancel={() => setPendingTemplateChange(null)}

        onConfirm={handleConfirmTemplateChange}

        title={

          pendingTemplateChange?.type === 'mode'

            ? 'Switch Assessment Mode?'

            : 'Apply Note Template?'

        }

        description={

          pendingTemplateChange?.type === 'mode'

            ? `You have entered notes in the current consultation. Switching to "${pendingTemplateChange?.targetName}" will change the view. Your entered text will remain preserved in the form.`

            : `Applying "${pendingTemplateChange?.targetName}" will populate your clinical notes with this template. Do you want to proceed?`

        }

        confirmLabel={pendingTemplateChange?.type === 'mode' ? 'Switch Mode' : 'Apply Template'}

        cancelLabel="Keep Current"

        variant="warning"

      />



    </div>

  );

}

