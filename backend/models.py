from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    ForeignKey,
    Boolean,
    DateTime
)
from sqlalchemy.orm import relationship
from datetime import datetime

from database import Base


class Item(Base):
    __tablename__ = "items"

    id = Column(Integer, primary_key=True, index=True)
    item_name = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False)
    description = Column(Text, nullable=True)
    location = Column(String(150), nullable=False)
    date = Column(String(20), nullable=False)
    item_type = Column(String(10), nullable=False)

    status = Column(
        String(20),
        nullable=False,
        default="Active",
        server_default="Active"
    )

    image_path = Column(String(255), nullable=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=True
    )

    student = relationship("Student", back_populates="items")


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)

    is_admin = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default="0"
    )

    items = relationship("Item", back_populates="student")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    item_id = Column(
        Integer,
        ForeignKey("items.id"),
        nullable=False
    )

    message = Column(Text, nullable=False)

    is_read = Column(
        Boolean,
        default=False,
        nullable=False
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )