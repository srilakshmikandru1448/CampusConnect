
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from pwdlib import PasswordHash

from database import Base, engine, SessionLocal, upgrade_database
import models
from schemas import (
    ItemCreate,
    ItemResponse,
    StudentCreate,
    StudentLogin,
    StudentResponse,
)

app = FastAPI(title="CampusConnect API")

password_hash = PasswordHash.recommended()

# Load settings from backend/.env
BACKEND_FOLDER = Path(__file__).resolve().parent
env_file = BACKEND_FOLDER / ".env"

if env_file.exists():
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()

        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(
                key.strip(),
                value.strip().strip('"').strip("'")
            )

SECRET_KEY = os.getenv("JWT_SECRET")

if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET is missing from backend/.env")

ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "").strip().casefold()

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

bearer_scheme = HTTPBearer()

# CORS: Allow local development and deployed frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://campusconnect-1-iffd.onrender.com",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Photo upload settings
UPLOAD_FOLDER = BACKEND_FOLDER / "uploads"
UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}

MAX_IMAGE_SIZE = 5 * 1024 * 1024

app.mount(
    "/uploads",
    StaticFiles(directory=str(UPLOAD_FOLDER)),
    name="uploads",
)

# Create and upgrade database
Base.metadata.create_all(bind=engine)
upgrade_database()


# Database connection
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Normalize text for matching
def normalize_text(value):
    if not value:
        return ""
    return " ".join(value.casefold().split())


# Activate admin only for the configured email
def activate_configured_admin(student, db):
    if ADMIN_EMAIL and student.email.casefold() == ADMIN_EMAIL:
        if not student.is_admin:
            student.is_admin = True
            db.commit()
            db.refresh(student)

    return student


# Create JWT token
def create_access_token(student_id: int):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    token_data = {
        "sub": str(student_id),
        "exp": expires_at,
    }

    return jwt.encode(
        token_data,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


# Get logged-in student
def get_current_student(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    token = credentials.credentials

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
        )

        student_id = payload.get("sub")

        if student_id is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token",
            )

        student_id = int(student_id)

    except (JWTError, ValueError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        )

    student = db.query(models.Student).filter(
        models.Student.id == student_id
    ).first()

    if student is None:
        raise HTTPException(
            status_code=401,
            detail="Student account not found",
        )

    activate_configured_admin(student, db)

    return student


# Home
@app.get("/")
def home():
    return {"message": "Welcome to CampusConnect Backend!"}


# Health check
@app.get("/health")
def health_check():
    return {"status": "Backend is running successfully"}


# Admin: View all registered students
@app.get("/admin/students")
def get_all_students(
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if not current_student.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Admin access required",
        )

    students = db.query(models.Student).order_by(
        models.Student.id.asc()
    ).all()

    return [
        {
            "id": student.id,
            "full_name": student.full_name,
            "email": student.email,
            "is_admin": student.is_admin,
            "total_reports": db.query(models.Item).filter(
                models.Item.student_id == student.id
            ).count(),
        }
        for student in students
    ]


# Admin: Delete a student account
@app.delete("/admin/students/{student_id}")
def delete_student(
    student_id: int,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if not current_student.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Admin access required",
        )

    if student_id == current_student.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot delete your own admin account",
        )

    student = db.query(models.Student).filter(
        models.Student.id == student_id
    ).first()

    if student is None:
        raise HTTPException(
            status_code=404,
            detail="Student not found",
        )

    student_items = db.query(models.Item).filter(
        models.Item.student_id == student_id
    ).all()

    item_ids = [item.id for item in student_items]

    photo_paths = []

    for item in student_items:
        if item.image_path:
            filename = Path(item.image_path).name
            photo_paths.append(UPLOAD_FOLDER / filename)

    db.query(models.Notification).filter(
        models.Notification.student_id == student_id
    ).delete(synchronize_session=False)

    if item_ids:
        db.query(models.Notification).filter(
            models.Notification.item_id.in_(item_ids)
        ).delete(synchronize_session=False)

    for item in student_items:
        db.delete(item)

    db.delete(student)
    db.commit()

    for photo_path in photo_paths:
        if photo_path.exists():
            photo_path.unlink()

    return {
        "message": "Student account deleted successfully",
        "deleted_student_id": student_id,
        "deleted_reports": len(student_items),
    }


# Admin dashboard
@app.get("/admin/dashboard")
def get_admin_dashboard(
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if not current_student.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Admin access required",
        )

    items = db.query(models.Item).all()

    lost_count = sum(
        1 for item in items
        if normalize_text(item.item_type) == "lost"
    )

    found_count = sum(
        1 for item in items
        if normalize_text(item.item_type) == "found"
    )

    matched_count = sum(
        1 for item in items
        if item.status == "Matched"
    )

    returned_count = sum(
        1 for item in items
        if item.status == "Returned"
    )

    return {
        "total_reports": len(items),
        "lost_reports": lost_count,
        "found_reports": found_count,
        "matched_reports": matched_count,
        "returned_reports": returned_count,
        "total_students": db.query(models.Student).count(),
        "total_notifications": db.query(models.Notification).count(),
    }


# Create lost or found report
@app.post("/items", response_model=ItemResponse)
def create_item(
    item: ItemCreate,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    item_data = item.model_dump(exclude={"student_id"})
    item_data["student_id"] = current_student.id

    new_item = models.Item(**item_data)

    db.add(new_item)
    db.commit()
    db.refresh(new_item)

    new_type = normalize_text(new_item.item_type)
    new_name = normalize_text(new_item.item_name)
    new_category = normalize_text(new_item.category)

    other_items = db.query(models.Item).filter(
        models.Item.student_id != current_student.id,
        models.Item.status == "Active",
    ).all()

    for other_item in other_items:
        other_type = normalize_text(other_item.item_type)
        other_name = normalize_text(other_item.item_name)
        other_category = normalize_text(other_item.category)

        opposite_type = (
            (new_type == "lost" and other_type == "found")
            or
            (new_type == "found" and other_type == "lost")
        )

        if (
            opposite_type
            and new_name == other_name
            and new_category == other_category
        ):
            notification = models.Notification(
                student_id=other_item.student_id,
                item_id=new_item.id,
                message=(
                    f"Possible match! Another student reported "
                    f"{new_item.item_name} as {new_item.item_type}."
                ),
                is_read=False,
            )
            db.add(notification)

    db.commit()

    return new_item


# Upload item photo
@app.post("/items/{item_id}/photo")
async def upload_item_photo(
    item_id: int,
    photo: UploadFile = File(...),
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    item = db.query(models.Item).filter(
        models.Item.id == item_id
    ).first()

    if item is None:
        raise HTTPException(404, "Item not found")

    if item.student_id != current_student.id:
        raise HTTPException(
            403,
            "You can only upload photos for your own reports"
        )

    if photo.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            400,
            "Please upload a JPG, PNG, WEBP, or GIF image"
        )

    image_data = await photo.read()

    if not image_data:
        raise HTTPException(400, "The uploaded image is empty")

    if len(image_data) > MAX_IMAGE_SIZE:
        raise HTTPException(400, "Image must be 5 MB or smaller")

    extension = ALLOWED_IMAGE_TYPES[photo.content_type]
    filename = f"{uuid.uuid4().hex}{extension}"
    file_path = UPLOAD_FOLDER / filename

    try:
        with file_path.open("wb") as image_file:
            image_file.write(image_data)

        item.image_path = f"/uploads/{filename}"
        db.commit()
        db.refresh(item)

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise HTTPException(
            500,
            "Could not save the uploaded image"
        )

    return {
        "message": "Photo uploaded successfully",
        "item_id": item.id,
        "image_url": item.image_path,
    }


# Get all reports
@app.get("/items", response_model=list[ItemResponse])
def get_items(db: Session = Depends(get_db)):
    return db.query(models.Item).all()


# Get logged-in student's reports
@app.get(
    "/students/{student_id}/items",
    response_model=list[ItemResponse],
)
def get_student_items(
    student_id: int,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    if student_id != current_student.id:
        raise HTTPException(
            403,
            "You can only view your own reports"
        )

    return db.query(models.Item).filter(
        models.Item.student_id == current_student.id
    ).all()


# Find possible matches
@app.get("/items/matches")
def get_item_matches(
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    my_items = db.query(models.Item).filter(
        models.Item.student_id == current_student.id,
        models.Item.status == "Active",
    ).all()

    other_items = db.query(models.Item).filter(
        models.Item.student_id != current_student.id,
        models.Item.status == "Active",
    ).all()

    matches = []

    for my_item in my_items:
        my_type = normalize_text(my_item.item_type)
        my_name = normalize_text(my_item.item_name)
        my_category = normalize_text(my_item.category)

        if my_type not in ["lost", "found"]:
            continue

        for other_item in other_items:
            other_type = normalize_text(other_item.item_type)
            other_name = normalize_text(other_item.item_name)
            other_category = normalize_text(other_item.category)

            opposite_type = (
                (my_type == "lost" and other_type == "found")
                or
                (my_type == "found" and other_type == "lost")
            )

            if (
                opposite_type
                and my_name == other_name
                and my_category == other_category
            ):
                contact_student = db.query(models.Student).filter(
                    models.Student.id == other_item.student_id
                ).first()

                matches.append({
                    "reported_item": ItemResponse.model_validate(
                        my_item
                    ).model_dump(),

                    "possible_match": ItemResponse.model_validate(
                        other_item
                    ).model_dump(),

                    "contact_student": {
                        "full_name": contact_student.full_name,
                        "email": contact_student.email,
                    } if contact_student else None,

                    "message": "Possible Lost and Found match!",
                })

    return {
        "total_matches": len(matches),
        "matches": matches,
    }


# Mark own report as matched
@app.patch("/items/{item_id}/match", response_model=ItemResponse)
def mark_item_matched(
    item_id: int,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    item = db.query(models.Item).filter(
        models.Item.id == item_id
    ).first()

    if item is None:
        raise HTTPException(404, "Item not found")

    if item.student_id != current_student.id:
        raise HTTPException(
            403,
            "You can only mark your own reports as matched"
        )

    if item.status == "Returned":
        raise HTTPException(
            400,
            "A returned report cannot be marked as matched"
        )

    item.status = "Matched"
    db.commit()
    db.refresh(item)

    return item


# Get notifications
@app.get("/notifications")
def get_notifications(
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    notifications = db.query(models.Notification).filter(
        models.Notification.student_id == current_student.id
    ).order_by(
        models.Notification.created_at.desc()
    ).all()

    return [
        {
            "id": notification.id,
            "message": notification.message,
            "item_id": notification.item_id,
            "is_read": notification.is_read,
            "created_at": notification.created_at,
        }
        for notification in notifications
    ]


# Get unread notification count
@app.get("/notifications/unread-count")
def get_unread_notification_count(
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    count = db.query(models.Notification).filter(
        models.Notification.student_id == current_student.id,
        models.Notification.is_read == False,
    ).count()

    return {"unread_count": count}


# Mark notification as read
@app.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    notification = db.query(models.Notification).filter(
        models.Notification.id == notification_id,
        models.Notification.student_id == current_student.id,
    ).first()

    if notification is None:
        raise HTTPException(404, "Notification not found")

    notification.is_read = True
    db.commit()

    return {"message": "Notification marked as read"}


# Edit own report
@app.put("/items/{item_id}", response_model=ItemResponse)
def update_item(
    item_id: int,
    updated_item: ItemCreate,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    item = db.query(models.Item).filter(
        models.Item.id == item_id
    ).first()

    if item is None:
        raise HTTPException(404, "Item not found")

    if item.student_id != current_student.id:
        raise HTTPException(403, "You can only edit your own reports")

    item_data = updated_item.model_dump(exclude={"student_id"})

    for key, value in item_data.items():
        setattr(item, key, value)

    db.commit()
    db.refresh(item)

    return item


# Mark own report as returned
@app.patch("/items/{item_id}/return", response_model=ItemResponse)
def mark_item_returned(
    item_id: int,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    item = db.query(models.Item).filter(
        models.Item.id == item_id
    ).first()

    if item is None:
        raise HTTPException(404, "Item not found")

    if item.student_id != current_student.id:
        raise HTTPException(
            403,
            "You can only mark your own reports as returned"
        )

    if item.status == "Returned":
        return item

    item.status = "Returned"
    db.commit()
    db.refresh(item)

    return item


# Delete own report OR any report if administrator
@app.delete("/items/{item_id}")
def delete_item(
    item_id: int,
    current_student: models.Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    item = db.query(models.Item).filter(
        models.Item.id == item_id
    ).first()

    if item is None:
        raise HTTPException(404, "Item not found")

    if (
        item.student_id != current_student.id
        and not current_student.is_admin
    ):
        raise HTTPException(
            403,
            "You can only delete your own reports"
        )

    if item.image_path:
        filename = Path(item.image_path).name
        image_file = UPLOAD_FOLDER / filename

        if image_file.exists():
            image_file.unlink()

    db.delete(item)
    db.commit()

    return {
        "message": "Item deleted successfully",
        "deleted_item_id": item_id,
        "deleted_by": "admin" if current_student.is_admin else "student",
    }


# Student registration
@app.post("/register", response_model=StudentResponse)
def register_student(
    student: StudentCreate,
    db: Session = Depends(get_db),
):
    existing_student = db.query(models.Student).filter(
        models.Student.email == student.email
    ).first()

    if existing_student:
        raise HTTPException(400, "Email already registered")

    new_student = models.Student(
        full_name=student.full_name,
        email=student.email,
        password_hash=password_hash.hash(student.password),
        is_admin=False,
    )

    db.add(new_student)
    db.commit()
    db.refresh(new_student)

    return new_student


# Student login
@app.post("/login")
def login_student(
    student: StudentLogin,
    db: Session = Depends(get_db),
):
    existing_student = db.query(models.Student).filter(
        models.Student.email == student.email
    ).first()

    if not existing_student:
        raise HTTPException(
            401,
            "Invalid email or password"
        )

    if not password_hash.verify(
        student.password,
        existing_student.password_hash,
    ):
        raise HTTPException(
            401,
            "Invalid email or password"
        )

    activate_configured_admin(existing_student, db)

    access_token = create_access_token(existing_student.id)

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "student": {
            "id": existing_student.id,
            "full_name": existing_student.full_name,
            "email": existing_student.email,
            "is_admin": existing_student.is_admin,
        },
    }
