'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { appointmentsApi } from '@/lib/api';
import {
  CalendarDays,
  X,
  UserPlus,
  Search,
  CheckCircle2,
  Calendar,
  Clock,
  AlertTriangle,
  UserCheck,
  Tag,
  Stethoscope,
  Sparkles,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { toast } from '@/contexts/ToastContext';

const getNowDateTimeLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export const DEFAULT_VISIT_TYPES = [
  {
    id: 'consultation',
    record_type: 'visit_consultation',
    label: 'Consultation',
    duration: '30m',
    badge: 'Clinical Review',
    prepTip: 'Both partners recommended for initial workup',
    defaultNotes: 'Initial fertility evaluation & history',
    defaultFee: 500,
  },
  {
    id: 'tvs_scan',
    record_type: 'visit_tvs_scan',
    label: 'TVS Follicular Scan',
    duration: '15m',
    badge: 'Ultrasound',
    prepTip: 'Empty bladder immediately before scan',
    defaultNotes: 'Follicular scan (Day of cycle tracking)',
    defaultFee: 800,
  },
  {
    id: 'opu',
    record_type: 'visit_opu',
    label: 'OPU (Egg Retrieval)',
    duration: '60m',
    badge: 'OT Daycare',
    prepTip: 'Strict fasting 6h; check trigger timing (34-36h prior)',
    defaultNotes: 'OPU Ovum Pick Up procedure',
    defaultFee: 25000,
  },
  {
    id: 'et',
    record_type: 'visit_et',
    label: 'Embryo Transfer (FET/Fresh)',
    duration: '30m',
    badge: 'OT Transfer',
    prepTip: 'Full bladder required; drink 3 glasses water 45m prior',
    defaultNotes: 'Embryo transfer procedure',
    defaultFee: 20000,
  },
  {
    id: 'semen_analysis',
    record_type: 'visit_semen_analysis',
    label: 'Semen Analysis / Collection',
    duration: '30m',
    badge: 'Andrology',
    prepTip: 'Mandatory 2 to 5 days sexual abstinence required',
    defaultNotes: 'Semen sample collection & analysis',
    defaultFee: 1000,
  },
  {
    id: 'iui',
    record_type: 'visit_iui',
    label: 'IUI Insemination',
    duration: '20m',
    badge: 'Procedure',
    prepTip: 'Sample prepared 1-2h prior in andrology lab',
    defaultNotes: 'IUI Insemination procedure',
    defaultFee: 5000,
  },
];

const normalizeVisitType = (vt: any, idx: number) => {
  let meta: any = {};
  if (vt.schema_json) {
    if (typeof vt.schema_json === 'string') {
      try {
        meta = JSON.parse(vt.schema_json);
      } catch {
        meta = {};
      }
    } else if (typeof vt.schema_json === 'object' && vt.schema_json !== null) {
      meta = vt.schema_json;
    }
  }

  const fallback =
    DEFAULT_VISIT_TYPES.find(
      (d) =>
        d.id === vt.id ||
        d.record_type === vt.record_type ||
        d.id === vt.record_type?.replace(/^visit_/, '') ||
        d.label.toLowerCase() === (vt.title || vt.label || '').toLowerCase()
    ) || DEFAULT_VISIT_TYPES[idx % DEFAULT_VISIT_TYPES.length];

  const rawId = vt.record_type ? vt.record_type.replace(/^visit_/, '') : (vt.id || fallback.id);
  const label = vt.title || vt.label || vt.name || meta.title || meta.label || fallback.label;
  const rawDur = vt.duration || meta.duration || meta.slot_duration_minutes || fallback.duration;
  const duration =
    typeof rawDur === 'number'
      ? `${rawDur}m`
      : String(rawDur).endsWith('m')
      ? rawDur
      : `${rawDur}m`;

  const prepTip =
    vt.prepTip ||
    meta.prepTip ||
    meta.prep_tip ||
    meta.clinical_notes ||
    vt.description ||
    fallback.prepTip;

  const defaultNotes = vt.defaultNotes || meta.defaultNotes || fallback.defaultNotes || '';
  const rawFee = vt.fee ?? vt.price ?? vt.defaultFee ?? meta.fee ?? meta.price ?? meta.amount ?? fallback.defaultFee ?? 500;
  const defaultFee = Number(rawFee) || 0;

  return {
    ...fallback,
    ...vt,
    id: rawId,
    label,
    duration,
    prepTip,
    defaultNotes,
    defaultFee,
  };
};

interface BookAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  patients: any[];
  doctors: any[];
  appointments: any[];
  dynamicVisitTypes: any[];
}

export default function BookAppointmentModal({
  isOpen,
  onClose,
  onSuccess,
  patients,
  doctors,
  appointments,
  dynamicVisitTypes,
}: BookAppointmentModalProps) {
  const getInitialBookForm = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    let defaultTime = `${d.toISOString().split('T')[0]}T10:00`;
    if (d.getHours() >= 10) {
      d.setMinutes(d.getMinutes() + 15);
      defaultTime = d.toISOString().slice(0, 16);
    }

    return {
      patient_id: '',
      doctor_id: doctors.length > 0 ? doctors[0].id : '',
      department: doctors.length > 0 ? (doctors[0].departments?.[0] || doctors[0].specialization || 'Fertility / IVF') : 'Fertility & IVF',
      scheduled_at: defaultTime,
      visit_type: 'consultation',
      status: 'scheduled',
      consultation_fee: 500,
      notes: '',
    };
  };

  const [bookForm, setBookForm] = useState(getInitialBookForm);
  const [patientMode, setPatientMode] = useState<'registered' | 'unregistered'>('registered');
  const [guestForm, setGuestForm] = useState({ guest_name: '', guest_phone: '', guest_gender: '' });
  const [patientSearchTerm, setPatientSearchTerm] = useState('');
  const [patientSearchFocus, setPatientSearchFocus] = useState(false);
  const [notifyPatientSms, setNotifyPatientSms] = useState(true);
  const [notifyPartnerSms, setNotifyPartnerSms] = useState(true);
  const [isCoupleVisit, setIsCoupleVisit] = useState(true);
  const [isBooking, setIsBooking] = useState(false);

  const selectedPatientObj = useMemo(() => {
    return patients.find((p) => p.id === bookForm.patient_id);
  }, [bookForm.patient_id, patients]);

  const normalizedVisitTypes = useMemo(() => {
    if (!dynamicVisitTypes || !Array.isArray(dynamicVisitTypes) || dynamicVisitTypes.length === 0) {
      return DEFAULT_VISIT_TYPES;
    }
    return dynamicVisitTypes.map((vt, i) => normalizeVisitType(vt, i));
  }, [dynamicVisitTypes]);

  const currentVisitType = useMemo(() => {
    return (
      normalizedVisitTypes.find(
        (v) => v.id === bookForm.visit_type || v.record_type === bookForm.visit_type
      ) || normalizedVisitTypes[0]
    );
  }, [bookForm.visit_type, normalizedVisitTypes]);

  const slotTimeDisplay = useMemo(() => {
    if (!bookForm.scheduled_at) return '';
    const d = new Date(bookForm.scheduled_at);
    if (isNaN(d.getTime())) return '';
    const durMins = parseInt(currentVisitType?.duration || '30') || 30;
    const end = new Date(d.getTime() + durMins * 60000);
    const fmt = (dt: Date) => dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${fmt(d)} – ${fmt(end)} (${durMins} mins)`;
  }, [bookForm.scheduled_at, currentVisitType]);

  const doctorDayAptCount = useMemo(() => {
    if (!bookForm.doctor_id || !bookForm.scheduled_at) return 0;
    const targetDate = bookForm.scheduled_at.split('T')[0];
    return appointments.filter(
      (a) => a.doctor_id === bookForm.doctor_id && a.scheduled_at?.startsWith(targetDate) && a.status !== 'cancelled'
    ).length;
  }, [bookForm.doctor_id, bookForm.scheduled_at, appointments]);

  const conflictingDoctorAppointments = useMemo(() => {
    if (!bookForm.doctor_id || !bookForm.scheduled_at) return [];
    const targetTimeMs = new Date(bookForm.scheduled_at).getTime();
    return appointments.filter((a) => {
      if (a.doctor_id !== bookForm.doctor_id) return false;
      if (a.status === 'cancelled') return false;
      const aptTimeMs = new Date(a.scheduled_at).getTime();
      return Math.abs(aptTimeMs - targetTimeMs) <= 15 * 60 * 1000;
    });
  }, [bookForm.doctor_id, bookForm.scheduled_at, appointments]);

  const filteredPatientsForBooking = useMemo(() => {
    if (!patientSearchTerm.trim()) {
      return patients.slice(0, 8);
    }
    const q = patientSearchTerm.toLowerCase();
    return patients
      .filter((p) =>
        p.name?.toLowerCase().includes(q) ||
        p.vid?.toLowerCase().includes(q) ||
        p.phone?.includes(q) ||
        p.partner_name?.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [patients, patientSearchTerm]);

  const matchedExistingByPhone = useMemo(() => {
    const ph = guestForm.guest_phone.trim();
    if (patientMode !== 'unregistered' || ph.length < 6) return null;
    return patients.find((p) => p.phone && p.phone.includes(ph)) || null;
  }, [patientMode, guestForm.guest_phone, patients]);

  const quickNoteChips = [
    'Day 8 TVS Follicular Scan',
    'Trigger shot check & OPU prep',
    'Endometrial thickness assessment',
    'Semen collection for ICSI/IUI',
    'Post-transfer Beta-hCG review',
  ];

  const handleSelectDoctor = (docId: string) => {
    const doc = doctors.find((d) => d.id === docId);
    const autoDept = doc?.departments?.[0] || doc?.specialization || 'Fertility / IVF';
    const docFee = Number(doc?.consultation_fee || doc?.fee);
    setBookForm((prev) => {
      const updatedFee = (docFee > 0 && prev.visit_type === 'consultation') ? docFee : prev.consultation_fee;
      return {
        ...prev,
        doctor_id: docId,
        department: autoDept,
        consultation_fee: updatedFee,
      };
    });
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (patientMode === 'registered' && (!bookForm.patient_id || !bookForm.doctor_id)) {
      toast.error('Missing fields', 'Please select both patient and treating consultant');
      return;
    }
    if (patientMode === 'unregistered' && (!guestForm.guest_name.trim() || !guestForm.guest_phone.trim() || !bookForm.doctor_id)) {
      toast.error('Missing fields', 'Please enter patient name, phone number, and treating consultant');
      return;
    }

    const schedMs = new Date(bookForm.scheduled_at).getTime();
    if (schedMs < Date.now() - 60000) {
      toast.error('Invalid Date/Time', 'Appointment cannot be booked in the past. Please select current or future time.');
      return;
    }

    setIsBooking(true);
    try {
      const isUnreg = patientMode === 'unregistered';
      const fee = isUnreg ? 0 : (Number(bookForm.consultation_fee) || 0);

      const isCouple = !isUnreg && Boolean(isCoupleVisit && selectedPatientObj?.partner_name);
      const apptMeta: Record<string, any> = {};
      if (isCouple) {
        apptMeta.is_couple_visit = true;
        apptMeta.partner_id = selectedPatientObj.partner_id;
        apptMeta.partner_name = selectedPatientObj.partner_name;
        apptMeta.partner_vid = selectedPatientObj.partner_vid;
      }

      await appointmentsApi.create({
        ...(isUnreg
          ? {
              guest_name: guestForm.guest_name.trim(),
              guest_phone: guestForm.guest_phone.trim(),
              guest_gender: guestForm.guest_gender || undefined,
              status: 'scheduled',
            }
          : {
              patient_id: bookForm.patient_id,
              status: bookForm.status,
            }),
        doctor_id: bookForm.doctor_id,
        department: bookForm.department,
        scheduled_at: new Date(bookForm.scheduled_at).toISOString(),
        visit_type: bookForm.visit_type,
        consultation_fee: fee,
        notes: bookForm.notes,
        metadata: Object.keys(apptMeta).length > 0 ? apptMeta : undefined,
      });
      toast.success(
        isUnreg ? 'Slot Reserved' : 'Appointment Confirmed',
        isUnreg
          ? 'Slot reserved for unregistered patient. Register & bill upon physical arrival.'
          : bookForm.status === 'waiting'
          ? (isCouple ? 'Couple checked into OPD Waiting Queue (1 Token, 1 Fee).' : 'Patient directly checked into the OPD Waiting Queue.')
          : (isCouple ? 'Couple appointment scheduled on clinical roster.' : 'Appointment scheduled on the clinical roster.')
      );
      onSuccess();
      onClose();
      setBookForm(getInitialBookForm());
      setGuestForm({ guest_name: '', guest_phone: '', guest_gender: '' });
      setPatientMode('registered');
      setPatientSearchTerm('');
    } catch (err: any) {
      toast.error('Booking Failed', err.message || 'Failed to book appointment');
    } finally {
      setIsBooking(false);
    }
  };

  if (!isOpen) return null;

  return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-5 sm:p-6 max-w-xl w-full shadow-2xl border border-slate-100 my-auto space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b pb-3 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">Book Appointment</h3>
                  <p className="text-xs text-slate-500">Schedule OPD consultation, monitoring, or procedure</p>
                </div>
              </div>
              <button 
                onClick={() => {
                  onClose();
                  setPatientSearchFocus(false);
                }} 
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleBookAppointment} className="space-y-4">
              {/* 1. Patient Selection */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    Patient <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPatientMode('registered')}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors ${
                        patientMode === 'registered'
                          ? 'bg-white text-primary shadow-2xs'
                          : 'text-slate-600 hover:text-slate-800'
                      }`}
                    >
                      Registered
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPatientMode('unregistered');
                        setBookForm((prev) => ({ ...prev, patient_id: '', status: 'scheduled' }));
                        setPatientSearchFocus(false);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors flex items-center gap-1 ${
                        patientMode === 'unregistered'
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-800'
                      }`}
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>Unregistered</span>
                    </button>
                  </div>
                </div>

                {patientMode === 'unregistered' ? (
                  <div className="space-y-2 p-3 bg-amber-50/60 border border-amber-200 rounded-xl">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-1">
                        <input
                          type="text"
                          required
                          placeholder="Patient Name *"
                          value={guestForm.guest_name}
                          onChange={(e) => setGuestForm((prev) => ({ ...prev, guest_name: e.target.value }))}
                          className="vmd-input text-xs py-2 w-full bg-white"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <input
                          type="tel"
                          required
                          placeholder="Phone Number *"
                          value={guestForm.guest_phone}
                          onChange={(e) => setGuestForm((prev) => ({ ...prev, guest_phone: e.target.value }))}
                          className="vmd-input text-xs py-2 w-full bg-white"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <select
                          value={guestForm.guest_gender}
                          onChange={(e) => setGuestForm((prev) => ({ ...prev, guest_gender: e.target.value }))}
                          className="vmd-input text-xs py-2 w-full bg-white"
                        >
                          <option value="">Gender (Optional)</option>
                          <option value="female">Female</option>
                          <option value="male">Male</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                    </div>
                    {matchedExistingByPhone && (
                      <div className="flex items-center justify-between gap-2 bg-white border border-primary/30 rounded-lg px-2.5 py-1.5 text-[11px]">
                        <span className="text-slate-700 truncate">
                          Existing patient found: <strong>{matchedExistingByPhone.name}</strong> ({matchedExistingByPhone.vid})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPatientMode('registered');
                            setBookForm((prev) => ({ ...prev, patient_id: matchedExistingByPhone.id }));
                            if (matchedExistingByPhone.treating_doctor_id) {
                              handleSelectDoctor(matchedExistingByPhone.treating_doctor_id);
                            }
                          }}
                          className="text-primary font-bold hover:underline flex-shrink-0"
                        >
                          Select Instead
                        </button>
                      </div>
                    )}
                    <p className="text-[11px] text-amber-800">
                      Reserves a slot without creating a patient record or VID. Full registration &amp; billing happen on arrival.
                    </p>
                  </div>
                ) : !selectedPatientObj ? (
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search patient by Name, VID, or Phone..."
                      value={patientSearchTerm}
                      onFocus={() => setPatientSearchFocus(true)}
                      onChange={(e) => {
                        setPatientSearchTerm(e.target.value);
                        setPatientSearchFocus(true);
                      }}
                      className="vmd-input text-xs pl-9 w-full py-2"
                    />

                    {/* Autocomplete dropdown */}
                    {patientSearchFocus && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-52 overflow-y-auto divide-y divide-slate-100">
                        <div className="p-2 bg-slate-50 text-[11px] font-bold text-slate-500 flex justify-between items-center">
                          <span>Patients ({filteredPatientsForBooking.length})</span>
                          <button
                            type="button"
                            onClick={() => setPatientSearchFocus(false)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        {filteredPatientsForBooking.length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-500">
                            No patient found for &ldquo;{patientSearchTerm}&rdquo;
                          </div>
                        ) : (
                          filteredPatientsForBooking.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setBookForm((prev) => ({ ...prev, patient_id: p.id }));
                                if (p.treating_doctor_id) {
                                  handleSelectDoctor(p.treating_doctor_id);
                                }
                                setPatientSearchFocus(false);
                                setPatientSearchTerm('');
                              }}
                              className="w-full text-left p-2.5 hover:bg-primary/10 transition-colors flex items-center justify-between text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-900">{p.name}</span>
                                  {p.gender === 'female' ? (
                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                      ♀ Female
                                    </span>
                                  ) : p.gender === 'male' ? (
                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                                      ♂ Male
                                    </span>
                                  ) : null}
                                  <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1 rounded">
                                    {p.vid}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {p.phone && <span>📞 {p.phone} </span>}
                                  {p.partner_name && <span>· Partner: {p.partner_name}</span>}
                                </div>
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 ml-2" />
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                  {/* Compact Selected Patient Chip */}
                  <div className="bg-primary/10 border border-primary/20 rounded-lg px-3 py-2 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-md bg-primary text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                        {selectedPatientObj.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-bold text-slate-900">{selectedPatientObj.name}</span>
                        {selectedPatientObj.gender === 'female' ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-800">
                            ♀
                          </span>
                        ) : selectedPatientObj.gender === 'male' ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800">
                            ♂
                          </span>
                        ) : null}
                        <span className="text-[10px] font-mono text-primary bg-white px-1.5 py-0.5 rounded border border-primary/20">
                          {selectedPatientObj.vid}
                        </span>
                        {selectedPatientObj.partner_name && (
                          <span className="text-[11px] text-slate-500 hidden sm:inline">
                            (Partner: {selectedPatientObj.partner_name})
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBookForm((prev) => ({ ...prev, patient_id: '' }));
                        setPatientSearchTerm('');
                        setPatientSearchFocus(true);
                      }}
                      className="text-xs text-primary hover:text-primary-mid font-bold px-2 py-0.5 rounded hover:bg-primary/15 transition-colors flex-shrink-0 ml-2"
                    >
                      Change
                    </button>
                  </div>
                  {selectedPatientObj.partner_name && (
                    <div className="mt-2 p-2.5 bg-primary/5 border border-primary/20 rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-primary">Visit Mode:</span>
                        <span className="ml-1.5 text-slate-600">
                          {isCoupleVisit
                            ? `Joint Couple Visit with ${selectedPatientObj.partner_name} (1 Consultation Fee)`
                            : `Individual Visit for ${selectedPatientObj.name} only`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsCoupleVisit(true)}
                          className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                            isCoupleVisit ? 'bg-primary text-white' : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          Joint Couple
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsCoupleVisit(false)}
                          className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                            !isCoupleVisit ? 'bg-primary text-white' : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          Individual
                        </button>
                      </div>
                    </div>
                  )}
                  </>
                )}
              </div>

              {/* 2. Doctor & Auto-Resolved Department (2 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Treating Doctor <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={bookForm.doctor_id}
                    onChange={(e) => handleSelectDoctor(e.target.value)}
                    required
                    className="vmd-input text-xs w-full py-2 font-medium"
                  >
                    <option value="">— Select Doctor —</option>
                    {doctors.map((d) => {
                      const docName = d.name?.trim() || '';
                      const formattedName = /^dr\.?\s+/i.test(docName) ? docName : `Dr. ${docName}`;
                      return (
                        <option key={d.id} value={d.id}>
                          {formattedName} {d.role === 'admin' && d.is_doctor ? '(Admin + Doctor)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Department
                  </label>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 capitalize truncate">
                      {bookForm.department || 'Fertility / IVF'}
                    </span>
                    <span className="text-[10px] text-emerald-700 bg-emerald-100/70 px-1.5 py-0.5 rounded font-bold">
                      Auto
                    </span>
                  </div>
                </div>
              </div>

              {/* Conflict notice if doctor has nearby booking */}
              {conflictingDoctorAppointments.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 text-[11px] text-amber-900 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                  <span>Notice: Dr. has {conflictingDoctorAppointments.length} appointment(s) near this time.</span>
                </div>
              )}

              {/* 3. Date & Time + Quick Slots */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Date & Time <span className="text-red-500">*</span>
                  </label>
                  {slotTimeDisplay && (
                    <span className="text-[10px] font-semibold text-slate-500">
                      Slot: {slotTimeDisplay}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="datetime-local"
                    min={getNowDateTimeLocal()}
                    value={bookForm.scheduled_at}
                    onChange={(e) => setBookForm({ ...bookForm, scheduled_at: e.target.value })}
                    required
                    className="vmd-input text-xs py-2 font-medium flex-1"
                  />
                  {/* Quick Slots */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {patientMode === 'registered' && (
                      <button
                        type="button"
                        onClick={() => {
                          setBookForm((prev) => ({
                            ...prev,
                            scheduled_at: getNowDateTimeLocal(),
                            status: 'waiting',
                          }));
                        }}
                        className="text-[10px] font-bold px-2 py-1.5 rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors"
                        title="Direct check-in into Waiting Queue"
                      >
                        ⚡ Now (Walk-In)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setMinutes(d.getMinutes() + 30 - d.getTimezoneOffset());
                        setBookForm((prev) => ({ ...prev, scheduled_at: d.toISOString().slice(0, 16) }));
                      }}
                      className="text-[10px] font-bold px-2 py-1.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                    >
                      +30m
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 1);
                        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
                        setBookForm((prev) => ({ ...prev, scheduled_at: `${d.toISOString().split('T')[0]}T10:00` }));
                      }}
                      className="text-[10px] font-bold px-2 py-1.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                    >
                      Tomorrow 10 AM
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. Visit Type / Procedure */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Procedure / Visit Type <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {normalizedVisitTypes.slice(0, 6).map((vt) => {
                    const isSelected =
                      bookForm.visit_type === vt.id || bookForm.visit_type === vt.record_type;
                    return (
                      <button
                        key={vt.id || vt.record_type}
                        type="button"
                        onClick={() => {
                          const targetFee = vt.defaultFee ?? 500;
                          setBookForm((prev) => ({
                            ...prev,
                            visit_type: vt.id,
                            notes: prev.notes || vt.defaultNotes || '',
                            consultation_fee: targetFee,
                          }));
                        }}
                        className={`p-2 rounded-lg text-left border transition-all text-xs flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? 'border-primary bg-primary/10 text-primary font-bold ring-1 ring-primary/40'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{vt.label}</span>
                        <div className="flex items-center gap-1.5 flex-shrink-0 ml-1">
                          {vt.defaultFee !== undefined && (
                            <span className="text-[10px] font-bold text-emerald-600">₹{vt.defaultFee}</span>
                          )}
                          <span className="text-[10px] text-slate-400 font-normal">{vt.duration}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 1-line prep guidance tip */}
                {currentVisitType && currentVisitType.prepTip && (
                  <p className="text-[11px] text-slate-600 bg-amber-50/60 px-2.5 py-1.5 rounded-lg border border-amber-200/80 flex items-center gap-1.5 animate-in fade-in">
                    <span>💡</span>
                    <span>
                      <strong className="text-slate-800">Prep tip:</strong> {currentVisitType.prepTip}
                    </span>
                  </p>
                )}
              </div>

              {/* Consultation Fee & Upfront Billing */}
              {patientMode === 'registered' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                    <span>Consultation Fee (₹)</span>
                    <span className="text-[10px] text-slate-400 font-normal">Standard tariff</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs text-slate-400 font-bold">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={bookForm.consultation_fee ?? 0}
                      onChange={(e) => {
                        setBookForm({
                          ...bookForm,
                          consultation_fee: Number(e.target.value),
                        });
                      }}
                      placeholder="0"
                      className="vmd-input text-xs py-2 pl-7 font-bold text-slate-800"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tariff recorded for this appointment. Payments, discounts, and settlements are managed via Unified Billing.
                  </p>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-[11px] text-slate-600">
                  <strong className="text-slate-800">Billing deferred:</strong> Registration &amp; consultation fee will be billed when the patient arrives physically.
                </div>
              )}

              {/* 5. Clinical Notes & SMS toggle */}
              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notes / Reason
                  </label>
                  <input
                    type="text"
                    value={bookForm.notes}
                    onChange={(e) => setBookForm({ ...bookForm, notes: e.target.value })}
                    placeholder="e.g. Day 8 TVS Scan, semen collection, review..."
                    className="vmd-input text-xs py-2"
                  />
                </div>

                {/* Compact SMS Dispatcher Checkbox */}
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={notifyPatientSms}
                    onChange={(e) => setNotifyPatientSms(e.target.checked)}
                    className="rounded text-primary focus:ring-primary w-3.5 h-3.5"
                  />
                  <span>Send appointment & preparation SMS reminder to patient</span>
                </label>
              </div>

              {/* Modal Actions */}
              <div className="flex gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={isBooking}
                  className="flex-1 py-2.5 bg-primary hover:bg-[rgb(var(--clr-primary)/0.9)] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  {isBooking ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Scheduling...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirm & Schedule</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setPatientSearchFocus(false);
                  }}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
  );
}
