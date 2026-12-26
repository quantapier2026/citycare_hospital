export interface Department {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  iconName: string;
  image: string;
  treatments: string[];
  headDoctor: string;
}

export interface Doctor {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  specialty: string;
  qualifications: string;
  experienceYears: number;
  consultationFee: number;
  image: string;
  bio: string;
  languages: string[];
  availableDays: string[];
  availableSlots: string[];
}

export interface Testimonial {
  id: string;
  patientName: string;
  department: string;
  quote: string;
  rating: number;
}

export interface ServiceItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  availability: string;
  iconName: string;
  highlights: string[];
}
