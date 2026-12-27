from xml.sax.saxutils import escape
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.doctor import Doctor

router = APIRouter(tags=["SEO"])

BASE_URL = "https://citycare-hospital-beta.vercel.app"

STATIC_PUBLIC_ROUTES = [
    ("/", "weekly", "1.0"),
    ("/doctors", "daily", "0.9"),
    ("/departments", "weekly", "0.9"),
    ("/services", "monthly", "0.8"),
    ("/about", "monthly", "0.7"),
    ("/contact", "monthly", "0.8"),
    ("/case-study", "monthly", "0.5"),
]


# Dynamically generates an XML sitemap containing all public static routes plus
# every individual doctor profile URL from the database for search engine crawlers.
@router.get("/sitemap.xml", include_in_schema=False)
def dynamic_sitemap(db: Session = Depends(get_db)):
    doctor_ids = [row[0] for row in db.query(Doctor.id).order_by(Doctor.id).all()]

    urls = []
    for path, changefreq, priority in STATIC_PUBLIC_ROUTES:
        urls.append(
            f"  <url>\n"
            f"    <loc>{escape(BASE_URL + path)}</loc>\n"
            f"    <changefreq>{changefreq}</changefreq>\n"
            f"    <priority>{priority}</priority>\n"
            f"  </url>"
        )

    for doc_id in doctor_ids:
        urls.append(
            f"  <url>\n"
            f"    <loc>{escape(f'{BASE_URL}/doctors/{doc_id}')}</loc>\n"
            f"    <changefreq>weekly</changefreq>\n"
            f"    <priority>0.8</priority>\n"
            f"  </url>"
        )

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls)
        + "\n</urlset>\n"
    )
    return Response(
        content=xml,
        media_type="application/xml",
        headers={"Cache-Control": "public, max-age=3600"},
    )
