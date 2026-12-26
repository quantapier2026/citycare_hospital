import json
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_password
from app.models.admin import AdminUser
from app.models.department import Department
from app.models.doctor import Doctor

DEPARTMENTS_SEED = [
    {
        "id": "dept-cardiology",
        "name": "Cardiology",
        "tagline": "Advanced Heart & Vascular Care",
        "description": "Comprehensive cardiac diagnostics, interventional cardiology, and preventive heart health programmes led by senior cardiologists.",
        "image": "https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Arjun Mehta",
        "treatments": ["Echocardiography & TMT", "Coronary Angiography", "Hypertension Clinic", "Arrhythmia Management"],
    },
    {
        "id": "dept-neurology",
        "name": "Neurology",
        "tagline": "Precision Brain & Spine Care",
        "description": "Specialized evaluation and treatment for stroke, epilepsy, migraines, movement disorders, and neuromuscular conditions.",
        "image": "https://images.unsplash.com/photo-1559757175-5700dde675bc?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Kavita Rao",
        "treatments": ["24/7 Stroke Unit", "EEG & Nerve Conduction", "Migraine & Headache Clinic", "Epilepsy Care"],
    },
    {
        "id": "dept-orthopaedics",
        "name": "Orthopaedics",
        "tagline": "Joints, Bones & Sports Medicine",
        "description": "Minimally invasive joint replacement, arthroscopy, fracture care, and structured physiotherapy for rapid mobility recovery.",
        "image": "https://images.unsplash.com/photo-1581595220892-b0739db3ba8c?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Rohan Kulkarni",
        "treatments": ["Robotic Joint Replacement", "Sports Injury & Arthroscopy", "Spine & Disc Care", "Trauma & Fracture"],
    },
    {
        "id": "dept-dermatology",
        "name": "Dermatology",
        "tagline": "Clinical & Aesthetic Skin Health",
        "description": "Evidence-based dermatology for eczema, psoriasis, acne, hair disorders, and safe aesthetic skin procedures.",
        "image": "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Ananya Nair",
        "treatments": ["Clinical Dermatology", "Allergy Patch Testing", "Hair & Scalp Clinic", "Laser & Scar Care"],
    },
    {
        "id": "dept-paediatrics",
        "name": "Paediatrics",
        "tagline": "Gentle Care for Infants & Children",
        "description": "Dedicated child-friendly outpatient clinics, newborn care, immunizations, and adolescent health guidance.",
        "image": "https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Siddharth Verma",
        "treatments": ["Well-Baby & Immunization", "Paediatric Nutrition", "Developmental Screening", "Childhood Asthma Care"],
    },
    {
        "id": "dept-general-medicine",
        "name": "General Medicine",
        "tagline": "Primary Care & Internal Medicine",
        "description": "First-line adult medical care, chronic disease management (diabetes, thyroid), fever clinics, and executive health check-ups.",
        "image": "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Meera Iyer",
        "treatments": ["Diabetes & Metabolic Care", "Preventive Health Checks", "Infectious Disease", "Geriatric Care"],
    },
    {
        "id": "dept-gynaecology",
        "name": "Gynaecology",
        "tagline": "Comprehensive Women’s Health",
        "description": "Compassionate obstetric, maternity, and gynaecological care across every stage of a woman’s life.",
        "image": "https://images.unsplash.com/photo-1551076805-e1869033e561?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Priya Deshmukh",
        "treatments": ["Antenatal & Maternity", "PCOS & Hormonal Care", "Minimally Invasive Surgery", "Preventive Screenings"],
    },
    {
        "id": "dept-dentistry",
        "name": "Dentistry",
        "tagline": "Modern Painless Dental Care",
        "description": "Digital smile design, root canal therapy, orthodontics, implants, and preventive family dentistry.",
        "image": "https://images.unsplash.com/photo-1606811841689-23dfddce3e95?auto=format&fit=crop&w=900&q=80",
        "head_doctor": "Dr. Vikram Sethi",
        "treatments": ["Digital Implants", "Painless Root Canal", "Invisible Aligners", "Paediatric Dentistry"],
    },
]

DOCTORS_SEED = [
    {
        "id": "doc-arjun-mehta",
        "name": "Dr. Arjun Mehta",
        "department_id": "dept-cardiology",
        "specialty": "Senior Interventional Cardiologist",
        "qualification": "MD, DM (Cardiology), FACC (Demo)",
        "experience_years": 16,
        "consultation_fee": 900,
        "profile_image": "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80",
        "bio": "Specializes in preventive cardiology, coronary interventions, and heart failure management with a patient-first approach.",
        "available_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        "available_slots": ["09:30 AM", "10:30 AM", "11:30 AM", "04:00 PM", "05:00 PM"],
    },
    {
        "id": "doc-kavita-rao",
        "name": "Dr. Kavita Rao",
        "department_id": "dept-neurology",
        "specialty": "Consultant Neurologist",
        "qualification": "MD, DM (Neurology) (Demo)",
        "experience_years": 13,
        "consultation_fee": 850,
        "profile_image": "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80",
        "bio": "Focused on acute stroke care, migraine management, and neuro-rehabilitation.",
        "available_days": ["Mon", "Tue", "Wed", "Thu", "Fri"],
        "available_slots": ["10:00 AM", "11:00 AM", "02:30 PM", "04:30 PM"],
    },
    {
        "id": "doc-rohan-kulkarni",
        "name": "Dr. Rohan Kulkarni",
        "department_id": "dept-orthopaedics",
        "specialty": "Joint Replacement & Sports Surgeon",
        "qualification": "MS (Orthopaedics), Fellowship in Arthroscopy (Demo)",
        "experience_years": 14,
        "consultation_fee": 800,
        "profile_image": "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=600&q=80",
        "bio": "Expert in minimally invasive knee and hip replacement, ACL reconstruction, and sports injuries.",
        "available_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        "available_slots": ["09:00 AM", "10:30 AM", "12:00 PM", "05:00 PM"],
    },
    {
        "id": "doc-ananya-nair",
        "name": "Dr. Ananya Nair",
        "department_id": "dept-dermatology",
        "specialty": "Consultant Dermatologist",
        "qualification": "MD (Dermatology, Venereology & Leprosy) (Demo)",
        "experience_years": 9,
        "consultation_fee": 700,
        "profile_image": "https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=600&q=80",
        "bio": "Provides evidence-based care for chronic skin conditions, paediatric dermatology, and hair health.",
        "available_days": ["Mon", "Tue", "Wed", "Fri", "Sat"],
        "available_slots": ["10:00 AM", "11:30 AM", "03:00 PM", "04:30 PM", "06:00 PM"],
    },
    {
        "id": "doc-siddharth-verma",
        "name": "Dr. Siddharth Verma",
        "department_id": "dept-paediatrics",
        "specialty": "Senior Paediatrician & Neonatologist",
        "qualification": "MD (Paediatrics), DCH (Demo)",
        "experience_years": 12,
        "consultation_fee": 650,
        "profile_image": "https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=600&q=80",
        "bio": "Dedicated to newborn wellness, childhood immunizations, and gentle paediatric care.",
        "available_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        "available_slots": ["09:00 AM", "10:00 AM", "11:00 AM", "04:00 PM", "05:30 PM"],
    },
    {
        "id": "doc-meera-iyer",
        "name": "Dr. Meera Iyer",
        "department_id": "dept-general-medicine",
        "specialty": "Consultant Physician & Diabetologist",
        "qualification": "MD (General Medicine) (Demo)",
        "experience_years": 15,
        "consultation_fee": 600,
        "profile_image": "https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=600&q=80",
        "bio": "Specializes in preventive internal medicine, diabetes reversal programmes, and adult primary care.",
        "available_days": ["Mon", "Tue", "Wed", "Thu", "Fri"],
        "available_slots": ["08:30 AM", "09:30 AM", "11:00 AM", "03:30 PM", "05:00 PM"],
    },
    {
        "id": "doc-priya-deshmukh",
        "name": "Dr. Priya Deshmukh",
        "department_id": "dept-gynaecology",
        "specialty": "Senior Obstetrician & Gynaecologist",
        "qualification": "MS (OBG), DNB (Demo)",
        "experience_years": 14,
        "consultation_fee": 800,
        "profile_image": "https://images.unsplash.com/photo-1527613426441-4da17471b66d?auto=format&fit=crop&w=600&q=80",
        "bio": "Compassionate care for high-risk pregnancies, PCOS management, and minimally invasive gynaecology.",
        "available_days": ["Mon", "Wed", "Thu", "Sat"],
        "available_slots": ["10:00 AM", "11:30 AM", "02:00 PM", "04:00 PM"],
    },
    {
        "id": "doc-vikram-sethi",
        "name": "Dr. Vikram Sethi",
        "department_id": "dept-dentistry",
        "specialty": "Prosthodontist & Implantologist",
        "qualification": "BDS, MDS (Prosthodontics) (Demo)",
        "experience_years": 11,
        "consultation_fee": 550,
        "profile_image": "https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&w=600&q=80",
        "bio": "Focused on painless root canals, digital dental implants, and restorative smile care.",
        "available_days": ["Tue", "Wed", "Thu", "Fri", "Sat"],
        "available_slots": ["10:00 AM", "11:30 AM", "03:00 PM", "05:00 PM", "06:30 PM"],
    },
]


def seed_database(db: Session) -> None:
    if db.query(Department).count() == 0:
        for d in DEPARTMENTS_SEED:
            db.add(
                Department(
                    id=d["id"],
                    name=d["name"],
                    tagline=d["tagline"],
                    description=d["description"],
                    image=d["image"],
                    head_doctor=d["head_doctor"],
                    treatments_json=json.dumps(d["treatments"]),
                )
            )
        db.commit()

    if db.query(Doctor).count() == 0:
        for doc in DOCTORS_SEED:
            db.add(
                Doctor(
                    id=doc["id"],
                    name=doc["name"],
                    department_id=doc["department_id"],
                    specialty=doc["specialty"],
                    qualification=doc["qualification"],
                    experience_years=doc["experience_years"],
                    consultation_fee=doc["consultation_fee"],
                    profile_image=doc["profile_image"],
                    bio=doc["bio"],
                    is_available=True,
                    available_days_json=json.dumps(doc["available_days"]),
                    available_slots_json=json.dumps(doc["available_slots"]),
                )
            )
        db.commit()

    if db.query(AdminUser).count() == 0:
        db.add(
            AdminUser(
                username=settings.ADMIN_DEFAULT_USERNAME,
                hashed_password=hash_password(settings.ADMIN_DEFAULT_PASSWORD),
            )
        )
        db.commit()
