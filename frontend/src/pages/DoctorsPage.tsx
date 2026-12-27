import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Calendar,
  Clock,
  GraduationCap,
  MessageSquareHeart,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  api,
  type ApiDepartment,
  type ApiDoctor,
  type DoctorQueryParams,
} from '../services/api';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema, buildWebPageSchema } from '../utils/seoSchemas';
import { buildResponsiveUnsplash } from '../utils/imageOptimize';

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&fm=webp&w=800&q=75';

const PAGE_SIZE = 6;
const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type SortOption =
  | 'name_asc'
  | 'experience_asc'
  | 'experience_desc'
  | 'fee_asc'
  | 'fee_desc';

interface DoctorsPageProps {
  onOpenChat?: () => void;
}

// Public Doctor Directory page (/doctors) supporting URL-synced department/search filters,
// experience/fee/day filters, sorting, and incremental pagination ("Load More").
export default function DoctorsPage({ onOpenChat }: DoctorsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const resultsRef = useRef<HTMLElement>(null);

  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [allDoctors, setAllDoctors] = useState<ApiDoctor[]>([]);
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters (initialized from URL query params for deep linking)
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [selectedDept, setSelectedDept] = useState(searchParams.get('department') || 'all');
  const [selectedSpecialty, setSelectedSpecialty] = useState(
    searchParams.get('specialty') || 'all'
  );
  const [minExperience, setMinExperience] = useState<number>(
    Number(searchParams.get('min_exp') || 0)
  );
  const [maxFee, setMaxFee] = useState<number>(Number(searchParams.get('max_fee') || 0));
  const [availableOnly, setAvailableOnly] = useState<boolean>(
    searchParams.get('available') === 'true'
  );
  const [selectedDay, setSelectedDay] = useState<string>(searchParams.get('day') || 'all');
  const [sortBy, setSortBy] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'name_asc'
  );
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // SEO metadata
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Find a Doctor | CityCare Hospital';
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        'Search and book appointments with CityCare Hospital specialists across Cardiology, Neurology, Orthopaedics, Dermatology, Paediatrics, General Medicine, Gynaecology, and Dentistry.'
      );
    }
    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) metaDesc.setAttribute('content', prevDesc);
    };
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Sync URL query params when department changes externally
  useEffect(() => {
    const urlDept = searchParams.get('department') || 'all';
    if (urlDept !== selectedDept) {
      setSelectedDept(urlDept);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.get('department')]);

  // Load departments and full doctor list metadata once
  useEffect(() => {
    Promise.all([api.getDepartments(), api.getDoctors()])
      .then(([depts, docs]) => {
        setDepartments(depts);
        setAllDoctors(docs);
      })
      .catch(() => {
        // Error surfaced by main doctor query below
      });
  }, []);

  const allDoctorsCount = allDoctors.length;
  const specialtyOptions = useMemo(() => {
    const source =
      selectedDept === 'all'
        ? allDoctors
        : allDoctors.filter((d) => d.department_id === selectedDept);
    return Array.from(new Set(source.map((d) => d.specialty))).sort();
  }, [allDoctors, selectedDept]);

  // Fetch filtered doctors from backend whenever filters change
  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const params: DoctorQueryParams = {
      department_id: selectedDept !== 'all' ? selectedDept : undefined,
      specialty: selectedSpecialty !== 'all' ? selectedSpecialty : undefined,
      search: debouncedSearch.trim() || undefined,
      min_experience: minExperience > 0 ? minExperience : undefined,
      max_fee: maxFee > 0 ? maxFee : undefined,
      available_only: availableOnly || undefined,
      day: selectedDay !== 'all' ? selectedDay : undefined,
      sort_by: sortBy,
    };

    api
      .getDoctors(params)
      .then((docs) => {
        if (!active) return;
        setDoctors(docs);
        setVisibleCount(PAGE_SIZE);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load doctors right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedDept,
    selectedSpecialty,
    debouncedSearch,
    minExperience,
    maxFee,
    availableOnly,
    selectedDay,
    sortBy,
  ]);

  const activeDepartment = useMemo(
    () => departments.find((d) => d.id === selectedDept) || null,
    [departments, selectedDept]
  );

  const hasActiveFilters =
    selectedDept !== 'all' ||
    selectedSpecialty !== 'all' ||
    search.trim() !== '' ||
    minExperience > 0 ||
    maxFee > 0 ||
    availableOnly ||
    selectedDay !== 'all' ||
    sortBy !== 'name_asc';

  const activeFilterCount = [
    selectedSpecialty !== 'all',
    minExperience > 0,
    maxFee > 0,
    availableOnly,
    selectedDay !== 'all',
    sortBy !== 'name_asc',
  ].filter(Boolean).length;

  const handleSelectDepartment = (deptId: string) => {
    setSelectedDept(deptId);
    setSelectedSpecialty('all');
    const next = new URLSearchParams(searchParams);
    if (deptId === 'all') {
      next.delete('department');
    } else {
      next.set('department', deptId);
    }
    setSearchParams(next, { replace: true });
  };

  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedDept('all');
    setSelectedSpecialty('all');
    setMinExperience(0);
    setMaxFee(0);
    setAvailableOnly(false);
    setSelectedDay('all');
    setSortBy('name_asc');
    setSearchParams({}, { replace: true });
  };

  const scrollToResults = () => {
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const displayedDoctors = doctors.slice(0, visibleCount);
  const remainingCount = Math.max(0, doctors.length - displayedDoctors.length);

  return (
    <div className="bg-white min-h-screen text-[#172B3A]">
      <SEOHead
        title="Find a Doctor | 40 Specialists Across 8 Departments | CityCare Hospital"
        description="Search and filter CityCare Hospital specialists by department, specialization, experience, consultation fee, and available days. Book outpatient appointments online."
        canonicalPath="/doctors"
        ogImage={HERO_IMAGE}
        schemas={[
          buildWebPageSchema({
            title: 'Find a Doctor | CityCare Hospital',
            description:
              'Search experienced doctors across Cardiology, Neurology, Orthopaedics, Dermatology, Paediatrics, General Medicine, Gynaecology, and Dentistry.',
            path: '/doctors',
          }),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Doctors', path: '/doctors' },
          ]),
        ]}
      />
      {/* Hero Section */}
      <section className="relative bg-white border-b border-slate-200/80 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 space-y-6"
            >
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#1769AA]">
                <span className="w-8 h-[1.5px] bg-[#1769AA]" />
                CityCare Medical Directory
              </div>

              <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[54px] font-semibold leading-[1.1] tracking-tight text-[#102D46]">
                Find the Right Doctor for Your Health.
              </h1>

              <p className="text-base sm:text-lg text-[#172B3A]/75 max-w-xl leading-relaxed">
                Meet our experienced medical professionals dedicated to providing personalized,
                compassionate and advanced healthcare.
              </p>

              {/* Hero Search Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setDebouncedSearch(search);
                  scrollToResults();
                }}
                className="pt-2 max-w-xl"
              >
                <div className="flex flex-col sm:flex-row gap-2.5 p-2 rounded-xl bg-white border border-slate-200 shadow-[0_12px_36px_rgba(16,45,70,0.08)]">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#1769AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search doctors by name or specialization..."
                      aria-label="Search doctors by name or specialization"
                      className="w-full pl-10 pr-3 py-3 rounded-lg text-sm text-[#102D46] placeholder:text-slate-400 bg-transparent focus:outline-none focus:bg-[#F7FAFC]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold whitespace-nowrap transition-colors"
                  >
                    Explore Doctors
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#172B3A]/65">
                <span>
                  <strong className="text-[#102D46] font-semibold">
                    {departments.length || 8}
                  </strong>{' '}
                  Medical Departments
                </span>
                <span className="hidden sm:inline text-slate-300">|</span>
                <span>
                  <strong className="text-[#102D46] font-semibold">
                    {allDoctorsCount || 8}
                  </strong>{' '}
                  Board-Certified Specialists (Demo)
                </span>
                <span className="hidden sm:inline text-slate-300">|</span>
                <button
                  type="button"
                  onClick={onOpenChat}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#1769AA] hover:text-[#102D46] transition-colors"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5" />
                  Ask Maya AI Receptionist
                </button>
              </div>
            </motion.div>

            <div className="lg:col-span-5">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 shadow-[0_20px_50px_rgba(16,45,70,0.12)] aspect-[4/3] lg:aspect-[5/6]">
                <img
                  {...buildResponsiveUnsplash(HERO_IMAGE, 640)}
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  alt="Senior physician at CityCare Hospital reviewing patient care"
                  className="w-full h-full object-cover object-top"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#102D46]/85 via-[#102D46]/35 to-transparent p-6 text-white">
                  <p className="font-editorial text-xl font-medium leading-snug">
                    Trusted clinical expertise across every stage of life.
                  </p>
                  <p className="text-xs text-white/80 mt-1">
                    Real-time outpatient schedules • Asia/Kolkata (IST)
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Directory & Filtering Section */}
      <section
        id="doctor-results"
        ref={resultsRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 scroll-mt-20"
      >
        {/* Department Filter Pills */}
        <div className="mb-8">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#172B3A]/80">
              Filter by Department
            </h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA] hover:text-[#102D46] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear Filters
              </button>
            )}
          </div>
          <div
            role="tablist"
            aria-label="Filter doctors by department"
            className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedDept === 'all'}
              onClick={() => handleSelectDepartment('all')}
              className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                selectedDept === 'all'
                  ? 'bg-[#102D46] text-white border-[#102D46]'
                  : 'bg-white text-[#172B3A] border-slate-200 hover:border-[#1769AA] hover:text-[#1769AA]'
              }`}
            >
              All Departments
            </button>
            {departments.map((dept) => (
              <button
                key={dept.id}
                type="button"
                role="tab"
                aria-selected={selectedDept === dept.id}
                onClick={() => handleSelectDepartment(dept.id)}
                className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                  selectedDept === dept.id
                    ? 'bg-[#1769AA] text-white border-[#1769AA]'
                    : 'bg-white text-[#172B3A] border-slate-200 hover:border-[#1769AA] hover:text-[#1769AA]'
                }`}
              >
                {dept.name}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Department Info Banner */}
        <AnimatePresence mode="wait">
          {activeDepartment && (
            <motion.div
              key={activeDepartment.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="mb-8 p-6 rounded-xl bg-[#EAF4FA]/70 border border-[#1769AA]/15 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 max-w-3xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1769AA]">
                  {activeDepartment.tagline}
                </p>
                <h2 className="font-editorial text-2xl font-semibold text-[#102D46]">
                  Department of {activeDepartment.name}
                </h2>
                <p className="text-sm text-[#172B3A]/80 leading-relaxed">
                  {activeDepartment.description}
                </p>
                <p className="text-xs text-[#172B3A]/75 pt-1">
                  Head of Department:{' '}
                  <strong className="text-[#102D46]">{activeDepartment.head_doctor}</strong>
                </p>
              </div>
              <Link
                to={`/appointments?department=${activeDepartment.id}`}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold min-h-[40px] transition-colors"
              >
                Book in {activeDepartment.name}
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Controls Bar: Count + Mobile Filter Toggle + Desktop Secondary Filters */}
        <div className="mb-8 pb-5 border-b border-slate-200 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#172B3A]/85" aria-live="polite">
              {loading ? (
                'Updating directory...'
              ) : (
                <>
                  Showing{' '}
                  <strong className="text-[#102D46] font-semibold">{doctors.length}</strong>{' '}
                  {doctors.length === 1 ? 'doctor' : 'doctors'}
                  {allDoctorsCount > 0 && doctors.length !== allDoctorsCount
                    ? ` of ${allDoctorsCount}`
                    : ''}
                  {activeDepartment ? ` in ${activeDepartment.name}` : ''}
                </>
              )}
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                aria-controls="doctors-secondary-filters"
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#102D46] bg-white hover:bg-[#F7FAFC] min-h-[40px]"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#1769AA] text-white text-[10px]">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <label htmlFor="doc-sort-desktop" className="hidden sm:inline-flex items-center gap-2 text-xs text-[#172B3A]/85">
                <span className="font-medium">Sort by:</span>
                <select
                  id="doc-sort-desktop"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#102D46] focus:border-[#1769AA] min-h-[40px]"
                >
                  <option value="name_asc">Name: A to Z</option>
                  <option value="experience_desc">Experience: High to Low</option>
                  <option value="experience_asc">Experience: Low to High</option>
                  <option value="fee_asc">Consultation Fee: Low to High</option>
                  <option value="fee_desc">Consultation Fee: High to Low</option>
                </select>
              </label>
            </div>
          </div>

          {/* Secondary Filter Controls (Always visible on desktop, collapsible on mobile) */}
          <div
            id="doctors-secondary-filters"
            className={`${
              mobileFiltersOpen ? 'grid' : 'hidden'
            } lg:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1`}
          >
            <div>
              <label htmlFor="doc-filter-specialty" className="block text-[11px] font-semibold text-[#172B3A]/85 mb-1">
                Specialization
              </label>
              <select
                id="doc-filter-specialty"
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-[#F7FAFC] text-xs font-medium text-[#102D46] focus:border-[#1769AA] focus:bg-white min-h-[40px]"
              >
                <option value="all">All Specializations</option>
                {specialtyOptions.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="doc-filter-exp" className="block text-[11px] font-semibold text-[#172B3A]/85 mb-1">
                Experience
              </label>
              <select
                id="doc-filter-exp"
                value={minExperience}
                onChange={(e) => setMinExperience(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-[#F7FAFC] text-xs font-medium text-[#102D46] focus:border-[#1769AA] focus:bg-white min-h-[40px]"
              >
                <option value={0}>Any Experience</option>
                <option value={5}>5+ Years</option>
                <option value={10}>10+ Years</option>
                <option value={13}>13+ Years</option>
                <option value={15}>15+ Years</option>
              </select>
            </div>

            <div>
              <label htmlFor="doc-filter-fee" className="block text-[11px] font-semibold text-[#172B3A]/85 mb-1">
                Consultation Fee
              </label>
              <select
                id="doc-filter-fee"
                value={maxFee}
                onChange={(e) => setMaxFee(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-[#F7FAFC] text-xs font-medium text-[#102D46] focus:border-[#1769AA] focus:bg-white min-h-[40px]"
              >
                <option value={0}>Any Fee</option>
                <option value={600}>Up to ₹600</option>
                <option value={750}>Up to ₹750</option>
                <option value={850}>Up to ₹850</option>
                <option value={1000}>Up to ₹1,000</option>
              </select>
            </div>

            <div>
              <label htmlFor="doc-filter-day" className="block text-[11px] font-semibold text-[#172B3A]/85 mb-1">
                Preferred Day
              </label>
              <select
                id="doc-filter-day"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-[#F7FAFC] text-xs font-medium text-[#102D46] focus:border-[#1769AA] focus:bg-white min-h-[40px]"
              >
                <option value="all">Any Day</option>
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end gap-2">
              <label className="sm:hidden block text-[11px] font-semibold text-[#172B3A]/65">
                Sort by
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="mt-1 w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-[#F7FAFC] text-xs font-medium text-[#102D46]"
                >
                  <option value="name_asc">Name: A to Z</option>
                  <option value="experience_desc">Experience: High to Low</option>
                  <option value="experience_asc">Experience: Low to High</option>
                  <option value="fee_asc">Consultation Fee: Low to High</option>
                  <option value="fee_desc">Consultation Fee: High to Low</option>
                </select>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-[#F7FAFC] text-xs font-medium text-[#102D46] cursor-pointer hover:border-[#1769AA]/50 transition-colors">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="rounded border-slate-300 text-[#1769AA] focus:ring-[#1769AA]"
                />
                <span>Available doctors only</span>
              </label>
            </div>
          </div>

          {/* Inline quick search clear chip when search is active */}
          {search.trim() && (
            <div className="flex items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF4FA] text-[#102D46] text-xs font-medium">
                Search: “{search.trim()}”
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDebouncedSearch('');
                  }}
                  aria-label="Clear search query"
                  className="hover:text-[#1769AA]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
          )}
        </div>

        {/* Error State */}
        {errorMsg && (
          <div className="mb-8 p-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p>{errorMsg}</p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800"
            >
              Reset &amp; Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-white animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-6 space-y-3">
                  <div className="h-5 w-2/3 bg-slate-100 rounded" />
                  <div className="h-4 w-1/2 bg-slate-100 rounded" />
                  <div className="h-3 w-full bg-slate-100 rounded" />
                  <div className="h-10 w-full bg-slate-100 rounded-lg mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : doctors.length === 0 ? (
          /* Empty State */
          <div className="text-center py-20 px-6 rounded-2xl border border-dashed border-slate-300 bg-[#F7FAFC]">
            <Search className="w-10 h-10 text-[#1769AA]/60 mx-auto mb-4" />
            <h3 className="font-editorial text-2xl font-semibold text-[#102D46] mb-2">
              No matching doctors found
            </h3>
            <p className="text-sm text-[#172B3A]/70 max-w-md mx-auto mb-6">
              We could not find any specialists matching your current filters. Try clearing some
              filters or searching by another department or specialty.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear All Filters
              </button>
              {onOpenChat && (
                <button
                  type="button"
                  onClick={onOpenChat}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:border-[#1769AA] text-[#102D46] text-xs font-semibold transition-colors"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5 text-[#1769AA]" />
                  Ask AI Receptionist
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Doctor Cards Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {displayedDoctors.map((doc, idx) => (
                <motion.article
                  key={doc.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.2) }}
                  className="group bg-white rounded-2xl overflow-hidden border border-slate-200/90 hover:border-[#1769AA]/40 hover:shadow-[0_18px_42px_rgba(16,45,70,0.08)] transition-all duration-300 flex flex-col"
                >
                  {/* Doctor Image */}
                  <Link
                    to={`/doctors/${doc.id}`}
                    className="relative block aspect-[4/3] bg-[#EAF4FA] overflow-hidden"
                  >
                    <img
                      src={doc.profile_image}
                      alt={`${doc.name}, ${doc.specialty} at CityCare Hospital`}
                      loading="lazy"
                      className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <span
                      className={`absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/95 shadow-xs ${
                        doc.is_available ? 'text-emerald-700' : 'text-slate-600'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          doc.is_available ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {doc.is_available ? 'Available' : 'Unavailable'}
                    </span>
                  </Link>

                  {/* Card Body */}
                  <div className="p-6 flex-1 flex flex-col">
                    <button
                      type="button"
                      onClick={() => handleSelectDepartment(doc.department_id)}
                      className="self-start text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1769AA] hover:text-[#102D46] transition-colors mb-1.5"
                    >
                      {doc.department_name}
                    </button>

                    <Link to={`/doctors/${doc.id}`}>
                      <h3 className="font-editorial text-[22px] font-semibold text-[#102D46] group-hover:text-[#1769AA] transition-colors leading-snug">
                        {doc.name}
                      </h3>
                    </Link>

                    <p className="text-sm font-medium text-[#172B3A]/85 mt-0.5 mb-4">
                      {doc.specialty}
                    </p>

                    <div className="space-y-2 text-xs text-[#172B3A]/75 mb-5">
                      <div className="flex items-start gap-2">
                        <GraduationCap className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" />
                        <span>{doc.qualification}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-[#1769AA] shrink-0" />
                        <span>{doc.experience_years} years of experience</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#1769AA] shrink-0" />
                        <span>{doc.available_days.join(', ')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#1769AA] shrink-0" />
                        <span>
                          {doc.available_slots.length} daily{' '}
                          {doc.available_slots.length === 1 ? 'slot' : 'slots'} (IST)
                        </span>
                      </div>
                    </div>

                    {/* Fee & Actions */}
                    <div className="mt-auto pt-4 border-t border-slate-100 space-y-4">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-[#172B3A]/60">Consultation Fee</span>
                        <span className="text-lg font-bold text-[#102D46]">
                          ₹{doc.consultation_fee}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <Link
                          to={`/doctors/${doc.id}`}
                          className="inline-flex items-center justify-center px-3 py-2.5 rounded-lg border border-slate-200 hover:border-[#102D46] text-[#102D46] text-xs font-semibold transition-colors"
                        >
                          View Profile
                        </Link>
                        <Link
                          to={`/appointments?doctor=${doc.id}`}
                          className="inline-flex items-center justify-center px-3 py-2.5 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold transition-colors"
                        >
                          Book Appointment
                        </Link>
                      </div>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>

            {/* Load More Pagination */}
            {remainingCount > 0 && (
              <div className="mt-12 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-lg border border-[#102D46] text-[#102D46] hover:bg-[#102D46] hover:text-white text-sm font-semibold transition-colors"
                >
                  Load More Doctors ({remainingCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* AI Receptionist Assistance Strip */}
      <section className="bg-[#F7FAFC] border-t border-slate-200/80 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#1769AA] mb-2">
              Need Help Choosing?
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46] mb-2">
              Not sure which specialist to consult?
            </h2>
            <p className="text-sm text-[#172B3A]/75 leading-relaxed">
              Speak with Maya, our AI Receptionist, to explore departments, compare consultation
              fees, check real-time doctor availability, or schedule an appointment right away.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#1769AA] hover:bg-[#102D46] text-white text-sm font-semibold transition-colors"
              >
                <MessageSquareHeart className="w-4 h-4" />
                Chat with Maya
              </button>
            )}
            <Link
              to="/departments"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 bg-white hover:border-[#102D46] text-[#102D46] text-sm font-semibold transition-colors"
            >
              Explore Departments
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
