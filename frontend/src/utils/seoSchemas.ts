import { HOSPITAL_INFO } from '../data/mockData';
import type { ApiDepartment, ApiDoctor } from '../services/api';

const DEFAULT_SITE_URL = 'https://citycare-hospital-beta.vercel.app';

export function getSiteUrl(): string {
  const envUrl = import.meta.env.VITE_SITE_URL as string | undefined;
  if (envUrl && envUrl.trim()) {
    return envUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return DEFAULT_SITE_URL;
}

export function buildHospitalSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': ['Hospital', 'MedicalOrganization'],
    name: HOSPITAL_INFO.name,
    url: siteUrl,
    telephone: HOSPITAL_INFO.phone,
    email: HOSPITAL_INFO.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: '42 Healthcare Boulevard, Indiranagar',
      addressLocality: 'Bengaluru',
      addressRegion: 'Karnataka',
      postalCode: '560038',
      addressCountry: 'IN',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '08:00',
        closes: '20:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Sunday'],
        opens: '09:00',
        closes: '14:00',
      },
    ],
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: HOSPITAL_INFO.emergencyPhone,
        contactType: 'emergency',
        availableLanguage: ['English', 'Hindi'],
      },
      {
        '@type': 'ContactPoint',
        telephone: HOSPITAL_INFO.phone,
        contactType: 'customer service',
        availableLanguage: ['English', 'Hindi'],
      },
    ],
  };
}

export function buildWebSiteSchema() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: HOSPITAL_INFO.name,
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/doctors?search={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildWebPageSchema(params: {
  title: string;
  description: string;
  path: string;
}) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: params.title,
    description: params.description,
    url: `${siteUrl}${params.path}`,
    isPartOf: {
      '@type': 'WebSite',
      name: HOSPITAL_INFO.name,
      url: siteUrl,
    },
  };
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>
) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path}`,
    })),
  };
}

export function buildPhysicianSchema(doctor: ApiDoctor) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Physician',
    name: doctor.name,
    description: doctor.bio,
    image: doctor.profile_image,
    medicalSpecialty: doctor.department_name || doctor.specialty,
    url: `${siteUrl}/doctors/${doctor.id}`,
    worksFor: {
      '@type': 'Hospital',
      name: HOSPITAL_INFO.name,
      url: siteUrl,
    },
    availableService: {
      '@type': 'MedicalProcedure',
      name: `${doctor.specialty} Consultation`,
    },
  };
}

export function buildDepartmentsSchema(departments: ApiDepartment[]) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    name: `${HOSPITAL_INFO.name} — Medical Departments`,
    url: `${siteUrl}/departments`,
    medicalSpecialty: departments.map((dept) => ({
      '@type': 'MedicalSpecialty',
      name: dept.name,
      description: dept.description,
    })),
  };
}
