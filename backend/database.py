from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = "sqlite:///./campusconnect.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def upgrade_database():
    """Safely upgrade the existing database and create missing tables."""

    import models

    inspector = inspect(engine)

    if "items" in inspector.get_table_names():
        columns = [
            column["name"]
            for column in inspector.get_columns("items")
        ]

        with engine.begin() as connection:
            if "student_id" not in columns:
                connection.execute(
                    text(
                        "ALTER TABLE items "
                        "ADD COLUMN student_id INTEGER REFERENCES students(id)"
                    )
                )
                print("Database updated: student_id column added.")

            if "status" not in columns:
                connection.execute(
                    text(
                        "ALTER TABLE items "
                        "ADD COLUMN status VARCHAR(20) "
                        "NOT NULL DEFAULT 'Active'"
                    )
                )
                print("Database updated: status column added.")

            if "image_path" not in columns:
                connection.execute(
                    text(
                        "ALTER TABLE items "
                        "ADD COLUMN image_path VARCHAR(255)"
                    )
                )
                print("Database updated: image_path column added.")

    if "students" in inspector.get_table_names():
        student_columns = [
            column["name"]
            for column in inspector.get_columns("students")
        ]

        if "is_admin" not in student_columns:
            with engine.begin() as connection:
                connection.execute(
                    text(
                        "ALTER TABLE students "
                        "ADD COLUMN is_admin BOOLEAN "
                        "NOT NULL DEFAULT 0"
                    )
                )
            print("Database updated: is_admin column added.")

    Base.metadata.create_all(bind=engine)

    print("Database upgrade completed.")