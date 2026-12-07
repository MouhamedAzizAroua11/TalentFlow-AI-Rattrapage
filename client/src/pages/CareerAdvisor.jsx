import React, { useState, useEffect } from 'react';
import api from '../api/client';
import {
  Sparkles,
  GraduationCap,
  Target,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Save,
  Trash2,
  TrendingUp,
  BookOpen,
  Award,
  Briefcase,
  MapPin,
  Compass,
  ShieldCheck,
  ClipboardList,
} from 'lucide-react';

const CareerAdvisor = () => {
  // Inputs
  const [candidates, setCandidates] = useState([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [targetRole, setTargetRole] = useState('');

  // Analysis result
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState(null);

  // Saved plans
  const [plans, setPlans] = useState([]);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const flash = (msg) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(''), 3000);
  };

  const fetchCandidates = async () => {
    try {
      const response = await api.get('/candidates?limit=100');
      setCandidates(response.data.data || []);
    } catch (err) {
      console.error('Failed to load candidates:', err);
    }
  };

  const fetchPlans = async () => {
    try {
      const response = await api.get('/ai/career-advisor/plans');
      setPlans(response.data.data || []);
    } catch (err) {
      console.error('Failed to load career plans:', err);
    }
  };

  useEffect(() => {
    fetchCandidates();
    fetchPlans();
  }, []);

  const handleAnalyze = async () => {
    if (!selectedCandidateId) {
      setError({ message: 'Please select a candidate before running the analysis.' });
      return;
    }
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    try {
      const response = await api.post('/ai/career-advisor/analyze', {
        candidateId: selectedCandidateId,
        targetRole: targetRole || undefined,
      });
      setAnalysis(response.data);
    } catch (err) {
      setError(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSavePlan = async () => {
    if (!analysis) return;
    setSaving(true);
    setError(null);
    try {
      await api.post('/ai/career-advisor/plans', {
        candidateId: analysis.candidate.id,
        targetRole: analysis.data.targetRole,
        summary: analysis.data.summary,
        strengths: analysis.data.strengths,
        missingSkills: analysis.data.missingSkills,
        recommendedPaths: analysis.data.recommendedPaths,
        learningPlan: analysis.data.learningPlan,
        certifications: analysis.data.certifications,
        matchingJobs: analysis.matchingJobs,
      });
      flash('Career plan saved successfully.');
      fetchPlans();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlan = async (id) => {
    if (!window.confirm('Delete this saved career plan?')) return;
    try {
      await api.delete(`/ai/career-advisor/plans/${id}`);
      flash('Career plan deleted.');
      fetchPlans();
    } catch (err) {
      setError(err);
    }
  };

  const data = analysis?.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Compass className="h-6 w-6 text-brand-600" />
          AI Career Advisor
        </h1>
        <p className="text-sm text-slate-500">
          Analyze an existing candidate profile, identify skill gaps and build an actionable career plan
        </p>
      </div>

      {successMessage && (
        <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 border border-emerald-200 shadow-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-4 text-xs text-rose-800 border border-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
          <span>{error.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Inputs */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Target className="h-4 w-4 text-brand-600" />
              Analysis Settings
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Candidate *
                </label>
                <select
                  value={selectedCandidateId}
                  onChange={(e) => setSelectedCandidateId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-brand-500 focus:bg-white"
                >
                  <option value="">Select a candidate...</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.experienceYears}y exp)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Target Role (optional)
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Senior Backend Engineer"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs text-slate-900 outline-none focus:border-brand-500"
                />
              </div>

              <button
                onClick={handleAnalyze}
                disabled={analyzing}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-brand-500/25 hover:from-brand-700 hover:to-indigo-700 disabled:opacity-50 transition"
              >
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{analyzing ? 'Analyzing...' : 'Analyze Career'}</span>
              </button>

              <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] text-emerald-700 border border-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Rule R1 PII anonymization enforced before AI calls.</span>
              </div>
            </div>
          </div>

          {/* Saved plans */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
              <ClipboardList className="h-4 w-4 text-brand-600" />
              Saved Career Plans
            </h2>

            {plans.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No saved career plans yet.</p>
            ) : (
              <div className="space-y-2">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs hover:bg-slate-50 transition"
                  >
                    <div className="flex-1">
                      <span className="block font-semibold text-slate-800 truncate">
                        {p.candidateName}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate">
                        {p.targetRole || 'Career plan'}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeletePlan(p.id)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
                      title="Delete plan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="lg:col-span-2 space-y-6">
          {analyzing && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white py-20 text-center shadow-sm">
              <Loader2 className="h-10 w-10 animate-spin text-brand-600" />
              <h4 className="mt-4 text-sm font-bold text-slate-800">Analyzing candidate career path...</h4>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Anonymizing PII and reviewing the open positions available in TalentFlow.
              </p>
            </div>
          )}

          {data && !analyzing && (
            <div className="space-y-6">
              {/* Header + save */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-indigo-50/50 p-5">
                <div className="flex items-center gap-3">
                  <GraduationCap className="h-5 w-5 text-brand-600" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{analysis.candidate.name}</h3>
                    <p className="text-xs text-slate-500">
                      Target role: <span className="font-semibold text-brand-700">{data.targetRole}</span>
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleSavePlan}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-brand-500/25 hover:bg-brand-700 disabled:opacity-50 transition"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Save Plan</span>
                </button>
              </div>

              {/* Summary */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Professional Assessment
                </h4>
                <p className="text-sm text-slate-800 leading-relaxed">{data.summary}</p>
              </div>

              {/* Strengths / gaps */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3 flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5" />
                    Strengths
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {data.strengths.map((s, i) => (
                      <span
                        key={i}
                        className="rounded-lg bg-white border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-100 bg-amber-50/40 p-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-3 flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5" />
                    Missing / To Develop
                  </h4>
                  {data.missingSkills.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No significant gaps identified.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {data.missingSkills.map((s, i) => (
                        <span
                          key={i}
                          className="rounded-lg bg-white border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-800"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Recommended paths */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5" />
                  Recommended Career Paths
                </h4>
                <div className="space-y-3">
                  {data.recommendedPaths.map((path, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <p className="text-xs font-bold text-slate-800">{path.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{path.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Learning plan */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" />
                  Learning Plan
                </h4>
                <div className="space-y-3">
                  {data.learningPlan.map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700 border border-brand-200">
                        {step.step}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{step.topic}</p>
                        <p className="text-xs text-slate-600">{step.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Certifications */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5" />
                  Recommended Certifications
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {data.certifications.map((c, i) => (
                    <span
                      key={i}
                      className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-800"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>

              {/* Matching real jobs */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5" />
                  Matching Open Positions ({analysis.matchingJobs.length})
                </h4>
                {analysis.matchingJobs.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    No open positions currently match this profile.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {analysis.matchingJobs.map((job) => (
                      <div
                        key={job.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-800">{job.title}</p>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {job.location}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{job.department}</p>
                        <p className="text-xs text-slate-600 mt-1">{job.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {!data && !analyzing && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <Compass className="mx-auto h-12 w-12 text-slate-300 mb-3" />
              <h3 className="text-base font-semibold text-slate-800">No analysis yet</h3>
              <p className="mt-1 text-xs text-slate-500">
                Select a candidate to generate a tailored career development plan.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CareerAdvisor;
