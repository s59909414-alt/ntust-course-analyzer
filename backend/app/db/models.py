from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class SourceSchool(str, Enum):
    NTUST = "NTUST"
    NTU = "NTU"
    NTNU = "NTNU"
    OTHER = "OTHER"
    UNKNOWN = "UNKNOWN"


offering_instructor = Table(
    "offering_instructor",
    Base.metadata,
    Column("offering_id", ForeignKey("course_offerings.id", ondelete="CASCADE"), primary_key=True),
    Column("instructor_id", ForeignKey("instructors.id", ondelete="CASCADE"), primary_key=True),
)


class Semester(Base):
    __tablename__ = "semesters"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(16))
    source_file: Mapped[str | None] = mapped_column(String(255))
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    offerings: Mapped[list[CourseOffering]] = relationship(cascade="all, delete-orphan", back_populates="semester")


class ImportBatch(Base):
    __tablename__ = "import_batches"
    id: Mapped[int] = mapped_column(primary_key=True)
    semester_code: Mapped[str] = mapped_column(String(16), index=True)
    source_file: Mapped[str] = mapped_column(String(255))
    row_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="completed", index=True)
    errors: Mapped[list] = mapped_column(JSON, default=list)
    report: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Instructor(Base):
    __tablename__ = "instructors"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    normalized_name: Mapped[str] = mapped_column(String(120), unique=True, index=True)


class CourseIdentity(Base):
    __tablename__ = "course_identities"
    __table_args__ = (
        UniqueConstraint("source_school", "normalized_course_name", "teacher_key", name="uq_course_identity"),
        Index("ix_identity_name_school", "normalized_course_name", "source_school"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    source_school: Mapped[str] = mapped_column(String(16), index=True)
    course_name: Mapped[str] = mapped_column(String(255))
    normalized_course_name: Mapped[str] = mapped_column(String(255), index=True)
    teacher_key: Mapped[str] = mapped_column(String(500), default="")
    offerings: Mapped[list[CourseOffering]] = relationship(back_populates="identity")


class CourseOffering(Base):
    __tablename__ = "course_offerings"
    __table_args__ = (
        UniqueConstraint("semester_id", "course_code", name="uq_semester_course_code"),
        Index("ix_offering_semester_school", "semester_id", "source_school"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    semester_id: Mapped[int] = mapped_column(ForeignKey("semesters.id", ondelete="CASCADE"), index=True)
    identity_id: Mapped[int] = mapped_column(ForeignKey("course_identities.id"), index=True)
    source_school: Mapped[str] = mapped_column(String(16), index=True)
    source_school_reason: Mapped[str] = mapped_column(String(40))
    course_code: Mapped[str] = mapped_column(String(80), index=True)
    original_course_code: Mapped[str | None] = mapped_column(String(80))
    course_name: Mapped[str] = mapped_column(String(255))
    normalized_course_name: Mapped[str] = mapped_column(String(255), index=True)
    teacher_string: Mapped[str | None] = mapped_column(String(500))
    credits: Mapped[float | None] = mapped_column(Float)
    required_elective: Mapped[str | None] = mapped_column(String(40))
    dimension: Mapped[str | None] = mapped_column(String(80))
    classroom: Mapped[str | None] = mapped_column(String(200))
    schedule: Mapped[str | None] = mapped_column(String(200))
    notes: Mapped[str | None] = mapped_column(Text)
    student_count: Mapped[int | None] = mapped_column(Integer)
    capacity: Mapped[int | None] = mapped_column(Integer)
    raw_data: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    semester: Mapped[Semester] = relationship(back_populates="offerings")
    identity: Mapped[CourseIdentity] = relationship(back_populates="offerings")
    instructors: Mapped[list[Instructor]] = relationship(secondary=offering_instructor, lazy="selectin")


class GradeRecord(Base):
    __tablename__ = "grade_records"
    __table_args__ = (
        UniqueConstraint(
            "source", "source_reference", "semester", "source_school", "normalized_course_name", "teacher_key",
            name="uq_grade_record_source",
        ),
        Index("ix_grade_match", "source_school", "normalized_course_name", "teacher_key", "semester"),
        Index("uq_grade_myntust_code_semester", "source", "course_code", "semester", unique=True),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    semester: Mapped[str] = mapped_column(String(16), index=True)
    course_code: Mapped[str | None] = mapped_column(String(80), index=True)
    source_school: Mapped[str] = mapped_column(String(16), default=SourceSchool.UNKNOWN.value, index=True)
    course_name: Mapped[str] = mapped_column(String(255))
    normalized_course_name: Mapped[str] = mapped_column(String(255), index=True)
    instructors: Mapped[str | None] = mapped_column(String(500))
    teacher_key: Mapped[str] = mapped_column(String(500), index=True)
    gpa: Mapped[float] = mapped_column(Float)
    student_count: Mapped[int | None] = mapped_column(Integer)
    a_plus: Mapped[int | None] = mapped_column(Integer)
    a: Mapped[int | None] = mapped_column(Integer)
    a_minus: Mapped[int | None] = mapped_column(Integer)
    b_plus: Mapped[int | None] = mapped_column(Integer)
    b: Mapped[int | None] = mapped_column(Integer)
    b_minus: Mapped[int | None] = mapped_column(Integer)
    c_plus: Mapped[int | None] = mapped_column(Integer)
    c: Mapped[int | None] = mapped_column(Integer)
    c_minus: Mapped[int | None] = mapped_column(Integer)
    d: Mapped[int | None] = mapped_column(Integer)
    e: Mapped[int | None] = mapped_column(Integer)
    fail: Mapped[int | None] = mapped_column(Integer)
    x: Mapped[int | None] = mapped_column(Integer)
    withdraw: Mapped[int | None] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String(32), default="manual")
    source_reference: Mapped[str] = mapped_column(String(500), default="")
    raw_data: Mapped[dict] = mapped_column(JSON, default=dict)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Article(Base):
    __tablename__ = "articles"
    __table_args__ = (UniqueConstraint("source_school", "url", name="uq_article_school_url"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    source_school: Mapped[str] = mapped_column(String(16), index=True)
    normalized_course_name: Mapped[str] = mapped_column(String(255), index=True)
    teacher_key: Mapped[str] = mapped_column(String(500))
    forum_slug: Mapped[str | None] = mapped_column(String(40))
    search_query: Mapped[str] = mapped_column(Text)
    title: Mapped[str] = mapped_column(Text)
    url: Mapped[str] = mapped_column(Text)
    snippet: Mapped[str | None] = mapped_column(Text)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    source: Mapped[str] = mapped_column(String(40), default="Dcard")
    relevance_score: Mapped[float] = mapped_column(Float, default=0)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SyncJob(Base):
    __tablename__ = "sync_jobs"
    id: Mapped[int] = mapped_column(primary_key=True)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    total: Mapped[int] = mapped_column(Integer, default=0)
    processed: Mapped[int] = mapped_column(Integer, default=0)
    success: Mapped[int] = mapped_column(Integer, default=0)
    inserted: Mapped[int] = mapped_column(Integer, default=0)
    updated: Mapped[int] = mapped_column(Integer, default=0)
    requests: Mapped[int] = mapped_column(Integer, default=0)
    skipped: Mapped[int] = mapped_column(Integer, default=0)
    no_content: Mapped[int] = mapped_column(Integer, default=0)
    failed: Mapped[int] = mapped_column(Integer, default=0)
    errors: Mapped[list] = mapped_column(JSON, default=list)
    last_error: Mapped[str | None] = mapped_column(Text)
    current_course: Mapped[str | None] = mapped_column(String(255))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
