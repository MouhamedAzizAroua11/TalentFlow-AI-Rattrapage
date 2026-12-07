import React, { useState, useEffect } from 'react';
import api from '../api/client';
import Modal from '../components/Modal';
import {
  Sparkles,
  Briefcase,
  Plus,
  Minus,
  RefreshCw,
  Save,
  Trash2,
  ListChecks,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Layers,
  Target,
  ClipboardList,
  ChevronRight,
} from 'lucide-react';

const ALL_CATEGORIES = ['Technical', 'Behavioral', 'Situational', 'HR'];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard', 'Mixed'];

const categoryStyles = {
  Technical: 'bg-brand-50 text-brand-700 border-brand-200',
  Behavioral: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Situational: 'bg-amber-50 text-amber-700 border-amber-200',
  HR: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const difficultyStyles = {
  Easy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Hard: 'bg-rose-50 text-rose-700 border-rose-200',
};

const InterviewAssistant = () => {
  // Generation configuration
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [numQuestions, setNumQuestions] = useState(6);
  const [categories, setCategories] = useState(ALL_CATEGORIES);
  const [difficulty, setDifficulty] = useState('Mixed');
  const [experienceLevel, setExperienceLevel] = useState('');

  // Generation result (non persisted)
  const [generated, setGenerated] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);

  // Saved sessions
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busyQuestionId, setBusyQuestionId] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  const flash = (msg) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(''), 3000);
  };

  const fetchJobs = async () => {
    try {
      const response = await api.get('/jobs?limit=100');
      setJobs(response.data.data || []);
    } catch (err) {
      console.error('Failed to load jobs:', err);
    }
  };

  const fetchSessions = async () => {
    try {
      const response = await api.get('/ai/interview-assistant/sessions');
      setSessions(response.data.data || []);
    } catch (err) {
      console.error('Failed to load sessions:', err);
    }
  };

  useEffect(() => {
    fetchJobs();
    fetchSessions();
  }, []);

  const toggleCategory = (cat) => {
    setCategories((prev) => {
      if (prev.includes(cat)) {
        const next = prev.filter((c) => c !== cat);
        return next.length === 0 ? prev : next; // keep at least one
      }
      return [...prev, cat];
    });
  };

  const handleGenerate = async () => {
    if (!selectedJobId) {
      setError({ message: 'Please select a job offer before generating questions.' });
      return;
    }
    setGenerating(true);
    setError(null);
    setGenerated(null);
    setActiveSession(null);
    try {
      const response = await api.post('/ai/interview-assistant/generate', {
        jobId: selectedJobId,
        numQuestions,
        categories,
        difficulty,
        experienceLevel: experienceLevel || undefined,
      });
      setGenerated(response.data);
    } catch (err) {
      setError(err);
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSession = async () => {
    if (!generated) return;
    setSaving(true);
    setError(null);
    try {
      const response = await api.post('/ai/interview-assistant/sessions', {
        jobId: generated.job.id,
        title: `Interview - ${generated.job.title}`,
        questions: generated.data.questions,
      });
      flash('Interview session saved successfully.');
      setActiveSession(response.data.data);
      setGenerated(null);
      fetchSessions();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSession = async (id) => {
    setError(null);
    setGenerated(null);
    try {
      const response = await api.get(`/ai/interview-assistant/sessions/${id}`);
      setActiveSession(response.data.data);
    } catch (err) {
      setError(err);
    }
  };

  const handleDeleteSession = async (id) => {
    if (!window.confirm('Delete this saved interview session and all its questions?')) return;
    try {
      await api.delete(`/ai/interview-assistant/sessions/${id}`);
      if (activeSession?.id === id) setActiveSession(null);
      flash('Interview session deleted.');
      fetchSessions();
    } catch (err) {
      setError(err);
    }
  };

  const reloadActiveSession = async () => {
    if (!activeSession) return;
    const response = await api.get(`/ai/interview-assistant/sessions/${activeSession.id}`);
    setActiveSession(response.data.data);
  };

  const handleAddMoreQuestions = async () => {
    if (!activeSession) return;
    setBusyQuestionId('__add__');
    setError(null);
    try {
      await api.post(`/ai/interview-assistant/sessions/${activeSession.id}/questions`, {
        numQuestions: 4,
      });
      await reloadActiveSession();
      flash('Additional questions generated.');
    } catch (err) {
      setError(err);
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleRegenerateQuestion = async (questionId) => {
    if (!activeSession) return;
    setBusyQuestionId(questionId);
    setError(null);
    try {
      await api.post(
        `/ai/interview-assistant/sessions/${activeSession.id}/questions/${questionId}/regenerate`
      );
      await reloadActiveSession();
      flash('Question regenerated.');
    } catch (err) {
      setError(err);
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleDeleteQuestion = async (questionId) => {
    if (!activeSession) return;
    if (!window.confirm('Delete this question from the session?')) return;
    setBusyQuestionId(questionId);
    setError(null);
    try {
      await api.delete(
        `/ai/interview-assistant/sessions/${activeSession.id}/questions/${questionId}`
      );
      await reloadActiveSession();
      flash('Question deleted.');
    } catch (err) {
      setError(err);
    } finally {
      setBusyQuestionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Layers className="h-6 w-6 text-brand-600" />
          AI Interview Assistant
        </h1>
        <p className="text-sm text-slate-500">
          Generate structured interview questions per job offer, save sessions and refine them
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
        {/* Configuration panel */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Target className="h-4 w-4 text-brand-600" />
              Generation Settings
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Job Offer *
                </label>
                <select
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-brand-500 focus:bg-white"
                >
                  <option value="">Select a job offer...</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} ({job.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Number of Questions: <span className="text-brand-600">{numQuestions}</span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(parseInt(e.target.value, 10))}
                  className="w-full accent-brand-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  Categories
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        categories.includes(cat)
                          ? categoryStyles[cat]
                          : 'bg-slate-50 text-slate-400 border-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-xs text-slate-800 outline-none focus:border-brand-500 focus:bg-white"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Experience Level (optional)
                </label>
                <input
                  type="text"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  placeholder="e.g. Senior, 5+ years"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs text-slate-900 outline-none focus:border-brand-500"
                />
              </div>

              <button
                onClick={handleGenerate}
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-brand-500/25 hover:from-brand-700 hover:to-indigo-700 disabled:opacity-50 transition"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{generating ? 'Generating...' : 'Generate Questions'}</span>
              </button>
            </div>
          </div>

          {/* Saved sessions */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
              <ClipboardList className="h-4 w-4 text-brand-600" />
              Saved Sessions
            </h2>

            {sessions.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No saved sessions yet.</p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs transition ${
                      activeSession?.id === s.id
                        ? 'border-brand-300 bg-brand-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <button
                      onClick={() => handleOpenSession(s.id)}
                      className="flex-1 text-left"
                    >
                      <span className="block font-semibold text-slate-800 truncate">{s.title}</span>
                      <span className="text-[10px] text-slate-400">
                        {s.jobTitle} · {s._count?.questions ?? 0} questions
                      </span>
                    </button>
                    <div className="flex items-center gap-1">
                      <ChevronRight className="h-4 w-4 text-slate-300" />
                      <button
                        onClick={() => handleDeleteSession(s.id)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
                        title="Delete session"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Results panel */}
        <div className="lg:col-span-2 space-y-6">
          {generating && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white py-20 text-center shadow-sm">
              <Loader2 className="h-10 w-10 animate-spin text-brand-600" />
              <h4 className="mt-4 text-sm font-bold text-slate-800">Generating interview questions...</h4>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Querying Claude AI with versioned prompt templates and strict Zod validation (Rule R2).
              </p>
            </div>
          )}

          {/* Freshly generated (not persisted) */}
          {generated && !generating && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-indigo-50/50 p-5">
                <div className="flex items-center gap-3">
                  <Briefcase className="h-5 w-5 text-brand-600" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{generated.job.title}</h3>
                    <p className="text-xs text-slate-500">
                      {generated.data.questions.length} questions · prompt v{generated.promptVersion}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleSaveSession}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-brand-500/25 hover:bg-brand-700 disabled:opacity-50 transition"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>Save Session</span>
                </button>
              </div>

              <QuestionList
                questions={generated.data.questions}
                busyQuestionId={busyQuestionId}
              />
            </div>
          )}

          {/* Active saved session */}
          {activeSession && !generating && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <ClipboardList className="h-5 w-5 text-brand-600" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{activeSession.title}</h3>
                    <p className="text-xs text-slate-500">
                      {activeSession.jobTitle} · {activeSession.questions.length} questions
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleAddMoreQuestions}
                  disabled={busyQuestionId === '__add__'}
                  className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-50 transition"
                >
                  {busyQuestionId === '__add__' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  <span>Add 4 Questions</span>
                </button>
              </div>

              <QuestionList
                questions={activeSession.questions}
                busyQuestionId={busyQuestionId}
                onRegenerate={handleRegenerateQuestion}
                onDelete={handleDeleteQuestion}
              />
            </div>
          )}

          {!generated && !activeSession && !generating && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <Sparkles className="mx-auto h-12 w-12 text-slate-300 mb-3" />
              <h3 className="text-base font-semibold text-slate-800">No questions yet</h3>
              <p className="mt-1 text-xs text-slate-500">
                Select a job offer and generate a tailored interview question set.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const QuestionList = ({ questions, busyQuestionId, onRegenerate, onDelete }) => {
  if (!questions || questions.length === 0) {
    return <p className="text-xs text-slate-400 italic">This session has no questions.</p>;
  }

  return (
    <div className="space-y-4">
      {questions.map((q, index) => (
        <div
          key={q.id || index}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700 border border-brand-200">
                {index + 1}
              </span>
              <p className="text-sm font-semibold text-slate-900 leading-relaxed">{q.question}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onRegenerate && (
                <button
                  onClick={() => onRegenerate(q.id)}
                  disabled={busyQuestionId === q.id}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-brand-600 transition disabled:opacity-50"
                  title="Regenerate this question"
                >
                  {busyQuestionId === q.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              {onDelete && (
                <button
                  onClick={() => onDelete(q.id)}
                  disabled={busyQuestionId === q.id}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition disabled:opacity-50"
                  title="Delete this question"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                categoryStyles[q.category] || 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {q.category}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                difficultyStyles[q.difficulty] || 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {q.difficulty}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
              {q.relatedSkill}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Suggested Answer
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">{q.suggestedAnswer}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Evaluation Criteria
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">{q.evaluationCriteria}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default InterviewAssistant;
